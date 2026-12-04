import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";

/**
 * SSRF(Server-Side Request Forgery) 방어용 외부 URL 가져오기 유틸리티
 *
 * - http/https 프로토콜과 기본 포트(80/443)만 허용
 * - 사설망·루프백·링크로컬(클라우드 메타데이터 169.254.169.254 포함)·멀티캐스트 등 비공개 IP 차단
 * - 실제 소켓 연결 시점의 DNS 조회 결과를 검사하여 DNS 리바인딩 공격까지 차단
 * - 리다이렉트는 자동으로 따르지 않고 매 단계마다 다시 검증 (최대 3회)
 * - 응답 본문 크기 상한 및 전체 타임아웃 적용
 */

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

const BLOCKED = new net.BlockList();
// IPv4 비공개/특수 대역
BLOCKED.addSubnet("0.0.0.0", 8, "ipv4"); // "이 네트워크"
BLOCKED.addSubnet("10.0.0.0", 8, "ipv4"); // 사설망
BLOCKED.addSubnet("100.64.0.0", 10, "ipv4"); // CGNAT
BLOCKED.addSubnet("127.0.0.0", 8, "ipv4"); // 루프백
BLOCKED.addSubnet("169.254.0.0", 16, "ipv4"); // 링크로컬 (클라우드 메타데이터)
BLOCKED.addSubnet("172.16.0.0", 12, "ipv4"); // 사설망
BLOCKED.addSubnet("192.0.0.0", 24, "ipv4"); // IETF 프로토콜 할당
BLOCKED.addSubnet("192.0.2.0", 24, "ipv4"); // 문서용
BLOCKED.addSubnet("192.168.0.0", 16, "ipv4"); // 사설망
BLOCKED.addSubnet("198.18.0.0", 15, "ipv4"); // 벤치마크
BLOCKED.addSubnet("198.51.100.0", 24, "ipv4"); // 문서용
BLOCKED.addSubnet("203.0.113.0", 24, "ipv4"); // 문서용
BLOCKED.addSubnet("224.0.0.0", 4, "ipv4"); // 멀티캐스트
BLOCKED.addSubnet("240.0.0.0", 4, "ipv4"); // 예약 + 브로드캐스트
// IPv6 비공개/특수 대역
BLOCKED.addAddress("::", "ipv6"); // 미지정
BLOCKED.addAddress("::1", "ipv6"); // 루프백
BLOCKED.addSubnet("fc00::", 7, "ipv6"); // 고유 로컬(ULA)
BLOCKED.addSubnet("fe80::", 10, "ipv6"); // 링크로컬
BLOCKED.addSubnet("ff00::", 8, "ipv6"); // 멀티캐스트
BLOCKED.addSubnet("2001:db8::", 32, "ipv6"); // 문서용

/** IPv6 주소 안에 IPv4가 들어 있는 경우(::ffff:a.b.c.d, 64:ff9b::/96 NAT64) 추출 */
function embeddedIpv4(ipv6: string): string | null {
  const lower = ipv6.toLowerCase();
  const dotted = lower.match(/^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) return dotted[1];
  const hex = lower.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const hi = parseInt(hex[1], 16);
    const lo = parseInt(hex[2], 16);
    return `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;
  }
  return null;
}

/** 공개 인터넷 주소가 아니면 true */
export function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return BLOCKED.check(ip, "ipv4");
  if (family === 6) {
    const v4 = embeddedIpv4(ip);
    if (v4) return BLOCKED.check(v4, "ipv4");
    return BLOCKED.check(ip, "ipv6");
  }
  return true; // IP 형식이 아니면 안전하지 않은 것으로 간주
}

/** URL 형식·프로토콜·포트·IP 리터럴을 사전 검증 */
export function assertSafeUrl(raw: string | URL): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError("올바른 URL 형식이 아닙니다.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UnsafeUrlError(`허용되지 않는 프로토콜입니다: ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new UnsafeUrlError("인증 정보가 포함된 URL은 허용되지 않습니다.");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new UnsafeUrlError(`허용되지 않는 포트입니다: ${url.port}`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && isBlockedIp(host)) {
    throw new UnsafeUrlError("내부망 또는 예약된 IP 주소로는 접속할 수 없습니다.");
  }
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new UnsafeUrlError("내부 호스트 이름으로는 접속할 수 없습니다.");
  }
  return url;
}

