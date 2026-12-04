import type { TimePeriod, TrendCategory } from "./types";

/** 랭킹에 기록 가능한 검색어 길이 범위 (너무 긴 문장형 질문은 랭킹에 의미가 없음) */
export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 80;

/** 요청 본문 최대 크기 (바이트) */
export const MAX_BODY_BYTES = 2048;

export const VALID_PERIODS: readonly TimePeriod[] = ["1h", "24h", "7d"];
/** 조회 필터용 카테고리 ("all" 포함) */
export const VALID_FILTER_CATEGORIES: readonly TrendCategory[] = ["all", "ai", "code", "business", "academic", "trend"];
/** 기록용 카테고리 ("all"은 필터 전용이므로 제외) */
export const VALID_RECORD_CATEGORIES: readonly TrendCategory[] = ["ai", "code", "business", "academic", "trend"];

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parsePeriod(raw: string | null): ValidationResult<TimePeriod> {
  if (raw === null || raw === "") return { ok: true, value: "24h" };
  return (VALID_PERIODS as readonly string[]).includes(raw)
    ? { ok: true, value: raw as TimePeriod }
    : { ok: false, error: `period는 ${VALID_PERIODS.join(", ")} 중 하나여야 합니다.` };
}

export function parseFilterCategory(raw: string | null): ValidationResult<TrendCategory> {
  if (raw === null || raw === "") return { ok: true, value: "all" };
  return (VALID_FILTER_CATEGORIES as readonly string[]).includes(raw)
    ? { ok: true, value: raw as TrendCategory }
    : { ok: false, error: `category는 ${VALID_FILTER_CATEGORIES.join(", ")} 중 하나여야 합니다.` };
}

/**
 * 검색어 기록 요청 본문 검증
 * - query: 문자열, 제어문자 제거·공백 정리 후 2~80자
 * - category: 생략 시 "trend", 그 외에는 기록용 카테고리 목록에 있어야 함
 */
export function parseRecordBody(body: unknown): ValidationResult<{ query: string; category: TrendCategory }> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "요청 본문은 JSON 객체여야 합니다." };
  }
  const { query, category } = body as Record<string, unknown>;

  if (typeof query !== "string") {
    return { ok: false, error: "query는 문자열이어야 합니다." };
  }
  // 제어문자(줄바꿈·탭 포함)를 공백으로 바꾸고 연속 공백 정리
  const cleaned = query.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim();
  const length = Array.from(cleaned).length; // 이모지 등 서로게이트 쌍을 1자로 계산

  if (length < MIN_QUERY_LENGTH) {
    return { ok: false, error: `query는 ${MIN_QUERY_LENGTH}자 이상이어야 합니다.` };
  }
  if (length > MAX_QUERY_LENGTH) {
    return { ok: false, error: `query는 ${MAX_QUERY_LENGTH}자 이하여야 합니다.` };
  }

  let parsedCategory: TrendCategory = "trend";
  if (category !== undefined) {
    if (typeof category !== "string" || !(VALID_RECORD_CATEGORIES as readonly string[]).includes(category)) {
      return { ok: false, error: `category는 ${VALID_RECORD_CATEGORIES.join(", ")} 중 하나여야 합니다.` };
    }
    parsedCategory = category as TrendCategory;
  }

  return { ok: true, value: { query: cleaned, category: parsedCategory } };
}
