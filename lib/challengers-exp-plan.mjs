import { addDays, dayNumber, weekOf, weekRange } from "./challengers-calendar.mjs";
import { DVA_HUNT_END, GROWTH_END, MISSION_END, MISSION_START } from "./challengers-s5-data.mjs";
import { cleanDayEdits, discardStock, editCount, weekSchedule } from "./challengers-exp-edits.mjs";
import { expUnits } from "./challengers-score.mjs";
import {
  blueberryRawForLevel, itemConversionRawExperience, itemConversionRequiredExperience as required,
  monsterParkRawForLevel, huntLevelFactor,
} from "./exp-tables.ts";
import { MOB_BASE_EXP } from "./personal-data.mjs";
import {
  CRYSTAL_END, DVA_HUNT, FIELD_SECONDS, ITEM_END_HOUR, MAKEUP_PRICE, PARK, PARK_QUEST_RUNS, PASS_BOOSTERS, PASS_COLUMN_PRICE, PASS_PARK_RUNS,
  PIGGY_BANK, SAUNA_END, SAUNA_HOUR_PRICE, SNOW_RUSH, SUPPLY_END, WHITE_ARCUS, WINTER_END,
  desertSnowHourly, dvaCalendar, epicReward, eventBonuses, eventCalendar, extremeRaw, fieldRaw, grandisRaw,
  passMissionCount, piggyBankRaw, snowWeekOf, sourceSettings, supplyTickets, weeklyBossRaw,
} from "./challengers-exp-sources.mjs";
export { PARK_QUEST_RUNS } from "./challengers-exp-sources.mjs";

// 예전 화면의 두 판 예산용 상수. 새 계산은 수확 완료 시간과 남은 시간으로 제한한다(819, 1675~1681행).
export const BLUEBERRY_DAILY_LIMIT = 2;
const DEFAULT_GOALS = [265, 270, 275, 280, 284, 285];
const ITEMS = ["blueberry", "adv", "sauna", "coupon4x"];
const POTIONS = ["potion269", "potion279"];
const CRYSTALS = ["frigidCrystal", "frozenCrystal"];
const zeros = keys => Object.fromEntries(keys.map(key => [key, 0]));
const SCALE = 720n; // 1/720 EXP까지 이월. 시간당 원량을 5초 단위로 쓴다.
const DAY_SECONDS = 86400;
const DECEMBER_31 = "2026-12-31";
const SPRING = GROWTH_END + "T02:00:00";
const WINTER = CRYSTAL_END + "T02:00:00";
const ALL_ITEMS = [...ITEMS, ...POTIONS, ...CRYSTALS, "booster", "hyperPotion284", "coupon3x", "piggyBank"];
const THRESHOLDS = [265, 270, 275, 280];
const timingKeys = ["blueberry", "adv", ...POTIONS, "hyperPotion", "dvaBomb", "extremePark", "epicDungeon"];
const itemSource = key => key === "hyperPotion284" ? "hyperPotion" : key;
const sourceKey = key => key === "weeklyQuest" ? "extremePark" : itemSource(key);
const flag = (value, fallback = false) => {
  if (value !== undefined && typeof value !== "boolean") throw new RangeError("invalidExpSource");
  return value ?? fallback;
};
const goalLevel = n => {
  if (!Number.isInteger(n) || n < 260 || n > 300) throw new RangeError("invalidGoal");
  return n;
};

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

function clockSeconds(time = "00:00") {
  if (typeof time !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)) {
    throw new RangeError("invalidTime");
  }
  const [h, m, s = 0] = time.split(":").map(Number);
  return h * 3600 + m * 60 + s;
}

function parseExpiry(iso) {
  const day = typeof iso === "string" && iso[10] === "T" ? dayNumber(iso.slice(0, 10)) : null;
  if (day === null) throw new RangeError("invalidExpiry");
  return day * DAY_SECONDS + clockSeconds(iso.slice(11));
}

// 모든 일과에 공통인 날짜와 만료 시각만 미리 계산한다. 직접 입력한 기한은 매번 검사한다.
const fixedExpiries = new Map([SPRING, WINTER, PIGGY_BANK.expiresAt, SUPPLY_END].map(iso => [iso, parseExpiry(iso)]));
const timestamp = iso => fixedExpiries.get(iso) ?? parseExpiry(iso);
const firstDay = dayNumber(MISSION_START);
const seasonDays = Array.from({ length: dayNumber(GROWTH_END) - firstDay + 1 }, (_, i) => {
  const day = addDays(MISSION_START, i);
  return { day, weekNumber: weekOf(day) };
});

function ticks(hours) {
  const value = hours * 720;
  return Math.floor(value + value * Number.EPSILON);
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
    return rounded;
  };
}

