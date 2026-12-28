// 공지 819 사본(N)과 12/17 3tf0xb6d29n8v.js(B)의 UTF-8 문자열, 0부터 센 위치.
// 각 원표의 적용 범위와 한계는 docs/research/exp-persistent-15/SOURCES.md에 있다.
import { addDays, dayNumber, weekOf } from "./challengers-calendar.mjs";
import { MISSION_END, WEEKLY } from "./challengers-s5-data.mjs";
import { createMainContext, grandisDailyRawForLevel, VIP_BOOSTER_KILLS } from "./exp-tables.ts";
import { bossEntry, bossListWeeklyRaw, dailyQuestRawWithBonus, weeklyEpicRawWithBonus,
  weeklyExtremeRawWithBonus } from "./main-planner.mjs";
import { MOB_BASE_EXP, WEEKLY_BOSS_LIMIT } from "./personal-data.mjs";

const context = createMainContext();
export const WINTER_END = "2027-02-17";
export const CRYSTAL_END = addDays(WINTER_END, 1);
export const FIELD_SECONDS = 100;
// 819, 2572~2594행. 1단계 원량은 대표가 제공한 실측 추정식(팁 48618)이다.
// 2단계의 확률은 1%이나 배율이 미확인이라 기댓값을 더하지 않는다.
export const PIGGY_BANK = Object.freeze({
  name: "골드리치의 저금통", dailyMax: 3, seconds: FIELD_SECONDS, stage1Mobs: 170 * 190, fieldRange: 20,
  acquireThrough: "2027-01-20", expiresAt: "2027-01-21T02:00:00",
});
export function piggyBankRaw(monsterLevel) {
  if (!Number.isInteger(monsterLevel) || !Object.hasOwn(MOB_BASE_EXP, monsterLevel)) {
    throw new RangeError("invalidMonsterLevel");
  }
  return MOB_BASE_EXP[monsterLevel] * PIGGY_BANK.stage1Mobs;
}
export const ITEM_END_HOUR = 2;
// 가이드 463 §6·업데이트 806과 대표 정정(12/27). 패스 미션(819, 1599행)은 별도다.
export const PARK_QUEST_RUNS = 5;
export const PARK = Object.freeze({ free: 2, dailyMax: 7, paidPrice: 600 });
export const PASS_PARK_RUNS = 7;
export const PASS_COLUMN_PRICE = 19800; // 819, 1614~1665행. 줄별 넥슨캐시.
export const SAUNA_HOUR_PRICE = 3000;
// 공지 819, 1610~1611·1961행. 이번 주 실적은 보충 대상에서 제외한다.
export const MAKEUP_PRICE = Object.freeze({ passLevel: 1000, attendance: 3000 });
export const SUPPLY_END = "2027-03-25T02:00:00";
export const SAUNA_END = "2027-06-17T00:00:00";
export const DRINK_END = "2027-02-24";
export const COUNTDOWN_END = "2026-12-30";
export const SNOW_RUSH = Object.freeze({
  maps: 8, chests: 10, safes: 1, chestKills: 20_000, safeKills: 30_000,
  killsPerSession: context.huntKillsPer30Min,
});
// 공지 211과 스킬 설명, 실측 근거는 docs/research/dva-hunt-exp-2026-12-23.md 참조.
export const DVA_HUNT = Object.freeze({
  killsPerMech: 500, mechsPerDay: 10, bombsPerDay: 1, boosterPct: 40, missilePct: 20,
  mechStorage: 50, bombStorage: 5,
  gaugePct: 10, highLevel: 280, mobs: Object.freeze({ low: 3000, high: 4200 }), bombStages: 10,
});
export const FULL_PCT = 100;
export const MIN_QUANTITY = 0;
// 미사일은 부스터 이후에만 발동한다고 가정한다. 평균 37/25단계를 정수 단위로 계산한다.
export const DVA_UNITS_PER_STAGE = 25;
export const DVA_UNITS_PER_MECH = DVA_UNITS_PER_STAGE +
  DVA_UNITS_PER_STAGE * DVA_HUNT.boosterPct * (FULL_PCT + DVA_HUNT.missilePct) / (FULL_PCT * FULL_PCT);
