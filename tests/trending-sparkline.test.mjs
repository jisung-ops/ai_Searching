// 실시간 랭킹 시각화(스파크라인·증가율·시드 데이터) 로직 테스트
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  bucketCounts, growthRate, sparklineTrend, sparklineGeometry, SPARKLINE_BUCKETS, MIN_GROWTH_BASE,
} from "../src/lib/trending/sparkline.ts";
import {
  createRng, shapeWeight, generateSeedTimestamps, SEED_TOPICS, SEED_HOURS,
} from "../src/lib/trending/seed.ts";
import { TrendingStore, MAX_TIMESTAMPS } from "../src/lib/trending/store.ts";

const NOW = Date.UTC(2026, 11, 11, 3, 0, 0);
const MIN = 60 * 1000;
const HOUR = 60 * MIN;

describe("bucketCounts: 구간별 검색 수", () => {
  test("기간을 12구간으로 나누고 오래된 → 최근 순서로 센다", () => {
    const ts = [NOW - 1 * MIN, NOW - 2 * MIN, NOW - 58 * MIN];
    const counts = bucketCounts(ts, "1h", NOW);
    assert.equal(counts.length, SPARKLINE_BUCKETS);
    assert.equal(counts[SPARKLINE_BUCKETS - 1], 2); // 최근 5분
    assert.equal(counts[0], 1); // 55~60분 전
    assert.equal(counts.reduce((a, b) => a + b, 0), 3);
  });

  test("기간 밖·미래 시각은 제외", () => {
    const ts = [NOW - 2 * HOUR, NOW + 5 * MIN, NOW - 30 * MIN];
    assert.equal(bucketCounts(ts, "1h", NOW).reduce((a, b) => a + b, 0), 1);
  });

  test("경계값: 정확히 지금과 정확히 기간 시작은 포함", () => {
    const counts = bucketCounts([NOW, NOW - HOUR], "1h", NOW);
    assert.equal(counts[SPARKLINE_BUCKETS - 1], 1);
    assert.equal(counts[0], 1);
  });

  test("7일 기간은 14시간 단위 구간", () => {
    const counts = bucketCounts([NOW - 13 * HOUR, NOW - 15 * HOUR], "7d", NOW);
    assert.equal(counts[11], 1);
    assert.equal(counts[10], 1);
  });
});

describe("growthRate: 앞쪽 절반 대비 증가율", () => {
  test("두 배로 늘면 +100%", () => {
    assert.equal(growthRate([5, 5, 5, 5, 10, 10, 10, 10]), 100);
  });
  test("줄어들면 음수", () => {
    assert.equal(growthRate([10, 10, 5, 5]), -50);
  });
  test("앞쪽 절반이 기준값보다 적으면 null (과장된 비율 방지)", () => {
    assert.equal(growthRate([0, MIN_GROWTH_BASE - 1, 50, 80]), null);
    assert.equal(growthRate([0, 0, 0, 9]), null);
  });
  test("데이터가 너무 짧으면 null", () => {
    assert.equal(growthRate([3]), null);
    assert.equal(growthRate([]), null);
  });
});

describe("sparklineTrend / sparklineGeometry", () => {
  test("상승·하락·보합 판별", () => {
    assert.equal(sparklineTrend([1, 1, 2, 3, 5, 8]), "up");
    assert.equal(sparklineTrend([8, 5, 3, 2, 1, 1]), "down");
    assert.equal(sparklineTrend([5, 5, 5, 5, 5, 5]), "flat");
    assert.equal(sparklineTrend([0, 0, 0, 0, 0, 0]), "flat");
  });

  test("좌표가 상자 안에 있고 최댓값은 위쪽, 최솟값은 아래쪽", () => {
    const g = sparklineGeometry([0, 10, 5], 100, 40, 4);
    const pts = g.points.split(" ").map((p) => p.split(",").map(Number));
    assert.equal(pts.length, 3);
    for (const [x, y] of pts) {
      assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 40, `${x},${y}`);
    }
    assert.equal(pts[1][1], 4); // 최댓값 → 위쪽 여백
    assert.equal(pts[0][1], 36); // 최솟값 → 아래쪽 여백
    assert.deepEqual(g.last, { x: 100, y: 20 });
    assert.ok(g.area.startsWith("M0,40") && g.area.endsWith("Z"));
  });

  test("값이 모두 같으면 가운데 수평선, 점이 하나면 null", () => {
    const g = sparklineGeometry([3, 3, 3], 90, 30);
    assert.ok(g.points.split(" ").every((p) => p.endsWith(",15")));
    assert.equal(sparklineGeometry([1], 90, 30), null);
  });
});

