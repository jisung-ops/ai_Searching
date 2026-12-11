/**
 * Tavily 웹 검색 요청 구성 및 응답 정리
 *
 * 품질 개선 포인트
 * - 결과 수를 늘리고(일반 5개, 프로 8개) 출처당 여러 문단(chunks_per_source)을 받아 답변 근거를 충분히 확보
 * - 포커스 모드는 검색어에 "site:" 문법을 붙이는 대신 Tavily의 include_domains 옵션 사용
 * - 최신성 필터(time_range)와 뉴스 토픽을 모델이 고를 수 있게 함
 * - 결과마다 인용 번호(citation)를 붙여 모델이 [번호]로 정확히 인용하게 함
 */

export const TAVILY_ENDPOINT = "https://api.tavily.com/search";

/** 결과 1개에서 모델에 넘길 본문 최대 글자 수 (토큰·비용 제한) */
export const MAX_CONTENT_CHARS = 1500;

export const RECENCY_VALUES = ["day", "week", "month", "year"] as const;
export type Recency = (typeof RECENCY_VALUES)[number];

export const TOPIC_VALUES = ["general", "news"] as const;
export type SearchTopic = (typeof TOPIC_VALUES)[number];

/** 포커스 모드별 우선 검색 도메인 */
export const FOCUS_DOMAINS: Record<string, string[]> = {
  academic: ["wikipedia.org", "arxiv.org", "researchgate.net", "scholar.google.com", "semanticscholar.org", "nature.com", "sciencedirect.com", "pubmed.ncbi.nlm.nih.gov", "dbpia.co.kr", "riss.kr"],
  code: ["stackoverflow.com", "github.com", "dev.to", "medium.com", "npmjs.com", "developer.mozilla.org", "velog.io", "tistory.com"],
  social: ["reddit.com", "youtube.com", "x.com", "twitter.com", "threads.net", "clien.net", "theqoo.net", "fmkorea.com"],
};

export interface SearchOptions {
  focusMode: string;
  isProMode: boolean;
  recency?: Recency;
  topic?: SearchTopic;
}

/** Tavily 요청 본문 생성 */
export function buildTavilyRequest(query: string, opts: SearchOptions): Record<string, unknown> {
  const topic: SearchTopic = opts.topic === "news" ? "news" : "general";
  const body: Record<string, unknown> = {
    query,
    topic,
    // advanced는 2크레딧이라 프로 모드에서만 사용
    search_depth: opts.isProMode ? "advanced" : "basic",
    chunks_per_source: 3,
    max_results: opts.isProMode ? 8 : 5,
    include_published_date: true,
    include_images: true,
    include_image_descriptions: true,
  };
  if (opts.recency && (RECENCY_VALUES as readonly string[]).includes(opts.recency)) {
    body.time_range = opts.recency;
  }
  const domains = FOCUS_DOMAINS[opts.focusMode];
  if (domains) {
    body.include_domains = domains;
    // 해당 도메인을 우선하되, 결과가 부족하면 다른 사이트도 허용
    body.include_domains_mode = "prefer";
  }
  // 한국어 질문은 한국 결과를 우선 (country는 general 토픽에서만 유효)
  if (topic === "general" && /[가-힣]/.test(query)) {
    body.country = "south korea";
  }
  return body;
}

/**
 * 한 번의 답변(요청) 안에서 URL별 인용 번호를 관리
 * 화면(chat-interface)은 검색 결과를 순서대로 합치고 URL 중복을 제거해 [n]을 n번째 출처로 연결하므로,
 * 서버도 같은 규칙으로 번호를 매긴다. 같은 URL이 다시 나오면 처음 번호를 재사용한다.
 */
export class CitationRegistry {
  private readonly numbers = new Map<string, number>();

  numberFor(url: string): number {
    let n = this.numbers.get(url);
    if (n === undefined) {
      n = this.numbers.size + 1;
      this.numbers.set(url, n);
    }
    return n;
  }

