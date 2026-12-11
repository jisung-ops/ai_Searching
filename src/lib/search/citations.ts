/**
 * 화면에 표시할 출처 목록 정렬
 *
 * 답변 본문의 [n]은 sources[n - 1]로 연결된다.
 * 서버가 검색 결과마다 인용 번호(citation)를 붙여 보내므로, 그 번호 순서대로 정렬해
 * 모델이 쓴 [n]과 화면의 n번째 출처가 항상 같은 문서를 가리키게 한다.
 * (검색을 병렬로 여러 번 하면 도착 순서와 번호 순서가 다를 수 있음)
 */
export interface CitableSource {
  url: string;
  citation?: unknown;
}

export function orderSourcesForCitation<T extends CitableSource>(raw: T[]): T[] {
  const seen = new Set<string>();
  const unique = raw.filter((s) => {
    if (!s || typeof s.url !== "string" || !s.url || seen.has(s.url)) return false;
    seen.add(s.url);
    return true;
  });

  const allNumbered = unique.length > 0 && unique.every((s) => Number.isInteger(s.citation) && (s.citation as number) > 0);
  if (!allNumbered) return unique; // 번호가 없는 예전 기록은 도착 순서 유지

  return [...unique].sort((a, b) => (a.citation as number) - (b.citation as number));
}