describe("시드(데모) 데이터 생성", () => {
  test("같은 시작값이면 같은 결과 (재현 가능)", () => {
    const cfg = SEED_TOPICS[0];
    const a = generateSeedTimestamps(cfg, NOW, createRng(1), MAX_TIMESTAMPS);
    const b = generateSeedTimestamps(cfg, NOW, createRng(1), MAX_TIMESTAMPS);
    assert.deepEqual(a, b);
  });

  test("모든 토픽: 7일 안·최신순 정렬·상한 이하·총량 근사", () => {
    const rng = createRng(42);
    for (const cfg of SEED_TOPICS) {
      const ts = generateSeedTimestamps(cfg, NOW, rng, MAX_TIMESTAMPS);
      assert.ok(ts.length <= MAX_TIMESTAMPS, cfg.canonical);
      assert.ok(Math.abs(ts.length - cfg.total) <= cfg.total * 0.15 + 10, `${cfg.canonical}: ${ts.length}/${cfg.total}`);
      for (let i = 0; i < ts.length; i++) {
        assert.ok(ts[i] <= NOW && ts[i] >= NOW - SEED_HOURS * HOUR);
        if (i > 0) assert.ok(ts[i - 1] >= ts[i], "내림차순");
      }
    }
  });

  test("maxEvents 상한 적용", () => {
    const ts = generateSeedTimestamps({ total: 300, shape: { kind: "steady" } }, NOW, createRng(3), 50);
    assert.equal(ts.length, 50);
  });

  test("곡선 모양: 급상승은 최근이 크고, 신규는 시작 전 0, 하락은 정점 이후 감소", () => {
    const surging = { kind: "surging", tauHours: 8 };
    assert.ok(shapeWeight(surging, 0) > shapeWeight(surging, 24));
    const fresh = { kind: "fresh", startHoursAgo: 6, tauHours: 2 };
    assert.equal(shapeWeight(fresh, 6), 0);
    assert.ok(shapeWeight(fresh, 1) > 0);
    const fading = { kind: "fading", peakHoursAgo: 60, spreadHours: 30 };
    assert.ok(shapeWeight(fading, 60) > shapeWeight(fading, 0));
    const steady = { kind: "steady" };
    for (let h = 0; h < 48; h++) assert.ok(shapeWeight(steady, h) > 0);
  });

  test("시드 토픽의 정규화 키가 서로 겹치지 않음", () => {
    const keys = SEED_TOPICS.map((t) => t.normalized);
    assert.equal(new Set(keys).size, keys.length);
  });
});

describe("TrendingStore: 시각화용 필드", () => {
  test("모든 기간에서 스파크라인 12구간·데모 표시가 채워짐", () => {
    const store = new TrendingStore();
    for (const period of ["1h", "24h", "7d"]) {
      const { items } = store.getTrending(period, "all");
      assert.ok(items.length > 0, period);
      for (const it of items) {
        assert.equal(it.sparkline.length, SPARKLINE_BUCKETS);
        assert.equal(it.sparkline.reduce((a, b) => a + b, 0), it.rawCount, `${period} ${it.canonicalKeyword}`);
        assert.ok(it.growthRate === null || Number.isInteger(it.growthRate));
        assert.equal(it.isDemo, true);
      }
    }
  });

  test("기간에 따라 그래프 모양이 달라짐 (7일과 1시간 데이터가 다름)", () => {
    const store = new TrendingStore();
    const day = store.getTrending("24h", "all").items[0];
    const week = store.getTrending("7d", "all").items.find((it) => it.normalizedKey === day.normalizedKey);
    assert.notDeepEqual(day.sparkline, week.sparkline);
  });

  test("사용자가 새로 검색한 토픽은 데모가 아님", () => {
    const store = new TrendingStore();
    const rec = store.recordQuery("완전히 새로운 고유 검색어 xyz", "trend");
    assert.equal(rec.isDemo, false);
    assert.equal(rec.sparkline.length, SPARKLINE_BUCKETS);
    assert.equal(rec.sparkline[SPARKLINE_BUCKETS - 1], 1);
    const found = store.getTrending("1h", "trend").items.find((it) => it.canonicalKeyword === "완전히 새로운 고유 검색어 xyz");
    assert.equal(found.isDemo, false);
  });
});
