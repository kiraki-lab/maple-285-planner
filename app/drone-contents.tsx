import type { Dispatch, SetStateAction } from "react";
import { clampParkRuns, DRONE_CONTENT_MIN_LEVEL } from "@/lib/drone-contents.mjs";
import { formatDroneCount, formatLevelPercent } from "@/lib/drone-view.mjs";
import { epicBonusStage1Info } from "@/lib/main-planner.mjs";
import { SourceIcon } from "./experience-source";

export const CONTENT_DEFAULTS = {
  daily: false, parkWeekday: "0", parkSunday: "0", extreme: false, extremeDone: false,
  epic: false, epicDone: false, epicMult: "1", monsterParkBonusPct: "0", epicBonusPct: "0", winterProgress: "0",
};
type Contents = typeof CONTENT_DEFAULTS;
type Key = "drone" | keyof typeof DRONE_CONTENT_MIN_LEVEL;
type Position = { level: number; percent: number; exp: number; required: number };
type Step = { key: Key; level: number; mobLevel?: number; raw: number; baseRaw: number; runs: number; sunday?: boolean; winterBonus?: number; personalBonus?: number; epicMult?: number; approximate?: boolean };
type Day = {
  date: string; day: number; end: Position; steps: Step[]; charged: number;
  missed: { key: keyof typeof DRONE_CONTENT_MIN_LEVEL; reason: "done" | "level" }[];
};
type Schedule = { days: Day[]; totals: Record<Key, { raw: number; levels: number; runs: number }> };

const labels = { drone: "드론", daily: "일일 퀘스트", monsterPark: "몬스터파크", extreme: "익스트림 몬스터파크", epic: "에픽 던전" } as const;
const sources = ["drone", "daily", "monsterPark", "extreme", "epic"] as const;
const weekday = ["일", "월", "화", "수", "목", "금", "토"];
const number = (value: number) => value.toLocaleString("ko-KR");
const integer = (value: number) => Math.round(value).toLocaleString("ko-KR");
const dateLabel = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
function experience(value: number) {
  const whole = Math.floor(value / 10_000);
  const eok = Math.floor(whole / 10_000);
  const man = whole % 10_000;
  return eok ? `${number(eok)}억${man ? ` ${number(man)}만` : ""}` : `${number(man)}만`;
}

function formula(step: Step) {
  const base = experience(step.baseRaw);
  if (step.key === "drone") return `몬스터 Lv.${step.mobLevel} · ${base} × ${formatDroneCount(step.runs, step.approximate)}`;
  const count = step.key === "monsterPark" ? ` × ${number(step.runs)}판` : "";
  const extras = [
    step.sunday ? "50%(일요일)" : "",
    step.winterBonus ? `${step.winterBonus}%(윈터 파워업)` : "",
    step.personalBonus ? `${step.personalBonus}%(추가 경험치)` : "",
  ].filter(Boolean);
  const multiplier = step.epicMult ?? 1;
  if (step.sunday && extras.length === 1) return `Lv.${step.level} · ${base}${count} × 1.5(일요일)`;
  const factor = extras.length ? ` × (${multiplier} + ${extras.join(" + ")})` : multiplier !== 1 ? ` × ${multiplier}` : "";
  return `Lv.${step.level} · ${base}${count}${factor}`;
}

