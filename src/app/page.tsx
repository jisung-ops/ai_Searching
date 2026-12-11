"use client";

import React, { useState, useEffect } from "react";
import { useChat } from "@ai-sdk/react";
import { AnimatePresence, motion } from "framer-motion";
import SearchBox from "@/components/search-box";
import ChatInterface from "@/components/chat-interface";
import HistorySidebar from "@/components/history-sidebar";
import TrendingRankings, { recordSearchKeyword } from "@/components/trending-rankings";
import { AlertTriangle, HelpCircle, Menu, X } from "lucide-react";

import type { UIMessage } from "@ai-sdk/react";

interface ChatSession {
  id: string;
  title: string;
  messages: UIMessage[];
  updatedAt: string;
  focusMode?: string;
  isProMode?: boolean;
}

export default function Home() {
  const [isSearched, setIsSearched] = useState(false);
  const [input, setInput] = useState("");
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [history, setHistory] = useState<ChatSession[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [focusMode, setFocusMode] = useState<string>("all");
  const [isProMode, setIsProMode] = useState<boolean>(false);

  const {
    messages,
    status,
    sendMessage,
    setMessages,
    error,
    clearError,
  } = useChat();

  const isLoading = status === "submitted" || status === "streaming";

  // Load history from localStorage on mount safely
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const stored = localStorage.getItem("ai-search-history");
        if (stored) {
          setHistory(JSON.parse(stored));
        }
      } catch (e) {
        console.error("Failed to load search history:", e);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Auto-sync current session to localStorage
  useEffect(() => {
    if (!currentSessionId || messages.length === 0 || isLoading) return;

    const timer = setTimeout(() => {
      const firstUserMsg = messages.find((m) => m.role === "user");
      let title = "새 검색";
      if (firstUserMsg && Array.isArray(firstUserMsg.parts)) {
        title = firstUserMsg.parts
          .filter((p) => p && p.type === "text")
          .map((p) => {
            const textPart = p as { type: "text"; text?: string };
            return textPart.text || "";
          })
          .join("") || "새 검색";
      }

      const updatedSession: ChatSession = {
        id: currentSessionId,
        title: title.slice(0, 40) || "새 검색",
        messages,
        updatedAt: new Date().toISOString(),
        focusMode,
        isProMode,
      };

      setHistory((prev) => {
        const existingIdx = prev.findIndex((s) => s.id === currentSessionId);
        const newHistory = existingIdx > -1
          ? prev.map((s, idx) => (idx === existingIdx ? updatedSession : s))
          : [updatedSession, ...prev];

        try {
          localStorage.setItem("ai-search-history", JSON.stringify(newHistory));
        } catch (e) {
          console.error("Failed to save search history:", e);
        }
        return newHistory;
      });
    }, 0);

    return () => clearTimeout(timer);
  }, [messages, currentSessionId, isLoading, focusMode, isProMode]);

  const handleSearchSubmit = (searchQuery: string) => {
    const newSessionId = Date.now().toString();
    setCurrentSessionId(newSessionId);
    setIsSearched(true);
    // 실시간 검색어 랭킹에 검색 이벤트 기록 (비동기)
    const category = focusMode === "code" ? "code" : focusMode === "academic" ? "academic" : "trend";
    recordSearchKeyword(searchQuery, category);
    sendMessage({ text: searchQuery }, { body: { focusMode, isProMode } });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
  };

  const handleChatSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    
    if (!currentSessionId) {
      setCurrentSessionId(Date.now().toString());
    }

    const query = input.trim();
    const category = focusMode === "code" ? "code" : focusMode === "academic" ? "academic" : "trend";
    recordSearchKeyword(query, category);

    sendMessage({ text: query }, { body: { focusMode, isProMode } });
    setInput("");
  };

  const handleSendFollowUp = (question: string) => {
    if (isLoading) return;
    
    if (!currentSessionId) {
      setCurrentSessionId(Date.now().toString());
    }

    const category = focusMode === "code" ? "code" : focusMode === "academic" ? "academic" : "trend";
    recordSearchKeyword(question, category);

    sendMessage({ text: question }, { body: { focusMode, isProMode } });
  };

  const handleNewSearch = () => {
    clearError();
    setCurrentSessionId(null);
    setMessages([]);
    setIsSearched(false);
    setInput("");
    setIsSidebarOpen(false);
    setFocusMode("all");
    setIsProMode(false);
  };

  const handleSelectSession = (id: string) => {
    const session = history.find((s) => s.id === id);
    if (session) {
      setCurrentSessionId(session.id);
      setMessages(session.messages);
      setIsSearched(true);
      setIsSidebarOpen(false);
      if (session.focusMode) {
        setFocusMode(session.focusMode);
      } else {
        setFocusMode("all");
      }
      if (session.isProMode !== undefined) {
        setIsProMode(session.isProMode);
      } else {
        setIsProMode(false);
      }
    }
  };

  const handleDeleteSession = (id: string) => {
    setHistory((prev) => {
      const newHistory = prev.filter((s) => s.id !== id);
      localStorage.setItem("ai-search-history", JSON.stringify(newHistory));
      return newHistory;
    });

    if (currentSessionId === id) {
      handleNewSearch();
    }
  };

  return (
    <div data-theme={focusMode} className="flex min-h-screen bg-background text-foreground overflow-hidden">
      {/* Search History Sidebar */}
      <HistorySidebar
        history={history}
        currentSessionId={currentSessionId}
        onSelectSession={handleSelectSession}
        onDeleteSession={handleDeleteSession}
        onNewSearch={handleNewSearch}
        isOpen={isSidebarOpen}
        setIsOpen={setIsSidebarOpen}
      />

      {/* Main Container */}
      <div className="relative flex-1 flex flex-col min-h-screen overflow-hidden selection:bg-theme/30">
        {/* Warm Organic Papyrus Ambient Background Overlay */}
        <div className="absolute top-[-10%] left-[-5%] w-[45%] h-[45%] rounded-full bg-[#EAE3D2]/40 dark:bg-[#2F2C28]/40 blur-[100px] pointer-events-none transition-colors duration-700" />
        <div className="absolute bottom-[-10%] right-[-5%] w-[50%] h-[50%] rounded-full bg-[#E3DAC9]/40 dark:bg-[#2B2724]/40 blur-[120px] pointer-events-none transition-colors duration-700" />

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col z-10 w-full">
          {/* Header Mobile Toggle Menu (Only visible on Mobile when not searched yet) */}
          {!isSearched && (
            <header className="flex items-center justify-between p-4 border-b border-border/40 bg-card/10 backdrop-blur-sm md:hidden w-full absolute top-0 left-0 right-0 z-20">
              <button
                onClick={() => setIsSidebarOpen(true)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition"
                aria-label="메뉴 열기"
              >
                <Menu className="w-4 h-4" />
              </button>
              <span className="text-sm font-bold bg-gradient-to-r from-theme-from to-theme-to bg-clip-text text-transparent">
                AI Searching
              </span>
              <div className="w-7" /> {/* spacer for balance */}
            </header>
          )}

          <AnimatePresence mode="wait">
            {!isSearched ? (
                /* Centered Search View (Initial State) */
                <motion.div
                  key="search-mode"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.35, ease: "easeInOut" }}
                  className="flex-1 flex flex-col items-center justify-center py-8 md:py-12"
                >
                  <SearchBox
                    onSearch={handleSearchSubmit}
                    isLoading={isLoading}
                    focusMode={focusMode}
                    setFocusMode={setFocusMode}
                    isProMode={isProMode}
                    setIsProMode={setIsProMode}
                  />

                  {/* 실시간 인기 검색어 & 스마트 AI 트렌딩 랭킹 */}
                  <TrendingRankings onSelectKeyword={handleSearchSubmit} />
                  
                  {/* Footer Info inside Initial Search */}
                  <div className="mt-12 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition cursor-pointer">
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>AI Searching에 대해 알아보기</span>
                  </div>
                </motion.div>
            ) : (
              /* Active Chat Interface Layout */
              <motion.div
                key="chat-mode"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="flex-1 flex flex-col"
              >
                <ChatInterface
                  messages={messages}
                  input={input}
                  handleInputChange={handleInputChange}
                  handleSubmit={handleChatSubmit}
                  isLoading={isLoading}
                  onReset={handleNewSearch}
                  onOpenSidebar={() => setIsSidebarOpen(true)}
                  onSendFollowup={handleSendFollowUp}
                  isProMode={isProMode}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* 요청 제한(429)·요청 크기 초과(413) 등 서버가 거절한 경우 안내 */}
          {error && (
            <div
              role="alert"
              className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-start gap-2 max-w-md w-[calc(100%-2rem)] px-4 py-3 rounded-xl border border-red-300/60 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/80 dark:text-red-200 shadow-lg text-sm"
            >
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span className="flex-1 break-words">
                {error.message && error.message.length <= 300
                  ? error.message
                  : "답변을 가져오지 못했습니다. 잠시 후 다시 시도해 주세요."}
              </span>
              <button
                onClick={clearError}
                className="p-0.5 rounded hover:bg-red-100 dark:hover:bg-red-900/60 transition"
                aria-label="오류 메시지 닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
