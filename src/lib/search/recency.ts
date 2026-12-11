/**
 * 질문 속 시간 표현을 보고 검색 기간 필터·뉴스 토픽을 자동으로 정함
 *
 * 배경: 모델에게 recency/topic 옵션을 주어도 거의 쓰지 않아,
 *       "이번 주 IT 뉴스" 질문에 1년 전 기사가 섞여 인용되는 일이 있었다.
 * 원칙: 확실한 시간 표현만 필터로 쓴다. "최근·요즘"처럼 막연한 표현은
 *       뉴스 질문일 때만 한 달 필터를 건다(일반 지식 질문의 좋은 옛 자료를 잃지 않도록).
 */
import type { Recency, SearchTopic } from "./tavily";

interface Rule {
  recency: Recency;
  pattern: RegExp;
}

// 좁은 기간부터 검사 (먼저 맞는 규칙 사용)
const RULES: Rule[] = [
  // "오늘날"(=요즘 시대)은 제외
  { recency: "day", pattern: /오늘(?!날)|방금|실시간|속보|\btoday\b|\bbreaking\b|\bright now\b/i },
  { recency: "week", pattern: /이번\s?주|금주|어제|그저께|그제|최근\s?며칠|\bthis week\b|\byesterday\b/i },
  { recency: "month", pattern: /이번\s?달|지난\s?주|\bthis month\b|\blast week\b/i },
  { recency: "year", pattern: /올해|금년|\bthis year\b/i },
];

const VAGUE_RECENT = /최근|요즘|근래|\brecent(ly)?\b|\blately\b/i;
// "기사"는 "택시 기사"처럼 다른 뜻이 많아 제외
const NEWS = /뉴스|소식|속보|헤드라인|\bnews\b|\bheadlines?\b/i;

export interface InferredSearchScope {
  recency?: Recency;
  topic?: SearchTopic;
}

export function inferSearchScope(text: string): InferredSearchScope {
  const isNews = NEWS.test(text);
  let recency = RULES.find((r) => r.pattern.test(text))?.recency;
  if (!recency && isNews && VAGUE_RECENT.test(text)) recency = "month";
  return {
    ...(recency ? { recency } : {}),
    ...(isNews ? { topic: "news" as const } : {}),
  };
}

const ORDER: Recency[] = ["day", "week", "month", "year"];

/** 모델이 고른 값과 질문에서 추론한 값을 합침: 기간은 더 좁은 쪽, 토픽은 어느 쪽이든 news면 news */
export function mergeSearchScope(
  fromModel: InferredSearchScope,
  inferred: InferredSearchScope,
): InferredSearchScope {
  const candidates = [fromModel.recency, inferred.recency].filter((r): r is Recency => Boolean(r));
  const recency = candidates.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))[0];
  const topic = fromModel.topic === "news" || inferred.topic === "news" ? "news" : fromModel.topic;
  return {
    ...(recency ? { recency } : {}),
    ...(topic ? { topic } : {}),
  };
}
