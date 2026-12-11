/**
 * IP별 요청 횟수 제한 (슬라이딩 윈도우, 서버 메모리 기반)
 *
 * - 서버 인스턴스 하나 안에서만 유효합니다. 여러 인스턴스로 확장하면
 *   Redis 같은 공유 저장소로 바꿔야 합니다.
 * - 추적하는 키(IP) 수에 상한을 두어, 수많은 IP로 요청해도 메모리가 무한히 늘지 않게 합니다.
 */

export interface RateLimitRule {
  /** 윈도우 안에서 허용할 최대 요청 수 */
  limit: number;
  /** 윈도우 길이 (밀리초) */
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** 이번 요청을 포함해 윈도우 안에서 남은 요청 수 */
  remaining: number;
  /** 거부된 경우 다시 시도할 수 있을 때까지 남은 초 (허용 시 0) */
  retryAfterSeconds: number;
}

/** 추적할 최대 키 수 (초과 시 가장 오래 쓰이지 않은 키부터 제거) */
export const MAX_TRACKED_KEYS = 10_000;

export class RateLimiter {
  private readonly hits = new Map<string, number[]>();
  // 참고: 테스트가 Node 타입 제거 모드로 실행되므로 생성자 매개변수 프로퍼티 문법은 쓰지 않음
  private readonly rule: RateLimitRule;
  private readonly maxKeys: number;

  constructor(rule: RateLimitRule, maxKeys: number = MAX_TRACKED_KEYS) {
    this.rule = rule;
    this.maxKeys = maxKeys;
  }

  /** 요청 1건을 기록하고 허용 여부를 돌려줍니다. 거부된 요청은 기록하지 않습니다. */
  check(key: string, now: number = Date.now()): RateLimitResult {
    const { limit, windowMs } = this.rule;
    const windowStart = now - windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > windowStart);

    if (recent.length >= limit) {
      this.touch(key, recent);
      const retryAfterMs = recent[0] + windowMs - now;
      return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) };
    }

    recent.push(now);
    this.touch(key, recent);
    return { allowed: true, remaining: limit - recent.length, retryAfterSeconds: 0 };
  }

  get size(): number {
    return this.hits.size;
  }

  /** Map 삽입 순서를 "최근 사용 순"으로 유지하고 상한을 넘으면 가장 오래된 키를 제거 */
  private touch(key: string, timestamps: number[]) {
    this.hits.delete(key);
    this.hits.set(key, timestamps);
    while (this.hits.size > this.maxKeys) {
      const oldest = this.hits.keys().next().value;
      if (oldest === undefined) break;
      this.hits.delete(oldest);
    }
  }
}

/**
 * 요청 헤더에서 클라이언트 IP 추출
 * - 배포 플랫폼(Vercel 등)의 프록시가 설정하는 x-forwarded-for 첫 번째 값을 우선 사용
 * - 확인할 수 없으면 "unknown" (이 경우 모든 요청이 한 버킷을 공유)
 */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown";
}

// 개발 서버의 핫 리로드 때 제한 기록이 초기화되지 않도록 globalThis에 보관
const globalForLimiters = globalThis as unknown as { __rateLimiters?: Map<string, RateLimiter> };

/** 이름별 공유 리미터 반환 (같은 이름이면 같은 인스턴스) */
export function getRateLimiter(name: string, rule: RateLimitRule): RateLimiter {
  const registry = (globalForLimiters.__rateLimiters ??= new Map());
  let limiter = registry.get(name);
  if (!limiter) {
    limiter = new RateLimiter(rule);
    registry.set(name, limiter);
  }
  return limiter;
}

/** API별 제한 규칙 */
export const RATE_LIMITS = {
  /** AI 답변 생성: Gemini·Tavily 유료 호출이 일어나므로 가장 엄격하게 */
  chat: { limit: 10, windowMs: 60_000 },
  /** 검색어 기록: 정상 사용자는 검색할 때마다 1회 */
  trendingPost: { limit: 30, windowMs: 60_000 },
  /** 랭킹 조회: 자동 새로고침(최소 15초 간격)과 필터 전환을 넉넉히 허용 */
  trendingGet: { limit: 60, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitRule>;
