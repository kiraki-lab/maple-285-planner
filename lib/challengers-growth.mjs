import {
  itemConversionRequiredExperience, monsterParkRawForLevel, huntLevelFactor,
  HUNT_SPAWNS_PER_30MIN, HUNT_MOBS_PER_SPAWN,
} from "./exp-tables.ts";
import { MOB_BASE_EXP } from "./personal-data.mjs";
import { addDays, dayNumber } from "./challengers-calendar.mjs";
import { expUnits } from "./challengers-score.mjs";

const LIMIT = 1000;
const SCALE = 100000n;

function position(input) {
  const level = input?.level;
  if (!Number.isInteger(level) || level < 260 || level > 299) return null;
  const units = expUnits(input.exp);
  return units === null ? null : { level, units };
}

function distance(from, to) {
  return (to.level - from.level) * Number(SCALE) + to.units - from.units;
}

// Work in 1/100000 EXP and retain the observation period as a denominator.
// An exact arrival on day N must not become day N+1 after rounding.
function rawBetween(from, to, required) {
  let raw = 0n;
  for (let level = from.level; level <= to.level; level++) {
    const start = level === from.level ? from.units : 0;
    const end = level === to.level ? to.units : Number(SCALE);
    if (end > start) raw += BigInt(required(level)) * BigInt(end - start);
  }
  return raw;
}

function firstArrival(date, needed, gainForDay) {
  let gained = 0n;
  for (let days = 0; days <= LIMIT; days++) {
    if (gained >= needed) return { date: addDays(date, days), days, unreachableBy: null };
    if (days < LIMIT) gained += gainForDay(gained);
  }
  return { date: null, days: null, unreachableBy: addDays(date, LIMIT) };
}

export function predictSpeed({ previous, current, target }, required = itemConversionRequiredExperience) {
  const from = position(previous);
  const now = position(current);
  const goal = position(target);
  if (!from || !now || !goal) return { error: "invalidPosition" };
  const then = dayNumber(previous.date);
  const today = dayNumber(current.date);
  if (then === null || today === null) return { error: "invalidDate" };
  const elapsed = today - then;
  const change = distance(from, now);
  if (elapsed < 0 || change < 0) return { error: "swapped" };
  if (!elapsed || !change) return { error: "noProgress" };

  const earned = rawBetween(from, now, required);
  const denominator = SCALE * BigInt(elapsed);
  const needed = rawBetween(now, goal, required) * BigInt(elapsed);
  return {
    dailyExp: Number(earned / denominator) + Number(earned % denominator) / Number(denominator),
    warnings: change >= 3 * Number(SCALE) * elapsed ? ["suspiciousSpeed"] : [],
    ...firstArrival(current.date, needed, () => earned),
  };
}

function routineExp(level, parkRuns, huntHalfHours) {
  // Same-level mobs, recalculated at the start of each day.
  const hunt = HUNT_SPAWNS_PER_30MIN * HUNT_MOBS_PER_SPAWN * MOB_BASE_EXP[level] * huntLevelFactor(0);
  return parkRuns * monsterParkRawForLevel(level) + huntHalfHours * hunt;
}

export function predictRoutine({ current, target, parkRuns, huntHalfHours }, required = itemConversionRequiredExperience) {
  const flags = {
    approximate: true,
    warnings: ["noWorldMultiplier", "noDoping", "noWeeklyContent", "noBurningBeyondMax"],
  };
  const now = position(current);
  const goal = position(target);
  if (!now || !goal) return { ...flags, error: "invalidPosition" };
  if (dayNumber(current.date) === null) return { ...flags, error: "invalidDate" };
  if (!Number.isInteger(parkRuns) || parkRuns < 0 || parkRuns > 7 ||
      !Number.isInteger(huntHalfHours) || huntHalfHours < 0 || huntHalfHours > 48) {
    return { ...flags, error: "invalidRoutine" };
  }

  const needed = rawBetween(now, goal, required);
  let level = now.level;
  let next = BigInt(required(level)) * (SCALE - BigInt(now.units));
  const arrival = firstArrival(current.date, needed, gained => {
    while (gained >= next && level < goal.level) {
      level++;
      next += BigInt(required(level)) * SCALE;
    }
    return BigInt(routineExp(level, parkRuns, huntHalfHours)) * SCALE;
  });
  return { ...flags, ...arrival };
}
