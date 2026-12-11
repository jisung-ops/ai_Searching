"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import type { RankDelta } from "@/lib/trending/types";
import RankDeltaBadge from "./rank-delta-badge";

/** 다음 순위로 넘어가는 간격 */
const ROLL_INTERVAL_MS = 3000;
/** 티커에 보여 줄 최대 순위 */
const TICKER_SIZE = 10;

export interface TickerItem {
  key: string;
  title: string;
  rankDelta?: RankDelta;
}

interface LiveTickerProps {
  items: TickerItem[];
  /** 마지막으로 랭킹을 받아 온 시각 */
  updatedAt: Date | null;
  onSelect: (keyword: string) => void;
}

/**
 * 실시간 검색어 롤링 티커
 * - 1~10위를 한 줄씩 위로 넘기며 보여 주고, 마우스를 올리거나 포커스하면 멈춘다.
 * - "전체 순위"를 누르면 10위까지 펼쳐 볼 수 있다.
 */
export default function LiveTicker({ items, updatedAt, onSelect }: LiveTickerProps) {
  const top = items.slice(0, TICKER_SIZE);
  const count = top.length;
  const [index, setIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (isPaused || isOpen || count < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), ROLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isPaused, isOpen, count]);

  if (count === 0) return null;

  const position = index % count;
  const current = top[position];
  const timeText = updatedAt
    ? updatedAt.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <section
      aria-label="실시간 검색어 순위"
      className="w-full rounded-2xl bg-card/80 border border-border/60 shadow-xs backdrop-blur-sm"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
    >
      <div className="flex items-center gap-3 pl-4 pr-1.5 min-h-12">
        <span className="flex items-center gap-2 text-xs font-bold text-rose-600 dark:text-rose-400 shrink-0">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
          </span>
          실시간
        </span>

        <div className="relative flex-1 min-w-0 h-9 overflow-hidden">
          <AnimatePresence initial={false}>
            <motion.button
              key={current.key}
              type="button"
              onClick={() => onSelect(current.title)}
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "-100%", opacity: 0 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="absolute inset-0 flex items-center gap-2.5 text-left cursor-pointer group"
              aria-label={`${position + 1}위 ${current.title} 검색하기`}
            >
              <span className="w-5 font-extrabold tabular-nums text-accent">{position + 1}</span>
              <span className="truncate text-sm font-semibold text-foreground group-hover:text-rose-500 transition-colors">
                {current.title}
              </span>
              <RankDeltaBadge rankDelta={current.rankDelta} />
            </motion.button>
          </AnimatePresence>
        </div>

        {timeText && (
          <span className="hidden sm:inline text-[11px] text-muted-foreground shrink-0">{timeText} 기준</span>
        )}
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          aria-controls="live-ticker-list"
          className="min-h-11 px-3 rounded-xl text-xs font-semibold text-foreground flex items-center gap-1 hover:bg-muted transition cursor-pointer shrink-0"
        >
          {isOpen ? "접기" : "전체 순위"}
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            id="live-ticker-list"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <ol className="grid grid-cols-1 sm:grid-cols-2 sm:grid-flow-col sm:grid-rows-5 gap-x-8 px-4 py-2 border-t border-border/50">
              {top.map((item, i) => (
                <li key={item.key}>
                  <button
                    type="button"
                    onClick={() => onSelect(item.title)}
                    className="w-full min-h-10 flex items-center gap-2.5 text-left text-sm rounded-lg hover:bg-muted/60 px-1 transition cursor-pointer group"
                  >
                    <span className="w-5 font-extrabold tabular-nums text-accent">{i + 1}</span>
                    <span className="flex-1 min-w-0 truncate group-hover:text-rose-500 transition-colors">
                      {item.title}
                    </span>
                    <RankDeltaBadge rankDelta={item.rankDelta} />
                  </button>
                </li>
              ))}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
