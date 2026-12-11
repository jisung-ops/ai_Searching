/**
 * AI 호출 오류를 사용자에게 보여줄 한국어 안내로 변환
 * 내부 오류 메시지(요청 ID, 키 일부 등)가 화면에 노출되지 않도록 원문은 서버 로그에만 남긴다.
 */
export function describeAiError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (/429|quota|rate.?limit|resource.?exhausted/i.test(msg)) {
    return "AI 사용량 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.";
  }
  if (/timeout|timed out|aborted/i.test(msg)) {
    return "AI 응답이 너무 오래 걸려 중단되었습니다. 다시 시도해 주세요.";
  }
  return "AI 답변을 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.";
}
