import { DRONE_CHARGE_DATES, DRONE_EVENT_END, DRONE_TARGET_MAX, DRONE_WEEKLY_CHARGE } from "./drone-data.mjs";
import { nextDroneLevel } from "./drone-burning.mjs";
import { clampDroneCount, simulateDroneCharacter } from "./drone-planner.mjs";
import { droneArcaneDailyRaw } from "./drone-under-200.mjs";
import { addDay, dailyQuestRawWithBonus, diffDays, isValidDay, weekday, weeklyEpicRawWithBonus, weeklyExtremeRawWithBonus } from "./main-planner.mjs";

export const DRONE_CONTENT_MIN_LEVEL = Object.freeze({ daily: 200, monsterPark: 200, extreme: 260, epic: 260 });
export const DRONE_LAST_CHARGE = DRONE_CHARGE_DATES.at(-1);
export const DRONE_PLAN_SOURCES = Object.freeze(["drone", "daily", "monsterPark", "extreme", "epic"]);

const WINTER_START = "2026-11-19";
const WINTER_END = "2026-12-30";
const WINTER_BONUS = 25;

export function winterPowerUpAt(date, progress) {
  const inPeriod = date >= WINTER_START && date <= WINTER_END;
  return {
    park: inPeriod && progress >= 1 ? WINTER_BONUS : 0,
    daily: inPeriod && progress >= 5 ? WINTER_BONUS : 0,
  };
}

export function dronePlanDays(today) {
  if (!isValidDay(today)) return 0;
  const start = today < DRONE_CHARGE_DATES[0] ? DRONE_CHARGE_DATES[0] : today;
  return Math.max(0, diffDays(DRONE_EVENT_END, start) + 1);
}

const bonus = (value, max) => Math.min(max, Math.max(0, Number(value) || 0));
export const clampParkRuns = value => Math.min(7, clampDroneCount(value));
const movement = (before, after) => after.level - before.level + (after.percent - before.percent) / 100;

function datesFor(today, options, availableDrones) {
  const start = today < DRONE_CHARGE_DATES[0] ? DRONE_CHARGE_DATES[0] : today;
  const lastCharge = start < DRONE_LAST_CHARGE && availableDrones >= DRONE_WEEKLY_CHARGE ? DRONE_WEEKLY_CHARGE : 0;
  const weekdayRuns = clampParkRuns(options.parkWeekday);
  const sundayRuns = clampParkRuns(options.parkSunday);
  const days = Array.from({ length: dronePlanDays(today) }, (_, index) => {
    const date = addDay(start, index);
    const day = weekday(date);
    const weekly = index === 0 || day === 4;
    const sundayKind = day === 0 ? "normal" : "none";
    const winter = winterPowerUpAt(date, Number(options.winterProgress));
    return {
      date, day, charge: lastCharge > 0 && date === DRONE_LAST_CHARGE,
      parkRuns: day === 0 ? sundayRuns : weekdayRuns,
      sundayKind, winter,
      parkBonus: bonus(options.monsterParkBonusPct, 50) + winter.park,
      extreme: options.extreme && weekly,
      epic: options.epic && weekly,
      extremeDone: index === 0 && options.extremeDone,
      epicDone: index === 0 && options.epicDone,
    };
  });
  return { days, lastCharge, todayStock: availableDrones - lastCharge };
}

function baseDaily(mainContext, level) {
  return level < 260 ? droneArcaneDailyRaw(level) : mainContext.routineRaw({ level, runs: 0, sundayKind: "none", grandis: true }).grandis;
}

