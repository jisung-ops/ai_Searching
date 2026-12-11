"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence, LayoutGroup, MotionConfig } from "framer-motion";
import { ArrowUpRight, Cpu, Flame, RefreshCw, Sparkles, TrendingUp } from "lucide-react";
import type { ClusteredKeyword, TimePeriod, TrendCategory, TrendingResponse } from "@/lib/trending/types";
import LiveTicker from "@/components/trending/live-ticker";
import Sparkline from "@/components/trending/sparkline";
import RankDeltaBadge from "@/components/trending/rank-delta-badge";
import AlgorithmModal from "@/components/trending/algorithm-modal";

// 기본 오프라인 폴백 데이터 (API 응답을 받지 못했을 때 표시)
const FALLBACK_BASE: Omit<ClusteredKeyword, "sparkline" | "growthRate" | "isDemo">[] = [
  {
    canonicalKeyword: "DeepSeek V3 & R1",
    normalizedKey: "deepseek v3 r1",
    relatedQueries: ["딥시크 V3 사용법", "DeepSeek v3 벤치마크", "딥시크 R1 로컬 구동"],
    rawCount: 487,
    trendingScore: 124.5,
    velocityScore: 3.8,
    category: "ai",
    status: "hot",
    aiSummary: "오픈소스 초거대 MoE 및 심층 사고 추론 모델 성능 평가와 로컬 실행 관심 급증",
    lastSearchedAt: Date.now() - 5 * 60 * 1000,
    rankDelta: { type: "up", amount: 2, previousRank: 3 },
  },
  {
    canonicalKeyword: "Next.js 16 App Router",
    normalizedKey: "nextjs 16 app router",
    relatedQueries: ["Next.js 16 변경점", "넥스트js 16 캐싱", "Next.js 서버 컴포넌트"],
    rawCount: 380,
    trendingScore: 98.2,
    velocityScore: 2.4,
    category: "code",
    status: "hot",
    aiSummary: "Turbopack 정식 탑재, 향상된 캐싱 전략 및 Server Actions 최적화 업데이트",
    lastSearchedAt: Date.now() - 15 * 60 * 1000,
    rankDelta: { type: "down", amount: 1, previousRank: 1 },
  },
  {
    canonicalKeyword: "양자 컴퓨터 혁신 성과",
    normalizedKey: "quantum computer",
    relatedQueries: ["양자 컴퓨터 원리", "구글 윌로우 양자 칩", "양자 오류 정정"],
    rawCount: 295,
    trendingScore: 78.4,
    velocityScore: 1.9,
    category: "academic",
    status: "rising",
    aiSummary: "양자 오류 정정(QEC) 신기록 달성과 상용화 가능성에 대한 글로벌 연구진 발표",
    lastSearchedAt: Date.now() - 25 * 60 * 1000,
    rankDelta: { type: "same", amount: 0, previousRank: 3 },
  },
  {
    canonicalKeyword: "Gemini 2.5 Flash API",
    normalizedKey: "gemini 2 5 flash",
    relatedQueries: ["제미나이 2.5 플래시 가격", "Gemini API 무료 한도", "제미니 실시간 검색"],
    rawCount: 290,
    trendingScore: 75.1,
    velocityScore: 2.8,
    category: "ai",
    status: "rising",
    aiSummary: "100만 토큰 컨텍스트와 초저지연 실시간 멀티모달 처리 성능으로 개발자 주목",
    lastSearchedAt: Date.now() - 10 * 60 * 1000,
    rankDelta: { type: "up", amount: 1, previousRank: 5 },
  },
  {
    canonicalKeyword: "React 19 Server Components",
    normalizedKey: "react 19",
    relatedQueries: ["리액트 19 변경점", "react 19 use hook", "React 19 액션 함수"],
    rawCount: 230,
    trendingScore: 61.0,
    velocityScore: 1.6,
    category: "code",
    status: "rising",
    aiSummary: "useActionState, 비동기 트랜지션 및 리액트 컴파일러(React Compiler) 도입 본격화",
    lastSearchedAt: Date.now() - 40 * 60 * 1000,
    rankDelta: { type: "down", amount: 1, previousRank: 4 },
  },
  {
    canonicalKeyword: "글로벌 반도체 & HBM 동향",
    normalizedKey: "semiconductor hbm",
    relatedQueries: ["HBM4 수혜주", "엔비디아 차세대 GPU 로드맵", "글로벌 파운드리 점유율"],
    rawCount: 200,
    trendingScore: 52.3,
    velocityScore: 1.4,
    category: "business",
    status: "rising",
    aiSummary: "AI 데이터센터 수요 폭증에 따른 HBM3E/HBM4 공급 경쟁 및 투자 전략 분석",
    lastSearchedAt: Date.now() - 50 * 60 * 1000,
    rankDelta: { type: "same", amount: 0, previousRank: 6 },
  },
  {
    canonicalKeyword: "2026 AI 생산성 툴 추천",
    normalizedKey: "ai productivity tools 2026",
    relatedQueries: ["직장인 필수 AI 도구", "무료 AI 생산성 툴", "AI 검색 에이전트 비교"],
    rawCount: 167,
    trendingScore: 43.8,
    velocityScore: 1.2,
    category: "trend",
    status: "new",
    aiSummary: "검색, 코딩, 문서 작성을 자동화하는 차세대 AI 에이전트 도구 생태계 총정리",
    lastSearchedAt: Date.now() - 60 * 60 * 1000,
    rankDelta: { type: "new", amount: 0, previousRank: null },
  },
  {
    canonicalKeyword: "Tailwind CSS v4 마이그레이션",
    normalizedKey: "tailwind css v4",
    relatedQueries: ["테일윈드 v4 설정법", "Tailwind 4 변경점", "Tailwind CSS 신규 기능"],
    rawCount: 140,
    trendingScore: 37.5,
    velocityScore: 1.1,
    category: "code",
    status: "new",
    aiSummary: "CSS 중심의 새로운 고속 Rust 기반 엔진과 간소화된 설정 파일(CSS-first) 도입",
    lastSearchedAt: Date.now() - 90 * 60 * 1000,
    rankDelta: { type: "down", amount: 2, previousRank: 6 },
  },
];

