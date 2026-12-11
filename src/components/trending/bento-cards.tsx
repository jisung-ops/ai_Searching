"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { ArrowUpRight, ExternalLink, Flame, Search } from "lucide-react";
import type { TimePeriod, TrendCategory } from "@/lib/trending/types";
import { formatRelativeTime, magnitudePercent, type DisplayTrend } from "@/lib/trending/display";
import Sparkline from "./sparkline";
import RankDeltaBadge from "./rank-delta-badge";

export const CARD = "rounded-3xl bg-card/80 border border-border/60 shadow-xs backdrop-blur-sm";

export const PERIODS: { id: TimePeriod; tab: string; span: string; start: string }[] = [
  { id: "1h", tab: "1시간", span: "최근 1시간", start: "1시간 전" },
  { id: "24h", tab: "24시간", span: "최근 24시간", start: "24시간 전" },
  { id: "7d", tab: "7일", span: "최근 7일", start: "7일 전" },
];

export type PeriodMeta = (typeof PERIODS)[number];

export const CATEGORY_META: Record<Exclude<TrendCategory, "all">, { label: string; bar: string; text: string }> = {
  ai: { label: "AI/LLM", bar: "bg-blue-600", text: "text-blue-600 dark:text-blue-400" },
  code: { label: "개발/코드", bar: "bg-accent", text: "text-accent" },
  academic: { label: "학술/연구", bar: "bg-violet-600", text: "text-violet-600 dark:text-violet-400" },
  business: { label: "비즈니스", bar: "bg-emerald-700", text: "text-emerald-700 dark:text-emerald-400" },
  trend: { label: "트렌드", bar: "bg-amber-500", text: "text-amber-700 dark:text-amber-400" },
};

export function categoryMeta(category: TrendCategory) {
  return category === "all" ? CATEGORY_META.trend : CATEGORY_META[category];
}

/** 데이터 출처 표시: Google 트렌드면 출처, 자체 랭킹이면 카테고리 */
function SourceTag({ item, className = "" }: { item: DisplayTrend; className?: string }) {
  if (item.source === "google") {
    return <span className={`text-[11px] font-semibold text-muted-foreground ${className}`}>Google 트렌드</span>;
  }
  if (!item.category) return null;
  const meta = categoryMeta(item.category);
  return <span className={`text-[11px] font-semibold ${meta.text} ${className}`}>{meta.label}</span>;
}

