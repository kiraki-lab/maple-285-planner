import { MISSION_START, MISSION_END, WEEKLY } from "./challengers-s5-data.mjs";

const DAY_MS = 86_400_000;

// The caller supplies a KST date. UTC is just the integer day axis.
export function dayNumber(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const ms = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== date) return null;
  return ms / DAY_MS;
}

function requireDay(date) {
  const day = dayNumber(date);
  if (day === null) throw new RangeError("invalidDate");
  return day;
}

export function addDays(date, days) {
  if (!Number.isInteger(days)) throw new RangeError("invalidDays");
  const result = new Date((requireDay(date) + days) * DAY_MS).toISOString();
  if (result[4] !== "-") throw new RangeError("invalidDate");
  return result.slice(0, 10);
}

export function weekOf(date) {
  const day = requireDay(date);
  if (date < MISSION_START) return 0;
  if (date > MISSION_END) return WEEKLY.maxWeeks + 1;
  return 1 + Math.floor((day - requireDay(MISSION_START)) / 7);
}

export function weekRange(week) {
  if (!Number.isInteger(week) || week < 1 || week > WEEKLY.maxWeeks) return null;
  const start = addDays(MISSION_START, (week - 1) * 7);
  return { start, end: addDays(start, 6) };
}

export function weeklyRewards(weeklyDone, passUsed) {
  if (![weeklyDone, passUsed].every(n => Number.isInteger(n) && n >= 0)) {
    throw new RangeError("invalidCount");
  }
  const completed = Math.min(WEEKLY.maxWeeks, weeklyDone + Math.min(WEEKLY.maxPasses, passUsed));
  return { completed, coins: completed * WEEKLY.coins };
}

// A pass is recorded against the missed week, never the purchase week.
export function weeklyProgress(date, weeks = {}) {
  const week = weekOf(date);
  const active = weekRange(week) !== null;
  let weeklyDone = 0;
  let passUsed = 0;
  let missed = 0;
  for (let n = 1; n <= Math.min(week, WEEKLY.maxWeeks); n++) {
    if (weeks[n]?.weeklyDone === true) weeklyDone++;
    else if (n < week) {
      if (weeks[n]?.passUsed === true && n < WEEKLY.maxWeeks) passUsed++;
      else missed++;
    }
  }
  const available = active ? Math.min(missed, WEEKLY.maxPasses - passUsed) : 0;
  return { week, weeklyDone, passUsed, missed, available, ...weeklyRewards(weeklyDone, passUsed) };
}
