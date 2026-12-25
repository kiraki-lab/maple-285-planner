import { MAX_LEVEL, MISSION_START, RULES_VERSION, TIERS, BOSS_MISSIONS, SEASON_MISSIONS, WEEKLY } from "./challengers-s5-data.mjs";
import { addDays, dayNumber, weekOf } from "./challengers-calendar.mjs";
import { expUnits } from "./challengers-score.mjs";
import { PASS_REWARDS } from "./challengers-exp-plan.mjs";
import { EXTRA_GRANTS, ITEM_END_HOUR, snowWeekOf, sourceSettings } from "./challengers-exp-sources.mjs";

export const SAVED_INPUT_KEY = "maple-challengers-s5-v1";

export { DVA_HUNT_END } from "./challengers-s5-data.mjs";
// Leave enough room for every free and EXP pass grant before items are spent.
const grants = new Map(Object.entries(EXTRA_GRANTS));
for (const rewards of [PASS_REWARDS.free, PASS_REWARDS.exp]) {
  for (const [item, count] of Object.values(rewards)) grants.set(item, (grants.get(item) ?? 0) + count);
}
export const maxOwned = key => key === "hyperPotion284" ? 1 : Number.MAX_SAFE_INTEGER - (grants.get(key) ?? 0);
export const EXP_RULES = Object.freeze({
  goal: 285, burningCap: 284, burningExtra: 1, worldFactor: 1.5,
  huntMinutes: 30, couponFactor: 4, maxSaunaHours: 48, maxExtraPct: 1000,
  maxPoints: 500, maxPassLevel: 30, potionMin: 200, potionLow: 269, potionHigh: 279,
  normalSpeed: 1, fastSpeed: 2, itemEndHour: String(ITEM_END_HOUR).padStart(2, "0"), defaultExtraPct: 0,
});

export const OBSERVATION_DAYS = Object.freeze([1, 3, 7]);
export const kstToday = (now = Date.now()) => new Date(now + 9 * 3600_000).toISOString().slice(0, 10);
export const kstTime = (now = Date.now()) => new Date(now + 9 * 3600_000).toISOString().slice(11, 19);

const record = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const integer = (value, min, max, fallback) =>
  Number.isInteger(value) && value >= min && value <= max ? value : fallback;
function percent(value, fallback) {
  const units = expUnits(value);
  return units === null ? fallback : units / 1000;
}

const fieldItems = ["frozenCrystal", "frigidCrystal", "booster"];
const hasSources = plan => ["daily", "weekly", "events"].some(key => Object.hasOwn(plan, key)) ||
  fieldItems.some(key => Object.hasOwn(record(plan.owned), key));

// 옛 입력을 그대로 저장하면 기존 키와 계산을 유지한다. 새 탭을 처음 열 때만 새 기본 일과를 켠다.
export function editorExpPlan(saved, today = kstToday()) {
  const legacy = Object.prototype.propertyIsEnumerable.call(saved, "expPlan") && !hasSources(saved.expPlan);
  return restoreExpPlan(saved.expPlan, today, legacy ? "legacy" : "editor");
}

function restoreExpPlan(value, today, mode = "storage") {
  const plan = record(value);
  const owned = record(plan.owned);
  const amount = (value, max) => Number.isFinite(value) && value >= 0 && value <= max ? value : 0;
  const count = key => integer(owned[key], 0, maxOwned(key), 0);
  const base = {
    huntPctPer30: Number.isFinite(plan.huntPctPer30) && plan.huntPctPer30 > 0 ? plan.huntPctPer30 : null,
    extraExpPct: amount(plan.extraExpPct, EXP_RULES.maxExtraPct),
    saunaHoursPerWeek: amount(plan.saunaHoursPerWeek, EXP_RULES.maxSaunaHours),
    burning: plan.burning !== false,
    expPass: plan.expPass === true,
    challengersBonus: plan.challengersBonus !== false,
    pointsPerWeek: integer(plan.pointsPerWeek, 0, EXP_RULES.maxPoints, EXP_RULES.maxPoints),
    passLevel: integer(plan.passLevel, 0, EXP_RULES.maxPassLevel, 0),
    useBlueberryAfter285: plan.useBlueberryAfter285 === true,
    owned: {
      blueberry: count("blueberry"), adv: count("adv"), sauna: count("sauna"), coupon4x: count("coupon4x"),
      potion269: count("potion269"), potion279: count("potion279"), hyperPotion284: count("hyperPotion284"),
    },
  };
  if (mode === "storage" && !hasSources(plan)) return base;
  const settings = sourceSettings(mode === "legacy" ? {
    daily: { grandis: false }, weekly: { epicDungeon: false },
    events: { passBoosters: false, dvaHunt: false, snowRush: false },
  } : plan);
  const day = today < MISSION_START ? MISSION_START : today;
  const week = weekOf(day);
  const { weekly, events: { snowRush, whiteArcus } } = settings;
  if (weekly.skipWeek !== week) weekly.skipWeek = 0;
  if (snowRush.skipWeek !== snowWeekOf(day)) snowRush.skipWeek = 0;
  if (whiteArcus.week && whiteArcus.week !== week) whiteArcus.thisWeek = 0;
  whiteArcus.week = whiteArcus.thisWeek > 0 && week <= WEEKLY.maxWeeks ? week : 0;
  return { ...base, ...settings, owned: { ...base.owned,
    frozenCrystal: count("frozenCrystal"), frigidCrystal: count("frigidCrystal"), booster: count("booster") } };
}

