/**
 * AI 답변 생성 중 웹 검색 사용 정책
 *
 * 문제: 모델이 허용된 단계를 모두 검색 호출에 써 버리면 답변 텍스트 없이 끝난다.
 * 해결: 검색 횟수 상한에 도달하면 다음 단계부터 도구 사용을 막아(toolChoice: "none")
 *       반드시 수집한 결과로 답변을 쓰게 한다.
 */

/** 모드별 최대 검색 호출 횟수 */
export const MAX_SEARCH_CALLS = { normal: 2, pro: 4 } as const;

export function maxSearchCalls(isProMode: boolean): number {
  return isProMode ? MAX_SEARCH_CALLS.pro : MAX_SEARCH_CALLS.normal;
}

/**
 * 전체 단계 상한: 검색 단계(호출마다 1단계로 가정) + 최종 답변 1단계 + 여유 1단계
 * (모델이 한 단계에서 검색을 여러 번 병렬 호출하면 그만큼 단계가 남음)
 */
export function maxSteps(isProMode: boolean): number {
  return maxSearchCalls(isProMode) + 2;
}

/**
 * 이번 단계에서 검색을 막고 답변을 강제해야 하는지 판단
 * @param searchCallsSoFar 지금까지 실행된 검색 호출 수
 * @param stepNumber 이번 단계 번호 (0부터)
 */
export function shouldForceAnswer(searchCallsSoFar: number, stepNumber: number, isProMode: boolean): boolean {
  if (searchCallsSoFar >= maxSearchCalls(isProMode)) return true;
  // 마지막 단계에서는 검색 횟수와 관계없이 답변을 써야 함
  return stepNumber >= maxSteps(isProMode) - 1;
}

const WEEKDAYS_KO = ["일", "월", "화", "수", "목", "금", "토"];

/** 한국 시간(KST) 기준 오늘 날짜 정보 */
export function koreanDateParts(now: Date): { year: number; month: number; day: number; weekday: string } {
  // KST는 서머타임이 없는 UTC+9 고정
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return {
    year: kst.getUTCFullYear(),
    month: kst.getUTCMonth() + 1,
    day: kst.getUTCDate(),
    weekday: WEEKDAYS_KO[kst.getUTCDay()],
  };
}

/**
 * 시스템 프롬프트에 넣을 현재 날짜 안내문
 * 모델은 학습 시점 이후의 날짜를 모르므로, "최신·올해·오늘" 같은 질문을 올바르게 해석하도록 알려준다.
 */
export function buildDateContext(now: Date = new Date()): string {
  const { year, month, day, weekday } = koreanDateParts(now);
  return `[현재 날짜] 오늘은 ${year}년 ${month}월 ${day}일 ${weekday}요일입니다 (한국 시간 기준).
- "최신", "요즘", "올해", "이번 달", "오늘" 같은 표현은 반드시 이 날짜를 기준으로 해석하십시오.
- 검색어에 연도가 필요하면 ${year}년을 사용하고, 지난 연도를 임의로 넣지 마십시오.
- 검색 결과가 오래된 정보라면 그 정보의 시점을 밝히고, 더 최신 정보가 있을 수 있다고 안내하십시오.`;
}

/** 검색 사용 규칙 안내문 (모델이 검색을 남발하지 않도록) */
export function buildSearchRules(isProMode: boolean): string {
  const max = maxSearchCalls(isProMode);
  return `[검색 사용 규칙]
- 'searchWeb' 도구는 최대 ${max}회까지만 사용할 수 있습니다. 한 번의 검색으로 충분하면 바로 답변하십시오.
- 일반 개념 설명처럼 실시간 정보가 필요 없는 질문은 검색 없이 답변해도 됩니다.
- 검색 결과가 부족해도 같은 검색을 반복하지 말고, 확보한 정보로 답변하되 부족한 부분은 솔직히 밝히십시오.
- 사용자가 한국어로 질문하면 첫 검색은 한국어 검색어로 하십시오. 해외 자료가 꼭 필요한 주제(해외 기술 문서, 해외 기업 소식 등)일 때만 영어로 추가 검색하십시오.
- 검색어에는 주제를 구체적으로 쓰고, "this week", "news"처럼 막연한 단어만으로 검색하지 마십시오. 기간은 검색 옵션(recency)으로 지정됩니다.`;
}