function sourceAssumptions(daily, weekly, events, fields, level, startDay) {
  const keys = [];
  const winter = startDay <= WINTER_END;
  const active = startDay <= MISSION_END;
  const hasWeekly = weekly.epicDungeon || weekly.bosses.length;
  keys.push(daily.grandis || hasWeekly ? "dailyAndWeeklyOrder" : "huntThenParkThenBlueberryAdvSauna");
  if (daily.grandis && !daily.grandisPct && level < 280) keys.push("earlyGrandisEstimate");
  if (hasWeekly) keys.push("weeklyOnFirstDayThenThursday");
  if (weekly.skipWeek === weekOf(startDay) && hasWeekly) keys.push("weeklyAlreadyDone");
  if (weekly.epicDungeon && !weekly.epicStage) keys.push("highestFreeDungeon");
  if (weekly.extremePark && !weekly.parkQuestPct && level < 285) keys.push("earlyExtremeEstimate");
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

// 매주 5레벨 개방은 일정 가정이다. 실제 진행을 입력한 경우에만 미션 달성 시각을 쓴다.
// 이전 단계의 미수령분, 오늘 새로 연 유료 열, 이후 미션 보상을 중복하지 않는다.
function passCalendar(pass, season, date, off, free) {
  const firstWeek = weekOf(date);
  const enabled = flag(pass.enabled, true) && !off("pass");
  const premium = flag(pass.premium) || pass.premiumOn !== undefined;
  const paid = flag(pass.expPass) || pass.expOn !== undefined || premium;
  const expPass = enabled && paid && !off("expPass");
  const hasPremium = expPass && premium && !off("premium");
  const expOn = pass.expOn ?? MISSION_START;
  const premiumOn = pass.premiumOn ?? expOn;
  for (const d of [expOn, premiumOn]) {
    if (dayNumber(d) === null || d < MISSION_START || d > MISSION_END) throw new RangeError("invalidPassDate");
  }
  if (premiumOn < expOn) throw new RangeError("invalidPassDate");
  const cap = count(pass.pointsPerWeek ?? 500, 500);
  const requested = count(pass.buyMissedLevels ?? 0, 30);
  const manualProgress = ["level", "points", "pointsThisWeek", "loginsThisWeek", "killsThisWeek",
    "bossesThisWeek", "loginDoneToday"].some(k => pass[k] !== undefined);
  const mode = pass.mode ?? (manualProgress ? "missions" : "calendar");
  if (!["missions", "calendar", "weekly"].includes(mode)) throw new RangeError("invalidPassMode");
  const manual = mode !== "missions";
  const fresh = !pass.week || count(pass.week, 13) === firstWeek;
  if (pass.asOf !== undefined && dayNumber(pass.asOf) === null) throw new RangeError("invalidDate");
  const loginDoneToday = flag(pass.loginDoneToday) && fresh && (!pass.asOf || pass.asOf === date);
  const calendar = enabled && mode === "calendar" && firstWeek <= 13;
  const prev = calendar ? Math.min(3000, (firstWeek - 1) * cap) : 0;
  const opened = calendar && date !== weekRange(firstWeek).start ? Math.min(3000 - prev, cap) : 0;
  const start = {
    earned: count(pass.pointsThisWeek ?? opened, 500), logins: count(pass.loginsThisWeek ?? 0, 7),
    kills: count(pass.killsThisWeek ?? 0), bossClears: count(pass.bossesThisWeek ?? 0),
  };
  const provided = pass.level === undefined ? null : count(pass.level, 30) * 100;
  let points = count(pass.points ?? provided ?? Math.min(3000, prev + (fresh ? start.earned : 0)), 3000);
  // 미션 진행도만 알 때 지난주까지 가능한 최대치의 초과분은 이번 주에 이미 얻은 점수다.
  // 만렙 뒤에는 미션 달성 기록만 세며, 누적치로 이번 주 적용량을 알 수 없다.
  if (!manual && pass.pointsThisWeek === undefined && points < 3000) {
    start.earned = Math.min(500, Math.max(0, points - (firstWeek - 1) * 500));
  }
  const level = () => Math.floor(points / 100);
  const columns = [];
  const starts = { free: MISSION_START, exp: expOn, premium: premiumOn };
  const claimed = {};
  for (const col of ["free", "exp", "premium"]) {
    const purchase = (col === "exp" && pass.expOn) || (col === "premium" && (pass.premiumOn ?? pass.expOn));
    claimed[col] = count(pass.claimed?.[col] ?? (purchase && purchase >= date ? 0 : level()), level());
  }
  function grant(from, to, column, put) {
    for (let i = from + 1; i <= to; i++) {
      const item = PASS_REWARDS[column][i];
      if (item) put(item[0], item[1], column);
      if (column === "free" && season.passBoosters && PASS_BOOSTERS[i]) put("booster", PASS_BOOSTERS[i], column);
    }
  }
  function advance(week, added, put) {
    const before = points;
    const n = Math.min(Math.max(0, cap - week.earned), added, 3000 - points);
    if (enabled && n) {
      points += n;
      week.earned += n;
      for (const col of columns) grant(Math.floor(before / 100), level(), col, put);
    }
  }
  return {
    mode, expPass, premium: hasPremium, manual, loginDoneToday,
    get points() { return points; },
    paidOn: day => expPass && day >= expOn && day <= MISSION_END,
    open(day, put) {
      if (!enabled) return;
      for (const col of ["free", "exp", "premium"]) {
        if ((col === "exp" && !expPass) || (col === "premium" && !hasPremium)) continue;
        if (day < starts[col] || columns.includes(col)) continue;
        columns.push(col);
        grant(claimed[col], level(), col, put);
      }
    },
    begin(week, first, put, omitNewLevels) {
      Object.assign(week, first && fresh ? start : { earned: 0, logins: 0, kills: 0, bossClears: 0 });
      let purchased = 0;
      if (first && enabled && requested && !free && !off("passMakeup") && fresh && (!pass.asOf || pass.asOf === date)) {
        const missing = (firstWeek - 1) * 500 - Math.max(0, points - week.earned);
        purchased = Math.min(requested, Math.floor(Math.max(0, missing) / 100), Math.floor((3000 - points) / 100));
        const before = level();
        points += purchased * 100;
        for (const column of columns) grant(before, level(), column, put);
      }
      if (manual && !omitNewLevels) advance(week, cap, put);
      week.missionPoints = week.earned;
      week.hits = passMissionCount(week);
      return purchased;
    },
    complete(week, put) {
      if (!enabled || manual) return;
      const hits = passMissionCount(week);
      // 30레벨 이후에도 달성한 미션의 환산점수와 실제 레벨에 반영된 점수는 다르다.
      const reward = (hits - week.hits) * 100;
      week.missionPoints += Math.min(Math.max(0, cap - week.missionPoints), reward);
      advance(week, reward, put);
      week.hits = hits;
    },
  };
}

// 사용처별 마감을 보존한다. remaining은 기존 화면의 ‘미사용 총수’라서 소멸분도
// 포함한다. 새 화면은 rewards.left와 rewards.expired를 구분해서 읽는다.
function inventory(owned, ownedLots, itemKeys) {
  const stock = zeros(itemKeys);
  const lots = [];
  const put = (key, amount, origin, expiresAt = SPRING) => {
    if (!ALL_ITEMS.includes(key)) throw new RangeError("invalidItem");
    if (key === "piggyBank" && timestamp(expiresAt) > timestamp(PIGGY_BANK.expiresAt)) expiresAt = PIGGY_BANK.expiresAt;
    const due = timestamp(expiresAt);
    if (!count(amount)) return;
    stock[key] = count((stock[key] ?? 0) + amount, key === "hyperPotion284" ? 1 : Number.MAX_SAFE_INTEGER);
    const entry = { key, amount, origin, expiresAt, due };
    const later = lots.findIndex(lot => lot.due > due);
    if (later < 0) lots.push(entry);
    else lots.splice(later, 0, entry);
  };
  for (const key of ALL_ITEMS) put(key, owned[key] ?? 0, "owned", CRYSTALS.includes(key) ? WINTER : SPRING);
  for (const lot of ownedLots) put(lot.key, lot.count, "owned", lot.expiresAt);
  const snapshot = time => {
    const left = [], expired = [];
    for (const { key, amount, origin, expiresAt, due } of lots) {
      if (amount) (due <= time ? expired : left).push({ key, count: amount, origin, expiresAt, date: expiresAt.slice(0, 10) });
    }
    return { left, expired };
  };
  return { stock, put, lots, snapshot };
}

const percentAt = (level, exp) => level >= 300 ? 0 : exp * 100 / required(level);
const position = state => {
  const exp = Number(state.exp / SCALE);
  return { level: state.level, exp, percent: state.level === 300 ? null : percentAt(state.level, exp) };
};

// 소스 한 단위로 레벨이 바뀔 때까지만 묶는다. 유료 판은 결제 시점이 있어 따로 처리한다.
function consumeUnits(state, units, unitRate, apply) {
  let used = 0;
  while (used < units && state.level < 300) {
    const unit = unitRate(state.level);
    if (unit === null) break;
    if (unit <= 0n) throw new RangeError("invalidExpRate");
    const needed = BigInt(required(state.level)) * SCALE - state.exp;
    const n = Math.min(units - used, Number((needed + unit - 1n) / unit));
    apply(n, BigInt(n) * unit);
    used += n;
  }
  return used;
}

const addTotals = (target, additions) => {
  for (const [key, amount] of Object.entries(additions)) target[key] = (target[key] ?? 0) + amount;
};

function weeklyPath(ledger) {
  const weeks = [];
  for (const row of ledger) {
    if (row.date > MISSION_END) break;
    if (weeks.at(-1)?.week !== row.week) {
      weeks.push({ week: row.week, start: row.date, from: row.before, sources: {}, quantities: {},
        percentages: {}, maplePoints: 0, days: 0, percentGained: 0 });
    }
    const w = weeks.at(-1);
    w.days++;
    w.end = row.date;
    w.to = { level: row.level, exp: row.exp, percent: row.percent };
    w.percentGained += row.percentGained;
    w.maplePoints += row.maplePoints;
    w.passLevel = row.passLevel;
    for (const key of ["sources", "quantities", "percentages"]) addTotals(w[key], row[key]);
  }
  return weeks;
}

// 첫 화면 권장값은 별도 진입점으로 둔다. 기존 호출이나 저장된 0·false를 덮어쓰지 않는다.
export function seasonInput({ routine = {}, events = {}, ...input }) {
  const white = events.whiteArcus;
  const defined = fields => Object.fromEntries(Object.entries(fields ?? {}).filter(([, v]) => v !== undefined));
  return {
    useBlueberryAfter285: true, ...defined(input),
    routine: { parkRuns: PARK.free, huntHalfHours: 1, measuredIncludesCoupons: true,
      blueberrySeconds: 180, dawnBlueberrySeconds: 1800, saunaTiming: "early", ...defined(routine),
      daily: { grandis: routine.daily?.grandisPct !== undefined, ...defined(routine.daily) } },
    events: { snowRush: false, ...defined(events),
      whiteArcus: white === false ? false : { enabled: true, useCoupons: true, ...defined(white) } },
  };
}

function advancedRate(lv, custom) {
  if (lv < 291) return itemConversionRawExperience("adv", lv);
  const value = custom?.[lv];
  if (value === undefined) return null;
  if (!count(value)) throw new RangeError("invalidExpRate");
  return value;
}

// 마감 때 상급권만 추가한다고 놓는다. 직전 레벨의 초과량을 다음 장 계산에 넘긴다.
function shortage(end, goal, burning, freeHyper, custom) {
  if (!end) return null;
  let missingExp = 0, advCount = 0, carry = end.exp;
  let unknownAt = null;
  for (let lv = end.level; lv < goal; lv += burning && lv < 284 ? 2 : 1) {
    if (lv === 284 && freeHyper) continue;
    const need = required(lv);
    missingExp += need - (lv === end.level ? end.exp : 0);
    if (advCount === null) continue;
    if (carry >= need) {
      carry -= need;
      continue;
    }
    const rate = advancedRate(lv, custom);
    if (rate === null) {
      advCount = null;
      unknownAt = lv;
      continue;
    }
    const n = Math.ceil((need - carry) / rate);
    advCount += n;
    carry += n * rate - need;
  }
  return { missingExp, advCount, unknownAt };
}

// 비교 경로를 만들기 전에 원래 실측에 포함된 패스·월드 효과를 고정한다.
function measuredStartBonus({ current, pass = {}, routine, toggles = {}, burning = true }) {
  if (routine?.huntPctPer30 === undefined) return undefined;
  const off = key => toggles[key] === false;
  const original = passCalendar(pass, {}, current.date, off, false);
  return (off("challengersBonus") ? 0 : 50) + (burning ? 20 : 0) +
    (original.expPass && (!pass.expOn || pass.expOn <= current.date) ? 20 : 0);
}

// 한 번의 시뮬레이션에는 한 가지 일정만 있다. 원천 제외·비용·사용 시점 비교도 이 경로로 다시 돌린다.
function simulate(input, options = {}) {
  // 보류 문턱은 당일의 마지막 보상으로도 넘을 수 있다. 실제로 못 한 날만
  // 예약을 취소하고 재생해 재고·패스·주간 진행도를 함께 되돌린다.
  const replay = { released: new Set() };
  for (;;) {
    const result = simulateSchedule(input, options, replay);
    if (!result?.releaseEpic) return result;
    replay.released.add(result.releaseEpic);
  }
}

function simulateSchedule(input, { exclude, free = false, checkpoint, details = false, measuredStart, reference, through, rollover }, replay) {
  const { current, routine = {}, pass = {}, owned = {}, ownedLots = [], events = {}, toggles = {},
    burning = true, useBlueberryAfter285 = false, milestones = DEFAULT_GOALS } = input;
  const { level, date } = current;
  if (dayNumber(date) === null || date < MISSION_START) throw new RangeError("invalidDate");
  if (!Number.isInteger(level) || level < 260 || level > 299) throw new RangeError("invalidLevel");
  const targetLevel = goalLevel(input.targetLevel ?? (typeof input.goal === "number" ? input.goal : 285));
  milestones.forEach(goalLevel);
  const startSeconds = clockSeconds(current.time);
  const state = { level, exp: BigInt(startingExp(current)) * SCALE };
  const start = position(state);
  const weekAtStart = weekOf(date);
  const edits = input.dayEdits && cleanDayEdits(input.dayEdits, date);
  const schedule = edits && weekSchedule(edits);
  // 수량을 맞출 때 원래 쓰기로 한 몫만 재고에서 뺀다. 다른 날의 보유분은 당겨 쓰지 않는다.
  // 수정이 없으면 별도 시뮬레이션도, 날짜별 재고 조정도 하지 않는다.
  const hasEdit = key => edits && Object.values(edits).some(row => editCount(row[key]) > 0);
  const needsStock = edits && Object.keys(edits).length > 0;
  const original = reference ?? (needsStock ?
    replay.original ??= simulate({ ...input, dayEdits: undefined }, { exclude, free, measuredStart }).ledger : null);
  const discarded = {};
  // 각 항목의 편집 시각에 같은 가방·레벨로 자동 사용량만 다시 구한다.
  // 실제 시간표와 지급은 계속 현재 시각을 따른다.
  if (!reference && original && edits[date] && input.editTimes) {
    const cache = new Map();
    for (const key of [...ALL_ITEMS, "hunt"]) {
      const source = itemSource(key);
      const time = input.editTimes[source] ?? (key.startsWith("coupon") ? input.editTimes.hunt : null);
      if (!time || time === (input.ownedTime ?? current.time)) continue;
      if (!cache.has(time)) {
        const clock = input.ownedTime ? { ownedTime: time } : { current: { ...current, time } };
        cache.set(time, simulate({ ...input, ...clock, dayEdits: undefined }, { exclude, free, measuredStart, through: date }));
      }
      const baseline = cache.get(time);
      if (key === "hunt") original[0].quantities.hunt = baseline.quantities.hunt;
      else original[0].used[key] = baseline.used[key] ?? 0;
      if (key === "piggyBank") original[0].piggyBank = baseline.piggyBank;
    }
  }
  const { daily, weekly: tasks, events: season } = sourceSettings({
    daily: routine.daily, weekly: routine.weekly, events,
  }, true);
  const off = key => key === exclude || toggles[key] === false;
  const holds = {};
  for (const [name, threshold] of Object.entries(input.holdUntil ?? {})) {
    const key = sourceKey(name);
    if (!timingKeys.includes(key)) throw new RangeError("invalidReward");
    holds[key] = goalLevel(threshold);
  }
  const canUse = key => !off(key) && state.level >= (holds[key] ?? 0);
  const resumeWeek = !tasks.week || tasks.week === weekAtStart;
  const resumeDay = !daily.asOf || daily.asOf === date;
  const firstRuns = resumeWeek ? tasks.parkRunsThisWeek ?? 0 : 0;
  const park = count(routine.parkRuns ?? 0, PARK.dailyMax);
  const sundayPark = count(routine.sundayParkRuns ?? park, PARK.dailyMax);
  // 특정 일요일의 일반 몬파 증가율은 입력한 날짜에만 50%를 대신한다.
  const sundays = routine.sundayBonusPctByDate ?? {};
  for (const [day, rate] of Object.entries(sundays)) {
    const d = dayNumber(day);
    if (d === null || (d + 4) % 7 !== 0) throw new RangeError("invalidSunday");
    nonnegative(rate, 1000);
  }
  let parkTickets = daily.parkTickets ?? 0;
  const hunt = count(routine.huntHalfHours ?? 0, 48);
  const killsPer30 = count(routine.killsPer30 ?? SNOW_RUSH.killsPerSession);
  count(killsPer30 * 48);
  if (season.dvaHunt.countedKillsPer30 > killsPer30) throw new RangeError("invalidKills");
  const blueLimit = count(routine.blueberryPerDay ?? Number.MAX_SAFE_INTEGER);
  const blueSeconds = count(routine.blueberrySeconds ?? 1800, 1800);
  const dawnBlueSeconds = count(routine.dawnBlueberrySeconds ?? blueSeconds, 1800);
  if (!blueSeconds || !dawnBlueSeconds) throw new RangeError("invalidFarmTime");
  const reserve = routine.reserveMinutes ?? {};
  for (const key of ["park", "epicDungeon", "grandis"]) count(reserve[key] ?? 0, 1440);
  const minutes = {
    parkPerRun: count(routine.activityMinutes?.parkPerRun ?? 3, 1440),
    epicDungeon: count(routine.activityMinutes?.epicDungeon ?? 30, 1440),
    grandis: count(routine.activityMinutes?.grandis ?? 20, 1440),
  };
  const priority = routine.dawnPriority ?? "farm";
  if (!["farm", "hunt"].includes(priority)) throw new RangeError("invalidDawnPriority");
  const dailyGoal = !off("grandis") && daily.grandis;
  // 이미 보너스를 포함한 시작 레벨 실측에는 같은 추가율을 다시 더하지 않는다.
  const questRaw = (rate, pct, lv, extra) => pct === undefined ? rate(lv, extra) :
    Math.round(required(level) * pct / 100 * rate(lv, 0) / rate(level, 0));
  const epic = tasks.epicDungeon && !off("epicDungeon");
  const stage = free ? 0 : tasks.epicStage ?? 0;
  const parkQuest = !off("park") && !off("extremePark") && !off("weeklyQuest");
  const bosses = off("bosses") ? [] : tasks.bosses;
  const bossExp = weeklyBossRaw(bosses);
  if (off("whiteArcus")) season.whiteArcus.enabled = false;
  if (off("warmup")) season.warmup.newCharacter = false;
  if (off("snowRush")) season.snowRush.enabled = false;
  if (off("steamEngine")) season.steamEngine = false;
  if (off("passBoosters")) season.passBoosters = false;
  if (off("drink")) season.drink = undefined;
  if (off("winterPower")) season.winterPower = 0;
  if (free || off("attendanceMakeup")) season.whiteArcus.buyMissed = 0;
  const grants = eventCalendar(season, date);
  const passState = passCalendar(pass, season, date, off, free);
  const activeStart = date <= MISSION_END;
  const white = date <= WINTER_END && season.whiteArcus.enabled;
  const warmup = activeStart && season.warmup.newCharacter && season.warmup.missions.length > 0;
  const dva = date <= DVA_HUNT_END && season.dvaHunt.enabled && !off("dvaHunt") ?
    dvaCalendar(season.dvaHunt, date) : null;
  // 종료 직후 시작하는 경우에도 입력한 실측 추가율에서 종료된 특별 지원을 뺀다.
  const startPassBonus = passState.expPass && (!pass.expOn || pass.expOn <= date) ? 20 : 0;
  const seasonalBonus = (burning ? 20 : 0) + startPassBonus;
  const bonus = (off("challengersBonus") ? 0 : 50) + seasonalBonus;
  const { huntPctPer30, extraExpPct = 0, saunaHoursPerWeek = 0 } = routine;
  // 비교에서 바뀐 패스와 월드 효과만 실측 당시의 추가율에 가감한다.
  const referenceBonus = measuredStart ?? bonus;
  const { measuredBonusPct = referenceBonus } = routine;
  const measuredChange = bonus - referenceBonus;
  const measured = huntPctPer30 === undefined ? null : measuredHunt(level, huntPctPer30, measuredBonusPct);
  const couponsIncluded = flag(routine.measuredIncludesCoupons);
  const huntBonus = bonus + nonnegative(extraExpPct, 1000);
  const fieldBonus = measured ? nonnegative(measuredBonusPct) + measuredChange : huntBonus;
  nonnegative(measuredBonusPct);
  const weeklyTicks = ticks(nonnegative(saunaHoursPerWeek, 48));
  const firstTicks = ticks(nonnegative(routine.saunaHoursThisWeek ?? saunaHoursPerWeek, 48));
  const buySauna = (weeklyTicks || firstTicks) && !free && !off("saunaBought") && toggles.sauna !== false;
  const earlySauna = routine.saunaTiming === "early";
  if (routine.saunaTiming !== undefined && !earlySauna && routine.saunaTiming !== "even") {
    throw new RangeError("invalidSaunaTiming");
  }
  const has = key => owned[key] > 0 || ownedLots.some(lot => lot.key === key && lot.count > 0);
  const potions = POTIONS.filter(key => has(key) || white);
  const fields = [...CRYSTALS, "booster"].filter(key => has(key) || hasEdit(key) || (key === "booster"
    ? white || warmup || (activeStart && season.passBoosters)
    : date <= WINTER_END && season.snowRush.enabled));
  const itemKeys = [...ITEMS, ...potions, ...fields];
  const piggy = season.piggyBank ?? {};
  const hasPiggy = has("piggyBank") || !!piggy.perDay || hasEdit("piggyBank");
  const piggyMode = piggy.stockOnly ? "owned" : piggy.mode ?? "both";
  const piggyTotals = { used: 0, entries: 0, exchanges: 0 };
  const usePiggy = hasPiggy && piggy.enabled !== false && !off("piggyBank");
  if (hasPiggy) itemKeys.push("piggyBank");
  if (has("coupon3x") || hasEdit("coupon3x") || (white && season.whiteArcus.useCoupons)) itemKeys.push("coupon3x");
  if (buySauna) itemKeys.push("saunaBought");
  const alreadyClaimed = flag(input.hyperPotionClaimed, tasks.hyperPotionClaimed ?? false);
  const unclaimed284 = level === 284 && (input.hyperPotionClaimed ?? tasks.hyperPotionClaimed) === false;
  let awardHyper = burning && (level < 284 || unclaimed284) && activeStart && !alreadyClaimed && !has("hyperPotion284");
  if (has("hyperPotion284") || awardHyper) itemKeys.push("hyperPotion284");
  const bag = inventory(owned, ownedLots, itemKeys);
  const { stock } = bag;
  const totals = zeros(["hunt", "park", "blueberry", "adv", "sauna", ...potions, ...fields]);
  if (hasPiggy) totals.piggyBank = 0;
  if (dailyGoal) totals.grandis = 0;
  if (epic || hasEdit("epicDungeon")) totals.epicDungeon = 0;
  const questPossible = parkQuest && (firstRuns || park || sundayPark || daily.parkRunsToday);
  if (questPossible || hasEdit("park")) totals.extremePark = 0;
  if (bossExp) totals.bosses = 0;
  if (daily.desertSnowHours && !off("desertSnow")) totals.desertSnow = 0;
  if (itemKeys.includes("hyperPotion284")) totals.hyperPotion = 0;
  if (dva) totals.dvaMech = totals.dvaBomb = 0;
  if (buySauna) totals.saunaBought = 0;
  const assumptions = [
    "startDayInclusive", "huntBonusesAdditive", ...(Object.keys(sundays).length ? [] : ["ordinarySundayPark"]),
    "saunaNormalSpeed", "finalDayItemsOnlyBefore02",
    ...sourceAssumptions(daily, { ...tasks, extremePark: questPossible || tasks.extremePark }, season, fields, level, date),
  ];
  if (!pass.buyMissedLevels && !season.whiteArcus.buyMissed) assumptions.push("noPointPurchases");
  if (passState.manual) assumptions.push("weeklyPointsOnFirstDayThenThursday");
  if (!pass.claimed) assumptions.push("priorPassLevelsClaimed");
  if (!passState.premium) assumptions.push("premiumExcluded");
  if (blueLimit === BLUEBERRY_DAILY_LIMIT) assumptions.push("blueberryTwoPerDay");
  if (dva) {
    assumptions.push("dvaHunt");
    if (season.dvaHunt.bombs && !holds.dvaBomb) assumptions.push("dvaBomb");
  }
  if (measured) assumptions.push("measuredHuntScalesWithMobExp", "measuredHuntIncludesBonuses");
  if (buySauna) assumptions.push("saunaSeparateFromHunt");
  if (burning) assumptions.push("burningOddPlusTwo", "burning283To285", "burningAppliesToPotionLevelUp");
  if (burning || has("hyperPotion284")) assumptions.push("hyperPotionOnlyWhenReached284", "hyperPotionGivesFullLevel284");
  if (burning || has("hyperPotion284") || potions.length) assumptions.push("potionsBeforeRoutine");
  if (!useBlueberryAfter285) assumptions.push("saveBlueberryAt285");

  const ledger = [], lost = [];
  let delayedPass = false;
  const carryAllowed = new Set();
  const costs = { park: 0, epicDungeon: 0, saunaBought: 0, passMakeup: 0, attendanceMakeup: 0 };
  const status = {
    parkQuestRuns: { state: "confirmed", value: PARK_QUEST_RUNS, basis: "G463.6/U806" },
    parkQuestLevel: { state: "unverified", basis: "claimLevel" },
    pass: { state: passState.manual ? "policy" : "confirmed", mode: passState.mode,
      basis: passState.manual ? "weeklyProjection" : "U819.1592-1609" },
    passParkRuns: { state: "confirmed", value: PASS_PARK_RUNS, basis: "U819.1599" },
    blueberryTime: { state: "policy", seconds: blueSeconds, dawnSeconds: dawnBlueSeconds, limit: routine.blueberryPerDay ?? null },
    rateRounding: { state: "unverified", basis: "integerExp/720" },
  };
  const uncertain = (key, basis) => { status[key] ??= { state: "unverified", basis }; };
  if (dva && season.dvaHunt.stagesPerMech) {
    status.dva = { state: "policy", basis: "fixedStages", value: season.dvaHunt.stagesPerMech };
  } else if (dva) uncertain("dva", "conditionalMissile/expectedExp");
  if (dailyGoal && daily.grandisPct) status.grandis = { state: "user", basis: "grandisPct/scaled" };
  if (parkQuest && tasks.parkQuestPct) status.weeklyQuestRaw = { state: "user", basis: "parkQuestPct/scaled" };
  if (Object.keys(sundays).length) status.sunday = { state: "user", basis: "sundayBonusPctByDate" };
  if (date <= DECEMBER_31 || routine.activityMinutes || startSeconds) status.duration = {
    state: "policy", minutes, priority, basis: routine.activityMinutes ? "user" : "dawnEstimate",
  };
  if (season.steamEngine) uncertain("steamEnd", "U819.2151-2164");
  if (bossExp) uncertain("bosses", "previousSeason");
  if (fields.length) uncertain("fieldEnd", "full100SecondsBeforeExpiry");
  if (warmup && season.warmup.missions.includes("created")) uncertain("vipBuff", "U819.2432/excluded");
  if (season.snowRush.enabled && !season.snowRush.manual) uncertain("snowRush", "successfulExcavation");
  if (fields.includes("frozenCrystal")) uncertain("frozenCrystal", "boosterEstimate");
  if (Object.keys(owned).some(key => owned[key] && key !== "piggyBank")) uncertain("ownedExpiry", "defaultItemDeadline");
  if (level >= 297) uncertain("required297to299", "conflictingTables");
  if (parkTickets) uncertain("parkTicketDeadline", "notProvided");
  if (hasPiggy) {
    status.piggyBankRules = { state: "confirmed", basis: "U819.2572-2594" };
    status.piggyBank = { state: "unverified", basis: "48618/stage1Only", mobs: PIGGY_BANK.stage1Mobs };
    status.piggyBankSupply = { state: "user", basis: piggyMode };
  }
  let week, spent = 0, jumps = 0, totalGauge = 0, extraSauna = 0;
  let chargedTicks = count(input.saunaTicks ?? 0, 359);
  let chargedOwned = !!input.chargedOwned;
  function snapshot(time) {
    const rewards = bag.snapshot(time);
    // 옛 remaining은 시간표의 미사용 칸, 여기에는 정시 단위 구매 후 남은 충전량까지 기록한다.
    const ticksLeft = (stock.saunaBought ?? 0) + extraSauna;
    if (ticksLeft) rewards.left.push({ key: "saunaBought", count: ticksLeft, origin: "purchase",
      expiresAt: SAUNA_END, date: SAUNA_END.slice(0, 10) });
    if (parkTickets) rewards.left.push({ key: "parkTicket", count: parkTickets, origin: "owned", expiresAt: null, date: null });
    return rewards;
  }
  let targetCost = level >= targetLevel ? 0 : null;
  let firstHit = level >= targetLevel ? { ...start, date, source: null } : null;
  let targetStock = level >= targetLevel ? snapshot(dayNumber(date) * DAY_SECONDS + startSeconds) : null;
  let seasonStock;
  const emptySources = zeros(Object.keys(totals)), emptyItems = zeros(itemKeys), emptyCost = zeros(Object.keys(costs));
  const currentDay = dayNumber(date);
  const ownedAt = currentDay * DAY_SECONDS + clockSeconds(input.ownedTime);
  const expiredOwned = lot => lot.origin === "owned" && lot.due <= ownedAt;
  const lastDay = dayNumber(through ?? (checkpoint ? DECEMBER_31 : GROWTH_END));
  const isThreshold = key => holds[key] && holds[key] > level;

  for (let d = currentDay; d <= lastDay && state.level < 300; d++) {
    const { day, weekNumber } = seasonDays[d - firstDay];
    const first = d === currentDay;
    const active = day <= MISSION_END;
    const probe = checkpoint && day === DECEMBER_31;
    const omitNewLevels = probe && checkpoint.withoutNewPassLevels;
    const dawn = probe && checkpoint.seconds < DAY_SECONDS;
    if (probe && checkpoint.from278 !== undefined) {
      state.level = 278;
      state.exp = (BigInt(required(278)) * BigInt(checkpoint.from278) / 100000n) * SCALE;
    }
    const end = d * DAY_SECONDS + (probe ? checkpoint.seconds : active ? DAY_SECONDS : ITEM_END_HOUR * 3600);
    let now = d * DAY_SECONDS + (first ? startSeconds : 0);
    const startTime = now;
    if (now >= end) break;
    const newWeek = active && week?.number !== weekNumber;
    const sunday = (d + 4) % 7 === 0;
    const today = first && resumeDay;
    const changes = edits?.[day];
    // 이월분을 다시 편집할 때는 전날까지의 수정만 적용한 오늘의 자동 사용량을 쓴다.
    // 앞 날짜의 기준표를 공유해 연속 이월 횟수에 따라 재귀가 깊어지지 않게 한다.
    if (!reference && changes && carryAllowed.size && original[d - currentDay]) {
      const couponEdit = changes.hunt !== undefined || changes.coupon3x !== undefined || changes.coupon4x !== undefined;
      const carried = new Set([...carryAllowed].filter(key => changes[key] !== undefined));
      // 사냥 시간을 공유하는 두 배수는 하나만 이월해도 둘의 자동 배정이 모두 달라진다.
      if (couponEdit && (carryAllowed.has("coupon3x") || carryAllowed.has("coupon4x"))) {
        carried.add("coupon3x");
        carried.add("coupon4x");
      }
      if (carried.size) {
        const prior = Object.fromEntries(Object.entries(edits).filter(([when]) => when < day));
        const auto = simulate({ ...input, dayEdits: prior }, { exclude, free, measuredStart, reference: original, through: day });
        for (const key of carried) original[d - currentDay].used[key] = auto.used[key] ?? 0;
      }
    }
    const normal = original?.[d - currentDay];
    const assigned = schedule?.[weekNumber];
    const onDay = key => assigned?.[key] === undefined || assigned[key] === day;
    const plannedRuns = sunday ? sundayPark : park;
    let runs = !active || off("park") ? 0 : today ? daily.parkRunsToday ?? plannedRuns : plannedRuns;
    const customPark = changes?.park !== undefined && exclude !== "park";
    if (customPark) runs = Math.min(editCount(changes.park), PARK.dailyMax - (today ? input.completedPark ?? 0 : 0));
    // 유료 판 제외나 시간 제약을 적용하기 전, 사용자가 직접 줄인 몫만 완료다.
    // 먼저 마친 판부터 무료분 → 티켓 순으로 썼으므로 나머지만 이후 판에 배정한다.
    const parkRemaining = today && customPark ? (changes.park?.planned === undefined ? normal?.quantities.park ?? 0 :
      Math.max(0, changes.park.planned - (input.completedPark ?? 0))) : 0;
    const finishedPark = Math.max(0, parkRemaining - runs);
    const availableFree = today ? daily.freeRunsLeft ?? PARK.free : PARK.free;
    const freeRuns = Math.max(0, availableFree - finishedPark);
    parkTickets -= Math.min(parkTickets, Math.max(0, finishedPark - availableFree));
    const allowPaidPark = !free && (customPark || (daily.allowPaidPark ?? plannedRuns > PARK.free));
    if (today && runs && daily.parkRunsToday !== undefined && daily.freeRunsLeft === undefined && allowPaidPark) {
      status.freeRunsLeft = { state: "policy", value: PARK.free, basis: "assumedDailyFreeRuns" };
    }
    if (!allowPaidPark) runs = Math.min(runs, freeRuns + parkTickets);
    const wanted = today && input.completedHunt ? 0 : changes?.hunt ?? (today ? daily.huntHalfHoursToday ?? hunt : hunt);
    let sessions = !active || off("hunt") ? 0 : Math.min(wanted, Math.floor((end - now) / 1800));
    const buffs = eventBonuses(day, season);
    const before = position(state);
    const beforeJumps = jumps;
    const beforeCost = spent;
    const sources = { ...emptySources }, quantities = { ...emptySources }, percentages = { ...emptySources };
    const received = { ...emptyItems }, used = { ...emptyItems }, cost = { ...emptyCost };
    const row = { date: day, week: weekNumber, before, received, used, sources, quantities, percentages,
      cost, grants: [], firstUseLevel: {} };
    if (details) row.steps = [];
    const put = (key, n, origin, expiresAt = SPRING) => {
      if (!n) return;
      bag.put(key, n, origin, expiresAt);
      received[key] = count(received[key] + n);
      row.grants.push({ key, count: n, origin, expiresAt });
    };
    const pay = (key, n) => {
      cost[key] += n;
      costs[key] += n;
      spent += n;
    };
    if (first && unclaimed284 && awardHyper) {
      put("hyperPotion284", 1, "burning");
      awardHyper = false;
    }
    if (active) passState.open(day, put);
    if (newWeek) {
      const skip = tasks.skipWeek === weekNumber;
      const resume = first && resumeWeek;
      week = { number: weekNumber, parkRuns: resume ? firstRuns : 0,
        questClaimed: resume ? tasks.parkQuestClaimed ?? skip : skip,
        epicDone: resume ? tasks.epicDone ?? skip : skip, bossesDone: skip };
      const passLevels = passState.begin(week, first, put, omitNewLevels);
      if (passLevels) pay("passMakeup", passLevels * MAKEUP_PRICE.passLevel);
      const supply = season.supply;
      if (supply && !off("supply")) {
        if (first) put("adv", supply.ready ?? 0, "supply", SUPPLY_END);
        else {
          const points = weekNumber === weekAtStart + 1 ? supply.firstWeekPoints ?? supply.pointsPerWeek : supply.pointsPerWeek;
          put("adv", supplyTickets(points ?? 0), "supply", SUPPLY_END);
        }
      }
    }
    // passState.begin 이후에 완료분을 더해 이번에 채운 7판 미션도 반영한다.
    if (finishedPark) week.parkRuns += finishedPark;
    const event = grants(day, null, 0, 0, newWeek, killsPer30);
    for (const [origin, bundle] of Object.entries(event.byOrigin)) {
      for (const [key, n] of Object.entries(bundle)) put(key, n, origin, origin === "warmup" ? SPRING : WINTER);
    }
    if (white) {
      row.observation = event.observation;
      if (event.completed !== undefined) row.attendance = { completed: event.completed, thisWeek: event.thisWeek };
      if (event.purchased) {
        row.attendance.purchased = event.purchased;
        pay("attendanceMakeup", event.purchased * MAKEUP_PRICE.attendance);
      }
    }

    // 추가한 물품은 당일에만 유효하다. 기존 묶음의 기한을 연장하지 않는다.
    const limits = {};
    if (delayedPass && normal) {
      // 실제 진행도에서 미션을 늦게 달성해도, 뒤늦게 받은 물품을 다른 날짜에
      // 자동으로 더 쓰지 않는다. 남은 묶음은 원래 기한과 함께 보유분에 남긴다.
      for (const key of ["sauna", "blueberry", "adv", "coupon4x", "coupon3x", "booster"]) {
        if (!carryAllowed.has(key)) limits[key] = normal.used[key] ?? 0;
      }
    }
    if (changes) {
      for (const [source, value] of Object.entries(changes)) {
        const key = source === "hyperPotion" ? "hyperPotion284" : source;
        if (!ALL_ITEMS.includes(key)) continue;
        if (value?.carry) carryAllowed.add(key);
        let n = editCount(value);
        if (key === "blueberry") n = Math.min(n, blueLimit);
        if (key === "piggyBank") n = Math.min(n, PIGGY_BANK.dailyMax - (today ? piggy.usedToday ?? 0 : 0));
        limits[key] = n;
        if (exclude === source || !n || (key === "piggyBank" && day > PIGGY_BANK.acquireThrough)) continue;
        const extra = n - (normal?.used[key] ?? 0);
        if (extra > 0) put(key, extra, "dayEdit", addDays(day, 1) + "T00:00:00");
      }
      // 사냥을 줄였을 때 못 쓰는 쿠폰도 다른 날의 자동 사용량을 늘리지 않는다.
      if (changes.hunt !== undefined || changes.coupon3x !== undefined || changes.coupon4x !== undefined) {
        const first = changes.coupon3x !== undefined && changes.coupon4x === undefined ? "coupon3x" : "coupon4x";
        // 오늘의 사냥 수정도 편집한 횟수가 폐기 기준이다. 실제 사용은 아래 사냥 루프가 제한한다.
        let slots = today && changes.hunt !== undefined ? wanted : sessions;
        for (const key of [first, first === "coupon3x" ? "coupon4x" : "coupon3x"]) {
          limits[key] = Math.min(slots, limits[key] ?? normal?.used[key] ?? 0);
          slots -= limits[key];
        }
      }
    }
    // 다음 분모까지 먼저 반영하고, 284 보상은 별도 원천으로만 붙인다.
    function give(key, n, amount, bonusPct) {
      if (state.level >= 300 || !n) return;
      // 메카와 자폭은 충전량을 그대로 소진하고 이 날짜의 경험치만 제외한다.
      if ((key === "dvaMech" || key === "dvaBomb") && changes?.[key] === 0) return;
      const prior = details ? position(state) : null;
      const lv = state.level;
      const startPct = percentAt(lv, Number(state.exp / SCALE));
      const oldSkips = jumps;
      const scaled = typeof amount === "bigint" ? amount : BigInt(count(amount)) * SCALE;
      const added = Number((scaled + state.exp % SCALE) / SCALE);
      sources[key] += added;
      quantities[key] += n;
      row.firstUseLevel[key] ??= lv;
      state.exp += scaled;
      while (state.level < 300 && state.exp >= BigInt(required(state.level)) * SCALE) {
        state.exp -= BigInt(required(state.level)) * SCALE;
        const jump = active && burning && state.level < 284;
        if (jump && state.level === 283) uncertain("burning283", "U819.1805");
        if (jump) jumps++;
        state.level += jump ? 2 : 1;
        if (state.level >= 297) uncertain("required297to299", "conflictingTables");
        if (state.level === 284 && active && awardHyper) {
          awardHyper = false;
          put("hyperPotion284", 1, "burning");
        }
      }
      const gained = (state.level - lv - (jumps - oldSkips)) * 100 +
        percentAt(state.level, Number(state.exp / SCALE)) - startPct;
      percentages[key] += gained;
      if (details) row.steps.push({ source: key, quantity: n, required: required(lv),
        before: prior, after: position(state), bonusLevels: jumps - oldSkips, percent: gained, raw: added,
        unitRaw: (Number(scaled / SCALE) + Number(scaled % SCALE) / 720) / n, bonusPct: bonusPct ?? null });
      if (active && targetCost === null && state.level >= targetLevel) {
        targetCost = spent;
        firstHit = { ...position(state), date: day, source: key };
      }
      if (state.level > lv && state.level >= 284) consumeHyper();
    }

    function take(key, limit, seconds, consume, onlyLot) {
      if (limits[key] !== undefined) limit = Math.min(limit, limits[key] - (used[key] ?? 0));
      if (!stock[key] || state.level >= 300 || limit <= 0) return 0;
      if (!canUse(itemSource(key)) && !(editCount(changes?.[key]) > 0 && exclude !== itemSource(key))) return 0;
      let done = 0;
      // 정확히 마감까지 예약해도 상급권과 이어 받는 비약은 마지막 유효 초에 쓸 수 있다.
      const at = seconds === 0 && now === end ? end - 1 : now;
      for (const lot of onlyLot ? [onlyLot] : bag.lots) {
        if (done >= limit || state.level >= 300) break;
        if (lot.key !== key || lot.amount <= 0 || lot.due <= at || at >= end || expiredOwned(lot)) continue;
        const window = Math.min(lot.due, end) - now;
        const maximum = seconds ? Math.floor(window / seconds) : Infinity;
        const n = Math.min(lot.amount, limit - done, maximum);
        if (!n) continue;
        const consumed = consume(n);
        lot.amount -= consumed;
        used[key] += consumed;
        stock[key] -= consumed;
        now += consumed * seconds;
        done += consumed;
      }
      return done;
    }
    function consumeHyper() {
      if (state.level < 284 || !stock.hyperPotion284 || !canUse("hyperPotion")) return;
      // 재귀로 같은 한 병을 두 번 쓰지 않도록 재고를 먼저 차감한다.
      if (take("hyperPotion284", 1, 0, n => n)) give("hyperPotion", 1, required(284));
    }
    const units = (key, n, rate) => consumeUnits(state, n, rate, (qty, raw) => give(key, qty, raw));
    const itemRate = key => lv => BigInt(itemConversionRawExperience(key, lv)) * SCALE;
    const consumePotions = () => {
      consumeHyper();
      for (const key of potions) {
        if (take(key, Infinity, 0, n => units(key, n, itemRate(key))) && burning) uncertain("potionJump", "U819.1805");
      }
    };
    consumePotions();

    // 1/21은 02시 전에 가방부터, 나머지 날짜는 사냥·가동 뒤 부스터보다 먼저 쓴다.
    function consumePiggyBank(onlyLot) {
      if ((!usePiggy && !(limits.piggyBank && exclude !== "piggyBank")) || state.level >= 300 || day > PIGGY_BANK.expiresAt.slice(0, 10)) return;
      const resume = first && (!piggy.asOf || piggy.asOf === date);
      const already = resume ? piggy.usedToday ?? 0 : 0;
      const planned = limits.piggyBank ?? Math.max(0, (piggy.perDay ?? 0) - already);
      const info = row.piggyBank ??= { ...PIGGY_BANK, already, planned,
        monsterLevel: piggy.monsterLevel ?? state.level, used: 0, secondsUsed: 0,
        entry: 0, exchange: 0, outOfRange: false };
      const remaining = planned - info.used;
      if (!remaining || now >= timestamp(PIGGY_BANK.expiresAt)) return;
      info.monsterLevel = piggy.monsterLevel ?? state.level;
      if (Math.abs(info.monsterLevel - state.level) > PIGGY_BANK.fieldRange) {
        info.outOfRange = true;
        return;
      }
      const available = bag.lots.reduce((n, lot) => n + (lot.key === "piggyBank" && lot.due > now && !expiredOwned(lot) ? lot.amount : 0), 0);
      // 사용 목표가 보유분보다 클 때에만 그 차이를 직접 확보할 계획으로 잡는다.
      if (!onlyLot && day <= PIGGY_BANK.acquireThrough && remaining > available) {
        if (["both", "entry"].includes(piggyMode) && !already && !(resume && piggy.entryClaimed)) {
          info.entry = 1;
          put("piggyBank", 1, "piggyBankEntry", PIGGY_BANK.expiresAt);
        }
        if (["both", "exchange"].includes(piggyMode) || limits.piggyBank !== undefined) {
          info.exchange = remaining - available - info.entry;
          put("piggyBank", info.exchange, "piggyBankExchange", PIGGY_BANK.expiresAt);
        }
        piggyTotals.entries += info.entry;
        piggyTotals.exchanges += info.exchange;
      }
      const consumed = take("piggyBank", remaining, PIGGY_BANK.seconds, n => {
        let used = 0;
        while (used < n && state.level < 300) {
          const mob = piggy.monsterLevel ?? state.level;
          if (Math.abs(mob - state.level) > PIGGY_BANK.fieldRange) {
            info.outOfRange = true;
            break;
          }
          give("piggyBank", 1, piggyBankRaw(mob), 0);
          used++;
        }
        return used;
      }, onlyLot);
      info.used += consumed;
      info.secondsUsed = info.used * PIGGY_BANK.seconds;
      piggyTotals.used += consumed;
    }
    const passChange = (passState.paidOn(day) ? 20 : 0) - startPassBonus;
    const activeFieldBonus = active ? fieldBonus + buffs.field + passChange : Math.max(0, fieldBonus - seasonalBonus);
    const saunaRate = lv => BigInt(itemConversionRawExperience("sauna", lv));
    // 같은 기한의 농장·사우나가 시간을 다 쓰기 전에 만료 상급권부터 처리한다.
    for (const lot of bag.lots) {
      if (lot.due >= end) break;
      if (lot.key === "adv" && lot.amount && lot.due > now) advancedTickets(lot);
    }
    // 오늘 중 만료되는 묶음만 기한순으로 먼저 쓴다. 같은 종류의 나머지는 기존 순서를 유지한다.
    for (const lot of bag.lots) {
      if (lot.due >= end) break;
      if (!lot.amount || lot.due <= now) continue;
      if (lot.key === "blueberry") blueberries(lot);
      else if (lot.key === "sauna") saunaTickets(lot);
      else if (lot.key === "piggyBank") consumePiggyBank(lot);
      else if (fields.includes(lot.key)) field(lot.key, lot);
    }
    if (day === PIGGY_BANK.expiresAt.slice(0, 10)) consumePiggyBank();

    // 새벽, 시각을 입력한 첫날, 소요 시간을 지정한 일과는 하나의 시간 예산에서 차감한다.
    // 검산/독립.mjs의 가정(몬파 한 판 3분, 에픽 30분, 일퀘 20분)은 직접 바꿀 수 있다.
    const timed = dawn || (active && (routine.activityMinutes !== undefined || (first && startSeconds > 0)));
    let allowEpic = (epic || (assigned?.epicDungeon === day && exclude !== "epicDungeon")) &&
      onDay("epicDungeon") && !week?.epicDone;
    let doGrandis = dailyGoal && changes?.grandis !== 0 && !(today && daily.grandisDone);
    if (timed) {
      if (dawn && priority === "farm") blueberries();
      const beforeBooking = now;
      const huntFirst = dawn && priority === "hunt";
      let remaining = end - now;
      const reserveTime = (n, minutes) => {
        const seconds = minutes * 60;
        const amount = seconds ? Math.min(n, Math.floor(remaining / seconds)) : n;
        remaining -= amount * seconds;
        now += amount * seconds;
        return amount;
      };
      if (huntFirst) {
        sessions = Math.min(sessions, Math.floor(remaining / 1800));
        remaining -= sessions * 1800;
      }
      runs = reserveTime(runs, minutes.parkPerRun);
      allowEpic = allowEpic && !replay.released.has(day) && !!reserveTime(1, minutes.epicDungeon);
      if (!huntFirst) {
        sessions = Math.min(sessions, Math.floor(remaining / 1800));
        remaining -= sessions * 1800;
      }
      doGrandis = doGrandis && !!reserveTime(1, minutes.grandis);
      row.activitySeconds = now - beforeBooking;
    }

    function field(key, onlyLot) {
      if (!stock[key]) return;
      take(key, Infinity, FIELD_SECONDS, n => units(key, n, lv => BigInt(fieldRaw(key, lv, activeFieldBonus)) * SCALE), onlyLot);
    }
    // 2/18 새벽에는 기한이 얼마 남지 않은 결정부터 쓴다.
    if (day === CRYSTAL_END) for (const key of CRYSTALS) field(key);
    if (active) {
      for (let i = 0; i < sessions && now + 1800 <= end && state.level < 300; i++) {
        let coupon = 0;
        if (!measured || !couponsIncluded) {
          if (take("coupon4x", 1, 0, n => n)) coupon = 300;
          else if (take("coupon3x", 1, 0, n => n)) coupon = (WHITE_ARCUS.couponFactor - 1) * 100;
        }
        const amount = measured ? measured(state.level, coupon + passChange + measuredChange) :
          Math.round(killsPer30 * MOB_BASE_EXP[state.level] * huntLevelFactor(0) *
            (100 + huntBonus + buffs.hunt + buffs.field + coupon + passChange) / 100);
        give("hunt", 1, amount, measured ? null : huntBonus + buffs.hunt + buffs.field + coupon + passChange);
        now += 1800;
      }
    }
    for (const [key, n] of Object.entries(event.afterHunt?.(quantities.hunt) ?? {})) put(key, n, "snowRush", WINTER);
    const inField = quantities.hunt > 0 || (first && season.dvaHunt.inField &&
      (!season.dvaHunt.asOf || season.dvaHunt.asOf === date));
    if (dva && day <= DVA_HUNT_END) {
      if (!first) dva.recharge();
      const perSession = season.dvaHunt.countedKillsPer30 ?? killsPer30;
      const kills = quantities.hunt * perSession;
      if (changes?.hunt !== undefined && normal && quantities.hunt < normal.quantities.hunt) {
        // 원래 일정의 충전·가동·자폭 상태를 한 번만 진행한다. 남은 사냥에서
        // 실제로 가능한 가동과 그 시점까지의 자폭만 경험치로 지급한다.
        const allowed = Math.floor((kills + dva.snapshot().killProgress) / DVA_HUNT.killsPerMech);
        let activations = 0;
        const award = (key, n, raw) => {
          if (key === "dvaMech") activations++;
          if (inField && activations <= allowed) give(key, n, raw);
        };
        dva.run({ kills: normal.quantities.hunt * perSession, inField: true, canUse, state, give: award });
      } else dva.run({ kills, inField, canUse, state, give });
    }
    if (day <= PIGGY_BANK.acquireThrough) consumePiggyBank();
    if (day < CRYSTAL_END) for (const key of CRYSTALS) field(key);
    field("booster");

    function weekRewards() {
      if (!active || state.level >= 300 || (now >= end && !timed)) return;
      if (parkQuest && onDay("extremePark") && !week.missedClaim && !week.questClaimed && week.parkRuns >= PARK_QUEST_RUNS && canUse("extremePark")) {
        if (state.level < 285 || state.level > 295) uncertain("weeklyQuestRaw", "levelTableEstimate");
        week.questClaimed = true;
        give("extremePark", 1, questRaw(extremeRaw, tasks.parkQuestPct, state.level, buffs.park),
          tasks.parkQuestPct ? null : buffs.park);
      }
      if (state.level < 300 && allowEpic && !week.epicDone && canUse("epicDungeon")) {
        const reward = epicReward(state.level, stage, buffs.epic);
        row.epic = reward;
        if (stage && buffs.epic) uncertain("epicStacking", "U819.2153/2158");
        week.epicDone = true;
        pay("epicDungeon", reward.maplePoints);
        give("epicDungeon", 1, reward.raw, buffs.epic);
      }
      if (state.level < 300 && bossExp && !week.bossesDone) {
        week.bossesDone = true;
        week.bossClears += bosses.length;
        give("bosses", bosses.length, bossExp);
      }
      if (state.level < 300) {
        if (!omitNewLevels) passState.complete(week, put);
        field("booster");
      }
    }
    // 이미 시간 예산을 배정한 판·던전은 남은 시간이 정확히 0이어도 완료분이다.
    if (active && state.level < 300 && (now < end || timed)) {
      if (!(first && passState.loginDoneToday)) week.logins++;
      const alreadyHunted = today && changes?.hunt !== undefined && normal ? normal.quantities.hunt : 0;
      week.kills += Math.max(quantities.hunt, alreadyHunted) * killsPer30;
      const factor = 100 + buffs.park + (sunday ? sundays[day] ?? 50 : 0);
      row.park = { free: 0, tickets: 0, paid: 0, sunday };
      for (let i = 0; i < runs && state.level < 300; i++) {
        if (i < freeRuns) row.park.free++;
        else if (parkTickets) {
          parkTickets--;
          row.park.tickets++;
        } else if (!allowPaidPark) break;
        else {
          row.park.paid++;
          pay("park", PARK.paidPrice);
        }
        week.parkRuns++;
        give("park", 1, Math.round(monsterParkRawForLevel(state.level) * factor / 100), factor - 100);
      }
      if (doGrandis && state.level < 300) {
        if (state.level < 280) uncertain("grandis", "levelTableEstimate");
        give("grandis", 1, questRaw(grandisRaw, daily.grandisPct, state.level, buffs.grandis),
          daily.grandisPct ? null : buffs.grandis);
      }
      weekRewards();
    }

    function blueberries(onlyLot) {
      const blueTime = dawn ? dawnBlueSeconds : active ? blueSeconds : 1800;
      take("blueberry", blueLimit - used.blueberry, blueTime, n => {
        let spent = 0;
        while (spent < n && state.level < 300 && (state.level < 285 || useBlueberryAfter285)) {
          give("blueberry", 1, blueberryRawForLevel(state.level));
          spent++;
        }
        return spent;
      }, onlyLot);
    }
    function advancedTickets(onlyLot) {
      take("adv", Infinity, 0, n => units("adv", n, lv => {
        // 업데이트 818 이후 단가를 확인할 때까지 290 단가로 대체하지 않는다.
        const rate = advancedRate(lv, routine.advRawByLevel);
        if (rate === null) {
          status.adv291to299 = { state: "unverified", basis: "U818/excluded", level: lv };
          return null;
        }
        if (lv >= 291) status.adv291to299 ??= { state: "user", basis: "advRawByLevel" };
        return BigInt(rate) * SCALE;
      }), onlyLot);
    }
    function consumables() {
      blueberries();
      advancedTickets();
    }
    function saunaTickets(onlyLot) {
      // 기한은 이용권을 충전하는 순간까지만 적용한다. 충전 후에는 5초 단위로 소진한다.
      if (chargedTicks && !off("sauna") && !off("saunaBought")) {
        // 이미 충전된 시간은 이용권을 또 쓰지 않고 기존 충전 시간(5초 단위)으로 표시한다.
        const available = Math.min(chargedTicks, Math.floor((end - now) / 5));
        if (changes?.saunaBought === 0) chargedTicks = 0;
        else if (available) {
          sources.saunaBought ??= 0;
          quantities.saunaBought ??= 0;
          percentages.saunaBought ??= 0;
          const n = units("saunaBought", available, saunaRate);
          used.saunaBought = (used.saunaBought ?? 0) + n;
          now += n * 5;
          chargedTicks -= n;
        }
      }
      for (const lot of onlyLot ? [onlyLot] : bag.lots) {
        if (lot.key !== "sauna" || !lot.amount) continue;
        // 새 충전마다 1분을 확보한다. 만료 시각 자체는 사용할 수 없다.
        const window = Math.min(end, lot.due - 1) - now;
        if (window < 60) continue;
        take("sauna", 1 + Math.floor((window - 60) / 1800), 0, n => {
          const ticks = units("sauna", Math.min(n * 360, Math.floor((end - now) / 5)), saunaRate);
          const tickets = Math.ceil(ticks / 360);
          // 최고 레벨에서 지급이 끝나도 온전히 예약한 30분은 기존과 같다.
          const booked = Math.min(tickets * 360, Math.floor((end - now) / 5));
          chargedTicks += tickets * 360 - booked;
          if (booked < tickets * 360) {
            chargedOwned = lot.origin === "owned";
            row.saunaSeconds = ((used.sauna + tickets) * 360 - chargedTicks) * 5;
          }
          now += booked * 5;
          return tickets;
        }, lot);
      }
    }
    consumables();
    saunaTickets();
    if (quantities.sauna) quantities.sauna = used.sauna;
    if (buySauna && active && state.level < 300) {
      const schedule = saunaSchedule(day, week.number === weekAtStart ? firstTicks : weeklyTicks);
      if (newWeek) {
        const n = earlySauna ? (first ? firstTicks : weeklyTicks) : schedule.left;
        received.saunaBought = n;
        stock.saunaBought += n;
        const hours = Math.max(0, Math.ceil((n - extraSauna) / 720));
        extraSauna += hours * 720 - n;
        pay("saunaBought", hours * SAUNA_HOUR_PRICE);
        if (n % 720) status.saunaPurchase = { state: "policy", basis: "wholeHoursRoundedUp" };
      }
      const reserveTime = timed ? 0 : ["park", "grandis", "epicDungeon"].reduce((s, k) =>
        s + (quantities[k] ? (reserve[k] ?? 0) * 60 : 0), 0);
      const allowed = Math.max(0, Math.floor((end - now - reserveTime) / 5));
      const n = Math.min(stock.saunaBought, earlySauna ? Infinity : schedule.today, allowed);
      const purchased = changes?.saunaBought === 0 ? 0 : units("saunaBought", n, saunaRate);
      used.saunaBought += purchased;
      now += purchased * 5;
      stock.saunaBought -= changes?.saunaBought === 0 ? n : purchased;
    }
    if (daily.desertSnowHours && changes?.desertSnow !== 0 && !off("desertSnow") && day <= WINTER_END) {
      const n = Math.min(ticks(daily.desertSnowHours), Math.floor((end - now) / 5));
      now += units("desertSnow", n, lv => BigInt(desertSnowHourly(lv))) * 5;
    }
    // 수요일 저녁에 다른 보상으로 문턱을 넘은 경우도 같은 날 수령할 수 있다.
    // 도달하지 못한 주는 다음 주로 보상을 넘기지 않는다.
    if (Object.keys(holds).length && now < end) {
      let previous;
      do {
        previous = state.level;
        if (dva && day <= DVA_HUNT_END && inField && isThreshold("dvaBomb")) {
          dva.run({ kills: 0, inField, canUse, state, give });
        }
        consumePotions();
        weekRewards();
        consumables();
      } while (state.level !== previous && state.level < 300 && now < end);
    }
    if (timed && allowEpic && minutes.epicDungeon && holds.epicDungeon && !week.epicDone) {
      // 모든 활동에 충분한 시간이 남고 중간에 만료되는 물품도 없으면
      // 앞당겨도 같은 순서·수량이다. 이때는 빈 예약만 취소한다.
      const longest = Math.max(1800, minutes.grandis * 60);
      if (end - now < longest || bag.lots.some(lot => lot.due > startTime && lot.due < end)) {
        return { releaseEpic: day };
      }
      now -= minutes.epicDungeon * 60;
      row.activitySeconds -= minutes.epicDungeon * 60;
    }
    if (dva && day <= DVA_HUNT_END) {
      row.dva = dva.snapshot();
      const expected = quantities.dvaBomb;
      if (Math.abs(expected - Math.round(expected)) < 1e-12) quantities.dvaBomb = Math.round(expected);
      if (day === DVA_HUNT_END) {
        for (const [key, n] of [["dvaMech", row.dva.mechsLeft], ["dvaBomb", row.dva.bombsLeft]]) {
          if (n) lost.push({ key, count: n, origin: "dvaHunt", date: addDays(day, 1), expiresAt: addDays(day, 1) + "T00:00:00" });
        }
      }
    }
    if (active) {
      row.weekProgress = { parkRuns: week.parkRuns, parkQuestClaimed: week.questClaimed, epicDone: week.epicDone,
        passPoints: week.earned, missionPoints: week.missionPoints,
        logins: week.logins, kills: week.kills, bossClears: week.bossClears };
      if ((d + 4) % 7 === 3) { // 수요일 마지막 처리
        const miss = key => lost.push({ key, count: 1, origin: "week", week: weekNumber,
          date: addDays(day, 1), expiresAt: addDays(day, 1) + "T00:00:00" });
        if (parkQuest && !week.questClaimed && week.parkRuns >= PARK_QUEST_RUNS) miss("extremePark");
        if (epic && !week.epicDone) miss("epicDungeon");
      }
    }
    if (normal && active) {
      // 뒷날 판수를 빼서 원래 수령일에 5판을 못 채우면 자동으로 다른 날에 붙이지 않는다.
      // 주간 퀘스트를 직접 지정한 날에는 실제 누적 판수를 다시 검사한다.
      if (changes?.park !== undefined && !today && quantities.park < normal.quantities.park) week.parkReduced = true;
      if (week.parkReduced && normal.quantities.extremePark && week.parkRuns < PARK_QUEST_RUNS &&
        assigned?.extremePark === undefined) week.missedClaim = true;
      if (passState.mode === "missions" && passState.points < normal.passPoints) delayedPass = true;
    }
    if (changes && normal) {
      for (const [key, n] of Object.entries(limits)) {
        const source = itemSource(key);
        if (changes[source]?.carry) continue;
        if (changes[source] === undefined && !(key.startsWith("coupon") && changes.hunt !== undefined)) continue;
        // 저금통은 줄인 만큼 새로 교환하지 않으므로 기존 보유분만 뺀다.
        const acquired = key === "piggyBank" ? (normal.piggyBank?.entry ?? 0) + (normal.piggyBank?.exchange ?? 0) : 0;
        // 나중에 사냥 시간이 부족해져도 편집 당시 남기기로 한 쿠폰까지 버리지 않는다.
        const kept = key.startsWith("coupon") && changes[key] !== undefined ? editCount(changes[key]) : n;
        const removed = key === "hyperPotion284" ? 1 : (normal.used[key] ?? 0) - acquired - kept;
        if (removed > 0) {
          const time = first && (input.editTimes?.[source] ?? (key.startsWith("coupon") && input.editTimes?.hunt));
          const owned = discardStock(bag, key, removed, time ? d * DAY_SECONDS + clockSeconds(time) : startTime);
          if (owned) discarded[key] = (discarded[key] ?? 0) + owned;
        }
      }
    }
    const gained = Object.values(percentages).reduce((sum, n) => sum + n, 0);
    if (active) totalGauge += gained;
    addTotals(totals, sources);
    Object.assign(row, position(state), { passLevel: Math.floor(passState.points / 100), passPoints: passState.points,
      maplePoints: spent - beforeCost, percentGained: gained, bonusLevels: jumps - beforeJumps,
      timedSeconds: now - startTime });
    if (details) {
      const { left, expired } = snapshot(end - 1);
      row.left = left;
      row.expired = expired.filter(lot => first || lot.date >= day);
    }
    ledger.push(row);
    if (!targetStock && targetCost !== null) targetStock = snapshot(end - 1);
    if (day === MISSION_END || (active && state.level === 300)) {
      seasonStock = snapshot((dayNumber(MISSION_END) + 1) * DAY_SECONDS - 1);
    }
  }

  if (rollover) return { discarded, dva: ledger.at(-1)?.dva, saunaTicks: chargedTicks, chargedOwned: !!chargedTicks && chargedOwned };
  if (checkpoint || through) return ledger.at(-1);
  const days = ledger.filter(r => r.date <= MISSION_END);
  const last = days.at(-1);
  const seasonEnd = date > MISSION_END ? null : {
    date: MISSION_END, level: last?.level ?? level, exp: last?.exp ?? start.exp, percent: last ? last.percent : start.percent,
  };
  function arrival(goal, includeGrace = false) {
    if (level >= goal) return { level: goal, date, days: 0, weeks: 0 };
    const index = (includeGrace ? ledger : days).findIndex(row => row.level >= goal);
    if (index < 0) return { level: goal, date: null, days: null, weeks: null, reason: "시즌 안에 못 닿음" };
    return { level: goal, date: ledger[index].date, days: index + 1, weeks: Math.ceil((index + 1) / 7) };
  }
  const target = arrival(targetLevel);
  const reached = arrival(285, true);
  const reachBy285 = reached.date === null ? null : { date: reached.date, days: reached.days };
  let bottleneck = null;
  for (const [key, amount] of Object.entries(totals)) {
    if (amount > (totals[bottleneck] ?? 0)) bottleneck = key;
  }
  const rewards = seasonStock ?? snapshot(Math.max(timestamp(SPRING), currentDay * DAY_SECONDS + startSeconds));
  rewards.expired.push(...lost);
  rewards.targetDay = target.date === null ? null : targetStock;
  if (awardHyper) delete stock.hyperPotion284;
  const maplePoints = { total: spent, bySource: costs, toTarget: target.date === null ? null : targetCost };
  const price = piggy.mesoPerTicket;
  const piggyBank = { ...piggyTotals, mesoPerTicket: price ?? null,
    exchangeMeso: price === undefined ? null : piggyTotals.exchanges * price,
    withEntryMeso: price === undefined ? null : (piggyTotals.entries + piggyTotals.exchanges) * price };
  const averageDays = target.days ?? days.length;
  const seasonAverageDailyPercent = days.length ? totalGauge / days.length : null;
  const averageDailyPercent = averageDays === 0 ? (activeStart ? 0 : null) :
    averageDays === days.length ? seasonAverageDailyPercent :
      days.slice(0, averageDays).reduce((n, row) => n + row.percentGained, 0) / averageDays;
  const hit = target.days ? days[target.days - 1] : null;
  const targetDayEnd = hit ? { level: hit.level, exp: hit.exp, percent: hit.percent } : target.days === 0 ? start : null;
  const freeHyper = (awardHyper || rewards.left.some(lot => lot.key === "hyperPotion284")) &&
    !off("hyperPotion") && (holds.hyperPotion ?? 0) <= 284;
  const shortfall = shortage(seasonEnd, targetLevel, burning, freeHyper, routine.advRawByLevel);
  if (shortfall?.unknownAt) uncertain("shortfallAdv", "U818/excluded");
  if (shortfall?.missingExp && targetLevel > 297) uncertain("required297to299", "conflictingTables");
  return { target, firstHit, targetDayEnd, shortfall, reachBy280: arrival(280), seasonEnd,
    averageDailyPercent, averageDays, seasonAverageDailyPercent,
    weeks: weeklyPath(ledger), maplePoints, piggyBank, rewards, status, calendar: { piggyBank: PIGGY_BANK },
    milestones: milestones.map(goal => arrival(goal, true)), reachBy285, bottleneck, ledger, totals,
    remaining: stock, assumptions, evidence: dva ? dvaEvidence : evidence };
}

// 미도달을 0일이나 시즌 마지막 날로 바꾸지 않는다. 두 경로 모두 도달해야 차를 구할 수 있다.
function difference(base, other) {
  const delayDays = base.days === null || other.days === null ? null : other.days - base.days;
  const state = base.days === null ? (other.days === null ? "neither" : "onlyWithout") :
    other.days === null ? "lost" : "both";
  return { date: other.date, days: other.days, delayDays, state };
}

function sourceDelays(input, result) {
  const keys = new Set(Object.keys(result.totals));
  const active = new Set();
  for (const day of result.ledger) {
    for (const [key, n] of Object.entries(day.quantities)) if (n > 0) active.add(key);
    for (const key of ["coupon3x", "coupon4x"]) if (day.used[key]) active.add(key);
    for (const { origin, key } of day.grants) {
      if (["free", "exp", "premium"].includes(origin)) active.add("pass");
      if (origin === "free" && key === "booster") active.add("passBoosters");
      if (["whiteArcus", "warmup", "snowRush", "supply", "premium"].includes(origin)) active.add(origin);
    }
    if (day.observation) active.add("whiteArcus");
  }
  if (active.has("dvaMech") || active.has("dvaBomb")) active.add("dvaHunt");
  if (input.pass?.expPass || input.pass?.premium || input.pass?.expOn || input.pass?.premiumOn) {
    active.add("expPass");
    active.add("pass");
  }
  if (input.events?.steamEngine) active.add("steamEngine");
  if (input.events?.winterPower) active.add("winterPower");
  if (input.events?.drink) active.add("drink");
  if (result.maplePoints.bySource.passMakeup) active.add("passMakeup");
  if (result.maplePoints.bySource.attendanceMakeup) active.add("attendanceMakeup");
  if (input.toggles?.challengersBonus !== false && ["hunt", "booster", "frozenCrystal"].some(k => active.has(k))) {
    active.add("challengersBonus");
  }
  if (result.totals.extremePark) active.add("park");
  const rows = {};
  const measuredStart = measuredStartBonus(input);
  for (const key of new Set([...keys, ...active])) {
    const other = active.has(key) ? simulate(input, { exclude: key, measuredStart }) : result;
    rows[key] = { ...difference(result.target, other.target), seasonEnd: other.seasonEnd };
  }
  return rows;
}

function savings(plan, free) {
  const cost = plan.maplePoints.toTarget;
  const daysSaved = difference(plan.target, free.target).delayDays;
  const daysPerPoint = cost > 0 && daysSaved !== null ? daysSaved / cost : null;
  return { freeTarget: free.target, daysSaved, daysPerPoint,
    daysPer10000Points: daysPerPoint === null ? null : daysPerPoint * 10000 };
}

// 12월 31일의 입장권 마감과 당일 마감은 별도 경로다. 직전 날까지의 재고·처치·주차는 그대로 둔다.
// 278을 새 출발선으로 놓을 때는 0.001% 단위로 검산한다. 버닝이 없으면 두 분모를 거쳐야 한다.
function decemberCheckpoint(input, result) {
  const { date, time } = input.current;
  if (date > DECEMBER_31) return null;
  const elapsed = date === DECEMBER_31 ? clockSeconds(time) : 0;
  const run = (seconds, from278, withoutNewPassLevels) =>
    simulate(input, { checkpoint: { seconds, from278, withoutNewPassLevels } });
  // 278에서 아직 한 번도 오르지 않은 경우에만 시간표를 유지한 채 추정 지급량을 뺄 수 있다.
  function sensitivity(zero) {
    const entries = [];
    if (input.burning === false || zero?.date !== DECEMBER_31 || zero.level !== 278 || zero.before.exp) return entries;
    const weekly = input.routine?.weekly?.parkQuestPct ? 0 : zero.sources.extremePark ?? 0;
    const daily = input.routine?.daily?.grandisPct ? 0 : zero.sources.grandis ?? 0;
    const unit = BigInt(required(278));
    function omit(without, removedExp) {
      const remaining = unit - BigInt(zero.exp - removedExp);
      const n = (remaining * 100000n + unit - 1n) / unit;
      entries.push({ without, removedExp, minimumStart278: n >= 100000n ? null : Number(n) / 1000 });
    }
    if (weekly) omit(["weeklyQuest"], weekly);
    if (daily) omit(["grandis"], daily);
    if (weekly && daily) omit(["weeklyQuest", "grandis"], weekly + daily);
    return entries;
  }
  function minimum(seconds, zero, withoutNewPassLevels) {
    const test = n => run(seconds, n, withoutNewPassLevels);
    if (zero.level >= 280) return 0;
    if (zero.level === 278 && input.burning !== false) {
      // 280을 넘기 전 한 분모만 있는 경우에는 원량으로 필요치를 구한 뒤 양쪽 경계를 재실행한다.
      const r = BigInt(required(278));
      const n = Number(((r - BigInt(zero.exp)) * 100000n + r - 1n) / r);
      if (n < 100000 && test(n).level >= 280 && test(n - 1).level < 280) return n / 1000;
    }
    let lo = 0, hi = 100000;
    while (lo + 1 < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (test(mid).level >= 280) hi = mid;
      else lo = mid;
    }
    return hi === 100000 ? null : hi / 1000;
  }
  function checkpoint(seconds, row, withoutNewPassLevels = false) {
    if (elapsed >= seconds) return null;
    const d = row ?? run(seconds, undefined, withoutNewPassLevels);
    const reached = d.level >= 280;
    const zero = input.current.level >= 280 ? null : run(seconds, 0, withoutNewPassLevels);
    const increment = input.burning === false ? 1 : 2;
    const steps = Math.ceil((280 - d.level) / increment);
    let missingExp = reached ? 0 : -d.exp;
    for (let lv = d.level; lv < 280; lv += increment) missingExp += required(lv);
    return { level: d.level, exp: d.exp, percent: d.percent, reached,
      missingExp, missingPercent: reached ? 0 : steps * 100 - d.percent,
      minimumStart278: zero ? minimum(seconds, zero, withoutNewPassLevels) : null, sensitivity: sensitivity(zero),
      timedSeconds: d.date === DECEMBER_31 ? d.timedSeconds : 0,
      activitySeconds: d.date === DECEMBER_31 ? d.activitySeconds ?? 0 : 0,
      availableSeconds: seconds - elapsed, passLevel: d.passLevel,
      ...(d.date === DECEMBER_31 && d.saunaSeconds !== undefined ? { saunaSeconds: d.saunaSeconds } : {}),
      received: d.date === DECEMBER_31 ? d.received : {}, used: d.date === DECEMBER_31 ? d.used : {},
      quantities: d.date === DECEMBER_31 ? d.quantities : {},
      sources: d.date === DECEMBER_31 ? d.sources : {} };
  }
  // 02:00:00에 끝나면 입장권을 쓸 수 없으므로 1초를 남긴다. 01:59:59에 이미 충족한 경우는 표시한다.
  const deadline = 2 * 3600;
  const dawnSeconds = elapsed === deadline - 1 ? deadline : deadline - 1;
  const before02 = checkpoint(dawnSeconds);
  const before02WithoutNewPassLevels = checkpoint(dawnSeconds, undefined, true);
  const byMidnight = checkpoint(DAY_SECONDS, result.ledger.find(d => d.date === DECEMBER_31) ?? result.ledger.at(-1));
  return { date: DECEMBER_31, before02, before02WithoutNewPassLevels, byMidnight,
    from: date === DECEMBER_31 ? time ?? "00:00" : "00:00",
    status: { deadline: { state: "confirmed", basis: "N150613", expiresAt: DECEMBER_31 + "T02:00:00" },
      duration: result.status.duration,
      crimsonExp: { state: "unverified", basis: "excluded" } } };
}

/**
 * current는 KST, exp는 % 또는 expUnit: "raw". 소요일은 시작 시 0, 당일 달성 1이다.
 * target·seasonEnd·weeks는 3/17 마감 기준이다. 옛 ledger·milestones·reachBy285는
 * 3/18 02시 전 보유분 정리까지 포함한다. 분석을 생략할 때만 두 번째 인자에 analysis:false를 준다.
 */
export function planExp(input, { analysis = true, details = analysis } = {}) {
  input = pinFirstPark(input);
  const result = simulate(input, { details });
  if (analysis) {
    result.dec31 = decemberCheckpoint(input, result);
    result.sourceDelays = sourceDelays(input, result);
    const free = result.maplePoints.total ? simulate(input, { free: true }) : result;
    Object.assign(result.maplePoints, savings(result, free));
  }
  return result;
}

// 자동 날짜 이동 전날까지 한 번만 진행한다. 소비 예정분은 가방에서 빼지 않는다.
export function elapsedPlan(input, through) {
  return simulate(pinFirstPark(input), { through, rollover: true });
}

function timingSummary(plan, key, weekEnd) {
  const days = plan.ledger.filter(day => day.date <= MISSION_END && day.quantities[key] > 0);
  const first = days[0];
  const lost = [...plan.rewards.expired, ...plan.rewards.left]
    .filter(lot => itemSource(lot.key) === key && lot.expiresAt <= SPRING);
  return {
    target: plan.target, seasonEnd: plan.seasonEnd, maplePoints: plan.maplePoints.toTarget,
    firstDate: first?.date ?? null, firstLevel: first?.firstUseLevel[key] ?? null,
    weekUses: days.reduce((n, day) => n + (day.date <= weekEnd ? day.quantities[key] : 0), 0),
    weekRaw: days.reduce((n, day) => n + (day.date <= weekEnd ? day.sources[key] : 0), 0),
    count: days.reduce((n, day) => n + day.quantities[key], 0),
    raw: days.reduce((n, day) => n + day.sources[key], 0),
    lost: lost.reduce((n, lot) => n + lot.count, 0), firstExpiry: lost[0]?.expiresAt ?? null,
  };
}

/** 지정한 한 원천만 미룬 경로와 바로 쓴 경로를 비교한다. 문턱을 그 보상 자체로 넘는 경우는 추천하지 않는다. */
export function compareRewardTiming(input, options = {}) {
  const level = typeof options === "number" ? options : options.level ?? THRESHOLDS.find(n => n > input.current.level);
  const weekEnd = weekRange(weekOf(input.current.date))?.end ?? null;
  if (level === undefined || !weekEnd) return { level: level ?? null, weekEnd, comparisons: [] };
  goalLevel(level);
  const keys = options.source ? [sourceKey(options.source)] : timingKeys;
  const comparisons = [];
  let baseline;
  for (const key of keys) {
    if (!timingKeys.includes(key)) throw new RangeError("invalidReward");
    const holdUntil = Object.fromEntries(Object.entries(input.holdUntil ?? {}).filter(([k]) => sourceKey(k) !== key));
    const immediate = Object.keys(holdUntil).length ? simulate({ ...input, holdUntil }) :
      (baseline ??= simulate({ ...input, holdUntil }));
    const delayed = simulate({ ...input, holdUntil: { ...holdUntil, [key]: level } });
    const now = timingSummary(immediate, key, weekEnd);
    const later = timingSummary(delayed, key, weekEnd);
    const delta = difference(later.target, now.target);
    const missed = later.lost > now.lost + 1e-9 || later.count + 1e-9 < now.count;
    let reason = "thresholdThisWeek";
    if (!now.weekUses) reason = "unavailableThisWeek";
    else if (now.firstLevel >= level) reason = "alreadyAtThreshold";
    else if (!later.weekUses || later.firstLevel < level) reason = "missesThreshold";
    else if (missed) reason = "losesReward";
    else if (delta.state === "onlyWithout" || delta.delayDays < 0) reason = "slower";
    else if (later.weekRaw <= now.weekRaw && !(delta.delayDays > 0)) reason = "noGain";
    const statusKey = { extremePark: "parkQuestLevel", dvaBomb: "dva", adv: "adv291to299",
      potion269: "potionJump", potion279: "potionJump", epicDungeon: "epicStacking" }[key] ?? key;
    comparisons.push({ source: key, now, later, daysSaved: delta.delayDays, recommend: reason === "thresholdThisWeek",
      reason, status: delayed.status[statusKey] ?? immediate.status[statusKey] ?? { state: "estimate" } });
  }
  return { level, weekEnd, comparisons };
}

function pinFirstPark(input) {
  const today = input.current.date;
  // 숫자로만 받은 예전 수정도 원래 일과에서 완료분을 한 번만 결정한다.
  const edit = input.dayEdits?.[today];
  if (typeof edit?.park === "number") {
    const first = simulate({ ...input, dayEdits: undefined }, { through: today });
    const planned = (input.completedPark ?? 0) + (first?.quantities.park ?? 0);
    input = { ...input, dayEdits: { ...input.dayEdits, [today]: { ...edit, park: { count: edit.park, planned } } } };
  }
  return input;
}

// 유료 구매 없이 가능한 실제 판수를 경로 적용에서도 그대로 쓴다.
export function freeParkDays(input) {
  return simulate(pinFirstPark(input), { free: true }).ledger;
}

/** 지정 일자 또는 현재 도달일에서 1~4주 앞당긴 날까지의 후보를 비교한다. 전역 최적해가 아니다. */
export function compareMaplePointRoutes(input, { byDate, weeksEarlier } = {}) {
  const today = input.current.date;
  input = pinFirstPark(input);
  if (byDate !== undefined && weeksEarlier !== undefined) throw new RangeError("invalidDate");
  if (byDate !== undefined && (dayNumber(byDate) === null || byDate > MISSION_END || byDate < today)) {
    throw new RangeError("invalidDate");
  }
  if (today > MISSION_END) throw new RangeError("invalidDate");
  const current = simulate(input);
  const deadline = byDate ?? (weeksEarlier === undefined ? MISSION_END :
    addDays(current.target.date ?? MISSION_END, -7 * count(weeksEarlier, 4)));
  const r = input.routine ?? {};
  const park = r.parkRuns ?? 0;
  const sunday = r.sundayParkRuns ?? park;
  const free = simulate(input, { free: true });
  const rows = [];
  const pairs = new Map([[park + "/" + sunday, [park, sunday]]]);
  for (const [workday, sun] of [[PARK.free, PARK.free], [PARK.free, PARK.dailyMax], [4, PARK.dailyMax], [PARK.dailyMax, PARK.dailyMax]]) {
    if (input.toggles?.park !== false) pairs.set(workday + "/" + sun, [workday, sun]);
  }
  const stages = r.weekly?.epicDungeon === false || input.toggles?.epicDungeon === false ? [0] : [0, 1, 2];
  const sauna = r.saunaHoursPerWeek ?? 0;
  const choices = [[0, 0]];
  if (input.toggles?.sauna !== false && input.toggles?.saunaBought !== false) {
    for (const hours of [1, 3, 6, 12, 24, 48]) choices.push([hours, hours]);
    const first = r.saunaHoursThisWeek ?? sauna;
    if (!choices.some(([h, f]) => h === sauna && f === first)) choices.push([sauna, first]);
  }
  const choice = (plan, settings, baseline) => ({ ...settings, target: plan.target, seasonEnd: plan.seasonEnd,
    maplePoints: plan.maplePoints.toTarget, seasonCost: plan.maplePoints.total, ...savings(plan, baseline) });
  rows.push(choice(free, { freeOnly: true }, free));
  for (const [parkRuns, sundayParkRuns] of pairs.values()) {
    // 무료 판수 자체의 증가는 유료 구매 효과에서 뺀다. 보유 티켓은 양쪽에 같은 수만큼 준다.
    const baseline = parkRuns === park && sundayParkRuns === sunday ? free :
      simulate({ ...input, routine: { ...r, parkRuns, sundayParkRuns } }, { free: true });
    for (const epicStage of stages) for (const [saunaHoursPerWeek, saunaHoursThisWeek] of choices) {
      const settings = { parkRuns, sundayParkRuns, saunaHoursPerWeek, saunaHoursThisWeek };
      const plan = simulate({ ...input, routine: { ...r, ...settings, weekly: { ...r.weekly, epicMultiplier: undefined, epicStage } } });
      rows.push(choice(plan, { ...settings, epicStage }, baseline));
    }
  }
  const reached = rows.filter(row => row.target.date && row.target.date <= deadline);
  reached.sort((a, b) => a.maplePoints - b.maplePoints || a.target.days - b.target.days);
  return { byDate: deadline, rows, current: choice(current, {}, free), cheapest: reached[0] ?? null };
}

/** 유료 줄을 아직 안 샀다면 오늘 개방하는 조건이다. 이미 수령한 줄은 다시 지급하지 않는다. */
export function comparePassRoutes(input) {
  const pass = input.pass ?? {};
  const measuredStart = measuredStartBonus(input);
  const purchaseDate = pass.expOn > input.current.date ? pass.expOn : input.current.date;
  const premiumOn = pass.premiumOn ?? (pass.premium ? pass.expOn : purchaseDate);
  const expOn = pass.expOn ?? (pass.expPass || pass.premium || pass.premiumOn ? undefined : input.current.date);
  let free;
  return ["free", "exp", "premium"].map((column, index) => {
    const plan = simulate({ ...input, pass: { ...pass, enabled: true, expPass: index > 0, premium: index === 2,
      expOn: index > 0 ? expOn : undefined, premiumOn: index === 2 ? premiumOn : undefined },
      toggles: { ...input.toggles, pass: true, expPass: true, premium: true } }, { measuredStart });
    free ??= plan;
    return { column, nexonCash: index * PASS_COLUMN_PRICE, target: plan.target, seasonEnd: plan.seasonEnd,
      daysSaved: difference(plan.target, free.target).delayDays, maplePoints: plan.maplePoints.toTarget,
      seasonCost: plan.maplePoints.total };
  });
}

/** 보유한 아이템만 순차 사용한다. 새로 달성한 284 보상은 이 환산에 자동 추가하지 않는다. */
export function previewInventory({ current, owned, ownedLots, ownedTime, saunaTicks, burning = true, routine = {}, events = {}, pass = {}, toggles = {} }) {
  const { usedToday, asOf, monsterLevel } = events.piggyBank ?? {};
  const paid = passCalendar(pass, {}, current.date, key => toggles[key] === false, false).paidOn(current.date);
  const plan = simulate({ current, owned, ownedLots, ownedTime, saunaTicks, burning, hyperPotionClaimed: true, useBlueberryAfter285: true,
    toggles: { challengersBonus: toggles.challengersBonus },
    routine: { daily: { grandis: false }, weekly: { epicDungeon: false }, blueberryPerDay: 48,
      blueberrySeconds: routine.blueberrySeconds, advRawByLevel: routine.advRawByLevel, extraExpPct: routine.extraExpPct },
    events: { snowRush: false, whiteArcus: false, passBoosters: false, dvaHunt: false,
      piggyBank: { mode: "owned", perDay: PIGGY_BANK.dailyMax, usedToday, asOf, monsterLevel } },
    pass: { enabled: paid, expPass: paid, pointsPerWeek: 0 } });
  return { end: plan.seasonEnd, rewards: plan.rewards, status: plan.status,
    usage: plan.ledger.filter(d => d.date <= MISSION_END && Object.values(d.used).some(Boolean)) };
}

/** 같은 레벨의 한계 EXP 기준. 확인된 MP 가격만 비교하며 도핑은 사용자가 입력한 30분분이다. */
export function compareExpProducts({ level, sunday = false, parkBonusPct = 0,
  killsPer30 = SNOW_RUSH.killsPerSession, dopingPct, dopingCost, piggyBankMeso,
  piggyBankMonsterLevel = level, mesoPer1000Points }) {
  if (!Number.isInteger(level) || level < 260 || level > 299) throw new RangeError("invalidLevel");
  const first = epicReward(level, 1);
  const second = epicReward(level, 2);
  const epicBonus = second.raw - first.raw;
  const products = [
    ["park", Math.round(monsterParkRawForLevel(level) * (100 + nonnegative(parkBonusPct) + (sunday ? 50 : 0)) / 100), PARK.paidPrice],
    ["epic1", epicBonus, first.maplePoints],
    ["epic2Upgrade", epicBonus, second.maplePoints - first.maplePoints],
    ["saunaHour", itemConversionRawExperience("sauna", level), SAUNA_HOUR_PRICE],
  ];
  const base = count(killsPer30) * MOB_BASE_EXP[level] * huntLevelFactor(0);
  const extra = dopingPct === undefined ? null : Math.round(base * nonnegative(dopingPct) / 100);
  const price = dopingCost === undefined ? null : nonnegative(dopingCost);
  const rows = products.map(([key, raw, maplePoints]) => {
    const breakEven = extra === null ? null : extra * maplePoints / raw;
    return { key, raw, maplePoints, rawPerPoint: raw / maplePoints, dopingRaw: extra,
      percentPer1000Points: percentAt(level, raw) * 1000 / maplePoints,
      breakEven, cheaperDoping: breakEven === null || price === null ? null : price < breakEven };
  });
  if (piggyBankMeso !== undefined) {
    const meso = count(piggyBankMeso);
    const single = piggyBankRaw(piggyBankMonsterLevel);
    const outOfRange = Math.abs(piggyBankMonsterLevel - level) > PIGGY_BANK.fieldRange;
    const raw = outOfRange ? 0 : single;
    const percentPerMeso = meso ? percentAt(level, raw) / meso : null;
    rows.push({ key: "piggyBank", raw, meso, outOfRange, maplePoints: null, rawPerPoint: null,
      percentPer1000Points: !meso || mesoPer1000Points === undefined ? null : percentPerMeso * nonnegative(mesoPer1000Points),
      rawPerMeso: meso ? raw / meso : null, percentPerMillionMeso: meso ? percentPerMeso * 1e6 : null,
      percentPer100MillionMeso: meso ? percentPerMeso * 1e8 : null,
      state: "unverified", basis: "48618/stage1Only", breakEven: null, cheaperDoping: null });
  }
  return rows;
}
