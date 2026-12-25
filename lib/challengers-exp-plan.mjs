import { addDays, dayNumber, weekOf } from "./challengers-calendar.mjs";
import { DVA_HUNT_END, GROWTH_END, MISSION_END, MISSION_START } from "./challengers-s5-data.mjs";
import { expUnits } from "./challengers-score.mjs";
import {
  blueberryRawForLevel, itemConversionRawExperience, itemConversionRequiredExperience as required,
  monsterParkRawForLevel, HUNT_MOBS_PER_SPAWN, HUNT_SPAWNS_PER_30MIN, huntLevelFactor,
} from "./exp-tables.ts";
import { MOB_BASE_EXP } from "./personal-data.mjs";
import {
  CRYSTAL_END, FIELD_SECONDS, HOURS_PER_DAY, ITEM_END_HOUR, WHITE_ARCUS, WINTER_END,
  DVA_FULL_GAUGE, DVA_GAUGE_PER_MECH, DVA_HUNT, DVA_UNITS_PER_MECH, DVA_UNITS_PER_STAGE, SNOW_RUSH,
  desertSnowHourly, dvaStageUnit, epicRaw, eventCalendar, extremeRaw, fieldRaw, grandisRaw, observationRewards, sourceSettings,
  snowWeekOf, steamBonuses, weeklyBossRaw,
} from "./challengers-exp-sources.mjs";

// 공지 819, 9245·9257행. 제한 시간 30분이 지나거나 수확 100%가 되어야
// 다음 입장권을 쓸 수 있다. 하루 두 판은 플래너의 시간 예산이다.
export const BLUEBERRY_DAILY_LIMIT = 2;
const DEFAULT_GOALS = [265, 270, 275, 280, 284, 285];
const ITEMS = ["blueberry", "adv", "sauna", "coupon4x"];
const POTIONS = ["potion269", "potion279"];
const CRYSTALS = ["frigidCrystal", "frozenCrystal"];
const zeros = keys => Object.fromEntries(keys.map(key => [key, 0]));
const emptyItems = () => ({ blueberry: 0, adv: 0, sauna: 0, coupon4x: 0 });
const emptySources = () => ({ hunt: 0, park: 0, blueberry: 0, adv: 0, sauna: 0 });

// 공지 819, 8761~9179행. 프리미엄은 EXP 패스와 별도 상품이다.
export const PASS_REWARDS = Object.freeze({
  free: Object.freeze({ 5: ["blueberry", 1], 10: ["sauna", 1], 20: ["sauna", 1],
    22: ["adv", 100], 27: ["adv", 100], 30: ["adv", 2000] }),
  exp: Object.freeze(Object.fromEntries(Array.from({ length: 30 }, (_, i) => {
    const level = i + 1;
    if (level % 5 === 2) return [level, ["sauna", 2]];
    if (level % 5 === 4) return [level, ["adv", 1000]];
    return [level, ["blueberry", level === 30 ? 5 : level >= 26 ? 2 : 1]];
  }))),
  premium: Object.freeze(Object.fromEntries([1, 6, 11, 16, 21, 26].map(level => [level, ["coupon4x", 2]]))),
});
for (const column of Object.values(PASS_REWARDS)) Object.values(column).forEach(Object.freeze);

const evidence = Object.freeze({
  season: "official", passPoints: "official", passRewards: "official", challengersBonus: "official",
  expPassBonus: "official", burningBonus: "official", burningExtraLevel: "official",
  saunaMinutes: "official", blueberryCapLevel: "official", blueberryCarry: "measured",
  blueberry260: "measured", required: "formula", hunt: "formula", park: "formula",
  blueberry: "formula", adv: "formula", sauna: "formula", coupon4x: "formula",
  hyperPotion: "formula", potion269: "formula", potion279: "formula",
  grandis: "formula", epicDungeon: "formula", extremePark: "formula", bosses: "formula",
  booster: "formula", frozenCrystal: "formula", frigidCrystal: "formula", desertSnow: "formula",
  snowRush: "official", crystalExpiry: "official", steamEngine: "official", coupon3x: "formula",
  whiteArcus: "official", warmup: "official", passBoosters: "official",
  saunaWeeklyLimit: "official", saunaBought: "formula", measuredHunt: "formula",
  milestones: "formula", ledger: "formula", totals: "formula", reachBy285: "formula", bottleneck: "formula",
});

