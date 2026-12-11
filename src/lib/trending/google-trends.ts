import type { LiveTrend, LiveTrendNews, RankDelta } from "./types";

/**
 * Google 트렌드 한국 급상승 검색어 수집
 *
 * - 공개 RSS 피드를 사용하므로 API 키와 비용이 들지 않는다.
 * - 서버 메모리에 1시간 동안 캐시해 방문자가 많아도 Google에는 시간당 한 번만 요청한다.
 * - 수집에 실패하면 마지막으로 성공한 결과를 계속 보여 주고 5분 뒤 다시 시도한다.
 */

export const GOOGLE_TRENDS_RSS_URL = "https://trends.google.com/trending/rss?geo=KR";
export const LIVE_TRENDS_TTL_MS = 60 * 60 * 1000;
export const LIVE_TRENDS_RETRY_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;
const MAX_RSS_CHARS = 1_000_000;
const MAX_ITEMS = 20;
const MAX_NEWS_PER_ITEM = 3;
const MAX_TITLE_CHARS = 100;
const MAX_NEWS_TITLE_CHARS = 200;
const MAX_URL_CHARS = 2000;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** XML 엔티티(&amp; &apos; &#39; &#x27; 등)를 실제 문자로 바꾼다 */
export function decodeXmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** 표시용 텍스트 정리: CDATA 제거, 엔티티 해석, 제어문자 제거, 공백 정리, 길이 제한 */
function cleanText(raw: string | null, maxChars: number): string {
  if (!raw) return "";
  const unwrapped = raw.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1");
  return decodeXmlEntities(unwrapped)
    .replace(/<[^>]*>/g, "")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxChars);
}

/** http/https 주소만 허용 (javascript: 같은 위험한 주소 차단) */
export function safeHttpUrl(raw: string | null): string | null {
  const text = cleanText(raw, MAX_URL_CHARS + 1);
  if (!text || text.length > MAX_URL_CHARS) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/** "2000+", "200K+", "1M+", "1만+" 같은 검색량 표기를 숫자로 바꾼다 */
export function parseTraffic(label: string): number {
  const match = label.replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(k|m|천|만)?/i);
  if (!match) return 0;
  const base = parseFloat(match[1]);
  const unit = (match[2] ?? "").toLowerCase();
  const multiplier = unit === "k" || unit === "천" ? 1_000 : unit === "m" ? 1_000_000 : unit === "만" ? 10_000 : 1;
  return Math.round(base * multiplier);
}

function firstTag(block: string, name: string): string | null {
  const match = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return match ? match[1] : null;
}

function allTags(block: string, name: string): string[] {
  return [...block.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "g"))].map((m) => m[1]);
}

/** RSS 본문을 트렌드 목록으로 변환한다. 형식이 이상한 항목은 건너뛴다. */
export function parseGoogleTrendsRss(xml: string): LiveTrend[] {
  const items: LiveTrend[] = [];
  const seen = new Set<string>();

  for (const block of allTags(xml, "item")) {
    const title = cleanText(firstTag(block, "title"), MAX_TITLE_CHARS);
    if (!title || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());

    const trafficLabel = cleanText(firstTag(block, "ht:approx_traffic"), 20);
    const published = Date.parse(cleanText(firstTag(block, "pubDate"), 64));

    const news: LiveTrendNews[] = [];
    for (const newsBlock of allTags(block, "ht:news_item")) {
      const url = safeHttpUrl(firstTag(newsBlock, "ht:news_item_url"));
      const newsTitle = cleanText(firstTag(newsBlock, "ht:news_item_title"), MAX_NEWS_TITLE_CHARS);
      if (!url || !newsTitle) continue;
      news.push({
        title: newsTitle,
        url,
        source: cleanText(firstTag(newsBlock, "ht:news_item_source"), 40),
        picture: safeHttpUrl(firstTag(newsBlock, "ht:news_item_picture")),
      });
      if (news.length >= MAX_NEWS_PER_ITEM) break;
    }

    items.push({
      title,
      trafficLabel,
      traffic: parseTraffic(trafficLabel),
      startedAt: Number.isFinite(published) ? published : null,
      picture: safeHttpUrl(firstTag(block, "ht:picture")),
      news,
    });
    if (items.length >= MAX_ITEMS) break;
  }

  return items;
}