const DEFAULT_FALLBACK_ITEMS: ClusteredKeyword[] = FALLBACK_BASE.map((item) => ({
  ...item,
  sparkline: [],
  growthRate: null,
  isDemo: true,
}));

/** 자동 새로고침 주기(초) */
const REFRESH_SECONDS = 30;

const PERIODS: { id: TimePeriod; tab: string; span: string; start: string }[] = [
  { id: "1h", tab: "1시간", span: "최근 1시간", start: "1시간 전" },
  { id: "24h", tab: "24시간", span: "최근 24시간", start: "24시간 전" },
  { id: "7d", tab: "7일", span: "최근 7일", start: "7일 전" },
];

const CATEGORY_META: Record<Exclude<TrendCategory, "all">, { label: string; bar: string; text: string }> = {
  ai: { label: "AI/LLM", bar: "bg-blue-600", text: "text-blue-600 dark:text-blue-400" },
  code: { label: "개발/코드", bar: "bg-accent", text: "text-accent" },
  academic: { label: "학술/연구", bar: "bg-violet-600", text: "text-violet-600 dark:text-violet-400" },
  business: { label: "비즈니스", bar: "bg-emerald-700", text: "text-emerald-700 dark:text-emerald-400" },
  trend: { label: "트렌드", bar: "bg-amber-500", text: "text-amber-700 dark:text-amber-400" },
};

function categoryMeta(category: TrendCategory) {
  return category === "all" ? CATEGORY_META.trend : CATEGORY_META[category];
}

function formatGrowth(rate: number): string {
  return rate > 999 ? "+999%↑" : `+${rate}%`;
}

const CARD = "rounded-3xl bg-card/80 border border-border/60 shadow-xs backdrop-blur-sm";

/**
 * 전역 검색 쿼리 기록 헬퍼 함수
 * 사용자가 검색창에 질의를 입력하고 엔터를 누를 때 자동 호출됨
 */
export async function recordSearchKeyword(query: string, category: TrendCategory = "trend") {
  if (typeof window === "undefined" || !query || query.trim().length < 2) return;

  try {
    await fetch("/api/trending", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: query.trim(), category }),
    });
  } catch (err) {
    // 백그라운드 기록이므로 에러 시 무음 처리
    console.debug("Silent fallback on recording keyword:", err);
  }
}

interface TrendingRankingsProps {
  onSelectKeyword: (keyword: string) => void;
}

/**
 * 첫 화면 실시간 랭킹
 * - 상단: 실시간 검색어 롤링 티커
 * - 하단: 벤토 그리드 (1위 추이 그래프, 2·3위, 급상승 TOP 3, 4~10위, 카테고리 비중)
 * - 순위가 바뀌면 카드가 새 자리로 미끄러지듯 이동한다 (framer-motion 공유 레이아웃)
 */