const dvaEvidence = Object.freeze({
  ...evidence, dvaMech: "measured", dvaBomb: "measured", dvaRules: "official",
});

function count(value, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < 0 || value > max) throw new RangeError("invalidCount");
  return value;
}

function nonnegative(value, max = Infinity) {
  if (!Number.isFinite(value) || value < 0 || value > max) throw new RangeError("invalidRoutine");
  return value;
}

function startingExp({ level, exp = 0, expUnit }) {
  if (expUnit === "raw" || (expUnit === undefined && typeof exp === "number" && exp >= 100)) {
    return count(exp, required(level) - 1);
  }
  const units = expUnits(exp);
  if (units === null || (expUnit !== undefined && expUnit !== "percent")) throw new RangeError("invalidExp");
  return Number(BigInt(required(level)) * BigInt(units) / 100000n);
}

function weeklyItems(from, to, expPass) {
  const items = emptyItems();
  const columns = expPass ? [PASS_REWARDS.free, PASS_REWARDS.exp] : [PASS_REWARDS.free];
  for (let level = from + 1; level <= to; level++) {
    for (const column of columns) {
      if (!column[level]) continue;
      const [key, amount] = column[level];
      items[key] += amount;
    }
  }
  return items;
}

// 하루1소재 H, X, m. 동렙 40마리, 추가 경험치는 모두 %p 합산. 쿠폰 한 장은 30분.
function huntHalfHour(level, bonus) {
  const base = HUNT_SPAWNS_PER_30MIN * HUNT_MOBS_PER_SPAWN * MOB_BASE_EXP[level] * huntLevelFactor(0);
  return BigInt(Math.round(base * (100 + bonus) / 100)) * SCALE;
}

// 실측은 30분마다 현재 레벨로 환산한다. 2% × 50회가 반올림 때문에 하루 밀리지 않게 한다.
function measuredHunt(startLevel, pct, bonus) {
  if (nonnegative(pct) === 0) throw new RangeError("invalidHuntPctPer30");
  const base = required(startLevel) * (pct / 100);
  let remainder = 0;
  return (level, couponPct) => {
    const scaled = base * (MOB_BASE_EXP[level] / MOB_BASE_EXP[startLevel]);
    const exact = scaled * (1 + couponPct / (100 + bonus)) + remainder;
    const rounded = Math.round(exact);
    remainder = exact - rounded;
    return BigInt(rounded) * SCALE;
  };
}

// 일 단위 계획이다. 기한 당일만 시작 시각을 읽고, 마지막 소환을 누를 수 있는 시각으로 센다.
function secondsBeforeClose(time = "00:00") {
  if (typeof time !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)) {
    throw new RangeError("invalidTime");
  }
  const [hours, minutes, seconds = 0] = time.split(":").map(Number);
  return Math.max(0, (ITEM_END_HOUR - hours) * 3600 - minutes * 60 - seconds);
}

