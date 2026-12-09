"use client";

import { useEffect, useState } from "react";
import { createMainContext, itemConversionRequiredExperience } from "@/lib/exp-tables";
import { DRONE_EVENT_TOTAL, DRONE_LEVEL_MAX, DRONE_LEVEL_MIN, DRONE_LEVEL_RANGE, DRONE_MULTIPLIER_BANDS, DRONE_TARGET_MAX } from "@/lib/drone-data.mjs";
import { planDroneContents } from "@/lib/drone-contents.mjs";
import {
  clampDroneField,
  clampDroneLevel,
  clampDronePercent,
  clampDroneTarget,
  makeDroneTables,
  planDrones,
} from "@/lib/drone-planner.mjs";
import { forceText } from "@/lib/drone-fields.mjs";
import {
  charactersSentence,
  countNotice,
  droneCountInput,
  DRONE_UNDER_200_NOTE,
  fieldNotice,
  fieldSegments,
  formatDroneCount,
  formatLevelPercent,
  levelNotice,
  longerRows,
  percentNotice,
  restoreSavedInput,
  TARGET_FIELD_IDLE,
  targetFieldBlur,
  targetFieldChange,
  targetFieldSource,
  targetFieldText,
  targetNotice,
} from "@/lib/drone-view.mjs";
import DroneContents, { CONTENT_DEFAULTS } from "./drone-contents";
import DroneAlts, { BurningSelect, type AltInput } from "./drone-alts";
import { kstToday } from "./use-main-input";

const STORAGE_KEY = "maple-drone-planner-v1";
const tables = makeDroneTables(itemConversionRequiredExperience);
const mainContext = createMainContext();
const TARGET_PRESETS = [220, 250, 260];

type TargetFieldState = { draft: string | null };
// 칸 아래 알림(lib/drone-view.mjs DRONE_NOTICES). 칠 때 정하고, 포커스를 잃어 칸 글자가 고쳐진 뒤에도 다시 칠 때까지 남겨 왜 바뀌었는지 보이게 한다.
type NoticeKey = "killed" | "level" | "percent" | "field" | "target" | "remaining";
type Notices = Partial<Record<NoticeKey, string | null>>;
// field: 사냥터 몬스터 레벨(비우면 레벨마다 추천 사냥터). 예전 저장값의 multiplier·observed·observedLevel 칸은 불러올 때 버린다(defaults 에 없는 키).
type DroneInput = { killed: string; remaining: string; useRemaining: boolean; level: string; percent: string; target: string; field: string; burning: string };
const defaults: DroneInput = { killed: "0", remaining: String(DRONE_EVENT_TOTAL), useRemaining: false, level: "200", percent: "0", target: "250", field: "", burning: "none" };

const n = (value: number) => value.toLocaleString("ko-KR");
const exp = (raw: number) => raw >= 100_000_000 ? `${(raw / 100_000_000).toLocaleString("ko-KR", { maximumFractionDigits: 2 })}억` : `${Math.round(raw / 10_000).toLocaleString("ko-KR")}만`;
const lvText = formatLevelPercent;
const Notice = ({ text }: { text?: string | null }) => text ? <span className="drone-notice" role="status">{text}</span> : null;

function loadInput(): DroneInput {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    return restoreSavedInput(JSON.parse(raw), defaults);
  } catch {
    return defaults;
  }
}

