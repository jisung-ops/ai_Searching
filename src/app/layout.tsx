import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = "https://ai-searching.vercel.app";
const SITE_TITLE = "OmniSeek AI — 출처를 인용하는 실시간 AI 검색";
const SITE_DESCRIPTION =
  "질문하면 웹을 실시간으로 검색하고, 번호가 달린 출처와 함께 답변을 스트리밍하는 AI 검색 서비스입니다. 첫 화면에서 지금 한국의 급상승 검색어도 볼 수 있습니다.";

// 링크 공유 미리보기(Open Graph·X 카드). 이미지는 app/opengraph-image.tsx가 생성한다.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  keywords: ["AI 검색", "OmniSeek AI", "인공지능", "실시간 검색", "출처 인용", "급상승 검색어"],
  authors: [{ name: "jisung-ops", url: "https://github.com/jisung-ops" }],
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: "/",
    siteName: "OmniSeek AI",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

const themeScript = `
  (function() {
    try {
      var theme = localStorage.getItem('theme');
      var systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      var activeTheme = theme || systemTheme;
      if (activeTheme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    } catch (e) {}
  })();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