export const DVA_FULL_GAUGE = 1000;
export const DVA_GAUGE_PER_MECH = DVA_FULL_GAUGE * DVA_HUNT.gaugePct * DVA_UNITS_PER_MECH /
  (FULL_PCT * DVA_UNITS_PER_STAGE);
export function dvaStageUnit(level, mobExp = MOB_BASE_EXP[level]) {
  const mobs = level < DVA_HUNT.highLevel ? DVA_HUNT.mobs.low : DVA_HUNT.mobs.high;
  return mobExp * (mobs / DVA_UNITS_PER_STAGE);
}

// 공지 819, 2470~2498행. 재발동 20%가 조건부라는 가정 아래 1·2·3단계의
// 확률을 따로 보존한다. 평균 게이지로 100% 도달 여부를 판정하면 자폭 수가 달라진다.
const booster = DVA_HUNT.boosterPct / FULL_PCT;
const missile = DVA_HUNT.missilePct / FULL_PCT;
const stages = [1 - booster, booster * (1 - missile), booster * missile];
const full = FULL_PCT / DVA_HUNT.gaugePct;
const width = full + 1; // 상태 번호 = 잔여 횟수 × 11 + 충전 칸 수
const addProbability = (map, key, p) => map.set(key, (map.get(key) ?? 0) + p);

export function dvaCalendar(options, date) {
  const fixed = options.stagesPerMech;
  const quantity = fixed ? fixed * DVA_UNITS_PER_STAGE : DVA_UNITS_PER_MECH;
  const probabilities = fixed ? [1] : stages;
  const resume = !options.asOf || options.asOf === date;
  const left = (shown, spent, refill) => resume ? shown ?? Math.max(0, refill - (spent ?? 0)) : refill;
  let mechs = left(options.mechsLeft, options.mechsUsedToday, DVA_HUNT.mechsPerDay);
  const bombs = left(options.bombsLeft, options.bombsUsedToday, DVA_HUNT.bombsPerDay);
  const gauge = resume ? (options.gaugePct ?? 0) / DVA_HUNT.gaugePct : 0;
  let progress = resume && mechs ? options.killProgress ?? 0 : 0;
  let states = new Map([[bombs * width + gauge, 1]]);
  let remainder = 0;
  // 옛 화면에서 10·1은 하루 충전량이다. 적게 쓰는 선택과 비축분 사용 상한은 분리한다.
  const limit = options.mechLimit ?? (options.mechs < DVA_HUNT.mechsPerDay ? options.mechs : DVA_HUNT.mechStorage);
  function recharge() {
    mechs = Math.min(DVA_HUNT.mechStorage, mechs + DVA_HUNT.mechsPerDay);
    const next = new Map();
    for (const [key, p] of states) {
      const left = Math.min(DVA_HUNT.bombStorage, Math.floor(key / width) + DVA_HUNT.bombsPerDay);
      addProbability(next, left * width + key % width, p);
    }
    states = next;
  }
  function snapshot() {
    let bombsLeft = 0, gaugePct = 0, ready = 0;
    for (const [key, p] of states) {
      const bombs = Math.floor(key / width);
      bombsLeft += p * bombs;
      gaugePct += p * (key % width) * DVA_HUNT.gaugePct;
      if (bombs && key % width === full) ready += p;
    }
    const clean = value => Number(value.toFixed(12));
    return { mechsLeft: mechs, bombsLeft: clean(bombsLeft), gaugePct: clean(gaugePct),
      readyProbability: clean(ready), killProgress: progress };
  }
  function dispatch(charge, use, level, give) {
    if (!charge && !use) return;
    const next = new Map();
    let expected = 0;
    for (const [key, p] of states) {
      const b = Math.floor(key / width);
      const g = key % width;
      if (!b || (!charge && g < full)) {
        addProbability(next, key, p);
        continue;
      }
      // 가동이 모두 끝나야 자폭할 수 있다. 가득 찬 뒤의 추가 단계는 저장되지 않는다.
      for (let i = 0; i < (charge ? probabilities.length : 1); i++) {
        const weight = charge ? p * probabilities[i] : p;
        const filled = charge ? Math.min(full, g + (fixed ?? i + 1)) : g;
        if (use && filled === full) {
          expected += weight;
          addProbability(next, (b - 1) * width, weight);
        } else addProbability(next, b * width + filled, weight);
      }
    }
    states = next;
    if (expected > 0) {
      const exact = dvaStageUnit(level) * DVA_UNITS_PER_STAGE * DVA_HUNT.bombStages * expected + remainder;
      const amount = Math.round(exact);
      remainder = exact - amount;
      give("dvaBomb", expected, amount);
    }
  }
  return { recharge, snapshot,
    run({ kills, inField, canUse, state, give }) {
      if (!inField || state.level >= 300) return;
      const release = charge => dispatch(charge, options.bombs && canUse("dvaBomb"), state.level, give);
      release(false);
      if (!canUse("dvaMech") || !mechs || !limit) return;
      const eligible = Math.floor((kills + progress) / DVA_HUNT.killsPerMech);
      const uses = Math.min(mechs, limit, eligible);
      progress = options.carryKills && uses === eligible && uses < mechs ? (kills + progress) % DVA_HUNT.killsPerMech : 0;
      for (let i = 0; i < uses && state.level < 300; i++) {
        mechs--;
        give("dvaMech", 1, dvaStageUnit(state.level) * quantity);
        if (state.level < 300) release(true);
      }
    },
  };
}

