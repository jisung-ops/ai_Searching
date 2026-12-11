import type { ClusteredKeyword, RankDelta, TimePeriod, TrendCategory } from "./types";
import { normalizeQuery, findMatchingCluster } from "./normalization";
import { calculateAggregateScore } from "./scoring";
import { bucketCounts, growthRate } from "./sparkline";
import { createRng, generateSeedTimestamps, SEED_TOPICS } from "./seed";

interface TopicData {
  canonicalKeyword: string;
  normalizedKey: string;
  category: TrendCategory;
  aiSummary: string;
  relatedQueries: Set<string>;
  timestamps: number[];
  /** 시연용 시드 데이터로 시작한 토픽인지 (화면의 "데모 데이터 포함" 표시에 사용) */
  isSeed: boolean;
}

/** 시드 데이터용 고정 난수 시작값: 서버를 다시 띄워도 같은 모양의 그래프가 나온다 */
const SEED_RANDOM = 20261211;

/**
 * 시연용 시드 데이터 생성
 * - 토픽마다 정의된 곡선(급상승·꾸준함·하락·신규 등장)을 따라 최근 7일 치 검색 이벤트를 만든다.
 * - 덕분에 기간(1H/24H/7D)마다 순위와 스파크라인 모양이 다르게 나타난다.
 */
function createInitialSeedData(now = Date.now()): Map<string, TopicData> {
  const rng = createRng(SEED_RANDOM);
  const map = new Map<string, TopicData>();

  for (const cfg of SEED_TOPICS) {
    map.set(cfg.normalized, {
      canonicalKeyword: cfg.canonical,
      normalizedKey: cfg.normalized,
      category: cfg.category,
      aiSummary: cfg.aiSummary,
      relatedQueries: new Set(cfg.related),
      timestamps: generateSeedTimestamps(cfg, now, rng, MAX_TIMESTAMPS),
      isSeed: true,
    });
  }

  return map;
}

/** 메모리 보호용 상한값 */
export const MAX_TOPICS = 300; // 보관할 최대 토픽(클러스터) 수
export const MAX_RELATED_QUERIES = 20; // 토픽당 보관할 연관 검색어 수
export const MAX_TIMESTAMPS = 500; // 토픽당 보관할 검색 이벤트 수
export const RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // 가장 긴 조회 기간(7d)보다 오래된 이벤트는 버림

/**
 * 인메모리 싱글톤 스토어 (서버리스 런타임 캐시)
 */
export class TrendingStore {
  private topics: Map<string, TopicData>;
  private isRedisConfigured: boolean;

  constructor() {
    this.topics = createInitialSeedData();
    this.isRedisConfigured = Boolean(
      process.env.KV_REST_API_URL ||
      process.env.UPSTASH_REDIS_REST_URL ||
      process.env.REDIS_URL
    );
  }

  /**
   * 새 검색 쿼리 기록 및 유사 클러스터 병합 처리
   */
  public recordQuery(query: string, category: TrendCategory = "trend"): ClusteredKeyword {
    const now = Date.now();
    const cleanQuery = query.trim();

    // 1. 기존 클러스터 매칭 시도
    const existingList = Array.from(this.topics.values()).map((t) => ({
      canonicalKeyword: t.canonicalKeyword,
      normalizedKey: t.normalizedKey,
    }));

    const matched = findMatchingCluster(cleanQuery, existingList);

    let topic: TopicData;

    if (matched) {
      topic = this.topics.get(matched.normalizedKey)!;
      if (topic.relatedQueries.size < MAX_RELATED_QUERIES) {
        topic.relatedQueries.add(cleanQuery);
      }
      topic.timestamps.unshift(now);
    } else {
      // 새로운 클러스터 생성 (상한 도달 시 가장 오래 검색되지 않은 토픽부터 제거)
      this.evictIfFull(now);
      const normalizedKey = normalizeQuery(cleanQuery);
      topic = {
        canonicalKeyword: cleanQuery,
        normalizedKey,
        category,
        aiSummary: `최근 사용자들이 주목하고 있는 실시간 탐색 질의 (${cleanQuery})`,
        relatedQueries: new Set([cleanQuery]),
        timestamps: [now],
        isSeed: false,
      };
      this.topics.set(normalizedKey, topic);
    }

    // 보관 기간이 지난 이벤트 제거 + 최대 개수까지만 보관 (메모리 최적화)
    const cutoff = now - RETENTION_MS;
    topic.timestamps = topic.timestamps.filter((ts) => ts >= cutoff).slice(0, MAX_TIMESTAMPS);

    const { trendingScore, velocityScore, status } = calculateAggregateScore(
      topic.timestamps,
      "24h",
      now
    );
    const sparkline = bucketCounts(topic.timestamps, "24h", now);

    return {
      canonicalKeyword: topic.canonicalKeyword,
      normalizedKey: topic.normalizedKey,
      relatedQueries: Array.from(topic.relatedQueries).slice(0, 5),
      rawCount: topic.timestamps.length,
      trendingScore,
      velocityScore,
      category: topic.category,
      status,
      aiSummary: topic.aiSummary,
      lastSearchedAt: now,
      sparkline,
      growthRate: growthRate(sparkline),
      isDemo: topic.isSeed,
      rankDelta: {
        type: "new",
        amount: 0,
        previousRank: null,
      },
    };
  }

