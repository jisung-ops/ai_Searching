import type { ClusteredKeyword, LiveTrend, LiveTrendNews, RankDelta, TrendCategory } from "./types";

/**
 * 화면 카드가 공통으로 쓰는 트렌드 표시 형식
 * - Google 트렌드(외부 실시간 데이터)와 OmniSeek 자체 검색 랭킹을 같은 카드로 그리기 위해 맞춘 형태
 */
export interface DisplayTrend {
  key: string;
  title: string;
  source: "google" | "omniseek";
  /** 카드에 표시할 검색량 문구 (예: "2,000+ 검색", "487회 검색") */
  countLabel: string;
  /** 막대 길이 계산용 크기 */
  magnitude: number;
  summary: string | null;
  news: LiveTrendNews[];
  picture: string | null;
  sparkline: number[];
  rankDelta?: RankDelta;
  category: TrendCategory | null;
  startedAt: number | null;
  relatedQueries: string[];
  isHot: boolean;
  isDemo: boolean;
}

/** "2000+" → "2,000+" (숫자 부분만 천 단위 구분) */
export function formatTrafficLabel(label: string): string {
  return label.replace(/\d{4,}/g, (digits) => Number(digits).toLocaleString("ko-KR"));
}

export function fromLiveTrend(trend: LiveTrend): DisplayTrend {
  return {
    key: `google:${trend.title.toLowerCase()}`,
    title: trend.title,
    source: "google",
    countLabel: trend.trafficLabel ? `${formatTrafficLabel(trend.trafficLabel)} 검색` : "검색량 집계 중",
    magnitude: trend.traffic,
    summary: trend.news[0]?.title ?? null,
    news: trend.news,
    picture: trend.picture ?? trend.news.find((n) => n.picture)?.picture ?? null,
    sparkline: [],
    rankDelta: trend.rankDelta,
    category: null,
    startedAt: trend.startedAt,
    relatedQueries: [],
    isHot: false,
    isDemo: false,
  };
}

export function fromClusteredKeyword(item: ClusteredKeyword): DisplayTrend {
  return {
    key: `omniseek:${item.normalizedKey || item.canonicalKeyword}`,
    title: item.canonicalKeyword,
    source: "omniseek",
    countLabel: `${item.rawCount.toLocaleString("ko-KR")}회 검색`,
    magnitude: item.rawCount,
    summary: item.aiSummary || null,
    news: [],
    picture: null,
    sparkline: item.sparkline,
    rankDelta: item.rankDelta,
    category: item.category,
    startedAt: null,
    relatedQueries: item.relatedQueries,
    isHot: item.status === "hot",
    isDemo: item.isDemo,
  };
}

/**
 * 검색량 막대 길이(%)를 로그 척도로 계산한다.
 * Google 검색량은 "100+"부터 "100만+"까지 차이가 커서 그대로 비례시키면 대부분이 보이지 않는다.
 */
export function magnitudePercent(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 6;
  const ratio = Math.log10(value + 1) / Math.log10(max + 1);
  return Math.max(6, Math.min(100, Math.round(ratio * 100)));
}

/** "방금", "12분 전", "3시간 전", "2일 전" */
export function formatRelativeTime(timestamp: number, now: number): string {
  const diff = Math.max(0, now - timestamp);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}
