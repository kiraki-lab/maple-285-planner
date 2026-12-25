// 공지 819 사본(N)과 12/17 3tf0xb6d29n8v.js(B)의 UTF-8 문자열, 0부터 센 위치.
// 각 원표의 적용 범위와 한계는 docs/research/exp-persistent-15/SOURCES.md에 있다.
import { addDays, weekOf } from "./challengers-calendar.mjs";
import { MISSION_END, WEEKLY } from "./challengers-s5-data.mjs";
import { createMainContext, grandisDailyRawForLevel, VIP_BOOSTER_KILLS } from "./exp-tables.ts";
import { bossEntry, bossListWeeklyRaw, dailyQuestRawWithBonus, weeklyEpicRawWithBonus,
  weeklyExtremeRawWithBonus } from "./main-planner.mjs";
import { MOB_BASE_EXP, WEEKLY_BOSS_LIMIT } from "./personal-data.mjs";

const context = createMainContext();
export const WINTER_END = "2027-02-17";
export const CRYSTAL_END = addDays(WINTER_END, 1);
export const FIELD_SECONDS = 100;
export const ITEM_END_HOUR = 2;
export const SNOW_RUSH = Object.freeze({
  maps: 8, chests: 10, safes: 1, chestKills: 20_000, safeKills: 30_000,
  killsPerSession: context.huntKillsPer30Min,
});
// 공지 211과 스킬 설명, 실측 근거는 docs/research/dva-hunt-exp-2026-12-23.md 참조.
export const DVA_HUNT = Object.freeze({
  killsPerMech: 500, mechsPerDay: 10, bombsPerDay: 1, boosterPct: 40, missilePct: 20,
  gaugePct: 10, highLevel: 280, mobs: Object.freeze({ low: 3000, high: 4200 }), bombStages: 10,
});
export const FULL_PCT = 100;
export const MIN_QUANTITY = 0;
// 미사일은 부스터 이후에만 발동한다. 평균 37/25단계를 정수 단위로 계산한다.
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

export const WHITE_ARCUS = Object.freeze({ perWeek: 5, max: 40, coupons: 3, couponFactor: 3 });
export const WARMUP_CONDITIONS = Object.freeze({ fifth: 5, sixth: 6, level: 250 });
export const HOURS_PER_DAY = 24;
export { WEEKLY_BOSS_LIMIT };

// B 15785, 43135. 레벨을 올린 뒤 일퀘를 받거나 에픽 던전에 입장하면 새 지역을 쓴다.
const regions = [[260, "세르니움"], [265, "아르크스"], [270, "오디움"], [275, "도원경"],
  [280, "아르테리아"], [285, "카르시온"], [290, "탈라하트"], [295, "기어드락"]];
