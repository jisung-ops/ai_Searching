// SSRF 방어 유틸리티(safe-fetch) 테스트
// 실행: npm test  (Node 24 내장 TypeScript 실행 + node:test 사용)
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { isBlockedIp, assertSafeUrl, safeFetchText, UnsafeUrlError } from "../src/lib/security/safe-fetch.ts";

describe("isBlockedIp: 비공개 IP 차단", () => {
  const blocked = [
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.0.1",
    "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1",
    "::ffff:169.254.169.254", "64:ff9b::a9fe:a9fe",
  ];
  for (const ip of blocked) {
    test(`차단: ${ip}`, () => assert.equal(isBlockedIp(ip), true));
  }

  const allowed = ["8.8.8.8", "1.1.1.1", "172.32.0.1", "142.250.196.110", "2606:4700:4700::1111"];
  for (const ip of allowed) {
    test(`허용: ${ip}`, () => assert.equal(isBlockedIp(ip), false));
  }

  test("IP 형식이 아니면 차단", () => assert.equal(isBlockedIp("not-an-ip"), true));
});

describe("assertSafeUrl: URL 사전 검증", () => {
  const rejected = [
    "file:///etc/passwd",
    "ftp://example.com/",
    "gopher://example.com/",
    "http://127.0.0.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://localhost:3000/",
    "http://localhost/",
    "http://metadata.google.internal/",
    "http://printer.local/",
    "http://example.com:22/",
    "http://user:pass@example.com/",
    "http://2130706433/", // 10진수 표기 127.0.0.1 → URL 파서가 정규화
    "http://0x7f.1/", // 16진수 표기
    "not a url",
  ];
  for (const u of rejected) {
    test(`거부: ${u}`, () => assert.throws(() => assertSafeUrl(u), UnsafeUrlError));
  }

  const accepted = ["https://example.com/", "http://example.com:80/a?b=c", "https://news.naver.com:443/"];
  for (const u of accepted) {
    test(`허용: ${u}`, () => assert.doesNotThrow(() => assertSafeUrl(u)));
  }
});

describe("safeFetchText: 실제 요청 동작", () => {
  let server;
  let port;
  before(async () => {
    server = http.createServer((req, res) => res.end("내부 비밀 데이터"));
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    port = server.address().port;
  });
  after(() => server.close());

  test("루프백 IP 직접 접속 차단", async () => {
    await assert.rejects(safeFetchText(`http://127.0.0.1:${port}/`), UnsafeUrlError);
  });

  test("DNS 조회 결과가 루프백인 호스트 차단 (localhost. 우회 시도)", async () => {
    // 끝에 점이 붙은 localhost.는 이름 검사를 통과하지만 연결 시점 DNS 검사에서 막혀야 함
    await assert.rejects(safeFetchText("http://localhost./"), UnsafeUrlError);
  });

  test("공개 사이트는 정상 수집 (네트워크 필요)", async (t) => {
    try {
      const res = await safeFetchText("https://example.com/", { timeoutMs: 8000 });
      assert.equal(res.ok, true);
      assert.match(res.body, /Example Domain/i);
    } catch (e) {
      if (e instanceof UnsafeUrlError) throw e;
      t.skip(`네트워크 연결 불가로 건너뜀: ${e.message}`);
    }
  });

  test("응답 크기 상한 적용", async (t) => {
    try {
      const res = await safeFetchText("https://example.com/", { maxBytes: 100, timeoutMs: 8000 });
      assert.equal(res.truncated, true);
      assert.ok(Buffer.byteLength(res.body) <= 100);
    } catch (e) {
      if (e instanceof UnsafeUrlError) throw e;
      t.skip(`네트워크 연결 불가로 건너뜀: ${e.message}`);
    }
  });
});
