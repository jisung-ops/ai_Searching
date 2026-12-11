"use client";

import { motion } from "framer-motion";
import { sparklineGeometry, sparklineTrend, type SparklineTrend } from "@/lib/trending/sparkline";

/** 추세별 색: 한국 증시 관례처럼 상승은 빨강, 하락은 파랑 */
const TREND_COLOR: Record<SparklineTrend, string> = {
  up: "text-rose-500",
  down: "text-blue-500",
  flat: "text-accent",
};

const TREND_WORD: Record<SparklineTrend, string> = {
  up: "상승",
  down: "하락",
  flat: "보합",
};

interface SparklineProps {
  data: number[];
  /** 스크린 리더용 이름 (예: 키워드) */
  label: string;
  width?: number;
  height?: number;
  /** mini: 작은 선 + 끝점, area: 영역 채우기 + 그려지는 애니메이션 */
  variant?: "mini" | "area";
  className?: string;
}

export default function Sparkline({
  data,
  label,
  width = 96,
  height = 32,
  variant = "mini",
  className = "",
}: SparklineProps) {
  const geometry = sparklineGeometry(data, width, height, variant === "area" ? 6 : 3);
  if (!geometry) return null;

  const trend = sparklineTrend(data);
  const ariaLabel = `${label} 검색 추이: ${TREND_WORD[trend]}`;
  const linePath = `M${geometry.points.split(" ").join(" L")}`;

  if (variant === "area") {
    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={ariaLabel}
        className={`${TREND_COLOR[trend]} ${className}`}
      >
        <path d={geometry.area} fill="currentColor" fillOpacity={0.12} />
        {/* 데이터가 바뀔 때마다 선이 왼쪽에서 오른쪽으로 그려지도록 key를 데이터로 지정 */}
        <motion.path
          key={data.join(",")}
          d={linePath}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        />
      </svg>
    );
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ariaLabel}
      className={`shrink-0 ${TREND_COLOR[trend]} ${className}`}
    >
      <path d={linePath} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={geometry.last.x} cy={geometry.last.y} r={2.6} fill="currentColor" />
    </svg>
  );
}