export const WHITE_ARCUS = Object.freeze({ perWeek: 5, max: 40, coupons: 3, couponFactor: 3 });
export const WARMUP_CONDITIONS = Object.freeze({ fifth: 5, sixth: 6, level: 250 });
export const HOURS_PER_DAY = 24;
export { WEEKLY_BOSS_LIMIT };

// B 15785, 43135. 레벨을 올린 뒤 일퀘를 받거나 에픽 던전에 입장하면 새 지역을 쓴다.
const regions = [[260, "세르니움"], [265, "아르크스"], [270, "오디움"], [275, "도원경"],
  [280, "아르테리아"], [285, "카르시온"], [290, "탈라하트"], [295, "기어드락"]];
// 가이드 470 §4. 2단계는 1단계까지 포함한 결제 총액이다.
const dungeons = [
  [260, "하이마운틴", 7500, 30000], [270, "앵글러 컴퍼니", 10000, 40000],
  [280, "악몽선경", 12500, 50000], [290, "아우룸 레기스", 15000, 60000],
];
export const grandisRegion = level => regions.findLast(([min]) => level >= min)?.[1];
export const epicDungeon = level => dungeons.findLast(([min]) => level >= min)?.[1];

// 280 미만에는 grandisDailyRawForLevel도 아르테리아까지의 합을 돌려준다.
// 그 구간은 과거 플래너의 레벨별 일퀘 합계 %를 한 번만 원량으로 환산한다.
export function grandisRaw(level, bonusPct) {
  const base = level >= 280 ? grandisDailyRawForLevel(level) :
    context.routineRaw({ level, runs: 0, sundayKind: "none", grandis: true }).grandis;
  return Math.round(dailyQuestRawWithBonus(base, bonusPct));
}
export const extremeRaw = (level, bonusPct) => Math.round(weeklyExtremeRawWithBonus(context, level, 1, bonusPct));
export const epicRaw = (level, bonusPct = 0, stage = 0) =>
  Math.round(weeklyEpicRawWithBonus(context, level, 1 + 4 * stage, bonusPct));
export function epicReward(level, stage = 0, bonusPct = 0) {
  const dungeon = dungeons.findLast(([min]) => level >= min);
  if (!dungeon || ![0, 1, 2].includes(stage)) throw new RangeError("invalidEpicStage");
  return { name: dungeon[1], level, stage, multiplier: 1 + 4 * stage, bonusPct,
    maplePoints: stage ? dungeon[1 + stage] : 0, raw: epicRaw(level, bonusPct, stage) };
}

// 공지 819, 1592~1609행. 이번 주에 이미 넘긴 문턱은 다시 점수로 바꾸지 않는다.
export function passMissionCount({ logins, parkRuns, epicDone, kills, bossClears }) {
  return [1, 3, 5].filter(n => logins >= n).length + Number(parkRuns >= PASS_PARK_RUNS) +
    Number(epicDone) + Math.min(4, Math.floor(kills / 10000)) + Math.min(2, Math.floor(bossClears / 6));
}

