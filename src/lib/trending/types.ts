export type TimePeriod = "1h" | "24h" | "7d";

export type TrendCategory = "all" | "ai" | "code" | "business" | "academic" | "trend";

export type RankDeltaType = "up" | "down" | "same" | "new";

export interface RankDelta {
  type: RankDeltaType;
  amount: number;             // 순위 변동 수 (up/down 시 양수, same/new 시 0)
  previousRank?: number | null; // 직전 기준 시점 순위 (1-indexed, 신규일 경우 null)
}

export interface ClusteredKeyword {
  canonicalKeyword: string; // 대표 정규화 검색어 (예: "DeepSeek V3")
  normalizedKey: string;     // 정규화 키 (예: "deepseek v3")
  relatedQueries: string[];  // 묶인 유사 검색어 목록 (예: ["딥시크 V3 사용법", "DeepSeek v3 벤치마크", "딥시크 V3 성능"])
  rawCount: number;          // 총 검색 발생 횟수
  trendingScore: number;     // 시간 감쇠(Time-decay)가 적용된 최종 가중치 스코어
  velocityScore: number;     // 최근 1시간 내 급상승 변화율 (+% 또는 배수)
  category: TrendCategory;
  status: "hot" | "rising" | "new";
  aiSummary: string;         // 왜 화제인지 AI 1줄 설명 (Why It's Trending)
  lastSearchedAt: number;
  rankDelta: RankDelta;      // 순위 변동 지표 (▲/▼/NEW/-)
  sparkline: number[];       // 조회 기간을 12구간으로 나눈 구간별 검색 수 (오래된 → 최근)
  growthRate: number | null; // 기간 뒤쪽 절반이 앞쪽 절반보다 늘어난 비율(%). 비교 기준이 없으면 null
  isDemo: boolean;           // 시연용 시드 데이터로 시작한 토픽인지
}

/** 외부 실시간 트렌드(Google 트렌드)의 관련 뉴스 */
export interface LiveTrendNews {
  title: string;
  url: string;
  source: string;
  picture: string | null;
}

/** 외부 실시간 트렌드 한 항목 (Google 트렌드 한국 급상승 검색어) */
export interface LiveTrend {
  title: string;
  trafficLabel: string;   // 원문 검색량 표기 (예: "2000+")
  traffic: number;        // 정렬·막대 길이용 숫자 (예: 2000)
  startedAt: number | null; // 급상승이 시작된 시각 (ms)
  picture: string | null;
  news: LiveTrendNews[];
  rankDelta?: RankDelta;  // 직전 수집 대비 순위 변동 (첫 수집이면 없음)
}

export interface LiveTrendsResponse {
  source: "google_trends" | "unavailable";
  fetchedAt: number | null; // 마지막으로 성공한 수집 시각 (ms)
  items: LiveTrend[];
}

export interface TrendingResponse {
  period: TimePeriod;
  category: TrendCategory;
  totalQueriesTracked: number;
  items: ClusteredKeyword[];
  includesDemoData: boolean; // 목록에 시드(데모) 토픽이 하나라도 있으면 true
  engineInfo: {
    algorithm: string;
    decayFactor: number;
    halfLifeHours: number;
    clusteringMethod: string;
    infraMode: "redis_kv" | "in_memory_lru";
  };
}
