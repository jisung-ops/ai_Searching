// IP별 요청 횟수 제한(RateLimiter)과 클라이언트 IP 추출 테스트
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { RateLimiter, getClientIp, getRateLimiter, RATE_LIMITS } from "../src/lib/security/rate-limit.ts";

describe("RateLimiter: 슬라이딩 윈도우 제한", () => {
  test("한도까지는 허용, 초과하면 거부", () => {
    const rl = new RateLimiter({ limit: 3, windowMs: 60_000 });
    const t = 1_000_000;
    assert.equal(rl.check("1.1.1.1", t).remaining, 2);
    assert.equal(rl.check("1.1.1.1", t + 1).remaining, 1);
    assert.equal(rl.check("1.1.1.1", t + 2).allowed, true);
    const blocked = rl.check("1.1.1.1", t + 3);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remaining, 0);
  });

  test("Retry-After는 가장 오래된 요청이 윈도우를 벗어나는 시점 (초 단위 올림)", () => {
    const rl = new RateLimiter({ limit: 1, windowMs: 10_000 });
    rl.check("ip", 0);
    assert.equal(rl.check("ip", 2_500).retryAfterSeconds, 8); // 7.5초 → 8초
    assert.equal(rl.check("ip", 9_999).retryAfterSeconds, 1); // 최소 1초
  });

  test("윈도우가 지나면 다시 허용", () => {
    const rl = new RateLimiter({ limit: 2, windowMs: 1_000 });
    rl.check("ip", 0);
    rl.check("ip", 10);
    assert.equal(rl.check("ip", 500).allowed, false);
    assert.equal(rl.check("ip", 1_001).allowed, true); // 0ms 요청이 만료됨
  });

  test("거부된 요청은 기록하지 않아 계속 두드려도 차단 시간이 늘지 않음", () => {
    const rl = new RateLimiter({ limit: 1, windowMs: 1_000 });
    rl.check("ip", 0);
    for (let t = 1; t < 1_000; t += 50) rl.check("ip", t);
    assert.equal(rl.check("ip", 1_000).allowed, true);
  });

  test("IP별로 독립적으로 계산", () => {
    const rl = new RateLimiter({ limit: 1, windowMs: 60_000 });
    assert.equal(rl.check("a", 0).allowed, true);
    assert.equal(rl.check("a", 1).allowed, false);
    assert.equal(rl.check("b", 2).allowed, true);
  });

  test("추적 키 수 상한: 수많은 IP로 요청해도 메모리가 상한을 넘지 않음", () => {
    const rl = new RateLimiter({ limit: 5, windowMs: 60_000 }, 100);
    for (let i = 0; i < 1_000; i++) rl.check(`10.0.${i >> 8}.${i & 255}`, i);
    assert.equal(rl.size, 100);
  });
});

describe("getClientIp: 헤더에서 IP 추출", () => {
  test("x-forwarded-for 첫 번째 값 사용", () => {
    assert.equal(getClientIp(new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" })), "203.0.113.5");
  });
  test("x-forwarded-for가 없으면 x-real-ip", () => {
    assert.equal(getClientIp(new Headers({ "x-real-ip": "198.51.100.7" })), "198.51.100.7");
  });
  test("둘 다 없으면 unknown", () => {
    assert.equal(getClientIp(new Headers()), "unknown");
  });
  test("비정상적으로 긴 값은 64자로 자름", () => {
    assert.equal(getClientIp(new Headers({ "x-forwarded-for": "x".repeat(500) })).length, 64);
  });
});

test("getRateLimiter: 같은 이름이면 같은 인스턴스를 공유", () => {
  const a = getRateLimiter("test-shared", RATE_LIMITS.chat);
  const b = getRateLimiter("test-shared", RATE_LIMITS.chat);
  assert.equal(a, b);
});

test("API별 제한값이 합리적임 (채팅이 가장 엄격)", () => {
  assert.ok(RATE_LIMITS.chat.limit < RATE_LIMITS.trendingPost.limit);
  assert.ok(RATE_LIMITS.trendingGet.limit >= 8, "15초 자동 새로고침 + 필터 전환 허용");
});