  /**
   * 기간 및 카테고리에 따른 트렌딩 랭킹 목록 계산 및 반환 (순위 변동 지표 포함)
   */
  public getTrending(
    period: TimePeriod = "24h",
    category: TrendCategory = "all"
  ): {
    items: ClusteredKeyword[];
    totalQueriesTracked: number;
    infraMode: "redis_kv" | "in_memory_lru";
  } {
    const now = Date.now();
    let totalQueries = 0;
    const scoredList: Omit<ClusteredKeyword, "rankDelta">[] = [];

    // 1. 현재 시점 기준 스코어 산출
    for (const topic of this.topics.values()) {
      if (category !== "all" && topic.category !== category) {
        continue;
      }

      const { trendingScore, velocityScore, status, periodCount } = calculateAggregateScore(
        topic.timestamps,
        period,
        now
      );

      totalQueries += periodCount;

      // 해당 기간 내 검색이 발생한 항목만 포함
      if (periodCount > 0 || trendingScore > 0) {
        const sparkline = bucketCounts(topic.timestamps, period, now);
        scoredList.push({
          sparkline,
          growthRate: growthRate(sparkline),
          isDemo: topic.isSeed,
          canonicalKeyword: topic.canonicalKeyword,
          normalizedKey: topic.normalizedKey,
          relatedQueries: Array.from(topic.relatedQueries).slice(0, 5),
          rawCount: periodCount,
          trendingScore,
          velocityScore,
          category: topic.category,
          status,
          aiSummary: topic.aiSummary,
          lastSearchedAt: topic.timestamps[0] || now,
        });
      }
    }

    // 시간 감쇠 스코어 내림차순 정렬 (현재 순위 결정)
    scoredList.sort((a, b) => {
      if (b.trendingScore !== a.trendingScore) {
        return b.trendingScore - a.trendingScore;
      }
      return b.velocityScore - a.velocityScore;
    });

    // 2. 직전 비교 기준 윈도우 스냅샷 계산 (1h -> 15분 전, 24h -> 1시간 전, 7d -> 24시간 전)
    let pastOffsetMs = 60 * 60 * 1000;
    if (period === "1h") {
      pastOffsetMs = 15 * 60 * 1000;
    } else if (period === "7d") {
      pastOffsetMs = 24 * 60 * 60 * 1000;
    }
    const pastNow = now - pastOffsetMs;

    // 과거 기준 시점 랭킹 산출
    const pastCandidates: { normalizedKey: string; trendingScore: number; velocityScore: number }[] = [];
    for (const topic of this.topics.values()) {
      if (category !== "all" && topic.category !== category) {
        continue;
      }
      const pastTimestamps = topic.timestamps.filter((ts) => ts <= pastNow);
      if (pastTimestamps.length > 0) {
        const pastScore = calculateAggregateScore(pastTimestamps, period, pastNow);
        if (pastScore.periodCount > 0 || pastScore.trendingScore > 0) {
          pastCandidates.push({
            normalizedKey: topic.normalizedKey,
            trendingScore: pastScore.trendingScore,
            velocityScore: pastScore.velocityScore,
          });
        }
      }
    }

    pastCandidates.sort((a, b) => {
      if (b.trendingScore !== a.trendingScore) {
        return b.trendingScore - a.trendingScore;
      }
      return b.velocityScore - a.velocityScore;
    });

    const pastRankMap = new Map<string, number>();
    pastCandidates.forEach((cand, idx) => {
      pastRankMap.set(cand.normalizedKey, idx + 1);
    });

    // 3. 현재 순위와 과거 순위를 비교하여 Rank Delta 결정
    const itemsWithDelta: ClusteredKeyword[] = scoredList.slice(0, 15).map((item, idx) => {
      const currentRank = idx + 1;
      const pastRank = pastRankMap.get(item.normalizedKey);

      let rankDelta: RankDelta;

      if (pastRank === undefined) {
        // 직전 기준 시점에 랭킹권에 없었거나 새로 진입한 키워드
        rankDelta = {
          type: "new",
          amount: 0,
          previousRank: null,
        };
      } else {
        const delta = pastRank - currentRank;
        if (delta > 0) {
          rankDelta = {
            type: "up",
            amount: delta,
            previousRank: pastRank,
          };
        } else if (delta < 0) {
          rankDelta = {
            type: "down",
            amount: Math.abs(delta),
            previousRank: pastRank,
          };
        } else {
          rankDelta = {
            type: "same",
            amount: 0,
            previousRank: pastRank,
          };
        }
      }

      return {
        ...item,
        rankDelta,
      };
    });

    return {
      items: itemsWithDelta,
      totalQueriesTracked: totalQueries,
      infraMode: this.isRedisConfigured ? "redis_kv" : "in_memory_lru",
    };
  }

  /** 현재 보관 중인 토픽 수 */
  public get size(): number {
    return this.topics.size;
  }

  /**
   * 토픽 수가 상한에 도달했으면 공간을 확보한다.
   * 1) 보관 기간 내 검색 이벤트가 하나도 없는 토픽을 모두 제거
   * 2) 그래도 가득 차 있으면 마지막 검색 시각이 가장 오래된 토픽 1개 제거
   */
  private evictIfFull(now: number): void {
    if (this.topics.size < MAX_TOPICS) return;

    const cutoff = now - RETENTION_MS;
    for (const [key, t] of this.topics) {
      if ((t.timestamps[0] ?? 0) < cutoff) this.topics.delete(key);
    }
    if (this.topics.size < MAX_TOPICS) return;

    let oldestKey: string | null = null;
    let oldestTs = Infinity;
    for (const [key, t] of this.topics) {
      const last = t.timestamps[0] ?? 0;
      if (last < oldestTs) {
        oldestTs = last;
        oldestKey = key;
      }
    }
    if (oldestKey !== null) this.topics.delete(oldestKey);
  }
}

// 전역 싱글톤 인스턴스
export const trendingStore = new TrendingStore();