/** 검색량 막대 (로그 척도). 수치는 옆의 글자로 읽히므로 스크린 리더에서는 숨긴다 */
export function MagnitudeBar({ value, max, className = "" }: { value: number; max: number; className?: string }) {
  return (
    <span className={`h-2 rounded-full bg-muted overflow-hidden ${className}`} aria-hidden="true">
      <motion.span
        className="block h-full rounded-full bg-rose-500/80"
        initial={{ width: 0 }}
        animate={{ width: `${magnitudePercent(value, max)}%` }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      />
    </span>
  );
}

/** 추이 데이터가 있으면 스파크라인, 없으면(Google 트렌드) 검색량 막대 */
function TrendGraphic({ item, max, width, height }: { item: DisplayTrend; max: number; width: number; height: number }) {
  if (item.sparkline.length > 1) {
    return <Sparkline data={item.sparkline} label={item.title} width={width} height={height} />;
  }
  return <MagnitudeBar value={item.magnitude} max={max} className="shrink-0" />;
}

interface HeroCardProps {
  item: DisplayTrend;
  now: number;
  periodMeta: PeriodMeta;
  onSelect: (keyword: string) => void;
}

/** 1위 카드: 대표 이미지·관련 뉴스(Google) 또는 추이 그래프·연관 검색어(자체 랭킹) */
export function HeroCard({ item, now, periodMeta, onSelect }: HeroCardProps) {
  const subline =
    item.source === "google"
      ? `${item.countLabel}${item.startedAt ? ` · ${formatRelativeTime(item.startedAt, now)}부터 급상승` : ""}`
      : `${item.countLabel} · ${periodMeta.span}`;

  return (
    <motion.article
      layoutId={`trend-${item.key}`}
      layout="position"
      className={`${CARD} md:col-span-2 md:row-span-2 p-5 sm:p-6 flex flex-col gap-4`}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <span className="w-8 h-8 rounded-xl bg-foreground text-background font-extrabold flex items-center justify-center">1</span>
        <RankDeltaBadge rankDelta={item.rankDelta} />
        {item.isHot && (
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded-md border border-rose-500/20">
            <Flame className="w-3 h-3" aria-hidden="true" /> HOT
          </span>
        )}
        <SourceTag item={item} />
      </div>

      <div className="flex gap-4 items-start">
        <div className="flex-1 min-w-0">
          <h3 className="text-2xl sm:text-[28px] font-extrabold tracking-tight leading-tight text-foreground break-keep">
            {item.title}
          </h3>
          <p className="mt-1.5 text-xs text-muted-foreground">{subline}</p>
        </div>
        {item.picture && (
          <Image
            src={item.picture}
            alt=""
            width={96}
            height={96}
            unoptimized
            referrerPolicy="no-referrer"
            className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover shrink-0 bg-muted"
          />
        )}
      </div>

      {item.source === "omniseek" && item.summary && (
        <p className="text-sm leading-relaxed text-muted-foreground">{item.summary}</p>
      )}

      {item.sparkline.length > 1 && (
        <div className="flex-1 min-h-[110px] flex flex-col gap-1.5">
          <Sparkline variant="area" data={item.sparkline} label={item.title} width={300} height={90} className="w-full flex-1 min-h-[100px]" />
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>{periodMeta.start}</span>
            <span>지금</span>
          </div>
        </div>
      )}

      {item.news.length > 0 && (
        <ul className="flex flex-col rounded-2xl border border-border/50 bg-muted/30 divide-y divide-border/50 overflow-hidden">
          {item.news.map((news) => (
            <li key={news.url}>
              <a
                href={news.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2 px-3.5 py-2.5 hover:bg-muted/70 transition group"
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-[11px] font-semibold text-muted-foreground">{news.source}</span>
                  <span className="block text-sm text-foreground line-clamp-2 group-hover:underline">{news.title}</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 mt-1 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="sr-only">(새 창에서 열림)</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      {item.relatedQueries.length > 0 && (
        <div className="flex gap-1.5 flex-wrap">
          {item.relatedQueries.slice(0, 4).map((rel) => (
            <button
              key={rel}
              type="button"
              onClick={() => onSelect(rel)}
              className="min-h-8 px-3 rounded-full border border-border/70 bg-muted/50 hover:bg-rose-500/10 hover:border-rose-500/30 hover:text-rose-600 dark:hover:text-rose-400 text-xs text-foreground transition cursor-pointer"
            >
              {rel}
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => onSelect(item.title)}
        className="mt-auto self-start min-h-10 px-4 rounded-xl bg-foreground text-background text-sm font-semibold flex items-center gap-1.5 hover:opacity-90 transition cursor-pointer"
      >
        <Search className="w-4 h-4" aria-hidden="true" />
        AI로 자세히 검색
      </button>
    </motion.article>
  );
}

interface RunnerCardProps {
  item: DisplayTrend;
  rank: number;
  maxMagnitude: number;
  onSelect: (keyword: string) => void;
}

/** 2·3위 카드 */
export function RunnerCard({ item, rank, maxMagnitude, onSelect }: RunnerCardProps) {
  return (
    <motion.button
      layoutId={`trend-${item.key}`}
      layout="position"
      type="button"
      onClick={() => onSelect(item.title)}
      className={`${CARD} p-4 flex flex-col gap-2.5 text-left cursor-pointer group hover:border-rose-500/40 hover:shadow-md transition-[border-color,box-shadow]`}
    >
      <span className="w-full flex items-center gap-1.5">
        <span
          className={`w-7 h-7 rounded-lg font-extrabold text-sm flex items-center justify-center ${
            rank === 2 ? "bg-slate-300 text-slate-900" : "bg-amber-700 text-amber-50"
          }`}
        >
          {rank}
        </span>
        <RankDeltaBadge rankDelta={item.rankDelta} />
        <SourceTag item={item} className="ml-auto" />
      </span>
      <span className="font-bold text-base leading-snug line-clamp-2 text-foreground group-hover:text-rose-500 transition-colors">
        {item.title}
        <ArrowUpRight className="inline w-4 h-4 ml-0.5 opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
      </span>
      {item.news[0] && (
        <span className="text-[11px] text-muted-foreground line-clamp-1">
          {item.news[0].source}
          {item.news.length > 1 ? ` 외 ${item.news.length - 1}건 보도` : " 보도"}
        </span>
      )}
      <span className="w-full mt-auto flex items-center justify-between gap-3">
        <span className="text-sm font-bold tabular-nums text-foreground">{item.countLabel}</span>
        <TrendGraphic item={item} max={maxMagnitude} width={96} height={32} />
      </span>
    </motion.button>
  );
}

interface RestListCardProps {
  items: DisplayTrend[];
  startRank: number;
  maxMagnitude: number;
  onSelect: (keyword: string) => void;
}

/** 4~10위 목록 */
export function RestListCard({ items, startRank, maxMagnitude, onSelect }: RestListCardProps) {
  if (items.length === 0) return null;
  return (
    <article className={`${CARD} md:col-span-2 px-4 sm:px-5 py-2`}>
      <h3 className="sr-only">{`${startRank}위부터 ${startRank + items.length - 1}위`}</h3>
      <ol>
        {items.map((item, i) => (
          <motion.li key={item.key} layoutId={`trend-${item.key}`} layout="position" className="border-b border-border/40 last:border-b-0">
            <button
              type="button"
              onClick={() => onSelect(item.title)}
              className="w-full min-h-11 flex items-center gap-2.5 text-left cursor-pointer group"
            >
              <span className="w-5 font-extrabold tabular-nums text-accent">{startRank + i}</span>
              <span className="w-10 shrink-0 flex">
                <RankDeltaBadge rankDelta={item.rankDelta} />
              </span>
              <span className="flex-1 min-w-0 truncate text-sm font-semibold text-foreground group-hover:text-rose-500 transition-colors">
                {item.title}
              </span>
              {item.sparkline.length > 1 ? (
                <Sparkline data={item.sparkline} label={item.title} width={72} height={24} />
              ) : (
                <MagnitudeBar value={item.magnitude} max={maxMagnitude} className="w-16 shrink-0" />
              )}
              <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{item.countLabel}</span>
            </button>
          </motion.li>
        ))}
      </ol>
    </article>
  );
}

interface PeriodTabsProps {
  period: TimePeriod;
  onChange: (period: TimePeriod) => void;
  compact?: boolean;
}

/** 집계 기간 탭 (1시간 / 24시간 / 7일) */
export function PeriodTabs({ period, onChange, compact = false }: PeriodTabsProps) {
  return (
    <div role="group" aria-label="집계 기간" className="flex gap-0.5 p-0.5 rounded-xl bg-muted/70 border border-border/40">
      {PERIODS.map((p) => (
        <button
          key={p.id}
          type="button"
          aria-pressed={period === p.id}
          onClick={() => onChange(p.id)}
          className={`${compact ? "h-8 px-2.5" : "h-9 px-3.5"} rounded-lg text-xs font-semibold transition cursor-pointer ${
            period === p.id ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {p.tab}
        </button>
      ))}
    </div>
  );
}

/** 시연용 시드 데이터가 섞여 있음을 알리는 배지 */
export function DemoBadge() {
  return (
    <span
      title="랭킹 일부는 시연용 시드 데이터입니다. 실제 검색이 쌓이면 자동으로 반영됩니다."
      className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
    >
      데모 데이터 포함
    </span>
  );
}
