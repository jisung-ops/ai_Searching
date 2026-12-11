"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { Newspaper, TrendingUp, Users } from "lucide-react";
import type { ClusteredKeyword, TimePeriod, TrendCategory } from "@/lib/trending/types";
import type { DisplayTrend } from "@/lib/trending/display";
import Sparkline from "./sparkline";
import { CARD, DemoBadge, PeriodTabs, categoryMeta, type PeriodMeta } from "./bento-cards";

function formatGrowth(rate: number): string {
  return rate > 999 ? "+999%↑" : `+${rate}%`;
}

interface OmniSeekRankingCardProps {
  items: ClusteredKeyword[] | null;
  includesDemo: boolean;
  period: TimePeriod;
  onPeriodChange: (period: TimePeriod) => void;
  periodMeta: PeriodMeta;
  onSelect: (keyword: string) => void;
}

/** 이 사이트 이용자의 검색을 시간 감쇠 점수로 집계한 자체 랭킹 */
export function OmniSeekRankingCard({ items, includesDemo, period, onPeriodChange, periodMeta, onSelect }: OmniSeekRankingCardProps) {
  const top = (items ?? []).slice(0, 5);
  return (
    <article className={`${CARD} md:col-span-2 p-4 sm:p-5 flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <Users className="w-4 h-4 text-accent" aria-hidden="true" />
          <h3 className="text-sm font-bold text-foreground">OmniSeek 검색 랭킹</h3>
          {includesDemo && <DemoBadge />}
        </div>
        <PeriodTabs period={period} onChange={onPeriodChange} compact />
      </div>
      {top.length === 0 ? (
        <p className="text-xs text-muted-foreground py-3">{items === null ? "불러오는 중…" : `${periodMeta.span} 동안 집계된 검색이 없습니다.`}</p>
      ) : (
        <ol>
          {top.map((item, i) => (
            <li key={item.normalizedKey} className="border-b border-border/40 last:border-b-0">
              <button
                type="button"
                onClick={() => onSelect(item.canonicalKeyword)}
                className="w-full min-h-10 flex items-center gap-2.5 text-left cursor-pointer group"
              >
                <span className="w-4 font-extrabold tabular-nums text-accent">{i + 1}</span>
                <span className="flex-1 min-w-0 truncate text-[13px] font-semibold text-foreground group-hover:text-rose-500 transition-colors">
                  {item.canonicalKeyword}
                </span>
                <Sparkline data={item.sparkline} label={item.canonicalKeyword} width={64} height={22} />
                <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                  {item.rawCount.toLocaleString("ko-KR")}회
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-auto text-[11px] leading-relaxed text-muted-foreground">
        이 사이트에서 검색된 질문을 비슷한 검색어끼리 묶고, 최근 검색일수록 높은 점수(시간 감쇠)를 주어 집계합니다.
      </p>
    </article>
  );
}

/** Google 트렌드 상위 키워드의 대표 뉴스 모음 */
export function NewsFeedCard({ trends }: { trends: DisplayTrend[] }) {
  const entries = trends
    .filter((t) => t.news.length > 0)
    .slice(0, 5)
    .map((t) => ({ keyword: t.title, news: t.news[0] }));
  if (entries.length === 0) return null;

  return (
    <article className={`${CARD} md:col-span-2 p-4 sm:p-5 flex flex-col gap-3`}>
      <div className="flex items-center gap-2">
        <Newspaper className="w-4 h-4 text-accent" aria-hidden="true" />
        <h3 className="text-sm font-bold text-foreground">급상승 검색어 관련 뉴스</h3>
      </div>
      <ul className="flex flex-col gap-1">
        {entries.map(({ keyword, news }) => (
          <li key={news.url}>
            <a
              href={news.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-xl p-1.5 -mx-1.5 hover:bg-muted/60 transition group"
            >
              {news.picture ? (
                <Image
                  src={news.picture}
                  alt=""
                  width={48}
                  height={48}
                  unoptimized
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover shrink-0 bg-muted"
                />
              ) : (
                <span className="w-12 h-12 rounded-lg shrink-0 bg-muted" aria-hidden="true" />
              )}
              <span className="flex-1 min-w-0">
                <span className="block text-[13px] text-foreground line-clamp-2 group-hover:underline">{news.title}</span>
                <span className="block text-[11px] text-muted-foreground mt-0.5 truncate">
                  {news.source} · #{keyword}
                </span>
              </span>
              <span className="sr-only">(새 창에서 열림)</span>
            </a>
          </li>
        ))}
      </ul>
    </article>
  );
}

/** 급상승 TOP 3: 기간 앞쪽 절반 대비 증가율 순 */
export function RisingCard({ items, onSelect }: { items: ClusteredKeyword[]; onSelect: (keyword: string) => void }) {
  const rising = items
    .filter((it): it is ClusteredKeyword & { growthRate: number } => it.growthRate !== null && it.growthRate > 0)
    .sort((a, b) => b.growthRate - a.growthRate)
    .slice(0, 3);
  const maxGrowth = rising.length > 0 ? Math.min(rising[0].growthRate, 999) : 1;

  return (
    <article className={`${CARD} md:col-span-2 p-4 sm:p-5 flex flex-col gap-3`}>
      <div className="flex items-center gap-2 flex-wrap">
        <TrendingUp className="w-4 h-4 text-rose-500" aria-hidden="true" />
        <h3 className="text-sm font-bold text-foreground">급상승 TOP 3</h3>
        <span className="text-xs text-muted-foreground">기간 앞쪽 절반 대비 검색 증가율</span>
      </div>
      {rising.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2">이 기간에 검색이 늘고 있는 주제가 아직 없습니다.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {rising.map((item) => (
            <li key={item.normalizedKey}>
              <button type="button" onClick={() => onSelect(item.canonicalKeyword)} className="w-full flex items-center gap-2.5 text-left cursor-pointer group">
                <span className="w-36 sm:w-44 shrink-0 truncate text-[13px] font-semibold text-foreground group-hover:text-rose-500 transition-colors">
                  {item.canonicalKeyword}
                </span>
                <span className="flex-1 h-2.5 rounded-full bg-muted overflow-hidden" aria-hidden="true">
                  <motion.span
                    className="block h-full rounded-full bg-rose-500"
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(8, (Math.min(item.growthRate, 999) / maxGrowth) * 100)}%` }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                  />
                </span>
                <span className="w-14 shrink-0 text-right text-[13px] font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                  {formatGrowth(item.growthRate)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** 카테고리별 검색 비중 */
export function CategoryShareCard({ items, includesDemo, periodMeta }: { items: ClusteredKeyword[]; includesDemo: boolean; periodMeta: PeriodMeta }) {
  const total = items.reduce((sum, it) => sum + it.rawCount, 0);
  const totals = new Map<TrendCategory, number>();
  for (const it of items) totals.set(it.category, (totals.get(it.category) ?? 0) + it.rawCount);
  const shares = [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => ({ category, meta: categoryMeta(category), pct: total > 0 ? (count / total) * 100 : 0 }));

  return (
    <article className={`${CARD} md:col-span-2 p-4 sm:p-5 flex flex-col gap-3.5`}>
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <h3 className="text-sm font-bold text-foreground">카테고리별 검색 비중</h3>
        <span className="text-xs text-muted-foreground">
          {periodMeta.span} · 총 {total.toLocaleString("ko-KR")}회 · 토픽 {items.length}개
        </span>
      </div>
      <div className="flex h-3.5 rounded-full overflow-hidden gap-0.5" aria-hidden="true">
        {shares.map((share) => (
          <motion.div
            key={share.category}
            className={share.meta.bar}
            initial={false}
            animate={{ width: `${share.pct}%` }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
        {shares.map((share) => (
          <li key={share.category} className="flex items-center gap-2 text-[13px] text-foreground">
            <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${share.meta.bar}`} aria-hidden="true" />
            <span className="flex-1">{share.meta.label}</span>
            <span className="font-bold tabular-nums">{Math.round(share.pct)}%</span>
          </li>
        ))}
      </ul>
      {includesDemo && (
        <p className="mt-auto pt-3 border-t border-border/50 text-xs leading-relaxed text-muted-foreground">
          순위 일부는 시연용 시드 데이터입니다. 실제 검색이 쌓이면 같은 알고리즘(시간 감쇠 점수 + 유사 검색어 묶기)으로 자동 반영됩니다.
        </p>
      )}
    </article>
  );
}
