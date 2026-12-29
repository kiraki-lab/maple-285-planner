import type { Metadata } from "next";
import { assetUrl } from "./asset-url";
import "./globals.css";

export const dynamic = "force-static";

const siteBase = new URL("https://kiraki-lab.github.io/maple-285-planner/");

export const metadata: Metadata = {
  metadataBase: siteBase,
  title: "메이플 경험치 플래너 · 아이템 쓰면 몇 레벨까지",
  description: "가진 농장, 성장의 비약, 사우나, EXP 교환권을 모두 쓰면 몇 레벨까지 오르는지 계산합니다. 260~299레벨.",
  icons: {
    icon: [
      { url: assetUrl("/site-icon/icon-32.png"), type: "image/png", sizes: "32x32" },
      { url: assetUrl("/site-icon/icon.svg"), type: "image/svg+xml" },
    ],
    apple: { url: assetUrl("/site-icon/apple-180.png"), sizes: "180x180" },
  },
  openGraph: {
    title: "아이템, 쓰면 어디까지?",
    description: "가진 경험치 아이템을 모두 쓰면 몇 레벨이 될까요? 수량만 넣으면 바로 계산합니다.",
    type: "website",
    url: siteBase,
  },
  twitter: {
    card: "summary",
    title: "아이템, 쓰면 어디까지?",
    description: "메이플 경험치 아이템 계산기",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body>{children}</body></html>;
}