/** 소켓 연결 직전에 호출되는 DNS 조회: 해석된 모든 IP가 공개 주소일 때만 통과 */
const safeLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    const list = addresses as dns.LookupAddress[];
    if (list.length === 0 || list.some((a) => isBlockedIp(a.address))) {
      return callback(new UnsafeUrlError(`내부망 IP로 해석되는 호스트입니다: ${hostname}`), "", 4);
    }
    if (options.all) {
      (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    } else {
      callback(null, list[0].address, list[0].family);
    }
  });
};

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  headers?: Record<string, string>;
}

export interface SafeFetchResult {
  status: number;
  ok: boolean;
  finalUrl: string;
  contentType: string;
  body: string;
  truncated: boolean;
}

interface RawResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
  truncated: boolean;
}

function requestOnce(url: URL, headers: Record<string, string>, maxBytes: number, signal: AbortSignal): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.request(
      url,
      { method: "GET", headers, lookup: safeLookup, signal },
      (res) => {
        const status = res.statusCode || 0;
        // 리다이렉트는 본문을 읽지 않고 상위에서 다시 검증
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, headers: res.headers, body: Buffer.alloc(0), truncated: false });
        }

        const encoding = String(res.headers["content-encoding"] || "").toLowerCase();
        let stream: NodeJS.ReadableStream = res;
        if (encoding === "gzip" || encoding === "x-gzip") stream = res.pipe(zlib.createGunzip());
        else if (encoding === "deflate") stream = res.pipe(zlib.createInflate());
        else if (encoding === "br") stream = res.pipe(zlib.createBrotliDecompress());

        const chunks: Buffer[] = [];
        let size = 0;
        let truncated = false;
        const finish = () => resolve({ status, headers: res.headers, body: Buffer.concat(chunks), truncated });

        stream.on("data", (chunk: Buffer) => {
          if (truncated) return;
          const remaining = maxBytes - size;
          if (chunk.length >= remaining) {
            chunks.push(chunk.subarray(0, remaining));
            size = maxBytes;
            truncated = true;
            res.destroy(); // 상한 도달 시 즉시 연결 종료
            finish();
            return;
          }
          chunks.push(chunk);
          size += chunk.length;
        });
        stream.on("end", () => !truncated && finish());
        stream.on("error", (e) => !truncated && reject(e));
      }
    );
    req.on("error", reject);
    req.end();
  });
}

/**
 * 외부 URL을 SSRF 안전하게 GET 요청합니다.
 * 안전하지 않은 대상이면 UnsafeUrlError를 던집니다.
 */
export async function safeFetchText(rawUrl: string, opts: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const { timeoutMs = 6000, maxBytes = 1024 * 1024, maxRedirects = 3, headers = {} } = opts;
  const signal = AbortSignal.timeout(timeoutMs);
  const reqHeaders = { "Accept-Encoding": "gzip, deflate, br", ...headers };

  let url = assertSafeUrl(rawUrl);
  for (let hop = 0; ; hop++) {
    const res = await requestOnce(url, reqHeaders, maxBytes, signal);

    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      if (hop >= maxRedirects) throw new UnsafeUrlError("리다이렉트 횟수가 너무 많습니다.");
      url = assertSafeUrl(new URL(res.headers.location, url));
      continue;
    }

    return {
      status: res.status,
      ok: res.status >= 200 && res.status < 300,
      finalUrl: url.toString(),
      contentType: String(res.headers["content-type"] || ""),
      body: res.body.toString("utf8"),
      truncated: res.truncated,
    };
  }
}