export default function DronePanel() {
  const [input, setInput] = useState<DroneInput>(defaults);
  const [contents, setContents] = useState(CONTENT_DEFAULTS);
  const [alts, setAlts] = useState<AltInput[]>([]);
  const [today, setToday] = useState<string | null>(null);
  // 목표 칸 상태(lib/drone-view.mjs). 치지 않았으면 칸 글자 = 계산 목표, 치는 중에는 계산만 바로 따라가고 저장 목표는 포커스를 잃을 때 바뀐다.
  const [targetField, setTargetField] = useState<TargetFieldState>(TARGET_FIELD_IDLE);
  const [notices, setNotices] = useState<Notices>({});
  const notice = (patch: Notices) => setNotices(current => ({ ...current, ...patch }));
  useEffect(() => {
    // 서버 화면과 첫 화면을 같게 그린 뒤 저장값을 되살린다(use-main-input 과 같은 방식).
    /* eslint-disable react-hooks/set-state-in-effect */
    setInput(loadInput());
    setToday(kstToday());
    /* eslint-enable react-hooks/set-state-in-effect */
    const refreshDate = () => setToday(kstToday());
    window.addEventListener("focus", refreshDate);
    return () => window.removeEventListener("focus", refreshDate);
  }, []);
  useEffect(() => {
    if (!today) return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(input)); } catch { /* 저장소를 못 써도 계산은 된다 */ }
  }, [input, today]);
  const set = (patch: Partial<DroneInput>) => setInput(current => ({ ...current, ...patch }));

  const level = clampDroneLevel(Number(input.level));
  // 경험치 %는 글자 그대로 넘겨 넷째 자리부터 글자에서 자른다(긴 소수가 숫자로 바뀌며 올라가지 않게).
  const percent = clampDronePercent(input.percent);
  const target = clampDroneTarget(Number(targetFieldSource(targetField, input.target)), level);
  // 사냥터 몬스터 레벨: 비우면 레벨마다 추천 사냥터(lib/drone-fields.mjs), 넣으면 드론이 나오는 범위(내 레벨 ~ +20) 안으로 묶는다.
  const field = clampDroneField(input.field, level);
  const fieldMax = Math.min(DRONE_LEVEL_MAX, level + DRONE_LEVEL_RANGE);
  // 배수는 사냥터 몬스터 레벨 구간별 기본값(lib/drone-data.mjs)만 쓴다. 화면에서 배수를 바꾸는 길은 없다.
  const droneInput = { level, percent, targetLevel: target, field, tables, burning: input.burning };
  const plan = planDrones({ ...droneInput, killed: droneCountInput(input.killed), dronesOverride: input.useRemaining ? droneCountInput(input.remaining) : null });
  const { drones, all, toTarget, characters } = plan;
  const combined = planDroneContents({ plan, droneInput, contents, mainContext, today });
  const needed = combined.needed;
  const enough = drones >= needed;
  const short = needed - drones;
  const approximate = level < 200;
  const segments = approximate ? [] : fieldSegments(longerRows(all, toTarget));
  const count = (value: number) => formatDroneCount(value, approximate);

  return <section className="standalone-panel tab-panel drone-screen" id="drone-panel" role="tabpanel" aria-labelledby="drone-tab">
    <section className="drone-panel" aria-labelledby="drone-title">
      <div className="drone-head">
        <span>합동 임무 · Missile 드론</span>
        <h2 id="drone-title">드론으로 이 캐릭터는 몇 레벨까지 오를까요?</h2>
        <p>드론은 메이플ID 안 캐릭터가 함께 씁니다. 매주 목요일 40,000마리씩, 이벤트 전체 {n(DRONE_EVENT_TOTAL)}마리이고 12/10(목)에 마지막 40,000마리가 들어옵니다.</p>
      </div>

      <div className="drone-inputs">
        <label className="drone-field" htmlFor="drone-killed">
          <span>지금까지 잡은 드론</span>
          <div><input id="drone-killed" type="number" min="0" max={DRONE_EVENT_TOTAL} step="1" inputMode="numeric" value={input.killed} disabled={input.useRemaining} onChange={event => { set({ killed: event.target.value }); notice({ killed: countNotice(event.target.value) }); }} onBlur={() => set({ killed: String(droneCountInput(input.killed)) })} /><b>마리</b></div>
          <small>남은 드론 <span>{n(drones)}마리</span></small>
          <Notice text={notices.killed} />
        </label>
        <label className="drone-field" htmlFor="drone-level">
          <span>캐릭터 레벨</span>
          <div><b>Lv.</b><input id="drone-level" type="number" min={DRONE_LEVEL_MIN} max={DRONE_LEVEL_MAX} step="1" inputMode="numeric" value={input.level} onChange={event => { const text = event.target.value; const next = clampDroneLevel(Number(text)); set({ level: text }); notice({ level: levelNotice(text), target: targetNotice(targetFieldSource(targetField, input.target), next), field: fieldNotice(input.field, next) }); }} onBlur={() => set({ level: String(level) })} /></div>
          <small>{DRONE_LEVEL_MIN}~{DRONE_LEVEL_MAX}</small>
          <Notice text={notices.level} />
        </label>
        <label className="drone-field" htmlFor="drone-percent">
          <span>지금 경험치</span>
          <div><input id="drone-percent" type="number" min="0" max="99.999" step="0.01" inputMode="decimal" value={input.percent} onChange={event => { set({ percent: event.target.value }); notice({ percent: percentNotice(event.target.value) }); }} onBlur={() => set({ percent: String(percent) })} /><b>%</b></div>
          <small>모르면 0</small>
          <Notice text={notices.percent} />
        </label>
        <label className="drone-field" htmlFor="drone-field-level">
          <span>사냥터 몬스터 레벨</span>
          <div><b>Lv.</b><input id="drone-field-level" type="number" min={level} max={fieldMax} step="1" inputMode="numeric" placeholder="추천" value={input.field} onChange={event => { set({ field: event.target.value }); notice({ field: fieldNotice(event.target.value, level) }); }} onBlur={() => set({ field: field === null ? "" : String(field) })} /></div>
          <small>{field !== null && String(field) !== input.field.trim() && !notices.field ? `지금은 Lv.${field}로 계산해요 · Lv.${level}~${fieldMax}` : field === null ? "비우면 추천 사냥터" : `비우면 추천 사냥터 · Lv.${level}~${fieldMax}`}</small>
          <Notice text={notices.field} />
        </label>
        <div className="drone-field drone-target">
          <label htmlFor="drone-target">목표 레벨</label>
          <div><b>Lv.</b><input id="drone-target" type="number" min={level + 1} max={DRONE_TARGET_MAX} step="1" inputMode="numeric" value={targetFieldText(targetField, target)} onChange={event => { const text = event.target.value; setTargetField(current => targetFieldChange(current, text)); notice({ target: targetNotice(text, level) }); }} onBlur={() => { const { state, commit } = targetFieldBlur(targetField, level); setTargetField(state); if (commit !== null) set({ target: commit }); }} /></div>
          <div className="drone-presets" role="group" aria-label="목표 레벨 빠른 선택">{TARGET_PRESETS.map(value => <button key={value} type="button" className={target === value ? "active" : ""} disabled={value <= level} onClick={() => { set({ target: String(value) }); notice({ target: null }); }}>{value}</button>)}</div>
          <Notice text={notices.target} />
        </div>
      </div>

      <div className="drone-results" aria-live="polite">
        <article className="drone-card main">
          <small>남은 드론 {n(drones)}마리를 이 캐릭터에 다 쓰면</small>
          <div className="drone-route"><span>{lvText(all.startLevel, all.startPercent, { exp: all.startExp, required: all.startRequired })}</span><i aria-hidden="true">→</i><strong>{lvText(all.level, all.percent, all)}</strong></div>
          <p>{all.level >= DRONE_TARGET_MAX ? `300레벨까지 ${count(all.used)}를 쓰고 ${count(all.left)}가 남아요.` : `+${all.level - all.startLevel}레벨`}</p>
          {combined.active && <p>일일 퀘스트·몬스터파크까지 하면 {lvText(combined.all.level, combined.all.percent, combined.all)}</p>}
        </article>
        <article className="drone-card">
          <small>Lv.{target}까지 필요한 드론</small>
          <strong>{Number.isFinite(needed) ? count(needed) : "-"}</strong>
          <p>{!Number.isFinite(needed) ? "이 값으로는 계산할 수 없어요." : enough ? `남은 드론으로 충분해요. ${count(drones - needed)}가 남아요.` : `${count(short)}가 모자라요.`}</p>
          {combined.active && toTarget.reachedTarget && <small>드론만 쓰면 {count(toTarget.used)}</small>}
        </article>
        <article className="drone-card">
          <small>같은 Lv.{level} 캐릭터로 나눠 쓰면</small>
          <strong>{n(characters.count)}명</strong>
          <p>{charactersSentence(characters, target, approximate)}</p>
        </article>
      </div>

      <section className="drone-spots" aria-labelledby="drone-spots-title">
        <h3 id="drone-spots-title">추천 사냥터</h3>
        {approximate && <p>{field === null ? DRONE_UNDER_200_NOTE : "Lv.200 아래는 어림이에요. 지금은 직접 넣은 사냥터 레벨로 계산하고 있어요."}</p>}
        {field === null
          ? !approximate && <ol>{segments.map(seg => <li key={seg.from}><b>{seg.from === seg.to ? `Lv.${seg.from}` : `Lv.${seg.from}~${seg.to}`}</b><span>{seg.label ?? "내 레벨 사냥터"}</span>{seg.force && <em>{forceText(seg.force)}</em>}<small>몬스터 Lv.{seg.mobLevel}</small></li>)}</ol>
          : !approximate && <p>사냥터 칸에 넣은 몬스터 Lv.{field}로 계산하고 있어요. 칸을 비우면 추천 사냥터로 계산해요.</p>}
        {!approximate && <p className="drone-spots-note">몬스터 Lv.는 그 사냥터에 나오는 몬스터 레벨이에요. 드론도 같은 레벨로 나와요.</p>}
        {/* 포스 안내: 대표 말(여러 후기)에 기댄 문장이라 이 한 곳에만 둔다. 뺄 때는 이 줄만 지운다. */}
        {field === null && !approximate && <p className="drone-spots-note drone-force-note">아케인포스·어센틱포스는 그 지역 몬스터를 잡을 때 필요한 수치예요. 드론은 포스가 모자라도 잡을 수 있어요.</p>}
      </section>

      <div className="drone-burning-setting">
        <BurningSelect id="drone-burning" value={input.burning} level={level} onChange={burning => set({ burning })} />
      </div>
      <DroneAlts alts={alts} setAlts={setAlts} drones={drones} mainInput={droneInput} />

      {combined.dayCount > 0 && <DroneContents contents={contents} setContents={setContents} dayCount={combined.dayCount}
        level={level} schedule={combined.active ? combined.all : undefined} />}

      <details className="drone-more">
        <summary>드론 경험치 기준 · 남은 드론 직접 넣기</summary>
        <div className="drone-more-body">
          <div className="drone-field drone-bands">
            <span>드론 1마리 경험치 = 같은 레벨 일반 몬스터 몇 마리분</span>
            <table><tbody>{DRONE_MULTIPLIER_BANDS.map(band => <tr key={band.from}><td>Lv.{band.from}~{band.to} 사냥터</td><td>약 {band.multiplier.toFixed(1)}마리분</td></tr>)}</tbody></table>
          </div>
          <label className="drone-check"><input type="checkbox" checked={input.useRemaining} onChange={event => set({ useRemaining: event.target.checked })} /> 남은 드론 수를 직접 넣을게요</label>
          {input.useRemaining && <label className="drone-field" htmlFor="drone-remaining">
            <span>남은 드론</span>
            <div><input id="drone-remaining" type="number" min="0" max={DRONE_EVENT_TOTAL} step="1" inputMode="numeric" value={input.remaining} onChange={event => { set({ remaining: event.target.value }); notice({ remaining: countNotice(event.target.value) }); }} onBlur={() => set({ remaining: String(droneCountInput(input.remaining)) })} /><b>마리</b></div>
            <Notice text={notices.remaining} />
          </label>}
          <button type="button" className="drone-reset" onClick={() => { setInput(defaults); setContents(CONTENT_DEFAULTS); setAlts([]); setNotices({}); setTargetField(TARGET_FIELD_IDLE); }}>처음 값으로</button>
        </div>
      </details>

      <details className="drone-more">
        <summary>레벨별로 보기 — Lv.{level} → Lv.{target}</summary>
        <div className="pb-table-wrap">
          <table className="drone-table">
            <thead><tr><th>레벨</th><th>이 레벨에 드는 드론</th><th>누적</th><th>드론 1마리</th><th>사냥터</th></tr></thead>
            <tbody>{toTarget.rows.map(row => <tr key={row.level}><td>Lv.{row.level}</td><td>{formatDroneCount(row.drones, row.level < 200)}</td><td>{count(row.cumulative)}</td><td>{exp(row.perDrone)}</td><td>{row.fieldLabel ? `${row.fieldLabel} · ` : ""}Lv.{row.mobLevel}</td></tr>)}</tbody>
          </table>
        </div>
      </details>

      <div className="drone-notes">
        <p>드론 경험치는 캐릭터 레벨이 아니라 사냥터 몬스터 레벨을 따라요. 드론은 내 레벨에서 {DRONE_LEVEL_RANGE}레벨 차이 안쪽의 몬스터가 나오는 사냥터에서만 나와요.</p>
        {(!approximate || field !== null) && <p>{field === null ? "사냥터 칸을 비우면 레벨이 오를 때마다 추천 사냥터로 옮겨 잡는다고 보고 계산해요." : `Lv.${field} 사냥터에서 계속 잡다가, 캐릭터가 Lv.${field}보다 높아지면 내 레벨에 맞는 사냥터로 옮긴다고 보고 계산해요.`}</p>}
        <p>드론 경험치에는 경험치 쿠폰·부스터 같은 추가 경험치가 붙지 않아요. 일반 몬스터 사냥으로 얻는 경험치는 넣지 않았어요. 그래서 실제로는 조금 더 올라요.</p>
        <p>오늘 쓸 드론은 오늘, 12/10 충전분은 그날 써요. 그날 일과는 일일 퀘스트 → 몬스터파크 → 익스트림 → 에픽 던전 순이에요.</p>
      </div>
    </section>
  </section>;
}
