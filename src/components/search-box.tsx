"use client";

import React, { useState } from "react";
import { Globe, Lightbulb, Plus, Link2, ArrowUp } from "lucide-react";

interface SearchBoxProps {
  onSearch: (query: string) => void;
  isLoading?: boolean;
  focusMode: string;
  setFocusMode: (mode: string) => void;
  isProMode: boolean;
  setIsProMode: (mode: boolean) => void;
}

export default function SearchBox({
  onSearch,
  isLoading = false,
  focusMode,
  setFocusMode,
  isProMode,
  setIsProMode,
}: SearchBoxProps) {
  const [query, setQuery] = useState("");

  // 질문에 넣은 URL은 서버(/api/chat)가 안전 검사(SSRF 차단) 후 본문을 읽어 답변 근거로 사용한다.
  const handleAddUrlPrompt = () => {
    const inputUrl = prompt("본문을 읽어 올 웹페이지 URL(예: https://...)을 입력하세요:");
    if (inputUrl && inputUrl.trim()) {
      let cleanUrl = inputUrl.trim();
      if (!cleanUrl.startsWith("http://") && !cleanUrl.startsWith("https://")) {
        cleanUrl = "https://" + cleanUrl;
      }
      setQuery((prev) => (prev ? `${prev} ${cleanUrl}` : cleanUrl));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || isLoading) return;
    onSearch(query.trim());
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-4 flex flex-col items-center py-8">
      <div className="text-center mb-10">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground/90 font-sans">
          무엇이든 편하게 시작해 보세요.
        </h1>
      </div>

      <div className="w-full space-y-3">
        {/* 1. 검색 입력줄: 링크 추가(+) · 입력 · 전송 */}
        <form
          onSubmit={handleSubmit}
          className="w-full relative bg-card border border-border/80 rounded-full shadow-sm hover:shadow-md transition-all duration-200 px-4 py-2.5 flex items-center gap-3"
        >
          <button
            type="button"
            onClick={handleAddUrlPrompt}
            className="p-1.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer shrink-0"
            title="웹페이지 링크 추가"
            aria-label="웹페이지 링크 추가"
          >
            <Plus className="w-5 h-5" />
          </button>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="무엇이든 물어보세요"
            aria-label="검색어"
            className="flex-1 bg-transparent outline-none border-none text-foreground placeholder:text-muted-foreground/60 text-sm md:text-base font-normal"
          />

          <button
            type="submit"
            disabled={!query.trim() || isLoading}
            className={`p-2 rounded-full transition-all duration-200 cursor-pointer shrink-0 ${
              query.trim()
                ? "bg-foreground text-background hover:opacity-90 shadow-xs"
                : "bg-muted text-muted-foreground/60"
            }`}
            title="검색"
            aria-label="검색"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </form>

        {/* 2. 기능 메뉴: 실제로 동작하는 기능만 노출 */}
        <div className="w-full bg-card/90 border border-border/80 rounded-3xl p-3 shadow-xs space-y-1">
          <button
            type="button"
            onClick={() => setFocusMode("all")}
            aria-pressed={focusMode === "all"}
            className={`w-full flex items-center justify-between p-2.5 rounded-2xl transition cursor-pointer text-left ${
              focusMode === "all" ? "bg-muted/40" : "hover:bg-muted/60"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-sky-500/10 text-sky-500">
                <Globe className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-foreground">웹 검색</div>
                <div className="text-xs text-muted-foreground">실시간 뉴스 및 정보를 찾아보세요</div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={handleAddUrlPrompt}
            className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-muted/60 transition cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
                <Link2 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-foreground">웹페이지 분석</div>
                <div className="text-xs text-muted-foreground">링크를 넣으면 본문을 읽고 답변해요</div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIsProMode(!isProMode)}
            aria-pressed={isProMode}
            className={`w-full flex items-center justify-between p-2.5 rounded-2xl transition cursor-pointer text-left ${
              isProMode ? "bg-yellow-500/10 border border-yellow-500/20" : "hover:bg-muted/60"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-yellow-500/10 text-yellow-500">
                <Lightbulb className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-foreground">더 오래 생각</div>
                <div className="text-xs text-muted-foreground">여러 번 검색해 자세히 답변해요</div>
              </div>
            </div>
            <span className="text-xs text-muted-foreground/80 font-medium px-2 py-0.5">
              {isProMode ? "켜짐" : "꺼짐"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
