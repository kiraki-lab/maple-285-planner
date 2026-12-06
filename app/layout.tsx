import type { Metadata } from "next";
import "./globals.css";

export const dynamic = "force-static";

const siteBase = new URL("https://kiraki-lab.github.io/maple-285-planner/");

export const metadata: Metadata = {
  metadataBase: siteBase,
  title: "블루 아카이브 드론 계산기 · 메이플 경험치 플래너",
  description: "메이플스토리 X 블루 아카이브 합동 임무 드론으로 캐릭터가 몇 레벨까지 오르는지, 목표 레벨까지 드론이 몇 마리 드는지, 남은 드론으로 몇 명을 올릴 수 있는지 계산합니다. 200~299레벨.",
  openGraph: {
    title: "남은 드론, 몇 레벨까지?",
    description: "블루 아카이브 콜라보 드론으로 200→250, 몇 마리면 될까? 레벨만 넣으면 바로 계산합니다.",
    type: "website",
    url: siteBase,
  },
  twitter: {
    card: "summary",
    title: "남은 드론, 몇 레벨까지?",
    description: "메이플스토리 X 블루 아카이브 드론 레벨 계산기",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body>{children}</body></html>;
}
