"use client";

import { useEffect, useState } from "react";
import { itemConversionRequiredExperience } from "@/lib/exp-tables";
import { DRONE_EVENT_TOTAL, DRONE_LEVEL_MAX, DRONE_LEVEL_MIN, DRONE_LEVEL_RANGE, DRONE_MULTIPLIER_BANDS, DRONE_TARGET_MAX } from "@/lib/drone-data.mjs";
import {
  clampDroneCount,
  clampDroneField,
  clampDroneLevel,
  clampDronePercent,
  clampDroneTarget,
  makeDroneTables,
  planDrones,
} from "@/lib/drone-planner.mjs";
import { forceText } from "@/lib/drone-fields.mjs";
import { fieldSegments, formatLevelPercent, longerRows, restoreSavedInput, TARGET_FIELD_IDLE, targetFieldBlur, targetFieldChange, targetFieldSource, targetFieldText } from "@/lib/drone-view.mjs";

const STORAGE_KEY = "maple-drone-planner-v1";
const tables = makeDroneTables(itemConversionRequiredExperience);
const TARGET_PRESETS = [220, 250, 260];

type TargetFieldState = { draft: string | null };
// field: 사냥터 몬스터 레벨(비우면 레벨마다 추천 사냥터). 예전 저장값의 multiplier·observed·observedLevel 칸은 불러올 때 버린다(defaults 에 없는 키).
type DroneInput = { killed: string; remaining: string; useRemaining: boolean; level: string; percent: string; target: string; field: string };
const defaults: DroneInput = { killed: "0", remaining: String(DRONE_EVENT_TOTAL), useRemaining: false, level: "200", percent: "0", target: "250", field: "" };