/**
 * 검색량 순으로 정렬한다. RSS는 급상승이 시작된 시각 순(최신순)으로 오므로 그대로 쓰면
 * "100+" 항목이 "10,000+" 항목보다 위에 오게 된다. 검색량이 같으면 더 최근에 뜬 항목을 앞에 둔다.
 */
export function rankByTraffic(items: LiveTrend[]): LiveTrend[] {
  return [...items].sort((a, b) => b.traffic - a.traffic || (b.startedAt ?? 0) - (a.startedAt ?? 0));
}

/** 직전 순위와 비교해 순위 변동을 붙인다. 직전 기록이 없으면(첫 수집) 붙이지 않는다. */
export function attachRankDeltas(items: LiveTrend[], previousRanks: ReadonlyMap<string, number>): LiveTrend[] {
  if (previousRanks.size === 0) return items;
  return items.map((item, idx) => {
    const current = idx + 1;
    const previous = previousRanks.get(item.title.toLowerCase());
    let rankDelta: RankDelta;
    if (previous === undefined) rankDelta = { type: "new", amount: 0, previousRank: null };
    else if (previous > current) rankDelta = { type: "up", amount: previous - current, previousRank: previous };
    else if (previous < current) rankDelta = { type: "down", amount: current - previous, previousRank: previous };
    else rankDelta = { type: "same", amount: 0, previousRank: previous };
    return { ...item, rankDelta };
  });
}

export type LiveTrendsLoader = () => Promise<LiveTrend[]>;

/** Google 트렌드 RSS를 내려받아 목록으로 변환한다. 실패하면 예외를 던진다. */
export const fetchGoogleTrends: LiveTrendsLoader = async () => {
  const res = await fetch(GOOGLE_TRENDS_RSS_URL, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { Accept: "application/rss+xml, application/xml;q=0.9", "User-Agent": "Mozilla/5.0 (compatible; OmniSeekTrends/1.0)" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_RSS_CHARS) throw new Error("RSS 응답이 너무 큽니다");
  const items = rankByTraffic(parseGoogleTrendsRss(text));
  if (items.length === 0) throw new Error("RSS에 트렌드 항목이 없습니다");
  return items;
};

export interface LiveTrendsSnapshot {
  items: LiveTrend[];
  fetchedAt: number | null;
}

/**
 * 시간 단위 메모리 캐시
 * - 만료 전에는 저장된 결과를 그대로 돌려준다.
 * - 동시에 여러 요청이 와도 Google에는 한 번만 요청한다.
 * - 실패하면 이전 결과를 유지하고 재시도 시각만 늦춘다.
 */
export class LiveTrendsCache {
  private readonly loader: LiveTrendsLoader;
  private items: LiveTrend[] = [];
  private fetchedAt: number | null = null;
  private nextAttemptAt = 0;
  private inFlight: Promise<void> | null = null;

  constructor(loader: LiveTrendsLoader) {
    this.loader = loader;
  }

  async get(now = Date.now()): Promise<LiveTrendsSnapshot> {
    if (now >= this.nextAttemptAt) {
      if (!this.inFlight) {
        this.inFlight = this.refresh(now).finally(() => {
          this.inFlight = null;
        });
      }
      await this.inFlight;
    }
    return { items: this.items, fetchedAt: this.fetchedAt };
  }

  private async refresh(now: number): Promise<void> {
    try {
      const fresh = await this.loader();
      const previousRanks = new Map(this.items.map((item, idx) => [item.title.toLowerCase(), idx + 1]));
      this.items = attachRankDeltas(fresh, previousRanks);
      this.fetchedAt = now;
      this.nextAttemptAt = now + LIVE_TRENDS_TTL_MS;
    } catch (error) {
      console.warn("[Google 트렌드] 수집 실패:", error instanceof Error ? error.message : error);
      this.nextAttemptAt = now + LIVE_TRENDS_RETRY_MS;
    }
  }
}

const globalForLiveTrends = globalThis as unknown as { __liveTrendsCache?: LiveTrendsCache };

/** 서버 전체에서 하나만 쓰는 캐시 (개발 모드 핫 리로드에도 유지) */
export function getLiveTrendsCache(): LiveTrendsCache {
  globalForLiveTrends.__liveTrendsCache ??= new LiveTrendsCache(fetchGoogleTrends);
  return globalForLiveTrends.__liveTrendsCache;
}