// 공지 819, 483·580~590행. 3/18부터 챌린저스 월드에서는 신규 수령할 수 없다.
export function supplyTickets(points) {
  if (!Number.isSafeInteger(points) || points < 0) throw new RangeError("invalidSupplyPoints");
  return Math.floor(Math.min(12_000_000, points) / 10000) * 6;
}
// 퍼스널 보스 미션 표다. 챌린저스에서 같은 양을 준다는 근거가 없어 직접 고른 경우만 계산한다.
export const weeklyBossRaw = ids => bossListWeeklyRaw(ids.map(id => ({ id, party: 1 })));

// B 39226·166460·198341·200412·232003. 얼어붙은 결정은 VIP와 같다는 가정이다.
// N 110638~111340. 혹한에는 어떤 추가율도 붙이지 않는다. 둘 다 한 번에 한 개만 쓴다.
export const fieldRaw = (key, level, bonusPct) => key === "frigidCrystal"
  ? MOB_BASE_EXP[level] * 800 * VIP_BOOSTER_KILLS
  : Math.round(context.boosterRaw(level) * (100 + bonusPct) / 100);
// B 106051의 tv 표 260~299 전부 몬스터 기본량의 3900배. B 164407, N 113216은 5초 단위.
export const desertSnowHourly = level => MOB_BASE_EXP[level] * 3900;
export const snowWeekOf = day => day > WINTER_END ? 0 : Math.min(weekOf(day), SNOW_RUSH.maps);

// N 108866~109912. 획득 가능일부터 차례로 튜닝하는 선택지. 7·8단계는 이전 효과에 더한다.
export function steamBonuses(day, enabled, maxStage = SNOW_RUSH.maps) {
  const stage = enabled ? Math.min(maxStage, snowWeekOf(day)) : 0;
  return {
    park: (stage >= 1 ? 30 : 0) + (stage >= 7 ? 10 : 0),
    grandis: stage >= 2 ? 30 : 0,
    epic: (stage >= 3 ? 130 : 0) + (stage >= 8 ? 40 : 0),
  };
}

// 공지 819, 2013·2043~2055·2151~2164행. 드링크는 실제 강화 단계만 받는다.
export function eventBonuses(day, events) {
  const tuning = steamBonuses(day, events.steamEngine, events.steamStage);
  const winter = day <= COUNTDOWN_END ? events.winterPower ?? 0 : 0;
  const drink = day <= DRINK_END ? events.drink : null;
  const rates = [0, 5, 10, 20, 30, 40, 50];
  return {
    park: tuning.park + (winter >= 1 ? 25 : 0) + rates[drink?.park ?? 0],
    grandis: tuning.grandis + (winter >= 5 ? 25 : 0) + rates[drink?.grandis ?? 0],
    epic: tuning.epic, field: winter >= 15 ? 10 : 0, hunt: (drink?.hunt ?? 0) * 2.5,
  };
}

// N 78653~80618. 기존 PASS_REWARDS의 무료 열에서 빠져 있던 부스터만 별도로 더한다.
export const PASS_BOOSTERS = Object.freeze({ 1: 5, 6: 5, 11: 5, 16: 5, 21: 5, 26: 5 });
// N 121515~122190. 신규 캐릭터의 미수령분만. VIP 버프의 양·지속 시간은 사본에 없다.
export const WARMUP_REWARDS = Object.freeze({
  created: Object.freeze({ coupon4x: 2 }),
  fifth: Object.freeze({ coupon4x: 2, booster: 10 }),
  [`level${WARMUP_CONDITIONS.level}`]: Object.freeze({ coupon4x: 2, booster: 10 }),
  sixth: Object.freeze({ coupon4x: 2, sauna: 2 }),
  vellum: Object.freeze({ booster: 20 }),
  lucid: Object.freeze({ sauna: 2 }),
});

// N 97601~99800. 회차는 관측을 마친 뒤의 누적 횟수다.
export function observationRewards(index) {
  if (index % 5 === 2) return { sauna: 1 };
  if (index % 10 === 6) return { booster: 10 };
  if ([11, 21, 31].includes(index)) return { adv: 2000 };
  if (index === 20) return { potion269: 1 };
  if (index === 40) return { potion279: 1 };
  return {};
}