function sourceAssumptions(daily, weekly, events, fields, level, startDay) {
  const keys = [];
  const winter = startDay <= WINTER_END;
  const active = startDay <= MISSION_END;
  const hasWeekly = weekly.epicDungeon || weekly.extremePark || weekly.bosses.length;
  keys.push(daily.grandis || hasWeekly ? "dailyAndWeeklyOrder" : "huntThenParkThenBlueberryAdvSauna");
  if (daily.grandis && level < 280) keys.push("earlyGrandisEstimate");
  if (hasWeekly) keys.push("weeklyOnFirstDayThenThursday");
  if (weekly.skipWeek === weekOf(startDay) && hasWeekly) keys.push("weeklyAlreadyDone");
  if (weekly.epicDungeon) keys.push("highestFreeDungeon");
  if (weekly.extremePark && level < 285) keys.push("earlyExtremeEstimate");
  if (weekly.bosses.length) keys.push("personalBossEstimate");
  if (fields.length) keys.push("separateFieldItems");
  if (fields.includes("frozenCrystal")) keys.push("frozenLikeBooster");
  if (fields.includes("frigidCrystal")) keys.push("frigidNoBonuses");
  if (fields.some(key => CRYSTALS.includes(key))) keys.push("crystalExpiry");
  if (active && events.passBoosters) keys.push("freePassBoosters");
  if (winter && events.snowRush.enabled) {
    keys.push(events.snowRush.manual ? "manualSnowRush" : "automaticSnowRush", "lastSnowMap");
    if (events.snowRush.skipWeek === snowWeekOf(startDay)) keys.push("snowAlreadyDone");
  }
  if (winter && events.steamEngine) keys.push("steamTuning");
  if (winter && events.whiteArcus.enabled) {
    keys.push("whiteArcusProgress");
    if (events.whiteArcus.useCoupons) keys.push("observationCoupons");
  }
  if (active && events.warmup.newCharacter && events.warmup.missions.length) keys.push("warmupSelected");
  if (winter && daily.desertSnowHours) keys.push("desertSnowSeparate");
  return keys;
}

// 목~수 누적 시간을 5초 단위로 내림한다. 주중에 시작하면 지난 날짜 몫은 이미 썼다.
function saunaSchedule(day, weeklyTicks) {
  const offset = (dayNumber(day) - dayNumber(MISSION_START)) % 7;
  const before = Math.floor(weeklyTicks * offset / 7);
  return { left: weeklyTicks - before, today: Math.floor(weeklyTicks * (offset + 1) / 7) - before };
}

// 하루1소재 divemap은 시간당 원표를 720으로 나눠 5초씩 준다.
// 레벨 경계에서만 단가를 다시 읽고 1/720 EXP 단위로 보존한다.
const SCALE = 720n;
function applyUnits(state, units, rate, addExp) {
  let remaining = BigInt(units);
  let gained = 0n;
  while (remaining > 0n && state.level < 300) {
    const unit = rate(state.level);
    const needed = BigInt(required(state.level)) * SCALE - state.exp;
    const untilNext = (needed + unit - 1n) / unit;
    const used = remaining < untilNext ? remaining : untilNext;
    remaining -= used;
    gained += used * unit;
    addExp(used * unit);
  }
  return { gained, consumed: BigInt(units) - remaining };
}

/**
 * current.date는 KST 일과 시작일. current.time은 기한 당일의 HH:mm[:ss] (기본 00:00).
 * exp는 % (소수 세 자리), 숫자 100 이상은 원 EXP.
 * 작은 원 EXP는 expUnit: "raw"로 명시한다. 원장 exp는 항상 원 EXP, percent는 %.
 * 이미 도달한 목표는 0일, 오늘 도달하면 1일. weeks는 소요 일수의 올림 주수.
 * saunaBought는 received·used·remaining에서 5초 횟수, sources·totals에서 원 EXP다.
 * 하이퍼 비약의 수량 키는 hyperPotion284, 경험치 원천은 hyperPotion이다.
 */