  get size(): number {
    return this.numbers.size;
  }
}

export interface SearchResultItem {
  citation: number;
  title: string;
  url: string;
  content: string;
  site: string;
  publishedDate?: string;
  isGlobal: boolean;
}

export interface VideoItem {
  url: string;
  videoUrl: string;
  embedUrl: string;
  title: string;
  description: string;
  duration: string;
  site: string;
}

export interface ImageItem {
  url: string;
  description: string;
}

export interface NormalizedSearch {
  results: SearchResultItem[];
  images: ImageItem[];
  videos: VideoItem[];
}

interface RawResult {
  title?: unknown;
  url?: unknown;
  content?: unknown;
  published_date?: unknown;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function truncate(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, max) + " …";
}

/** YouTube·Vimeo 결과를 영상 카드 정보로 변환 */
export function toVideo(url: string, title: string, description: string): VideoItem | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\.|^m\./, "");
  let videoId = "";
  if (host === "youtube.com" && parsed.pathname === "/watch") {
    videoId = parsed.searchParams.get("v") || "";
  } else if (host === "youtu.be") {
    videoId = parsed.pathname.slice(1);
  }
  if (videoId && /^[\w-]{6,20}$/.test(videoId)) {
    return {
      url: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
      videoUrl: url,
      embedUrl: `https://www.youtube.com/embed/${videoId}`,
      title, description, duration: "동영상", site: "youtube.com",
    };
  }
  if (host === "vimeo.com") {
    const id = parsed.pathname.split("/").filter(Boolean).pop() || "";
    if (/^\d+$/.test(id)) {
      return {
        url: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=60",
        videoUrl: url,
        embedUrl: `https://player.vimeo.com/video/${id}`,
        title, description, duration: "동영상", site: "vimeo.com",
      };
    }
  }
  return null;
}

/** Tavily 응답을 모델·화면용 형태로 정리하고 인용 번호를 붙임 */
export function normalizeTavilyResponse(data: unknown, registry: CitationRegistry): NormalizedSearch {
  const d = (typeof data === "object" && data !== null ? data : {}) as { results?: unknown; images?: unknown };
  const rawResults = Array.isArray(d.results) ? (d.results as RawResult[]) : [];

  const results: SearchResultItem[] = [];
  const videos: VideoItem[] = [];
  const seen = new Set<string>();

  for (const r of rawResults) {
    const url = str(r?.url);
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    let site: string;
    try {
      site = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    seen.add(url);
    const title = str(r.title);
    const content = truncate(str(r.content).trim(), MAX_CONTENT_CHARS);
    const publishedDate = str(r.published_date) || undefined;
    results.push({
      citation: registry.numberFor(url),
      title,
      url,
      content,
      site,
      ...(publishedDate ? { publishedDate } : {}),
      // 한글이 없는 결과는 해외 출처로 표시
      isGlobal: !/[가-힣]/.test(title + content),
    });
    const video = toVideo(url, title, content);
    if (video) videos.push(video);
  }

  const rawImages = Array.isArray(d.images) ? d.images : [];
  const images: ImageItem[] = rawImages
    .map((img: unknown) => {
      if (typeof img === "string") return { url: img, description: "" };
      const o = (img ?? {}) as { url?: unknown; description?: unknown };
      return { url: str(o.url), description: str(o.description) };
    })
    .filter((img) => /^https?:\/\//i.test(img.url));

  return { results, images, videos };
}

/** 검색 실패 시 모델에 넘길 결과 (가짜 결과를 지어내지 않음) */
export function searchFailure(reason: string): NormalizedSearch & { error: string } {
  return {
    results: [],
    images: [],
    videos: [],
    error: `웹 검색에 실패했습니다 (${reason}). 검색 결과 없이 아는 범위에서 답하고, 최신 정보는 확인하지 못했다고 사용자에게 밝히십시오.`,
  };
}