// 이미 보유한 양과 같은 날 자동으로 들어올 양을 더해도 안전한 정수로 남도록 한다.
const extraGrants = {
  frozenCrystal: SNOW_RUSH.maps * SNOW_RUSH.chests, frigidCrystal: SNOW_RUSH.maps * SNOW_RUSH.safes,
  booster: Object.values(PASS_BOOSTERS).reduce((sum, amount) => sum + amount, 0),
};
function addItems(target, items) {
  for (const [key, amount] of Object.entries(items)) target[key] = (target[key] ?? 0) + amount;
}
for (let i = 1; i <= WHITE_ARCUS.max; i++) addItems(extraGrants, observationRewards(i));
for (const reward of Object.values(WARMUP_REWARDS)) addItems(extraGrants, reward);
export const EXTRA_GRANTS = Object.freeze(extraGrants);

const record = value => value && typeof value === "object" && !Array.isArray(value);

// 저장을 읽을 때는 잘못된 항목만 버린다. 직접 계산을 호출하면 잘못된 입력을 알려 준다.
export function sourceSettings({ daily, weekly, events } = {}, strict = false) {
  const fresh = daily === undefined && weekly === undefined && events === undefined;
  function invalid(fallback) {
    if (strict) throw new RangeError("invalidExpSource");
    return fallback;
  }
  const object = value => value === undefined ? {} : record(value) ? value : invalid({});
  const flag = (value, fallback = false) => value === undefined ? fallback :
    typeof value === "boolean" ? value : invalid(fallback);
  const quantity = (value, max, fallback = 0) => value === undefined ? fallback :
    Number.isInteger(value) && value >= MIN_QUANTITY && value <= max ? value : invalid(fallback);
  const list = value => value === undefined ? [] : Array.isArray(value) ? value : invalid([]);
  const event = value => typeof value === "boolean" ? { enabled: value } : object(value);
  // 선택 입력이 없던 저장값은 키도 그대로 유지한다.
  const optional = (source, schema) => {
    const fields = {};
    for (const [key, rule] of Object.entries(schema)) {
      const value = source[key];
      if (value === undefined) continue;
      if (rule === "date" ? dayNumber(value) !== null : rule === "flag" ? typeof value === "boolean" :
        rule === "pct" ? Number.isFinite(value) && value > 0 && value <= 100 :
        rule === "stages" ? [1, 2, 3].includes(value) :
        rule === "mob" ? Number.isInteger(value) && Object.hasOwn(MOB_BASE_EXP, value) :
        rule === "supplyMode" ? ["owned", "both", "entry", "exchange"].includes(value) :
        Number.isSafeInteger(value) && value >= 0 && value <= rule) fields[key] = value;
      else invalid(null);
    }
    return fields;
  };
  daily = object(daily);
  weekly = object(weekly);
  events = object(events);
  const hours = daily.desertSnowHours ?? 0;
  const multiplier = weekly.epicMultiplier;
  const index = [1, 5, 9].indexOf(multiplier);
  if (multiplier !== undefined && (index < 0 || (weekly.epicStage !== undefined && index !== weekly.epicStage))) {
    invalid(null);
  }
  const bosses = new Map();
  for (const id of list(weekly.bosses)) {
    const entry = bossEntry(id);
    if (!entry || bosses.has(entry.boss) || bosses.size >= WEEKLY_BOSS_LIMIT) {
      if (strict) throw new RangeError("invalidWeeklyBoss");
      continue;
    }
    bosses.set(entry.boss, id);
  }
  const dva = event(events.dvaHunt);
  const piggy = event(events.piggyBank);
  const snow = event(events.snowRush);
  const supplied = snow.weeklyFrozen !== undefined || snow.weeklyFrigid !== undefined;
  const white = event(events.whiteArcus);
  const completed = quantity(white.completed, WHITE_ARCUS.max);
  const warmup = object(events.warmup);
  const missionIds = value => [...new Set(list(value).filter(id => {
    if (typeof id === "string" && Object.hasOwn(WARMUP_REWARDS, id)) return true;
    if (strict) throw new RangeError("invalidWarmupMission");
    return false;
  }))];
  const dvaProgress = optional(dva, {
    asOf: "date", mechsLeft: DVA_HUNT.mechStorage, bombsLeft: DVA_HUNT.bombStorage,
    mechsUsedToday: DVA_HUNT.mechStorage, bombsUsedToday: DVA_HUNT.bombStorage,
    gaugePct: FULL_PCT, killProgress: DVA_HUNT.killsPerMech - 1, countedKillsPer30: Number.MAX_SAFE_INTEGER,
    mechLimit: DVA_HUNT.mechStorage, inField: "flag", carryKills: "flag", stagesPerMech: "stages",
  });
  if (dvaProgress.gaugePct % DVA_HUNT.gaugePct) {
    invalid(null);
    delete dvaProgress.gaugePct;
  }
  return {
    daily: {
      ...optional(daily, { asOf: "date", grandisDone: "flag", grandisPct: "pct", parkRunsToday: PARK.dailyMax,
        freeRunsLeft: PARK.free, huntHalfHoursToday: 48, parkTickets: Number.MAX_SAFE_INTEGER, allowPaidPark: "flag" }),
      grandis: flag(daily.grandis, true),
      desertSnowHours: Number.isFinite(hours) && hours >= 0 && hours <= HOURS_PER_DAY ? hours : invalid(0),
    },
    weekly: {
      ...(index >= 0 && { epicStage: index }),
      ...optional(weekly, { week: WEEKLY.maxWeeks, parkRunsThisWeek: 7 * PARK.dailyMax,
        parkQuestClaimed: "flag", parkQuestPct: "pct", epicDone: "flag", epicStage: 2, hyperPotionClaimed: "flag" }),
      epicDungeon: flag(weekly.epicDungeon, true), extremePark: flag(weekly.extremePark),
      bosses: [...bosses.values()], skipWeek: quantity(weekly.skipWeek, WEEKLY.maxWeeks),
    },
    events: {
      ...optional(events, { steamStage: SNOW_RUSH.maps, winterPower: 15 }),
      ...(events.drink !== undefined && { drink: optional(object(events.drink), { hunt: 6, park: 6, grandis: 6 }) }),
      ...(events.supply !== undefined && { supply: optional(object(events.supply), {
        ready: Number.MAX_SAFE_INTEGER, pointsPerWeek: 12_000_000, firstWeekPoints: 12_000_000,
      }) }),
      ...(events.piggyBank !== undefined && { piggyBank: optional(piggy, {
        asOf: "date", enabled: "flag", perDay: PIGGY_BANK.dailyMax, usedToday: PIGGY_BANK.dailyMax,
        monsterLevel: "mob", stockOnly: "flag", entryClaimed: "flag", mode: "supplyMode",
        mesoPerTicket: Math.floor(Number.MAX_SAFE_INTEGER / (35 * PIGGY_BANK.dailyMax)),
      }) }),
      passBoosters: flag(events.passBoosters, true),
      dvaHunt: {
        ...dvaProgress,
        enabled: flag(dva.enabled, true),
        mechs: quantity(dva.mechs, DVA_HUNT.mechsPerDay, DVA_HUNT.mechsPerDay),
        bombs: quantity(dva.bombs, DVA_HUNT.bombsPerDay, DVA_HUNT.bombsPerDay),
      },
      snowRush: {
        ...optional(snow, { map: SNOW_RUSH.maps, kills: Number.MAX_SAFE_INTEGER,
          frozenClaimed: SNOW_RUSH.chests, frigidClaimed: SNOW_RUSH.safes }),
        enabled: flag(snow.enabled, true), manual: flag(snow.manual, supplied),
        weeklyFrozen: quantity(snow.weeklyFrozen, SNOW_RUSH.chests, supplied ? 0 : SNOW_RUSH.chests),
        weeklyFrigid: quantity(snow.weeklyFrigid, SNOW_RUSH.safes, supplied ? 0 : SNOW_RUSH.safes),
        skipWeek: quantity(snow.skipWeek, SNOW_RUSH.maps),
      },
      steamEngine: flag(events.steamEngine),
      whiteArcus: {
        ...optional(white, { asOf: "date", doneToday: "flag", buyMissed: WHITE_ARCUS.max }),
        enabled: flag(white.enabled, strict || fresh || record(events.whiteArcus)), completed,
        thisWeek: quantity(white.thisWeek, Math.min(completed, WHITE_ARCUS.perWeek)),
        week: quantity(white.week, WEEKLY.maxWeeks),
        useCoupons: flag(white.useCoupons),
      },
      warmup: { newCharacter: flag(warmup.newCharacter), missions: missionIds(warmup.missions),
        ...(warmup.claimed !== undefined && { claimed: missionIds(warmup.claimed) }) },
    },
  };
}

