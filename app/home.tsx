"use client";

import { useState } from "react";
import type { CustomRewardType } from "@/lib/exp-tables";
import DronePanel from "./drone-panel";
import ItemsPanel from "./items-panel";
import ReferencePanel from "./reference-panel";
import { assetUrl } from "./asset-url";
import { useMainInput } from "./use-main-input";

export type ViewTab = "drone" | "items" | "reference";

const viewTabs: { id: ViewTab; label: string; description: string }[] = [
  { id: "items", label: "아이템 환산", description: "보유 보상 · 상품 효율" },
  { id: "reference", label: "보상표·자료", description: "PLUS · 퍼스널 · 보스" },
  { id: "drone", label: "블루 아카이브 드론", description: "12/16에 끝난 이벤트" },
];

const heroes: Record<ViewTab, { eyebrow: string; title: string; status: string }> = {
  drone: { eyebrow: "MAPLESTORY X BLUE ARCHIVE · 합동 임무", title: "남은 드론, 몇 레벨까지?", status: "블루 아카이브 콜라보 · 12/16 종료" },
  items: { eyebrow: "MAIN SERVER · ITEMS", title: "아이템, 쓰면 어디까지?", status: "본섭 · 260~299" },
  reference: { eyebrow: "MAIN SERVER · TABLES", title: "보상표와 자료", status: "본섭 · 퍼스널 버닝 기록" },
};

export default function Home({ initialTab }: { initialTab: ViewTab }) {
  const [activeTab, setActiveTab] = useState<ViewTab>(initialTab);
  const [itemCounts, setItemCounts] = useState<Partial<Record<CustomRewardType, string>>>({});
  const state = useMainInput();
  const hero = heroes[activeTab];

  return <main>
    <header className="topbar"><a className="brand" href="#top" aria-label="메이플 경험치 계산기 홈"><span className="brand-mark">M</span><span>MAPLE EXP PLANNER</span></a><div className="topbar-side"><span className="topbar-status">{hero.status}</span><a className="topbar-link" href={assetUrl("/challengers/") + "#liberation"}>해방 계산기</a><a className="topbar-link" href={assetUrl("/challengers/")}>챌섭 경험치 계산기</a></div></header>
    <section className={activeTab === "drone" ? "hero pb-hero drone-hero" : "hero pb-hero"} id="top">
      <div className="eyebrow"><span /> {hero.eyebrow}</div>
      <h1>{hero.title}</h1>
    </section>

    <nav className="view-tabs" role="tablist" aria-label="계산기 화면 선택">
      {viewTabs.map(tab => <button key={tab.id} id={`${tab.id}-tab`} type="button" role="tab" aria-selected={activeTab === tab.id} aria-controls={`${tab.id}-panel`} className={activeTab === tab.id ? "active" : ""} onClick={() => setActiveTab(tab.id)}><b>{tab.label}</b><span>{tab.description}</span></button>)}
    </nav>

    {activeTab === "drone" && <DronePanel />}
    {activeTab === "items" && <ItemsPanel state={state} counts={itemCounts} onCountChange={(type, value) => setItemCounts(current => ({ ...current, [type]: value }))} />}
    {activeTab === "reference" && <ReferencePanel />}

    <footer><div className="brand"><span className="brand-mark">M</span><span>MAPLE EXP PLANNER</span></div></footer>
  </main>;
}
