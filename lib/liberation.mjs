import { addDays, dayNumber } from "./challengers-calendar.mjs";

export const STAGES = [
  { key: "von-leon", name: "반 레온", cost: 500 },
  { key: "arkarium", name: "아카이럼", cost: 500 },
  { key: "magnus", name: "매그너스", cost: 500 },
  { key: "lotus", name: "스우", cost: 1000 },
  { key: "damien", name: "데미안", cost: 1000 },
  { key: "will", name: "윌", cost: 1000 },
  { key: "lucid", name: "루시드", cost: 1000 },
  { key: "verus-hilla", name: "진 힐라", cost: 1000 },
];

export const BOSSES = [
  { key: "lotus", name: "스우", modes: { normal: 10, hard: 50, extreme: 50 } },
  { key: "damien", name: "데미안", modes: { normal: 10, hard: 50 } },
  { key: "lucid", name: "루시드", modes: { easy: 15, normal: 20, hard: 65 } },
  { key: "will", name: "윌", modes: { easy: 15, normal: 25, hard: 75 } },
  { key: "dusk", name: "더스크", modes: { normal: 20, chaos: 65 } },
  { key: "verus-hilla", name: "진 힐라", modes: { normal: 45, hard: 90 } },
  { key: "darknell", name: "듄켈", modes: { normal: 25, hard: 75 } },
];
export const BLACK_MAGE = { key: "black-mage", name: "검은 마법사", reward: 600 };

const cost = stages => stages.reduce((sum, stage) => sum + stage.cost, 0);
export const TRACE_LIMIT = cost(STAGES);
export const PLAN_DAYS = 1500;
const partySize = n => Number.isInteger(n) && n >= 1 && n <= 6 ? n : 1;

export function initialLiberation() {
  return restoreLiberation(null);
}

export function restoreLiberation(value) {
  const bosses = {};
  for (const { key, modes } of BOSSES) {
    const entry = value?.bosses?.[key];
    const mode = entry?.mode;
    bosses[key] = {
      mode: mode === "none" || (typeof mode === "string" && Object.hasOwn(modes, mode)) ? mode : "normal",
      party: partySize(entry?.party),
      done: entry?.done === true,
    };
  }
  const mage = value?.blackMage;
  const traces = value?.traces;
  return {
    stage: STAGES.some(s => s.key === value?.stage) ? value.stage : STAGES[0].key,
    traces: Number.isInteger(traces) && traces >= 0 && traces <= TRACE_LIMIT ? traces : 0,
    pass: value?.pass === true,
    bosses,
    blackMage: { on: mage?.on !== false, party: partySize(mage?.party), done: mage?.done === true },
  };
}

// 한국 날짜의 0번 날(1970-01-01)이 목요일이다. 시즌 밖에서도 같은 기준을 쓴다.
export function liberationOnDate(input, savedDate, date) {
  const saved = dayNumber(savedDate);
  const sameWeek = saved !== null && Math.floor(saved / 7) === Math.floor(dayNumber(date) / 7);
  const sameMonth = saved !== null && savedDate.slice(0, 7) === date.slice(0, 7);
  if (sameWeek && sameMonth) return input;
  const next = restoreLiberation(input);
  if (!sameWeek) for (const boss of Object.values(next.bosses)) boss.done = false;
  if (!sameMonth) next.blackMage.done = false;
  return next;
}

export function traceReward(amount, party, pass, date) {
  const triple = pass && date >= "2026-12-17" && date <= "2027-03-17";
  return Math.floor(amount / party) * (triple ? 3 : 1);
}

export function planLiberation(input, date, { skipThisMonth = false } = {}) {
  const start = dayNumber(date);
  if (start === null) throw new RangeError("invalidDate");
  const { stage, traces, pass, bosses, blackMage } = restoreLiberation(input);
  const index = STAGES.findIndex(s => s.key === stage);
  // 이미 낸 단계 비용은 보유 흔적에서 또 빼지 않는다.
  const target = cost(STAGES.slice(index));
  const first = cost(STAGES.slice(index, 4));
  const need = Math.max(0, target - traces);
  let week = 0, remainingWeek = 0;
  for (const { key, modes } of BOSSES) {
    const { mode, party, done } = bosses[key];
    const amount = Math.floor((modes[mode] ?? 0) / party);
    week += amount;
    if (!done) remainingWeek += amount;
  }
  const month = blackMage.on ? Math.floor(BLACK_MAGE.reward / blackMage.party) : 0;
  const weekly = traceReward(week, 1, pass, date);
  const monthly = traceReward(month, 1, pass, date);
  let total = traces;
  let firstDate = first > 0 && total >= first ? date : null;
  const ledger = [];
  const result = (end, days) => ({ date: end, days, need, weekly, monthly, firstDate, ledger });
  if (!need) return result(date, 0);
  if (!week && !month) return result(null, null);

  for (let days = 0; days <= PLAN_DAYS; days++) {
    const day = addDays(date, days);
    const weeklyBase = days === 0 ? remainingWeek : (start + days) % 7 === 0 ? week : 0;
    const mageDue = days === 0 ? !skipThisMonth && !blackMage.done : day.endsWith("-01");
    const mageBase = mageDue ? month : 0;
    if (!weeklyBase && !mageBase) continue;
    const gain = traceReward(weeklyBase + mageBase, 1, pass, day);
    total = Math.min(TRACE_LIMIT, total + gain);
    ledger.push({ date: day, gain, total, blackMage: mageBase > 0 });
    if (!firstDate && first > 0 && total >= first) firstDate = day;
    if (total >= target) return result(day, days);
  }
  return result(null, null);
}

export function compareThisMonth(input, date) {
  const state = restoreLiberation(input);
  if (!state.blackMage.on || state.blackMage.done) return null;
  const next = addDays(date.slice(0, 8) + "01", 31);
  const deadline = addDays(next.slice(0, 8) + "01", -1);
  const kill = planLiberation(state, date).date;
  const skip = planLiberation(state, date, { skipThisMonth: true }).date;
  return { deadline, kill, skip, days: kill && skip ? dayNumber(skip) - dayNumber(kill) : null };
}