const dungeons = [[260, "하이마운틴"], [270, "앵글러 컴퍼니"], [280, "악몽선경"], [290, "아우룸 레기스"]];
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
export const epicRaw = (level, bonusPct) => Math.round(weeklyEpicRawWithBonus(context, level, 1, bonusPct));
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
export function steamBonuses(day, enabled) {
  const stage = enabled ? snowWeekOf(day) : 0;
  return {
    park: (stage >= 1 ? 30 : 0) + (stage >= 7 ? 10 : 0),
    grandis: stage >= 2 ? 30 : 0,
    epic: (stage >= 3 ? 130 : 0) + (stage >= 8 ? 40 : 0),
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
  daily = object(daily);
  weekly = object(weekly);
  events = object(events);
  const hours = daily.desertSnowHours ?? 0;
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
  const snow = event(events.snowRush);
  const supplied = snow.weeklyFrozen !== undefined || snow.weeklyFrigid !== undefined;
  const white = event(events.whiteArcus);
  const completed = quantity(white.completed, WHITE_ARCUS.max);
  const warmup = object(events.warmup);
  const missions = new Set();
  for (const id of list(warmup.missions)) {
    if (typeof id === "string" && Object.hasOwn(WARMUP_REWARDS, id)) missions.add(id);
    else if (strict) throw new RangeError("invalidWarmupMission");
  }
  return {
    daily: {
      grandis: flag(daily.grandis, true),
      desertSnowHours: Number.isFinite(hours) && hours >= 0 && hours <= HOURS_PER_DAY ? hours : invalid(0),
    },
    weekly: {
      epicDungeon: flag(weekly.epicDungeon, true), extremePark: flag(weekly.extremePark),
      bosses: [...bosses.values()], skipWeek: quantity(weekly.skipWeek, WEEKLY.maxWeeks),
    },
    events: {
      passBoosters: flag(events.passBoosters, true),
      dvaHunt: {
        enabled: flag(dva.enabled, true),
        mechs: quantity(dva.mechs, DVA_HUNT.mechsPerDay, DVA_HUNT.mechsPerDay),
        bombs: quantity(dva.bombs, DVA_HUNT.bombsPerDay, DVA_HUNT.bombsPerDay),
      },
      snowRush: {
        enabled: flag(snow.enabled, true), manual: flag(snow.manual, supplied),
        weeklyFrozen: quantity(snow.weeklyFrozen, SNOW_RUSH.chests, supplied ? 0 : SNOW_RUSH.chests),
        weeklyFrigid: quantity(snow.weeklyFrigid, SNOW_RUSH.safes, supplied ? 0 : SNOW_RUSH.safes),
        skipWeek: quantity(snow.skipWeek, SNOW_RUSH.maps),
      },
      steamEngine: flag(events.steamEngine),
      whiteArcus: {
        enabled: flag(white.enabled, record(events.whiteArcus)), completed,
        thisWeek: quantity(white.thisWeek, Math.min(completed, WHITE_ARCUS.perWeek)),
        week: quantity(white.week, WEEKLY.maxWeeks),
        useCoupons: flag(white.useCoupons),
      },
      warmup: { newCharacter: flag(warmup.newCharacter), missions: [...missions] },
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
  return function grants(day, sessions, fromPass, toPass, newWeek) {
    const items = {};
    let observation = 0;
    if (day > MISSION_END) return { items, observation };
    if (events.passBoosters) {
      for (let level = fromPass + 1; level <= toPass; level++) {
        if (PASS_BOOSTERS[level]) addItems(items, { booster: PASS_BOOSTERS[level] });
      }
    }
    if (day === startDay && warmup.newCharacter) {
      for (const id of warmup.missions) addItems(items, WARMUP_REWARDS[id]);
    }
    if (day > WINTER_END) return { items, observation };
    if (white.enabled && completed < WHITE_ARCUS.max) {
      if (day !== startDay && newWeek) thisWeek = 0;
      if (thisWeek < WHITE_ARCUS.perWeek) {
        thisWeek++;
        observation = ++completed;
        addItems(items, observationRewards(observation));
        if (white.useCoupons) items.coupon3x = WHITE_ARCUS.coupons;
      }
    }
    const map = snowWeekOf(day);
    if (snow.enabled && map !== snow.skipWeek) {
      const newMap = map !== lastMap;
      if (newMap) kills = 0;
      lastMap = map;
      const before = kills;
      kills += sessions * SNOW_RUSH.killsPerSession;
      if (snow.manual) {
        if (newMap) {
          items.frozenCrystal = snow.weeklyFrozen;
          items.frigidCrystal = snow.weeklyFrigid;
        }
      } else {
        if (before < SNOW_RUSH.chestKills && kills >= SNOW_RUSH.chestKills) items.frozenCrystal = SNOW_RUSH.chests;
        if (before < SNOW_RUSH.safeKills && kills >= SNOW_RUSH.safeKills) items.frigidCrystal = SNOW_RUSH.safes;
      }
    }
    return { items, observation };
  };
}