function DayPlan({ day }: { day: Day }) {
  const groups = sources.map(key => {
    const steps = day.steps.filter(step => step.key === key);
    return { key, steps, runs: steps.reduce((total, step) => total + step.runs, 0), raw: steps.reduce((total, step) => total + step.raw, 0) };
  }).filter(group => group.runs > 0);
  const raw = groups.reduce((total, group) => total + group.raw, 0);
  const names = groups.map(({ key, runs, steps }) => key === "drone" ? `드론 ${formatDroneCount(runs, steps.some(step => step.approximate))}` : key === "monsterPark" ? `몬스터파크 ${runs}판` : labels[key]);

  return <details className="drone-day" data-drone-plan-date={day.date}>
    <summary>
      <span><b>{dateLabel(day.date)} ({weekday[day.day]})</b><small>{names.length ? names.join(" · ") : "예정된 경험치가 없어요."}</small></span>
      <span><strong>{formatLevelPercent(day.end.level, day.end.percent, day.end)}</strong><small>{experience(raw)} EXP</small></span>
    </summary>
    <div className="drone-day-details">
      {day.charged > 0 && <p>오늘 들어온 드론 {number(day.charged)}마리를 써요.</p>}
      {day.missed.map(({ key, reason }) => <p key={key}>{labels[key]} · {reason === "done" ? "이번 주에 이미 했어요." : `Lv.${DRONE_CONTENT_MIN_LEVEL[key]}부터 계산해요.`}</p>)}
      {groups.map(group => {
        const rows = <ul>{group.steps.map((step, index) => <li key={index}><span>{formula(step)}</span><b>{experience(step.raw)} EXP</b></li>)}</ul>;
        return group.key === "drone" && group.steps.length > 4
          ? <details key={group.key} className="drone-plan-recipe"><summary>드론 사냥터별 계산 보기</summary>{rows}</details>
          : <div key={group.key} className="drone-plan-recipe"><h5>{labels[group.key]}</h5>{rows}</div>;
      })}
      {groups.length > 0 && <details className="pb-gain-raw"><summary>EXP 숫자 보기</summary><dl>
        {groups.map(group => <div key={group.key}><dt>{labels[group.key]}</dt><dd>{integer(group.raw)}</dd></div>)}
        <div className="pb-gain-raw-total"><dt>그날 합계</dt><dd>{integer(raw)}</dd></div>
      </dl></details>}
    </div>
  </details>;
}