function runSchedule({ plan, droneInput, contents, mainContext, schedule, drones, trace = false, upperDaily }) {
  const { tables } = droneInput;
  const epicMult = [1, 5, 9].includes(Number(contents.epicMult)) ? Number(contents.epicMult) : 1;
  const epicBonus = bonus(contents.epicBonusPct, 200);
  const deferred = Math.min(schedule.lastCharge, Math.max(0, drones - schedule.todayStock));
  let position = { level: plan.all.startLevel, exp: plan.all.startExp, required: plan.all.startRequired, percent: plan.all.startPercent };
  // 표시용 입력 %가 아닌 실제 시작 EXP를 기준으로 레벨 증가분을 합산한다.
  position.percent = position.required ? position.exp / position.required * 100 : 0;
  const totals = trace ? Object.fromEntries(DRONE_PLAN_SOURCES.map(key => [key, { raw: 0, levels: 0, runs: 0 }])) : null;
  const days = [];
  const canRun = key => position.level >= DRONE_CONTENT_MIN_LEVEL[key] && position.level < DRONE_TARGET_MAX && position.required > 0;

  for (const [index, day] of schedule.days.entries()) {
    const start = position;
    const steps = [];
    const missed = [];
    const record = (before, step) => {
      if (!trace) return;
      const total = totals[step.key];
      total.raw += step.raw;
      total.levels += movement(before, position);
      total.runs += step.runs;
      const last = steps.at(-1);
      if (last?.key === step.key && last.level === step.level) {
        last.runs += step.runs;
        last.raw += step.raw;
      } else steps.push(step);
    };
    const gain = (key, raw, recipe) => {
      if (!(raw > 0)) return;
      const before = position;
      let { level, exp, required } = position;
      exp += raw;
      while (required > 0 && exp >= required) {
        exp -= required;
        level = nextDroneLevel(level, droneInput.burning);
        required = level < DRONE_TARGET_MAX ? tables.required(level) : 0;
      }
      position = { level, exp: required ? exp : 0, required, percent: required ? exp / required * 100 : 0 };
      record(before, { key, level: before.level, raw, runs: 1, ...recipe });
    };

    const allotted = index === 0 ? drones - deferred : day.charge ? deferred : 0;
    if (allotted > 0 && position.level < DRONE_TARGET_MAX) {
      const before = position;
      const result = simulateDroneCharacter({ ...droneInput, level: position.level, percent: 0, startRaw: position.exp,
        field: plan.all.field, drones: allotted, targetLevel: DRONE_TARGET_MAX });
      position = { level: result.level, exp: result.exp, required: result.required, percent: result.percent };
      if (trace) for (const row of result.rows) {
        if (row.drones <= 0) continue;
        steps.push({ key: "drone", level: row.level, mobLevel: row.mobLevel, raw: row.drones * row.perDrone, baseRaw: row.perDrone, runs: row.drones, approximate: row.approximate });
        totals.drone.raw += row.drones * row.perDrone;
        totals.drone.runs += row.drones;
      }
      if (trace) totals.drone.levels += movement(before, position);
    }

    if (contents.daily) {
      if (canRun("daily")) {
        const baseRaw = upperDaily?.[position.level] ?? baseDaily(mainContext, position.level);
        const boosted = dailyQuestRawWithBonus(baseRaw, day.winter.daily);
        gain("daily", position.level < 260 ? Math.floor(boosted) : boosted, { baseRaw, winterBonus: day.winter.daily });
      } else if (trace && position.level < DRONE_CONTENT_MIN_LEVEL.daily) missed.push({ key: "daily", reason: "level" });
    }

    if (trace && day.parkRuns > 0 && position.level < DRONE_CONTENT_MIN_LEVEL.monsterPark) missed.push({ key: "monsterPark", reason: "level" });
    for (let run = 0; run < day.parkRuns && canRun("monsterPark"); run += 1) {
      const { level } = position;
      const raw = mainContext.routineRaw({ level, runs: 1, grandis: false, sundayKind: day.sundayKind, monsterParkBonusPct: day.parkBonus }).monsterPark;
      const baseRaw = trace ? mainContext.routineRaw({ level, runs: 1, grandis: false, sundayKind: "none" }).monsterPark : 0;
      gain("monsterPark", raw, { baseRaw, sunday: day.sundayKind === "normal", personalBonus: day.parkBonus - day.winter.park, winterBonus: day.winter.park });
    }

    for (const key of ["extreme", "epic"]) {
      if (!day[key]) continue;
      if (day[`${key}Done`]) {
        if (trace) missed.push({ key, reason: "done" });
        continue;
      }
      if (!canRun(key)) {
        if (trace && position.level < DRONE_CONTENT_MIN_LEVEL[key]) missed.push({ key, reason: "level" });
        continue;
      }
      const { level } = position;
      const baseRaw = trace ? mainContext.weeklyRaw({ level, epicMult: 1 })[key] : 0;
      if (key === "extreme") {
        gain(key, weeklyExtremeRawWithBonus(mainContext, level, epicMult, day.parkBonus),
          { baseRaw, personalBonus: day.parkBonus - day.winter.park, winterBonus: day.winter.park });
      } else {
        gain(key, weeklyEpicRawWithBonus(mainContext, level, epicMult, epicBonus), { baseRaw, epicMult, personalBonus: epicBonus });
      }
    }
    if (trace) days.push({ date: day.date, day: day.day, start, end: position, steps, missed, winter: day.winter, allotted, charged: day.charge ? deferred : 0 });
  }
  return { ...position, days, totals };
}

function firstMatch(high, accepts) {
  let low = 0;
  while (low < high) {
    const middle = low + Math.floor((high - low) / 2);
    if (accepts(middle)) high = middle;
    else low = middle + 1;
  }
  return low;
}

export function planDroneContents({ plan, droneInput, contents, mainContext, today }) {
  const dronesOnly = plan.toTarget.reachedTarget ? plan.toTarget.used : Infinity;
  const schedule = datesFor(today, contents, plan.drones);
  const active = schedule.days.some(day => contents.daily || day.parkRuns > 0 || contents.extreme || contents.epic);
  if (!active) return { active: false, all: plan.all, needed: dronesOnly, dayCount: schedule.days.length };

  const args = { plan, droneInput, contents, mainContext, schedule };
  const all = runSchedule({ ...args, drones: plan.drones, trace: true });
  const target = plan.toTarget.targetLevel;
  const reaches = (drones, upperDaily) => runSchedule({ ...args, drones, upperDaily }).level >= target;
  const high = Math.min(dronesOnly, Number.MAX_SAFE_INTEGER);
  if (!reaches(high)) return { active, all, needed: Infinity, dayCount: schedule.days.length };
  let needed = firstMatch(high, reaches);

  if (contents.daily) {
    // 기존 그란디스 표는 일부 레벨(특히 280 경계)에서 절대 EXP가 줄어든다.
    // 감소를 없앤 낙관적 표로 도달 가능한 하한을 구하고, 하한부터 원래 표로 최초 성공을 확인한다.
    const upper = {};
    let highest = 0;
    for (let level = DRONE_CONTENT_MIN_LEVEL.daily; level < DRONE_TARGET_MAX; level += 1) {
      highest = Math.max(highest, baseDaily(mainContext, level));
      upper[level] = highest;
    }
    const lower = firstMatch(needed, drones => reaches(drones, upper));
    for (let drones = lower; drones < needed; drones += 1) {
      if (reaches(drones)) {
        needed = drones;
        break;
      }
    }
  }
  return { active, all, needed, dayCount: schedule.days.length };
}
