"use client";

import { useState } from "react";
import ExpEfficiencyPanel from "./exp-efficiency-panel";
import {
  formatItemConversionExperience,
  itemConversionPercent,
  itemConversionRawExperience,
  simulateItemInventoryConversion,
} from "@/lib/exp-tables";
import type { CustomRewardType } from "@/lib/exp-tables";
import { assetUrl } from "./asset-url";
import type { MainInputState } from "./use-main-input";

const LEVEL_MIN = 260;
const LEVEL_MAX = 299;

const ROWS: { type: CustomRewardType; mark: string; iconSrc: string; label: string; unit: string; sampleAmount: number; sampleUnit: string }[] = [
  { type: "crimson", mark: "CR", iconSrc: "/efficiency-icons/crimson-mekaberry.png", label: "크림슨 메카베리 농장", unit: "개", sampleAmount: 1, sampleUnit: "1개" },
  { type: "mech", mark: "ME", iconSrc: "/efficiency-icons/mekaberry.png", label: "메카베리 농장", unit: "개", sampleAmount: 1, sampleUnit: "1개" },
  { type: "blue", mark: "BL", iconSrc: "/efficiency-icons/blueberry.png", label: "블루베리 농장", unit: "개", sampleAmount: 1, sampleUnit: "1개" },
  { type: "potion279", mark: "비약", iconSrc: "/efficiency-icons/growth-potion-279.png", label: "성장의 비약 (200~279)", unit: "개", sampleAmount: 1, sampleUnit: "1개" },
  { type: "potion269", mark: "비약", iconSrc: "/efficiency-icons/growth-potion-269.png", label: "성장의 비약 (200~269)", unit: "개", sampleAmount: 1, sampleUnit: "1개" },
  { type: "sauna", mark: "VIP", iconSrc: "/efficiency-icons/vip-sauna.png", label: "VIP 사우나", unit: "시간", sampleAmount: 1, sampleUnit: "1시간" },
  { type: "adv", mark: "EXP", iconSrc: "/efficiency-icons/adv-exp-coupon.png", label: "상급 EXP 교환권", unit: "장", sampleAmount: 1000, sampleUnit: "1,000장" },
];

const clampLevel = (value: number) => Math.max(LEVEL_MIN, Math.min(LEVEL_MAX, Math.round(Number.isFinite(value) ? value : LEVEL_MIN)));
const clampExp = (value: number) => Math.max(0, Math.min(99.999, Number.isFinite(value) ? value : 0));
const position = (level: number, percent: number, digits = 3) => {
  if (level >= 300) return "Lv.300";
  const shown = percent.toFixed(digits);
  const gauge = Number(shown) < 100 ? shown + "%" :
    percent >= 99.999 ? "99.999% 이상" : percent.toFixed(3) + "%";
  return `Lv.${level} ${gauge}`;
};

