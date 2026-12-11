import type { TimePeriod } from "./types";

/** 스파크라인 한 줄을 구성하는 구간 수 (1h → 5분, 24h → 2시간, 7d → 14시간 단위) */
export const SPARKLINE_BUCKETS = 12;

const PERIOD_MS: Record<TimePeriod, number> = {
  "1h": 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
};

/**
 * 조회 기간을 같은 길이의 구간으로 나눠 구간별 검색 수를 센다.
 * 결과는 오래된 구간 → 최근 구간 순서이며, 기간 밖의 이벤트는 무시한다.
 */
export function bucketCounts(
  timestamps: readonly number[],
  period: TimePeriod,
  now: number,
  buckets = SPARKLINE_BUCKETS,
): number[] {
  const span = PERIOD_MS[period];
  const start = now - span;
  const size = span / buckets;
  const counts = new Array<number>(buckets).fill(0);

  for (const ts of timestamps) {
    if (ts < start || ts > now) continue;
    const idx = Math.min(buckets - 1, Math.floor((ts - start) / size));
    counts[idx]++;
  }
  return counts;
}

/** 증가율을 계산하기 위한 앞쪽 절반의 최소 검색 수. 이보다 적으면 비율이 과장되므로 계산하지 않는다 */
export const MIN_GROWTH_BASE = 5;

/**
 * 기간의 뒤쪽 절반 검색 수가 앞쪽 절반보다 몇 % 늘었는지 계산한다.
 * 앞쪽 절반이 MIN_GROWTH_BASE보다 적으면 비교 기준이 부족하므로 null(신규 등장)을 돌려준다.
 */
export function growthRate(series: readonly number[]): number | null {
  if (series.length < 2) return null;
  const half = Math.floor(series.length / 2);
  const prev = sum(series.slice(0, half));
  const curr = sum(series.slice(series.length - half));
  if (prev < MIN_GROWTH_BASE) return null;
  return Math.round((curr / prev - 1) * 100);
}

export type SparklineTrend = "up" | "down" | "flat";

/** 앞쪽 1/3 평균과 뒤쪽 1/3 평균을 비교해 그래프 색(상승·하락·보합)을 정한다 */
export function sparklineTrend(series: readonly number[]): SparklineTrend {
  if (series.length < 3) return "flat";
  const third = Math.max(1, Math.floor(series.length / 3));
  const first = sum(series.slice(0, third)) / third;
  const last = sum(series.slice(series.length - third)) / third;
  const base = Math.max(first, 1);
  const change = (last - first) / base;
  if (change > 0.15) return "up";
  if (change < -0.15) return "down";
  return "flat";
}

/**
 * SVG 좌표 계산: polyline용 points 문자열과 영역 채우기용 path, 마지막 점 좌표.
 * 값이 모두 같으면 가운데 수평선으로 그린다.
 */
export function sparklineGeometry(
  series: readonly number[],
  width: number,
  height: number,
  padding = 3,
): { points: string; area: string; last: { x: number; y: number } } | null {
  if (series.length < 2) return null;
  const max = Math.max(...series);
  const min = Math.min(...series);
  const range = max - min;
  const step = width / (series.length - 1);
  const usable = height - padding * 2;

  const coords = series.map((v, i) => {
    const x = round(i * step);
    const y = range === 0 ? round(height / 2) : round(height - padding - ((v - min) / range) * usable);
    return { x, y };
  });

  const points = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const area = `M0,${height} L${coords.map((c) => `${c.x},${c.y}`).join(" L")} L${width},${height} Z`;
  return { points, area, last: coords[coords.length - 1] };
}

function sum(values: readonly number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