// 첫날과 목요일에 바뀌는 주간 일과와 달리 마지막 스노우 러시 지도는 2주간 유지된다.
// N 105250~105570·107911~108866·110350~110590. 발굴에 성공했다고 가정한다.
export function eventCalendar(events, startDay) {
  const { snowRush: snow, whiteArcus: white, warmup } = events;
  let completed = white.completed;
  let thisWeek = white.week && white.week !== weekOf(startDay) ? 0 : white.thisWeek;
  let lastMap = 0;
  let kills = 0;
  return function grants(day, sessions, fromPass, toPass, newWeek, killsPer30 = SNOW_RUSH.killsPerSession) {
    const items = {};
    const byOrigin = {};
    const grant = (origin, rewards) => {
      addItems(items, rewards);
      addItems(byOrigin[origin] ??= {}, rewards);
    };
    let observation = 0;
    if (day > MISSION_END) return { items, observation, byOrigin };
    if (events.passBoosters) {
      for (let level = fromPass + 1; level <= toPass; level++) {
        if (PASS_BOOSTERS[level]) grant("free", { booster: PASS_BOOSTERS[level] });
      }
    }
    if (day === startDay && warmup.newCharacter) {
      for (const id of warmup.missions) if (!warmup.claimed?.includes(id)) grant("warmup", WARMUP_REWARDS[id]);
    }
    if (day > WINTER_END) return { items, observation, byOrigin };
    let purchased = 0;
    if (white.enabled && completed < WHITE_ARCUS.max) {
      if (day !== startDay && newWeek) thisWeek = 0;
      const attend = () => {
        observation = ++completed;
        grant("whiteArcus", observationRewards(observation));
        if (white.useCoupons) grant("whiteArcus", { coupon3x: WHITE_ARCUS.coupons });
      };
      if (day === startDay && white.buyMissed && (!white.asOf || white.asOf === day)) {
        const missing = (weekOf(day) - 1) * WHITE_ARCUS.perWeek - (completed - thisWeek);
        purchased = Math.min(white.buyMissed, WHITE_ARCUS.max - completed, Math.max(0, missing));
        for (let i = 0; i < purchased; i++) attend();
      }
      const already = day === startDay && white.doneToday && (!white.asOf || white.asOf === day) &&
        (!white.week || white.week === weekOf(day));
      if (!already && thisWeek < WHITE_ARCUS.perWeek && completed < WHITE_ARCUS.max) {
        thisWeek++;
        attend();
      }
    }
    // 시간표를 잘라 사냥이 줄어들면 실제로 끝낸 30분 횟수로 다시 판정한다.
    function afterHunt(completedSessions) {
      if (!snow.enabled) return {};
      const map = snowWeekOf(day);
      if (map === snow.skipWeek) return {};
      const newMap = map !== lastMap;
      const resume = map === snowWeekOf(startDay) && (!snow.map || snow.map === map);
      if (newMap) kills = resume ? snow.kills ?? 0 : 0;
      lastMap = map;
      const before = kills;
      kills += completedSessions * killsPer30;
      for (const [key, threshold, requested, claimed] of [
        ["frozenCrystal", SNOW_RUSH.chestKills, snow.weeklyFrozen, snow.frozenClaimed],
        ["frigidCrystal", SNOW_RUSH.safeKills, snow.weeklyFrigid, snow.frigidClaimed],
      ]) {
        const due = snow.manual ? newMap : kills >= threshold && (before < threshold || newMap);
        const n = requested - (resume ? claimed ?? 0 : 0);
        if (due && n > 0) grant("snowRush", { [key]: n });
      }
      return byOrigin.snowRush ?? {};
    }
    if (sessions !== null) afterHunt(sessions);
    return { items, observation, byOrigin, completed, thisWeek, purchased, ...(sessions === null && { afterHunt }) };
  };
}
