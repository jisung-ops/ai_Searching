"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Clock, Cpu, Layers, Server, TrendingUp, X } from "lucide-react";

interface AlgorithmModalProps {
  open: boolean;
  onClose: () => void;
}

/** 랭킹 알고리즘(시간 감쇠·검색어 묶기·순위 변동) 설명 모달 */
export default function AlgorithmModal({ open, onClose }: AlgorithmModalProps) {
  return (
    <AnimatePresence>
      {open && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label="랭킹 알고리즘 설명"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-xl bg-card border border-border rounded-3xl p-6 shadow-2xl relative max-h-[85vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* 닫기 버튼 */}
          <button
            onClick={() => onClose()}
            aria-label="닫기"
            className="absolute top-5 right-5 p-1.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition"
          >
            <X className="w-5 h-5" />
          </button>

          {/* 모달 헤더 */}
          <div className="flex items-center gap-2.5 mb-4">
            <div className="p-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground">
                스마트 트렌딩 랭킹 시스템 아키텍처
              </h3>
              <p className="text-xs text-muted-foreground">
                OmniSeek AI의 지능형 랭킹 가중치 및 검색어 군집화 기술 원리
              </p>
            </div>
          </div>

          {/* 내용 섹션 1: 시간 감쇠 알고리즘 */}
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-2xl bg-muted/40 border border-border/50">
              <div className="flex items-center gap-2 font-bold text-sm text-foreground mb-1">
                <Clock className="w-4 h-4 text-amber-500" />
                1. 시간 감쇠(Time-decay) 가중치 스코어링
              </div>
              <p className="text-muted-foreground mb-2 leading-relaxed">
                단순 누적 카운트가 아닌, **Hacker News / Reddit 스타일의 중력 감쇠 공식**을 적용하여 오래된 검색의 가중치를 줄이고 최근 1~3시간 내의 검색 활동을 집중 포착합니다.
              </p>
              <div className="p-2.5 rounded-xl bg-background border border-border/60 font-mono text-[11px] text-theme">
                Weight(Δt) = 1 / [1 + (Δt / 3.0h) ^ 1.5]
              </div>
            </div>

            {/* 내용 섹션 2: 유사 검색어 클러스터링 */}
            <div className="p-4 rounded-2xl bg-muted/40 border border-border/50">
              <div className="flex items-center gap-2 font-bold text-sm text-foreground mb-1">
                <Layers className="w-4 h-4 text-blue-500" />
                2. 유사 검색어 정규화 & N-gram 클러스터링
              </div>
              <p className="text-muted-foreground mb-2 leading-relaxed">
                불용어 및 조사를 제거하고 영한 음차 매핑(예: <code>딥시크</code> ➔ <code>deepseek</code>)을 수행한 뒤, **Bi-gram 토큰 Jaccard 유사도(역치 0.6)**를 산출하여 동일 주제의 질의를 하나의 대표 토픽으로 자동 통합합니다.
              </p>
              <div className="text-[11px] text-muted-foreground/80 space-y-1">
                <div>• <code>딥시크 V3 사용법</code> + <code>DeepSeek v3 벤치마크</code> ➔ <strong>DeepSeek V3</strong> 대표 토픽으로 합산</div>
              </div>
            </div>

            {/* 내용 섹션 3: 인프라 아키텍처 */}
            <div className="p-4 rounded-2xl bg-muted/40 border border-border/50">
              <div className="flex items-center gap-2 font-bold text-sm text-foreground mb-1">
                <Server className="w-4 h-4 text-emerald-500" />
                3. Vercel KV (Redis) & 서버리스 하이브리드 인프라
              </div>
              <p className="text-muted-foreground leading-relaxed">
                서버리스 환경에서 초저지연 집계를 위해 **Vercel KV의 Redis Sorted Set (<code>ZINCRBY</code>)**과 연동할 수 있도록 설계되었으며, 독립 실행 및 로컬 환경에서도 무중단으로 동작하는 **In-Memory Sliding Window Fallback 엔진**을 갖추고 있습니다.
              </p>
            </div>

            {/* 내용 섹션 4: 실시간 순위 변동(Rank Delta) 지표 엔진 */}
            <div className="p-4 rounded-2xl bg-muted/40 border border-border/50">
              <div className="flex items-center gap-2 font-bold text-sm text-foreground mb-1">
                <TrendingUp className="w-4 h-4 text-rose-500" />
                4. 실시간 순위 변동(Rank Delta) 추적 엔진
              </div>
              <p className="text-muted-foreground mb-2.5 leading-relaxed">
                실시간 가중치 스코어와 직전 비교 스냅샷(1H: 15분 전, 24H: 1시간 전, 7D: 24시간 전)의 순위를 다이나믹하게 대조하여 순위 변동을 실시간 판별 및 시각화합니다.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="p-2 rounded-xl bg-background border border-border/60 flex items-center gap-1.5">
                  <span className="text-rose-500 font-bold">▲ N</span>
                  <span className="text-muted-foreground">순위 상승</span>
                </div>
                <div className="p-2 rounded-xl bg-background border border-border/60 flex items-center gap-1.5">
                  <span className="text-blue-500 font-bold">▼ N</span>
                  <span className="text-muted-foreground">순위 하락</span>
                </div>
                <div className="p-2 rounded-xl bg-background border border-border/60 flex items-center gap-1.5">
                  <span className="text-amber-500 font-bold">NEW</span>
                  <span className="text-muted-foreground">신규 진입</span>
                </div>
                <div className="p-2 rounded-xl bg-background border border-border/60 flex items-center gap-1.5">
                  <span className="text-muted-foreground font-bold">-</span>
                  <span className="text-muted-foreground">순위 유지</span>
                </div>
              </div>
            </div>
          </div>

          {/* 하단 닫기 버튼 */}
          <div className="mt-6 flex justify-end">
            <button
              onClick={() => onClose()}
              className="px-4 py-2 rounded-xl bg-foreground text-background font-semibold text-xs hover:opacity-90 transition cursor-pointer"
            >
              확인 완료
            </button>
          </div>
        </motion.div>
      </div>
      )}
    </AnimatePresence>
  );
}