function selected(ids, rows) {
  if (!Array.isArray(ids)) return [];
  const known = new Set(rows.map(row => row.id));
  return [...new Set(ids.filter(id => known.has(id)))];
}

function restoreWeeks(input, week) {
  const weeks = {};
  for (let n = 1; n <= Math.min(week, WEEKLY.maxWeeks); n++) {
    const entry = record(input[n]);
    const weeklyDone = entry.weeklyDone === true;
    const passUsed = !weeklyDone && n < week && n < WEEKLY.maxWeeks && entry.passUsed === true;
    if (weeklyDone || passUsed) weeks[n] = { weeklyDone, passUsed };
  }
  return weeks;
}

// Rules revisions retain recognized input IDs. Never restore a computed result.
export function merge(saved, today = kstToday()) {
  const input = record(saved);
  const character = record(input.character);
  const speed = record(input.speed);
  const routine = record(input.routine);
  const bossSkips = selected(input.bossSkips, BOSS_MISSIONS);
  const prevDate = dayNumber(speed.prevDate) !== null ? speed.prevDate
    : OBSERVATION_DAYS.includes(speed.daysAgo) ? addDays(today, -speed.daysAgo) : null;
  const restored = {
    character: { level: integer(character.level, 1, MAX_LEVEL, 260), exp: percent(character.exp, 0) },
    expPlan: restoreExpPlan(input.expPlan, today),
    goal: TIERS.some(tier => tier.id === input.goal) ? input.goal : "bronze",
    // 공지 819: 높은 난이도를 잡으면 같은 보스의 낮은 난이도 미션도 완료된다. 옛 저장값의 끔은 쓰지 않는다.
    lowerDifficulty: "include",
    speed: {
      prevLevel: integer(speed.prevLevel, 260, MAX_LEVEL, null),
      prevExp: percent(speed.prevExp, null),
      prevDate,
    },
    routine: {
      mode: routine.mode === "routine" ? "routine" : "speed",
      parkRuns: integer(routine.parkRuns, 0, 7, 0),
      huntHalfHours: integer(routine.huntHalfHours, 0, 48, 0),
    },
    bossClears: selected(input.bossClears, BOSS_MISSIONS).filter(id => !bossSkips.includes(id)),
    bossSkips,
    seasonDone: selected(input.seasonDone, SEASON_MISSIONS),
    weeks: restoreWeeks(record(input.weeks), weekOf(today)),
    rulesVersion: RULES_VERSION,
  };
  // Old records round-trip with their original keys until the editor supplies expPlan.
  if (!Object.prototype.propertyIsEnumerable.call(input, "expPlan") &&
      (!input.expPlan || JSON.stringify(restored.expPlan) === JSON.stringify(restoreExpPlan(undefined, today)))) {
    Object.defineProperty(restored, "expPlan", { enumerable: false });
  }
  return restored;
}

function decode(text) {
  try {
    return record(JSON.parse(text));
  } catch {
    return {};
  }
}

export function parse(text, today = kstToday()) {
  return merge(decode(text), today);
}

// Persist only time-sensitive repairs so a reload next week cannot revive rejected checks.
// Preserve unrelated fields and leave malformed JSON untouched.
export function repairSaved(text, restored) {
  const saved = decode(text);
  const speed = record(saved.speed);
  let changed = false;
  if (Object.hasOwn(speed, "daysAgo")) {
    delete speed.daysAgo;
    speed.prevDate = restored.speed.prevDate;
    changed = true;
  }
  if (Object.entries(record(saved.weeks)).some(([key, entry]) =>
    (entry?.weeklyDone === true && !restored.weeks[key]?.weeklyDone) ||
    (entry?.passUsed === true && !restored.weeks[key]?.passUsed))) {
    saved.weeks = restored.weeks;
    changed = true;
  }
  // Only repair the week markers. Keep the owner's other inputs and unknown keys intact.
  const plan = record(saved.expPlan);
  const clean = restored.expPlan;
  function repairMarker(source, key, value) {
    if (value === undefined || source[key] === value || (!value && !Object.hasOwn(source, key))) return;
    source[key] = value;
    changed = true;
  }
  repairMarker(record(plan.weekly), "skipWeek", clean?.weekly?.skipWeek);
  repairMarker(record(plan.events?.snowRush), "skipWeek", clean?.events?.snowRush?.skipWeek);
  const white = record(plan.events?.whiteArcus);
  repairMarker(white, "thisWeek", clean?.events?.whiteArcus?.thisWeek);
  repairMarker(white, "week", clean?.events?.whiteArcus?.week);
  return changed ? JSON.stringify(saved) : null;
}

export const serialize = (input, today = kstToday()) => JSON.stringify(merge(input, today));