export function planExp({
  current, routine = {}, pass = {}, owned = {}, toggles = {}, events = {}, milestones = DEFAULT_GOALS,
  burning = true, useBlueberryAfter285 = false,
}) {
  const { level, date } = current;
  if (dayNumber(date) === null || date < MISSION_START) throw new RangeError("invalidDate");
  if (!Number.isInteger(level) || level < 260 || level > 299) throw new RangeError("invalidLevel");
  if (!milestones.every(n => Number.isInteger(n) && n >= 260 && n <= 300)) throw new RangeError("invalidGoal");
  const state = { level, exp: BigInt(startingExp(current)) * SCALE };
  const firstDaySeconds = secondsBeforeClose(current.time);
  const { daily, weekly: tasks, events: season } = sourceSettings({
    daily: routine.daily, weekly: routine.weekly, events,
  }, true);
  const grants = eventCalendar(season, date);
  const bossExp = weeklyBossRaw(tasks.bosses);
  const hunt = toggles.hunt === false ? 0 : count(routine.huntHalfHours ?? 0, 48);
  const park = toggles.park === false ? 0 : count(routine.parkRuns ?? 0, 7);
  const seasonalBonus = (burning ? 20 : 0) + (pass.expPass ? 20 : 0);
  const bonus = (toggles.challengersBonus === false ? 0 : 50) + seasonalBonus;
  const { huntPctPer30, measuredBonusPct = bonus, extraExpPct = 0, saunaHoursPerWeek = 0 } = routine;
  nonnegative(measuredBonusPct);
  const measured = huntPctPer30 === undefined ? null : measuredHunt(level, huntPctPer30, measuredBonusPct);
  const huntBonus = bonus + nonnegative(extraExpPct, 1000);
  const fieldBonus = measured ? measuredBonusPct : huntBonus;
  // 13/720시간처럼 정수 경계 바로 아래로 표현되는 부동소수점 오차만 보정한다.
  const ticksPerWeek = nonnegative(saunaHoursPerWeek, 48) * 720;
  const weeklyTicks = Math.floor(ticksPerWeek + ticksPerWeek * Number.EPSILON);
  const buySauna = weeklyTicks > 0 && toggles.sauna !== false;
  const saunaRate = lv => BigInt(itemConversionRawExperience("sauna", lv));
  const weeklyPoints = count(pass.pointsPerWeek ?? 500, 500);
  let points = count(pass.level ?? 0, 30) * 100;
  let lastWeek = 0;
  const stock = emptyItems();
  for (const key of ITEMS) stock[key] = count(owned[key] ?? 0);
  const ledger = [];
  const totals = emptySources();
  const dva = date <= DVA_HUNT_END && season.dvaHunt.enabled;
  const mechs = Math.min(season.dvaHunt.mechs, Math.floor(hunt * SNOW_RUSH.killsPerSession / DVA_HUNT.killsPerMech));
  let gauge = 0;
  const white = date <= WINTER_END && season.whiteArcus.enabled;
  let observationBoosters = 0;
  const warmup = date <= MISSION_END && season.warmup.newCharacter && season.warmup.missions.length > 0;
  const potions = POTIONS.filter(key => count(owned[key] ?? 0) > 0 || white);
  const fields = [...CRYSTALS, "booster"].filter(key => count(owned[key] ?? 0) > 0 ||
    (key === "booster" ? white || warmup || (date <= MISSION_END && season.passBoosters)
      : date <= WINTER_END && season.snowRush.enabled));
  for (const key of [...potions, ...fields]) {
    stock[key] = owned[key] ?? 0;
    totals[key] = 0;
  }
  if (white && season.whiteArcus.useCoupons) stock.coupon3x = 0;
  const items = Object.keys(stock);
  if (daily.grandis) totals.grandis = 0;
  if (tasks.epicDungeon) totals.epicDungeon = 0;
  if (tasks.extremePark) totals.extremePark = 0;
  if (bossExp) totals.bosses = 0;
  if (daily.desertSnowHours) totals.desertSnow = 0;
  const ownedHyper = count(owned.hyperPotion284 ?? 0, 1);
  if (ownedHyper) stock.hyperPotion284 = ownedHyper;
  const trackHyper = ownedHyper || (burning && level < 284 && date <= MISSION_END);
  if (trackHyper) totals.hyperPotion = 0;
  const assumptions = [
    "startDayInclusive", "weeklyPointsOnFirstDayThenThursday", "priorPassLevelsClaimed",
    "noPointPurchases", "premiumExcluded",
    ...sourceAssumptions(daily, tasks, season, fields, level, date),
    "huntBonusesAdditive", "ordinarySundayPark",
    "blueberryTwoPerDay", "saunaNormalSpeed", "finalDayItemsOnlyBefore02",
  ];
  if (dva) {
    totals.dvaMech = 0;
    totals.dvaBomb = 0;
    assumptions.push("dvaHunt");
    if (season.dvaHunt.bombs) assumptions.push("dvaBomb");
  }
  if (measured) assumptions.push("measuredHuntScalesWithMobExp", "measuredHuntIncludesBonuses");
  else assumptions.push("sameLevelHuntAtDayStart");
  if (buySauna) {
    assumptions.push("saunaSeparateFromHunt");
    stock.saunaBought = 0;
    totals.saunaBought = 0;
  }
  if (burning) assumptions.push("burningOddPlusTwo", "burning283To285");
  if (burning || ownedHyper) assumptions.push("hyperPotionOnlyWhenReached284", "hyperPotionGivesFullLevel284");
  if (burning) assumptions.push("burningAppliesToPotionLevelUp");
  if (burning || ownedHyper || potions.length) assumptions.push("potionsBeforeRoutine");
  if (!useBlueberryAfter285) assumptions.push("saveBlueberryAt285");

  for (let day = date; day <= GROWTH_END && state.level < 300; day = addDays(day, 1)) {
    const active = day <= MISSION_END;
    const beforeClose = day === date ? firstDaySeconds : ITEM_END_HOUR * 3600;
    if (!active && !beforeClose) break;
    const week = weekOf(day);
    const previous = Math.floor(points / 100);
    const newWeek = active && week !== lastWeek;
    if (newWeek) points = Math.min(3000, points + weeklyPoints);
    lastWeek = week;
    const passLevel = Math.floor(points / 100);
    const received = { ...zeros(items), ...weeklyItems(previous, passLevel, pass.expPass) };
    const { items: earned, observation } = grants(day, hunt, previous, passLevel, newWeek);
    for (const [key, amount] of Object.entries(earned)) received[key] += amount;
    if (observation) observationBoosters += observationRewards(observation).booster ?? 0;
    for (const key of items) stock[key] = count(stock[key] + received[key]);
    const used = zeros(items);
    const sources = zeros(Object.keys(totals));
    if (trackHyper) {
      received.hyperPotion284 = used.hyperPotion284 = 0;
    }
    // 공지 819, 10014~10030행. 다음 5초·교환권의 단가를 읽기 전에 즉시 사용한다.
    const addExp = amount => {
      state.exp += amount;
      while (state.level < 300) {
        if (stock.hyperPotion284 && state.level >= 284) {
          stock.hyperPotion284--;
          used.hyperPotion284++;
          sources.hyperPotion += required(284);
          state.exp += BigInt(required(284)) * SCALE;
        }
        const need = BigInt(required(state.level)) * SCALE;
        if (state.exp < need) break;
        state.exp -= need;
        state.level += active && burning && state.level < 284 ? 2 : 1;
        if (active && burning && state.level === 284 && !ownedHyper) {
          received.hyperPotion284 = stock.hyperPotion284 = 1;
        }
      }
    };
    const gain = (source, units, rate) => {
      // 사우나 5초 단위의 소수 잔여분이 1 EXP가 되는 날 원장에 반영한다.
      const fraction = state.exp % SCALE;
      const { gained, consumed } = applyUnits(state, units, rate, addExp);
      sources[source] += Number((gained + fraction) / SCALE);
      return consumed;
    };
    if (stock.hyperPotion284 && state.level >= 284) addExp(0n);
    for (const key of potions) {
      used[key] = Number(gain(key, stock[key], lv => BigInt(itemConversionRawExperience(key, lv)) * SCALE));
    }
    // 결정과 부스터는 사냥 쿠폰 시간 밖에서 한 개씩 쓴다. 마감일에는 혹한부터 쓴다.
    // 공지 819 1807·3159·82260·90060. 월드 효과와 달리 버닝·패스는 3/17 밤에 끝난다.
    const activeFieldBonus = active ? fieldBonus : Math.max(0, fieldBonus - seasonalBonus);
    let fieldSeconds = active ? HOURS_PER_DAY * 3600 : beforeClose;
    const spendFieldItem = (key, seconds = fieldSeconds, available = stock[key]) => {
      if (!available || toggles[key] === false || seconds <= 0) return 0;
      const uses = Math.min(available, Math.ceil(seconds / FIELD_SECONDS));
      const rate = lv => BigInt(fieldRaw(key, lv, activeFieldBonus)) * SCALE;
      used[key] = Number(gain(key, uses, rate));
      const elapsed = used[key] * FIELD_SECONDS;
      fieldSeconds -= elapsed;
      return elapsed;
    };
    let winterSeconds = day < CRYSTAL_END ? Infinity : day === CRYSTAL_END ? beforeClose : 0;
    if (day === CRYSTAL_END) for (const key of CRYSTALS) winterSeconds -= spendFieldItem(key, winterSeconds);
    if (active) {
      const four = Math.min(hunt, stock.coupon4x);
      const couponSlots = Math.max(0, Math.floor(winterSeconds / 1800) - four);
      const three = Math.min(hunt - four, stock.coupon3x ?? 0, couponSlots);
      winterSeconds -= (four + three) * 1800;
      const threeBonus = (WHITE_ARCUS.couponFactor - 1) * 100;
      if (measured) {
        for (let i = 0; i < hunt && state.level < 300; i++) {
          const amount = measured(state.level, i < four ? 300 : i < four + three ? threeBonus : 0);
          if (amount > 0n) gain("hunt", 1, () => amount);
          if (i < four) used.coupon4x++;
          else if (i < four + three) used.coupon3x++;
        }
      } else {
        const huntLevel = state.level;
        used.coupon4x = Number(gain("hunt", four, () => huntHalfHour(huntLevel, huntBonus + 300)));
        if (three) used.coupon3x = Number(gain("hunt", three, () => huntHalfHour(huntLevel, huntBonus + threeBonus)));
        gain("hunt", hunt - four - three, () => huntHalfHour(huntLevel, huntBonus));
      }
      if (dva && day <= DVA_HUNT_END && mechs) {
        gain("dvaMech", mechs * DVA_UNITS_PER_MECH, lv => BigInt(dvaStageUnit(lv)) * SCALE);
        // 마릿수는 이월하지 않는다. 게이지만 이월하고 하루치 메카를 모두 쓴 뒤 자폭한다.
        gauge = Math.min(DVA_FULL_GAUGE, gauge + mechs * DVA_GAUGE_PER_MECH);
        if (season.dvaHunt.bombs && gauge === DVA_FULL_GAUGE) {
          gain("dvaBomb", 1, lv => BigInt(dvaStageUnit(lv) * DVA_UNITS_PER_STAGE * DVA_HUNT.bombStages) * SCALE);
          gauge = 0;
        }
      }
      if (day < CRYSTAL_END) for (const key of CRYSTALS) spendFieldItem(key);
    }
    // 관측분은 패스·보유 부스터보다 유효기간이 짧다. 먼저 쓰고 기한이 지난 잔량은 보존한다.
    if (stock.booster) {
      const valid = Math.min(observationBoosters, Math.max(0, Math.ceil(winterSeconds / FIELD_SECONDS)));
      spendFieldItem("booster", fieldSeconds, stock.booster - observationBoosters + valid);
      observationBoosters -= Math.min(valid, used.booster);
    }
    if (active) {
      const buffs = steamBonuses(day, season.steamEngine);
      const sunday = (dayNumber(day) + 4) % 7 === 0;
      const parkFactor = 1 + (buffs.park + (sunday ? 50 : 0)) / 100;
      gain("park", park, lv => BigInt(Math.round(monsterParkRawForLevel(lv) * parkFactor)) * SCALE);
      if (daily.grandis) gain("grandis", 1, lv => BigInt(grandisRaw(lv, buffs.grandis)) * SCALE);
      if (newWeek && week !== tasks.skipWeek) {
        if (tasks.extremePark) gain("extremePark", 1, lv => BigInt(extremeRaw(lv, buffs.park)) * SCALE);
        if (tasks.epicDungeon) gain("epicDungeon", 1, lv => BigInt(epicRaw(lv, buffs.epic)) * SCALE);
        if (bossExp) gain("bosses", 1, () => BigInt(bossExp) * SCALE);
      }
    }
    // REC-MAP 26:51~29:10. 한 판 전량을 입장 레벨로 고정하고 초과분도 절대량으로 이월.
    const ticketSlots = active ? Infinity : Math.max(0, Math.floor(fieldSeconds / 1800));
    if (toggles.blueberry !== false) {
      while (used.blueberry < Math.min(stock.blueberry, BLUEBERRY_DAILY_LIMIT, ticketSlots) &&
             state.level < 300 && (state.level < 285 || useBlueberryAfter285)) {
        gain("blueberry", 1, lv => BigInt(blueberryRawForLevel(lv)) * SCALE);
        used.blueberry++;
      }
    }
    if (toggles.adv !== false && state.level < 300) {
      used.adv = Number(gain("adv", stock.adv, lv => BigInt(itemConversionRawExperience("adv", lv)) * SCALE));
    }
    if (toggles.sauna !== false && state.level < 300) {
      const tickets = Math.min(stock.sauna, ticketSlots - used.blueberry);
      const ticks = gain("sauna", BigInt(tickets) * 360n, saunaRate);
      used.sauna = Number((ticks + 359n) / 360n);
    }
    if (buySauna) {
      const { left, today } = saunaSchedule(day, weeklyTicks);
      received.saunaBought = newWeek ? left : 0;
      stock.saunaBought += received.saunaBought;
      sources.saunaBought = 0;
      used.saunaBought = Number(gain("saunaBought", active ? today : 0, saunaRate));
      stock.saunaBought -= used.saunaBought;
    }
    if (daily.desertSnowHours && day <= WINTER_END) {
      const ticks = daily.desertSnowHours * 720;
      gain("desertSnow", Math.floor(ticks + ticks * Number.EPSILON), lv => BigInt(desertSnowHourly(lv)));
    }
    for (const key of items) stock[key] -= used[key];
    for (const key of Object.keys(totals)) totals[key] += sources[key];
    const exp = Number(state.exp / SCALE);
    const percent = state.level === 300 ? null : exp / required(state.level) * 100;
    ledger.push({ date: day, passLevel, passPoints: points, ...(white && { observation }),
      received, used, sources, level: state.level, exp, percent });
  }

  function arrival(goal) {
    const index = ledger.findIndex(row => row.level >= goal);
    if (level >= goal) return { level: goal, date, days: 0, weeks: 0 };
    if (index < 0) return { level: goal, date: null, days: null, weeks: null, reason: "시즌 안에 못 닿음" };
    const days = index + 1;
    return { level: goal, date: ledger[index].date, days, weeks: Math.ceil(days / 7) };
  }
  const { date: reached, days } = arrival(285);
  const reachBy285 = reached === null ? null : { date: reached, days };
  let bottleneck = null;
  for (const [key, amount] of Object.entries(totals)) {
    if (amount > (totals[bottleneck] ?? 0)) bottleneck = key;
  }
  return { milestones: milestones.map(arrival), reachBy285, bottleneck, ledger, totals,
    remaining: stock, assumptions, evidence: dva ? dvaEvidence : evidence };
}