export default function DroneContents({ contents, setContents, dayCount, level, schedule }: {
  contents: Contents;
  setContents: Dispatch<SetStateAction<Contents>>;
  dayCount: number;
  level: number;
  schedule?: Schedule;
}) {
  const set = <Key extends keyof Contents>(key: Key, value: Contents[Key]) => setContents(current => ({ ...current, [key]: value }));
  const firstEpic = schedule?.days.flatMap(day => day.steps).find(step => step.key === "epic");
  const epicCost = epicBonusStage1Info(firstEpic?.level ?? level).maplePoint;
  const winterKeys = new Set(schedule?.days.flatMap(day => day.steps.filter(step => step.winterBonus).map(step => step.key)));
  const parkWinter = winterKeys.has("monsterPark") || winterKeys.has("extreme");

  return <section className="drone-contents" aria-labelledby="drone-contents-title">
    <div className="pb-exp-section-title"><h3 id="drone-contents-title">일일 퀘스트·몬스터파크도 같이 할 때</h3><span>오늘부터 12/16까지 {dayCount}일</span></div>
    <div className="drone-contents-grid">
      <div className="drone-content-field">
        <label className="drone-field"><span className="drone-check"><input id="drone-plan-daily" type="checkbox" checked={contents.daily} onChange={event => set("daily", event.target.checked)} /> 일일 퀘스트</span>
          <small>Lv.200부터 아케인리버 6개 지역 중 열린 곳의 퀘스트를 합쳐요. Lv.260부터는 그란디스 퀘스트를 합쳐요.</small>
        </label>
        {level < DRONE_CONTENT_MIN_LEVEL.daily && <p>일일 퀘스트·몬스터파크는 Lv.200부터 계산해요.</p>}
      </div>
      {([
        ["parkWeekday", "몬스터파크 하루", "하루 무료 2판"],
        ["parkSunday", "몬스터파크 일요일", "일요일은 경험치 1.5배"],
      ] as const).map(([key, label, help]) => <label className="drone-field" key={key} htmlFor={`drone-plan-${key}`}>
        <span>{label}</span>
        <div><input id={`drone-plan-${key}`} type="number" min="0" max="7" step="1" inputMode="numeric"
          value={contents[key]} onChange={event => set(key, event.target.value)} onBlur={() => set(key, String(clampParkRuns(contents[key])))} /><b>판</b></div>
        <small>{help}</small>
      </label>)}
      {(["extreme", "epic"] as const).map(key => <div className="drone-content-field" key={key}>
        <div className="drone-field">
          <label className="drone-check"><input id={`drone-plan-${key}`} type="checkbox" checked={contents[key]} onChange={event => set(key, event.target.checked)} /> {labels[key]}</label>
          <small>주 1회 · 목요일 0시에 다시 열려요.</small>
          <label className="drone-check"><input id={`drone-plan-${key}Done`} type="checkbox" checked={contents[`${key}Done`]} disabled={!contents[key]}
            onChange={event => set(`${key}Done`, event.target.checked)} /> 이번 주는 이미 했어요</label>
        </div>
        {level < DRONE_CONTENT_MIN_LEVEL[key] && <p>{labels[key]}{key === "epic" ? "은" : "는"} Lv.260부터 계산해요.</p>}
        {key === "epic" && <label className="field drone-epic-mult" htmlFor="drone-content-epic-mult">
          <span>에픽 던전 보상 배수</span>
          <select id="drone-content-epic-mult" value={contents.epicMult} onChange={event => set("epicMult", event.target.value)}>
            <option value="1">보너스 없음 (1배 · 0 메이플포인트)</option>
            <option value="5">EXP 1단계 (합 5배, 흔히 4배 · {number(epicCost)} 메이플포인트)</option>
            <option value="9">EXP 2단계 (합 9배, 흔히 8배 · {number(epicCost * 4)} 메이플포인트)</option>
          </select>
        </label>}
      </div>)}
    </div>
    <details className="drone-more">
      <summary>추가 경험치</summary>
      <div className="drone-more-body">
        <label className="field drone-winter-choice" htmlFor="drone-plan-winter">
          <span>윈터 파워업</span>
          <select id="drone-plan-winter" value={contents.winterProgress} onChange={event => set("winterProgress", event.target.value)}>
            <option value="0">아직 안 받았어요</option>
            <option value="1">카운트다운 1~4번 참여했어요</option>
            <option value="5">카운트다운 5번 이상 참여했어요</option>
          </select>
          <small>1번부터 몬스터파크·익스트림 +25%, 5번부터 일일 퀘스트도 +25%예요.</small>
        </label>
        {([
          ["monsterParkBonusPct", "몬스터파크 추가 경험치", 50, "따로 받는 보너스만 넣어요. 익스트림에도 붙어요."],
          ["epicBonusPct", "에픽 던전 추가 경험치", 200, "따로 받는 보너스만 넣어요."],
        ] as const).map(([key, label, max, help]) => <label className="drone-field" key={key} htmlFor={`drone-plan-${key}`}>
          <span>{label}</span>
          <div><input id={`drone-plan-${key}`} type="number" min="0" max={max} step="5" inputMode="decimal"
            value={contents[key]} onChange={event => set(key, event.target.value)} /><b>%</b></div>
          <small>{help}</small>
        </label>)}
      </div>
    </details>
    {schedule && <div className="drone-plan-results">
      <section aria-labelledby="drone-plan-total">
        <h4 id="drone-plan-total">출처별 기간 합계</h4>
        <p className="drone-contents-note">남은 드론을 모두 쓸 때예요.</p>
        <ul className="drone-plan-totals">
          {sources.filter(key => schedule.totals[key].runs > 0).map(key => <li key={key}>
            {key !== "drone" && <SourceIcon id={key === "daily" ? "grandis" : key} />}
            <span>{labels[key]}</span><strong>+{schedule.totals[key].levels.toFixed(2)}레벨</strong><small>{experience(schedule.totals[key].raw)} EXP</small>
          </li>)}
        </ul>
      </section>
      <section aria-labelledby="drone-plan-dates">
        <h4 id="drone-plan-dates">날짜별 계획과 근거</h4>
        <p className="drone-contents-note">날짜를 누르면 그날의 경험치 계산을 볼 수 있어요.</p>
        {(parkWinter || winterKeys.has("daily")) && <p className="drone-contents-note">
          윈터 파워업 적용 · {[parkWinter ? "몬스터파크·익스트림 +25%" : "", winterKeys.has("daily") ? "일일 퀘스트 +25%" : ""].filter(Boolean).join(" · ")}
        </p>}
        <div className="drone-plan-days">{schedule.days.map(day => <DayPlan key={day.date} day={day} />)}</div>
      </section>
    </div>}
  </section>;
}