const n = (value: number) => value.toLocaleString("ko-KR");
const exp = (raw: number) => raw >= 100_000_000 ? `${(raw / 100_000_000).toLocaleString("ko-KR", { maximumFractionDigits: 2 })}억` : `${Math.round(raw / 10_000).toLocaleString("ko-KR")}만`;
const lvText = formatLevelPercent;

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
  const [loaded, setLoaded] = useState(false);
  // 목표 칸 상태(lib/drone-view.mjs). 치지 않았으면 칸 글자 = 계산 목표, 치는 중에는 계산만 바로 따라가고 저장 목표는 포커스를 잃을 때 바뀐다.
  const [targetField, setTargetField] = useState<TargetFieldState>(TARGET_FIELD_IDLE);
  useEffect(() => {
    // 서버 화면과 첫 화면을 같게 그린 뒤 저장값을 되살린다(use-main-input 과 같은 방식).
    /* eslint-disable react-hooks/set-state-in-effect */
    setInput(loadInput());
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(input)); } catch { /* 저장소를 못 써도 계산은 된다 */ }
  }, [input, loaded]);
  const set = (patch: Partial<DroneInput>) => setInput(current => ({ ...current, ...patch }));

  const level = clampDroneLevel(Number(input.level));
  // 경험치 %는 글자 그대로 넘겨 넷째 자리부터 글자에서 자른다(긴 소수가 숫자로 바뀌며 올라가지 않게).
  const percent = clampDronePercent(input.percent);
  const target = clampDroneTarget(Number(targetFieldSource(targetField, input.target)), level);
  // 사냥터 몬스터 레벨: 비우면 레벨마다 추천 사냥터(lib/drone-fields.mjs), 넣으면 드론이 나오는 범위(내 레벨 ~ +20) 안으로 묶는다.
  const field = clampDroneField(input.field, level);
  const fieldMax = Math.min(DRONE_LEVEL_MAX, level + DRONE_LEVEL_RANGE);
  // 배수는 사냥터 몬스터 레벨 구간별 기본값(lib/drone-data.mjs)만 쓴다. 화면에서 배수를 바꾸는 길은 없다.
  // 계산은 가볍고(레벨 100칸 이하) React Compiler 가 기억해 두므로 손 메모이제이션을 두지 않는다.
  const plan = planDrones({
    level, percent, killed: clampDroneCount(Number(input.killed)), dronesOverride: input.useRemaining ? clampDroneCount(Number(input.remaining)) : null, targetLevel: target, field, tables,
  });
  const { drones, all, toTarget, characters } = plan;
  const enough = drones >= toTarget.used;
  const short = toTarget.used - drones;
  const segments = fieldSegments(longerRows(all, toTarget));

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
          <div><input id="drone-killed" type="number" min="0" max={DRONE_EVENT_TOTAL} step="1" inputMode="numeric" value={input.killed} disabled={input.useRemaining} onChange={event => set({ killed: event.target.value })} /><b>마리</b></div>
          <small>남은 드론 <span>{n(drones)}마리</span></small>
        </label>
        <label className="drone-field" htmlFor="drone-level">
          <span>캐릭터 레벨</span>
          <div><b>Lv.</b><input id="drone-level" type="number" min={DRONE_LEVEL_MIN} max={DRONE_LEVEL_MAX} step="1" inputMode="numeric" value={input.level} onChange={event => set({ level: event.target.value })} onBlur={() => set({ level: String(level) })} /></div>
          <small>{DRONE_LEVEL_MIN}~{DRONE_LEVEL_MAX}</small>
        </label>
        <label className="drone-field" htmlFor="drone-percent">
          <span>지금 경험치</span>
          <div><input id="drone-percent" type="number" min="0" max="99.999" step="0.01" inputMode="decimal" value={input.percent} onChange={event => set({ percent: event.target.value })} onBlur={() => set({ percent: String(percent) })} /><b>%</b></div>
          <small>모르면 0</small>
        </label>
        <label className="drone-field" htmlFor="drone-field-level">
          <span>사냥터 몬스터 레벨</span>
          <div><b>Lv.</b><input id="drone-field-level" type="number" min={level} max={fieldMax} step="1" inputMode="numeric" placeholder="추천" value={input.field} onChange={event => set({ field: event.target.value })} onBlur={() => set({ field: field === null ? "" : String(field) })} /></div>
          <small>{field !== null && String(field) !== input.field.trim() ? `지금은 Lv.${field}로 계산해요 · Lv.${level}~${fieldMax}` : field === null ? "비우면 추천 사냥터" : `비우면 추천 사냥터 · Lv.${level}~${fieldMax}`}</small>
        </label>
        <div className="drone-field drone-target">
          <label htmlFor="drone-target">목표 레벨</label>
          <div><b>Lv.</b><input id="drone-target" type="number" min={level + 1} max={DRONE_TARGET_MAX} step="1" inputMode="numeric" value={targetFieldText(targetField, target)} onChange={event => setTargetField(current => targetFieldChange(current, event.target.value))} onBlur={() => { const { state, commit } = targetFieldBlur(targetField, level); setTargetField(state); if (commit !== null) set({ target: commit }); }} /></div>
          <div className="drone-presets" role="group" aria-label="목표 레벨 빠른 선택">{TARGET_PRESETS.map(value => <button key={value} type="button" className={target === value ? "active" : ""} disabled={value <= level} onClick={() => set({ target: String(value) })}>{value}</button>)}</div>
        </div>
      </div>

      <div className="drone-results" aria-live="polite">
        <article className="drone-card main">
          <small>남은 드론 {n(drones)}마리를 이 캐릭터에 다 쓰면</small>
          <div className="drone-route"><span>{lvText(all.startLevel, all.startPercent, { exp: all.startExp, required: all.startRequired })}</span><i aria-hidden="true">→</i><strong>{lvText(all.level, all.percent, all)}</strong></div>
          <p>{all.level >= DRONE_TARGET_MAX ? `300레벨까지 ${n(all.used)}마리를 쓰고 ${n(all.left)}마리가 남아요.` : `+${all.level - all.startLevel}레벨`}</p>
        </article>
        <article className="drone-card">
          <small>Lv.{target}까지 필요한 드론</small>
          <strong>{toTarget.reachedTarget ? `${n(toTarget.used)}마리` : "-"}</strong>
          <p>{!toTarget.reachedTarget ? "이 값으로는 계산할 수 없어요." : enough ? `남은 드론으로 충분해요. ${n(drones - toTarget.used)}마리가 남아요.` : `${n(short)}마리가 모자라요.`}</p>
        </article>
        <article className="drone-card">
          <small>같은 Lv.{level} 캐릭터로 나눠 쓰면</small>
          <strong>{characters.count}명</strong>
          <p>{characters.count > 0 ? `Lv.${target}까지 한 명에 ${n(characters.perCharacter)}마리.` : `한 명도 Lv.${target}까지는 못 가요.`}{characters.last ? ` 남은 ${n(characters.leftover)}마리로 한 명 더 ${lvText(characters.last.level, characters.last.percent, characters.last)}까지.` : ""}</p>
        </article>
      </div>

      <section className="drone-spots" aria-labelledby="drone-spots-title">
        <h3 id="drone-spots-title">추천 사냥터</h3>
        {field === null
          ? <ol>{segments.map(seg => <li key={seg.from}><b>{seg.from === seg.to ? `Lv.${seg.from}` : `Lv.${seg.from}~${seg.to}`}</b><span>{seg.label ?? "내 레벨 사냥터"}</span>{seg.force && <em>{forceText(seg.force)}</em>}<small>몬스터 Lv.{seg.mobLevel}</small></li>)}</ol>
          : <p>사냥터 칸에 넣은 몬스터 Lv.{field}로 계산하고 있어요. 칸을 비우면 추천 사냥터로 계산해요.</p>}
      </section>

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
            <div><input id="drone-remaining" type="number" min="0" step="1" inputMode="numeric" value={input.remaining} onChange={event => set({ remaining: event.target.value })} /><b>마리</b></div>
          </label>}
          <button type="button" className="drone-reset" onClick={() => setInput(defaults)}>처음 값으로</button>
        </div>
      </details>

      <details className="drone-more">
        <summary>레벨별로 보기 — Lv.{level} → Lv.{target}</summary>
        <div className="pb-table-wrap">
          <table className="drone-table">
            <thead><tr><th>레벨</th><th>사냥터</th><th>드론 1마리</th><th>이 레벨에 드는 드론</th><th>누적</th></tr></thead>
            <tbody>{toTarget.rows.map(row => <tr key={row.level}><td>Lv.{row.level}</td><td>{row.fieldLabel ? `${row.fieldLabel} · ` : ""}Lv.{row.mobLevel}</td><td>{exp(row.perDrone)}</td><td>{n(row.drones)}마리</td><td>{n(row.cumulative)}마리</td></tr>)}</tbody>
          </table>
        </div>
      </details>

      <div className="drone-notes">
        <p>드론 경험치는 캐릭터 레벨이 아니라 사냥터 몬스터 레벨을 따라요. 드론은 내 레벨 ±{DRONE_LEVEL_RANGE} 안의 몬스터가 나오는 사냥터에서만 나와요.</p>
        <p>{field === null ? "사냥터 칸을 비우면 레벨이 오를 때마다 추천 사냥터로 옮겨 잡는다고 보고 계산해요." : `Lv.${field} 사냥터에서 계속 잡다가, 캐릭터가 Lv.${field}보다 높아지면 내 레벨에 맞는 사냥터로 옮긴다고 보고 계산해요.`}</p>
        <p>드론 경험치에는 경험치 쿠폰·부스터 같은 추가 경험치가 붙지 않아요. 일반 몬스터 사냥으로 얻는 경험치는 넣지 않았어요. 그래서 실제로는 조금 더 올라요.</p>
      </div>
    </section>
  </section>;
}