export default function TrendingRankings({ onSelectKeyword }: TrendingRankingsProps) {
  const [period, setPeriod] = useState<TimePeriod>("24h");
  const [items, setItems] = useState<ClusteredKeyword[] | null>(null);
  const [includesDemo, setIncludesDemo] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showAlgoModal, setShowAlgoModal] = useState(false);
  const [isAutoRefresh, setIsAutoRefresh] = useState(true);
  const [countdown, setCountdown] = useState(REFRESH_SECONDS);
  const [isJustUpdated, setIsJustUpdated] = useState(false);

  // 랭킹 조회 (isSilent=true면 백그라운드 갱신이라 로딩 표시를 하지 않음)
  const fetchRankings = useCallback(async (p: TimePeriod, isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    try {
      const res = await fetch(`/api/trending?period=${p}&category=all`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: TrendingResponse = await res.json();
      if (data.items && data.items.length > 0) {
        setItems(data.items);
        setIncludesDemo(data.includesDemoData);
      } else {
        setItems(DEFAULT_FALLBACK_ITEMS);
        setIncludesDemo(true);
      }
    } catch {
      setItems(DEFAULT_FALLBACK_ITEMS);
      setIncludesDemo(true);
    } finally {
      if (!isSilent) setIsLoading(false);
      setUpdatedAt(new Date());
      setIsJustUpdated(true);
      setTimeout(() => setIsJustUpdated(false), 2200);
    }
  }, []);

  // 기간 변경 시 즉시 조회 & 카운트다운 초기화
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRankings(period, false);
      setCountdown(REFRESH_SECONDS);
    }, 0);
    return () => clearTimeout(timer);
  }, [period, fetchRankings]);

  // 자동 새로고침 카운트다운 (탭이 숨겨져 있으면 멈춤)
  useEffect(() => {
    if (!isAutoRefresh) return;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchRankings(period, true);
          return REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isAutoRefresh, period, fetchRankings]);

  const handleManualRefresh = () => {
    fetchRankings(period, false);
    setCountdown(REFRESH_SECONDS);
  };

  const periodMeta = PERIODS.find((p) => p.id === period) ?? PERIODS[1];
  const list = items ?? [];
  const top10 = list.slice(0, 10);
  const hero = top10[0];
  const runners = top10.slice(1, 3);
  const rest = top10.slice(3, 10);

  // 급상승 TOP 3: 기간 앞쪽 절반 대비 뒤쪽 절반 증가율 순
  const rising = top10
    .filter((it): it is ClusteredKeyword & { growthRate: number } => it.growthRate !== null && it.growthRate > 0)
    .sort((a, b) => b.growthRate - a.growthRate)
    .slice(0, 3);
  const maxGrowth = rising.length > 0 ? Math.min(rising[0].growthRate, 999) : 1;

  // 카테고리별 검색 비중
  const totalCount = top10.reduce((sum, it) => sum + it.rawCount, 0);
  const categoryTotals = new Map<TrendCategory, number>();
  for (const it of top10) categoryTotals.set(it.category, (categoryTotals.get(it.category) ?? 0) + it.rawCount);
  const categoryShares = [...categoryTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => ({
      category,
      meta: categoryMeta(category),
      pct: totalCount > 0 ? (count / totalCount) * 100 : 0,
    }));

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full max-w-5xl mx-auto mt-6 px-4 flex flex-col gap-4">
        <LiveTicker items={list} updatedAt={updatedAt} onSelect={onSelectKeyword} />

        {/* 섹션 헤더: 제목, 데모 표시, 기간 탭, LIVE, 기술 스펙, 새로고침 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-extrabold tracking-tight text-foreground">지금 뜨는 주제</h2>
            {includesDemo && (
              <span
                title="랭킹 일부는 시연용 시드 데이터입니다. 실제 검색이 쌓이면 자동으로 반영됩니다."
                className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
              >
                데모 데이터 포함
              </span>
            )}
            <AnimatePresence>
              {isJustUpdated && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" /> 방금 갱신됨
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <div role="group" aria-label="집계 기간" className="flex gap-0.5 p-0.5 rounded-xl bg-muted/70 border border-border/40">
              {PERIODS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={period === p.id}
                  onClick={() => setPeriod(p.id)}
                  className={`h-9 px-3.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    period === p.id
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {p.tab}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsAutoRefresh(!isAutoRefresh)}
              aria-pressed={isAutoRefresh}
              title={isAutoRefresh ? "자동 새로고침 일시정지" : "자동 새로고침 켜기"}
              className={`h-9 flex items-center gap-1.5 px-2.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                isAutoRefresh
                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
                  : "bg-card/60 text-muted-foreground border-border/60 hover:text-foreground"
              }`}
            >
              <span className="relative flex h-2 w-2" aria-hidden="true">
                {isAutoRefresh && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />}
                <span className={`relative inline-flex rounded-full h-2 w-2 ${isAutoRefresh ? "bg-rose-500" : "bg-muted-foreground/40"}`} />
              </span>
              LIVE
              {isAutoRefresh && <span className="font-mono tabular-nums min-w-[22px] text-right">{countdown}s</span>}
            </button>

            <button
              type="button"
              onClick={() => setShowAlgoModal(true)}
              className="h-9 flex items-center gap-1.5 px-2.5 rounded-xl border border-border/60 bg-card/60 hover:bg-muted text-[11px] font-medium text-muted-foreground hover:text-foreground transition cursor-pointer"
              title="랭킹 알고리즘 원리 보기"
            >
              <Cpu className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
              <span className="hidden sm:inline">기술 스펙</span>
              <span className="sr-only sm:hidden">랭킹 알고리즘 원리 보기</span>
            </button>

            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isLoading}
              aria-label="랭킹 새로고침"
              className="h-9 w-9 flex items-center justify-center rounded-xl border border-border/60 bg-card/60 hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-rose-500" : ""}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 자동 새로고침 진행 막대 */}
        {isAutoRefresh && (
          <div className="w-full bg-muted/50 h-1 rounded-full overflow-hidden -mt-2" aria-hidden="true">
            <div
              className="h-full bg-rose-500 transition-all duration-1000 ease-linear rounded-full"
              style={{ width: `${((REFRESH_SECONDS - countdown) / REFRESH_SECONDS) * 100}%` }}
            />
          </div>
        )}

        {items === null ? (
          <BentoSkeleton />
        ) : !hero ? (
          <div className={`${CARD} p-8 text-center text-sm text-muted-foreground`}>아직 집계된 검색어가 없습니다.</div>
        ) : (
          <LayoutGroup>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
              {/* 1위: 추이 그래프가 있는 큰 카드 */}
              <motion.article
                layoutId={`trend-${hero.normalizedKey}`}
                layout="position"
                className={`${CARD} md:col-span-2 md:row-span-2 p-5 sm:p-6 flex flex-col gap-4`}
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="w-8 h-8 rounded-xl bg-foreground text-background font-extrabold flex items-center justify-center">1</span>
                  <RankDeltaBadge rankDelta={hero.rankDelta} />
                  {hero.status === "hot" && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded-md border border-rose-500/20">
                      <Flame className="w-3 h-3" aria-hidden="true" /> HOT
                    </span>
                  )}
                  <span className={`text-xs font-semibold ${categoryMeta(hero.category).text}`}>{categoryMeta(hero.category).label}</span>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => onSelectKeyword(hero.canonicalKeyword)}
                    className="text-left group cursor-pointer"
                  >
                    <h3 className="text-2xl sm:text-[28px] font-extrabold tracking-tight leading-tight text-foreground group-hover:text-rose-500 transition-colors">
                      {hero.canonicalKeyword}
                      <ArrowUpRight className="inline w-5 h-5 ml-1 opacity-40 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
                    </h3>
                  </button>
                  {hero.aiSummary && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{hero.aiSummary}</p>}
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold tabular-nums text-foreground">{hero.rawCount.toLocaleString("ko-KR")}</span>
                  <span className="text-xs text-muted-foreground">회 검색 · {periodMeta.span}</span>
                </div>

                {hero.sparkline.length > 1 && (
                  <div className="flex-1 min-h-[110px] flex flex-col gap-1.5">
                    <Sparkline
                      variant="area"
                      data={hero.sparkline}
                      label={hero.canonicalKeyword}
                      width={300}
                      height={90}
                      className="w-full flex-1 min-h-[100px]"
                    />
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>{periodMeta.start}</span>
                      <span>지금</span>
                    </div>
                  </div>
                )}

                {hero.relatedQueries.length > 0 && (
                  <div className="flex gap-1.5 flex-wrap">
                    {hero.relatedQueries.slice(0, 4).map((rel) => (
                      <button
                        key={rel}
                        type="button"
                        onClick={() => onSelectKeyword(rel)}
                        className="min-h-8 px-3 rounded-full border border-border/70 bg-muted/50 hover:bg-rose-500/10 hover:border-rose-500/30 hover:text-rose-600 dark:hover:text-rose-400 text-xs text-foreground transition cursor-pointer"
                      >
                        {rel}
                      </button>
                    ))}
                  </div>
                )}
              </motion.article>

              {/* 2·3위 카드 */}
              {runners.map((item, i) => (
                <motion.button
                  key={item.normalizedKey}
                  layoutId={`trend-${item.normalizedKey}`}
                  layout="position"
                  type="button"
                  onClick={() => onSelectKeyword(item.canonicalKeyword)}
                  className={`${CARD} p-4 flex flex-col gap-2.5 text-left cursor-pointer group hover:border-rose-500/40 hover:shadow-md transition-[border-color,box-shadow]`}
                >
                  <div className="w-full flex items-center gap-1.5">
                    <span
                      className={`w-7 h-7 rounded-lg font-extrabold text-sm flex items-center justify-center ${
                        i === 0 ? "bg-slate-300 text-slate-900" : "bg-amber-700 text-amber-50"
                      }`}
                    >
                      {i + 2}
                    </span>
                    <RankDeltaBadge rankDelta={item.rankDelta} />
                    <span className={`ml-auto text-[11px] font-semibold ${categoryMeta(item.category).text}`}>
                      {categoryMeta(item.category).label}
                    </span>
                  </div>
                  <span className="font-bold text-base leading-snug line-clamp-2 text-foreground group-hover:text-rose-500 transition-colors">
                    {item.canonicalKeyword}
                  </span>
                  <div className="w-full mt-auto flex items-end justify-between gap-2">
                    <span className="text-xl font-extrabold tabular-nums text-foreground">
                      {item.rawCount.toLocaleString("ko-KR")}
                      <span className="text-xs font-medium text-muted-foreground"> 회</span>
                    </span>
                    <Sparkline data={item.sparkline} label={item.canonicalKeyword} />
                  </div>
                </motion.button>
              ))}

              {/* 급상승 TOP 3 */}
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
                        <button
                          type="button"
                          onClick={() => onSelectKeyword(item.canonicalKeyword)}
                          className="w-full flex items-center gap-2.5 text-left cursor-pointer group"
                        >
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

              {/* 4~10위 목록 */}
              {rest.length > 0 && (
                <article className={`${CARD} md:col-span-2 px-4 sm:px-5 py-2`}>
                  <h3 className="sr-only">4위부터 10위</h3>
                  <ol>
                    {rest.map((item, i) => (
                      <motion.li
                        key={item.normalizedKey}
                        layoutId={`trend-${item.normalizedKey}`}
                        layout="position"
                        className="border-b border-border/40 last:border-b-0"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectKeyword(item.canonicalKeyword)}
                          className="w-full min-h-11 flex items-center gap-2.5 text-left cursor-pointer group"
                        >
                          <span className="w-5 font-extrabold tabular-nums text-accent">{i + 4}</span>
                          <span className="w-10 shrink-0 flex">
                            <RankDeltaBadge rankDelta={item.rankDelta} />
                          </span>
                          <span className="flex-1 min-w-0 truncate text-sm font-semibold text-foreground group-hover:text-rose-500 transition-colors">
                            {item.canonicalKeyword}
                          </span>
                          <Sparkline data={item.sparkline} label={item.canonicalKeyword} width={72} height={24} />
                          <span className="w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                            {item.rawCount.toLocaleString("ko-KR")}
                          </span>
                        </button>
                      </motion.li>
                    ))}
                  </ol>
                </article>
              )}

              {/* 카테고리별 검색 비중 */}
              <article className={`${CARD} md:col-span-2 p-4 sm:p-5 flex flex-col gap-3.5`}>
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-foreground">카테고리별 검색 비중</h3>
                  <span className="text-xs text-muted-foreground">
                    {periodMeta.span} · 총 {totalCount.toLocaleString("ko-KR")}회 · 토픽 {top10.length}개
                  </span>
                </div>
                <div className="flex h-3.5 rounded-full overflow-hidden gap-0.5" aria-hidden="true">
                  {categoryShares.map((share) => (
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
                  {categoryShares.map((share) => (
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
            </div>
          </LayoutGroup>
        )}

        <AlgorithmModal open={showAlgoModal} onClose={() => setShowAlgoModal(false)} />
      </div>
    </MotionConfig>
  );
}

/** 첫 조회 전 자리 표시용 뼈대 */
function BentoSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5" aria-hidden="true">
      <div className={`${CARD} md:col-span-2 md:row-span-2 h-80 animate-pulse`} />
      <div className={`${CARD} h-36 animate-pulse`} />
      <div className={`${CARD} h-36 animate-pulse`} />
      <div className={`${CARD} md:col-span-2 h-36 animate-pulse`} />
    </div>
  );
}
