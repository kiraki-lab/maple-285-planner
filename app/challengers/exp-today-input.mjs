import { weekOf } from "../../lib/challengers-calendar.mjs";
import { editCount, weekSchedule } from "../../lib/challengers-exp-edits.mjs";
import { extremeRaw, PARK, PARK_QUEST_RUNS } from "../../lib/challengers-exp-sources.mjs";
import { itemConversionRequiredExperience as required } from "../../lib/exp-tables.ts";
import { bestUseOrder } from "../../lib/exp-use-order.mjs";
import { ITEM_LIMITS, todayRuns, toEngine } from "./exp-input.mjs";
import { unitValues } from "./exp-model.mjs";

// 보관함과 편집 순서에 관계없이 이 목록으로 동률을 가른다.
const bagKeys = ["blueberry", "booster", "adv", "potion269", "potion279", "sauna"];
export const todayKeys = [...bagKeys, "park", "extremePark", "epicDungeon"];

export function todayDefaults(s) {
  const input = toEngine(s);
  const now = s.date + "T" + (input.ownedTime || input.current.time);
  const owned = Object.fromEntries(input.ownedLots.filter(lot => lot.expiresAt > now).map(lot => [lot.key, lot.count]));
  const edits = s.dayEdits?.[s.date] ?? {};
  const week = weekSchedule(s.dayEdits ?? {})[weekOf(s.date)] ?? {};
  const scheduled = key => week[key] === undefined || week[key] === s.date;
  const max = Object.fromEntries(bagKeys.map(key => [key, ITEM_LIMITS[key]]));
  if (s.limitFarm) max.blueberry = Math.min(max.blueberry, s.farmLimit);
  const hyperPotion = s.use.hyperPotion && (!!owned.hyperPotion284 || (!s.bag.hyperPotion284 &&
    s.burning && s.hyper !== "received" && (s.level < 284 || (s.level === 284 && s.hyper === "unclaimed"))));
  if (!s.after285) {
    if (s.level >= 285 || (s.level === 284 && hyperPotion)) max.blueberry = 0;
    else {
      const farm = bestUseOrder({ level: s.level, exp: s.exp, burning: s.burning, required, hyperPotion,
        items: [{ key: "blueberry", count: max.blueberry, beforeLevel: 285, unit: lv => unitValues(s, lv).amounts.blueberry }] });
      max.blueberry = farm.steps[0]?.count ?? 0;
    }
  }
  max.park = Math.max(0, PARK.dailyMax - s.donePark);
  max.extremePark = Number(!s.questDone);
  max.epicDungeon = Number(!s.epicDone);
  const counts = {};
  for (const key of bagKeys) {
    counts[key] = s.use[key] ? Math.min(max[key], editCount(edits[key]) ?? owned[key] ?? 0) : 0;
  }
  const runs = Math.max(0, todayRuns(s) - s.donePark);
  counts.park = s.parkOn ? Math.min(max.park, editCount(edits.park) ??
    (s.freeOnly ? Math.min(runs, s.freeLeft + s.tickets) : runs)) : 0;
  counts.epicDungeon = s.epic && scheduled("epicDungeon") ? max.epicDungeon : 0;
  const quest = s.parkOn && s.use.extremePark && scheduled("extremePark") && !s.questDone;
  const weekRuns = Math.max(s.weekPark, s.donePark);
  counts.extremePark = Number(quest && weekRuns + counts.park >= PARK_QUEST_RUNS);
  return { counts, max, quest, weekRuns, hyperPotion };
}

export function todayOrder(s, changes = {}, defaults = todayDefaults(s)) {
  const { max, quest, weekRuns, hyperPotion } = defaults;
  const counts = { ...defaults.counts };
  for (const key of todayKeys) {
    if (Object.hasOwn(changes, key)) {
      const value = Number(changes[key]);
      counts[key] = Number.isFinite(value) ? Math.max(0, Math.min(max[key], Math.floor(value))) : 0;
    }
  }
  const ready = weekRuns >= PARK_QUEST_RUNS;
  const canClaim = max.extremePark && weekRuns + counts.park >= PARK_QUEST_RUNS;
  counts.extremePark = canClaim ? changes.extremePark === undefined ? Number(quest) : counts.extremePark : 0;
  const amounts = new Map();
  function unit(key, lv) {
    if (!amounts.has(lv)) amounts.set(lv, unitValues(s, lv).amounts);
    // 실측은 시작 레벨 기준이다. 시즌 엔진의 questRaw와 같이 원량 비율로 옮긴다.
    if (key === "extremePark" && s.weeklyPct) {
      return Math.round(required(s.level) * s.weeklyPct / 100 * extremeRaw(lv, 0) / extremeRaw(s.level, 0));
    }
    return amounts.get(lv)[key];
  }
  const items = todayKeys.filter(key => counts[key]).map(key => ({
    key, count: counts[key], unit: lv => unit(key, lv),
    beforeLevel: key === "blueberry" && !s.after285 ? 285 : undefined,
    after: key === "extremePark" && !ready ? "park" : undefined,
  }));
  const answer = bestUseOrder({ level: s.level, exp: s.exp, burning: s.burning, hyperPotion, required, items });
  return { ...answer, counts, max: { ...max, extremePark: Number(canClaim) } };
}
