import type { Dispatch, SetStateAction } from "react";
import { DRONE_BURNING, normalizeDroneBurning } from "@/lib/drone-burning.mjs";
import { DRONE_LEVEL_MAX, DRONE_LEVEL_MIN, DRONE_TARGET_MAX } from "@/lib/drone-data.mjs";
import { DRONE_ALT_MAX_MEMBERS, planDroneAlts } from "@/lib/drone-alts.mjs";
import { simulateDroneCharacter } from "@/lib/drone-planner.mjs";
import { DRONE_UNDER_200_NOTE, formatDroneCount, formatLevelPercent } from "@/lib/drone-view.mjs";

export type AltInput = { id: number; level: string; target: string; burning: string; members?: string };
type MainInput = Parameters<typeof planDroneAlts>[0]["mainInput"];
const union = [{ level: 140, grade: "S" }, { level: 200, grade: "SS" }, { level: 250, grade: "SSS" }];
const droneCount = (value: number, approximate = false) => Number.isFinite(value) ? formatDroneCount(value, approximate) : "계산할 수 없어요";

export function BurningSelect({ id, value, level, onChange }: { id: string; value: string; level: number; onChange: (value: string) => void }) {
  const selected = normalizeDroneBurning(value);
  const { cap } = DRONE_BURNING[selected];
  return <label className="field drone-burning" htmlFor={id}>
    <span>버닝</span>
    <select id={id} value={selected} onChange={event => onChange(event.target.value)}>
      {Object.entries(DRONE_BURNING).map(([key, rule]) => <option key={key} value={key}>{rule.label}</option>)}
    </select>
    {selected !== "none" && level >= cap && <small>Lv.{cap}부터 효과가 없어요.</small>}
  </label>;
}

function examples(tables: MainInput["tables"]) {
  const ranges = [[101, 140, "none"], [120, 200, "mega"], [200, 250, "hyper"]] as const;
  return ranges.map(([level, target, burning]) => {
    const result = simulateDroneCharacter({ level, targetLevel: target, burning, tables });
    return { level, target, label: DRONE_BURNING[burning].label, used: result.used };
  });
}

export default function DroneAlts({ alts, setAlts, drones, mainInput }: {
  alts: AltInput[]; setAlts: Dispatch<SetStateAction<AltInput[]>>; drones: number; mainInput: MainInput;
}) {
  const result = alts.length ? planDroneAlts({ alts, drones, mainInput }) : null;
  const approximate = result?.rows.some(row => row.approximate);
  const set = (id: number, patch: Partial<AltInput>) => setAlts(current => current.map(row => row.id === id ? { ...row, ...patch } : row));

  return <details className="drone-more drone-alts">
    <summary>부캐에 나눠 쓰기</summary>
    <div className="drone-alts-body">
      <ul className="drone-alt-examples">{examples(mainInput.tables).map(example => <li key={example.level}>
        Lv.{example.level} → {example.target} · {example.label} · 드론 {example.level < 200 ? droneCount(example.used, true) : `약 ${droneCount(example.used)}`}
      </li>)}</ul>
      {approximate && Number(mainInput.level) >= 200 && <small>{DRONE_UNDER_200_NOTE}</small>}
      {alts.map((row, index) => {
        const { start, goal, count, needed, approximate } = result!.rows[index];
        return <fieldset key={row.id} className="drone-alt-row">
          <legend>부캐 {index + 1}</legend>
          <label className="drone-field">
            <span>시작 레벨</span>
            <div><b>Lv.</b><input id={`drone-alt-${row.id}-level`} type="number" inputMode="numeric" min={DRONE_LEVEL_MIN} max={DRONE_LEVEL_MAX} value={row.level}
              onChange={event => set(row.id, { level: event.target.value })} onBlur={() => set(row.id, { level: String(start) })} /></div>
          </label>
          <label className="drone-field">
            <span>목표 레벨</span>
            <div><b>Lv.</b><input id={`drone-alt-${row.id}-target`} type="number" inputMode="numeric" min={start + 1} max={DRONE_TARGET_MAX} value={row.target}
              onChange={event => set(row.id, { target: event.target.value })} onBlur={() => set(row.id, { target: String(goal) })} /></div>
            {Number(row.target) <= start && <small>Lv.{goal}로 계산해요.</small>}
          </label>
          <BurningSelect id={`drone-alt-${row.id}-burning`} value={row.burning} level={start} onChange={burning => set(row.id, { burning })} />
          <label className="drone-field">
            <span>몇 명</span>
            <div><input id={`drone-alt-${row.id}-members`} type="number" inputMode="numeric" min={1} max={DRONE_ALT_MAX_MEMBERS} step={1} value={row.members ?? "1"}
              onChange={event => set(row.id, { members: event.target.value })} onBlur={() => set(row.id, { members: String(count) })} /><b>명</b></div>
          </label>
          <div className="drone-presets" role="group" aria-label={`부캐 ${index + 1} 유니온 목표`}>
            {union.map(({ level, grade }) => <button key={level} type="button" disabled={level <= start} className={level === goal ? "active" : ""}
              onClick={() => set(row.id, { target: String(level) })}>{level} {grade}</button>)}
          </div>
          <div className="drone-alt-result"><strong>드론 {droneCount(needed, approximate)}</strong>
            <button type="button" className="drone-reset" aria-label={`부캐 ${index + 1} 빼기`} onClick={() => setAlts(current => current.filter(alt => alt.id !== row.id))}>빼기</button>
          </div>
        </fieldset>;
      })}
      <button type="button" className="drone-reset" disabled={alts.length >= 6} onClick={() => setAlts(current => current.length >= 6 ? current : [
        ...current, { id: Math.max(0, ...current.map(row => row.id)) + 1, level: "101", target: "140", burning: "none", members: "1" },
      ])}>부캐 추가</button>
      {result && <div className="drone-alt-total" aria-live="polite">
        <strong>부캐 합계 {droneCount(result.total, approximate)} · 남는 드론 {droneCount(result.remaining, approximate)}</strong>
        {result.firstShort && <p>{result.firstShort}번째 부캐부터 드론이 모자라요.</p>}
        <p>남는 드론을 위 캐릭터에 쓰면 {formatLevelPercent(result.main.level, result.main.percent, result.main)}</p>
      </div>}
    </div>
  </details>;
}
