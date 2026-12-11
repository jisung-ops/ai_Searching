"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence, LayoutGroup, MotionConfig } from "framer-motion";
import { Cpu, RefreshCw, Sparkles } from "lucide-react";
import type { ClusteredKeyword, LiveTrendsResponse, TimePeriod, TrendCategory, TrendingResponse } from "@/lib/trending/types";
import { formatRelativeTime, fromClusteredKeyword, fromLiveTrend } from "@/lib/trending/display";
import LiveTicker from "@/components/trending/live-ticker";
import AlgorithmModal from "@/components/trending/algorithm-modal";
import { CARD, DemoBadge, HeroCard, PERIODS, PeriodTabs, RestListCard, RunnerCard } from "@/components/trending/bento-cards";
import { CategoryShareCard, NewsFeedCard, OmniSeekRankingCard, RisingCard } from "@/components/trending/side-cards";

// 기본 오프라인 폴백 데이터 (자체 랭킹 API 응답을 받지 못했을 때 표시)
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
 * - 메인 데이터: Google 트렌드 한국 급상승 검색어 (서버에서 1시간 캐시, 무료 공개 RSS)
 * - 보조 데이터: OmniSeek 이용자 검색을 시간 감쇠 점수로 집계한 자체 랭킹
 * - Google 트렌드를 받지 못하면 자체 랭킹(시드 데이터 포함)으로 같은 화면을 채운다.
 */
export default function TrendingRankings({ onSelectKeyword }: TrendingRankingsProps) {
  const [period, setPeriod] = useState<TimePeriod>("24h");
  const [items, setItems] = useState<ClusteredKeyword[] | null>(null);
  const [includesDemo, setIncludesDemo] = useState(false);
  const [live, setLive] = useState<LiveTrendsResponse | null>(null);
  const [isLiveLoaded, setIsLiveLoaded] = useState(false);
  const [now, setNow] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [showAlgoModal, setShowAlgoModal] = useState(false);
  const [isAutoRefresh, setIsAutoRefresh] = useState(true);
  const [countdown, setCountdown] = useState(REFRESH_SECONDS);
  const [isJustUpdated, setIsJustUpdated] = useState(false);

  // 자체 랭킹 조회 (isSilent=true면 백그라운드 갱신이라 로딩 표시를 하지 않음)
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
      setNow(Date.now());
      setIsJustUpdated(true);
      setTimeout(() => setIsJustUpdated(false), 2200);
    }
  }, []);

  // Google 트렌드 조회 (서버가 1시간 캐시하므로 자주 불러도 외부 요청은 늘지 않음)
  const fetchLive = useCallback(async () => {
    try {
      const res = await fetch("/api/trending/live");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: LiveTrendsResponse = await res.json();
      setLive(data);
    } catch {
      // 실패하면 이전 결과를 유지하고, 처음부터 없으면 자체 랭킹으로 화면을 채운다
    } finally {
      setIsLiveLoaded(true);
      setNow(Date.now());
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => fetchLive(), 0);
    return () => clearTimeout(timer);
  }, [fetchLive]);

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
          fetchLive();
          return REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isAutoRefresh, period, fetchRankings, fetchLive]);

  const handleManualRefresh = () => {
    fetchRankings(period, false);
    fetchLive();
    setCountdown(REFRESH_SECONDS);
  };

  const periodMeta = PERIODS.find((p) => p.id === period) ?? PERIODS[1];
  const isGoogleMode = (live?.items.length ?? 0) > 0;
  const ranking = items ?? [];
  const primary = isGoogleMode
    ? (live?.items ?? []).slice(0, 10).map(fromLiveTrend)
    : ranking.slice(0, 10).map(fromClusteredKeyword);
  const maxMagnitude = primary.reduce((max, it) => Math.max(max, it.magnitude), 0);
  const hero = primary[0];
  const isReady = isLiveLoaded && (isGoogleMode || items !== null);

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full max-w-5xl mx-auto mt-6 px-4 flex flex-col gap-4">
        <LiveTicker items={primary} updatedAt={now ? new Date(now) : null} onSelect={onSelectKeyword} />

        {/* 섹션 헤더 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-extrabold tracking-tight text-foreground">
              {isGoogleMode ? "지금 한국에서 뜨는 검색어" : "지금 뜨는 주제"}
            </h2>
            {isGoogleMode ? (
              <a
                href="https://trends.google.com/trending?geo=KR"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full border border-border/70 bg-muted/50 text-muted-foreground hover:text-foreground transition"
              >
                출처: Google 트렌드
                {live?.fetchedAt && now ? ` · ${formatRelativeTime(live.fetchedAt, now)} 수집` : ""}
              </a>
            ) : (
              includesDemo && <DemoBadge />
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
            {!isGoogleMode && <PeriodTabs period={period} onChange={setPeriod} />}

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

        {!isReady ? (
          <BentoSkeleton />
        ) : !hero ? (
          <div className={`${CARD} p-8 text-center text-sm text-muted-foreground`}>아직 집계된 검색어가 없습니다.</div>
        ) : (
          <LayoutGroup>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
              <HeroCard item={hero} now={now} periodMeta={periodMeta} onSelect={onSelectKeyword} />
              {primary.slice(1, 3).map((item, i) => (
                <RunnerCard key={item.key} item={item} rank={i + 2} maxMagnitude={maxMagnitude} onSelect={onSelectKeyword} />
              ))}
              <RestListCard items={primary.slice(3, 10)} startRank={4} maxMagnitude={maxMagnitude} onSelect={onSelectKeyword} />

              {isGoogleMode ? (
                <>
                  <OmniSeekRankingCard
                    items={items}
                    includesDemo={includesDemo}
                    period={period}
                    onPeriodChange={setPeriod}
                    periodMeta={periodMeta}
                    onSelect={onSelectKeyword}
                  />
                  <NewsFeedCard trends={primary} />
                </>
              ) : (
                <>
                  <RisingCard items={ranking.slice(0, 10)} onSelect={onSelectKeyword} />
                  <CategoryShareCard items={ranking.slice(0, 10)} includesDemo={includesDemo} periodMeta={periodMeta} />
                </>
              )}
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