export default function ItemsPanel({ state, counts, onCountChange }: {
  state: MainInputState;
  counts: Partial<Record<CustomRewardType, string>>;
  onCountChange: (type: CustomRewardType, value: string) => void;
}) {
  const { input } = state;
  const [levelText, setLevelText] = useState<string | null>(null);
  const [expText, setExpText] = useState<string | null>(null);
  const level = clampLevel(levelText?.trim() ? Number(levelText) : input.level);
  const exp = clampExp(expText?.trim() ? Number(expText) : input.exp);
  const inventory = Object.fromEntries(ROWS.map(({ type }) => {
    const value = Number(counts[type]);
    const quantity = Number.isFinite(value) ? Math.max(0, value) : 0;
    return [type, type === "sauna" ? quantity : Math.floor(quantity)];
  }));
  const result = simulateItemInventoryConversion({ level, exp, inventory });
  const gain = (result.level - result.startLevel) * 100 + result.exp - result.startExp;

  return <section className="standalone-panel tab-panel efficiency-screen" id="items-panel" role="tabpanel" aria-labelledby="items-tab">
    <section className="item-conversion-panel" aria-labelledby="item-conversion-title">
      <div className="item-conversion-head">
        <div><span>보유 보상 · 획득량 환산</span><h2 id="item-conversion-title">전부 쓰면 어디까지 오르나요?</h2><p>지금 쓸 수 있는 아이템 수량을 아래에 넣어 주세요. 레벨이 오르면 다음 아이템은 새 레벨 기준으로 계산해요.</p></div>
        <div className="item-conversion-inputs">
          <label className="efficiency-level-picker" htmlFor="item-level-input">
            <span>현재 레벨</span>
            <div className="efficiency-level-control"><b>Lv.</b><input id="item-level-input" type="number" min={LEVEL_MIN} max={LEVEL_MAX} step="1" inputMode="numeric" aria-describedby="item-level-help"
              value={levelText ?? String(input.level)} onChange={event => setLevelText(event.target.value)} onBlur={() => setLevelText(levelText?.trim() ? String(level) : null)} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} /></div>
            <small id="item-level-help">260~299</small>
          </label>
          <label className="item-conversion-exp" htmlFor="item-exp-input"><span>현재 경험치</span><div>
            <input id="item-exp-input" type="number" min="0" max="99.999" step="0.001" inputMode="decimal" value={expText ?? String(input.exp)} onChange={event => setExpText(event.target.value)} onBlur={() => setExpText(expText?.trim() ? String(exp) : null)} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} /><b>%</b></div></label>
        </div>
      </div>
      <div className="item-conversion-result" aria-live="polite">
        <div className="item-conversion-route"><span>현재</span><b>{position(result.startLevel, result.startExp)}</b><i aria-hidden="true">→</i><span>사용 후</span><strong>{position(result.level, result.exp)}</strong></div>
        <div className="item-conversion-totals"><span><small>레벨 진행도</small><b>+{Math.max(0, gain).toFixed(2)}%p</b></span><span><small>사용 경험치</small><b>{formatItemConversionExperience(result.totalRawExperience)}</b></span></div>
      </div>
      {result.steps.length > 1 && <div className="item-conversion-order">
        <h3>추천 사용 순서</h3>
        <strong>{result.gainPp < .005 ? "어떤 순서로 써도 같습니다" :
          `가장 손해 보는 순서보다 +${result.gainPp.toFixed(2)}%p`}</strong>
        <ol>{result.steps.map(({ key, count, after, before }, index) => {
          const row = ROWS.find(item => item.type === key)!;
          return <li key={key + index}>
            <span aria-hidden="true">{index + 1}</span>
            <span><b>{row.label}</b> {count.toLocaleString("ko-KR", { maximumFractionDigits: 6 })}{row.unit}</span>
            <b>{after.level > before.level && "↑ "}{position(after.level, after.percent, 2)}</b>
          </li>;
        })}</ol>
      </div>}
      <div className="item-conversion-list" aria-label={`Lv.${level} 아이템별 경험치 환산`}>
        {ROWS.map(row => {
          const available = (row.type !== "mech" && row.type !== "crimson") || level >= 280;
          const raw = itemConversionRawExperience(row.type, level) * row.sampleAmount;
          const percent = itemConversionPercent(row.type, level, row.sampleAmount);
          return <article className={!available ? "unavailable" : ""} key={row.type}>
            <span className={`item-conversion-mark type-${row.type}`} aria-hidden="true">{row.iconSrc ? <i className="item-conversion-icon" style={{ backgroundImage: `url(${assetUrl(row.iconSrc)})` }} /> : row.mark}</span>
            <div className="item-conversion-name"><b>{row.label}</b><label className="item-conversion-quantity">보유 <input
              type="number" min="0" step={row.type === "sauna" ? "0.01" : "1"} inputMode={row.type === "sauna" ? "decimal" : "numeric"}
              aria-label={`${row.label} 보유량`} value={counts[row.type] ?? "0"} onChange={event => onCountChange(row.type, event.target.value)}
              onBlur={() => onCountChange(row.type, String(inventory[row.type]))}
            />{row.unit}</label></div>
            <div className="item-conversion-value"><small>{available ? row.sampleUnit : "사용 조건"}</small><b>{available ? formatItemConversionExperience(raw) : "Lv.280부터"}</b></div>
            <div className="item-conversion-percent"><small>획득량</small><b>{available ? `+${percent.toFixed(percent >= 1 ? 2 : 3)}%p` : "-"}</b></div>
          </article>;
        })}
      </div>
      <div className="item-conversion-notes">
        <p>크림슨은 메카베리와 같은 농장이지만 동렙몹 마릿수가 고정입니다. 280 미만에서 시작하면 메카베리·크림슨은 280에 닿은 뒤 씁니다.</p>
        {level < 280 && <p><b>260~279:</b> 이 표는 아이템 자체 경험치 환산입니다.</p>}
        <a href="https://maplescouter.com/ko/exp/item" target="_blank" rel="noreferrer">메이플스카우터 소비아이템 환산과 대조</a>
      </div>
    </section>
    <ExpEfficiencyPanel state={state} />
  </section>;
}
