import { addDays, dayNumber, weekOf, weekRange } from "../../lib/challengers-calendar.mjs";
import { DVA_HUNT_END, MISSION_START, MISSION_END, WEEKLY } from "../../lib/challengers-s5-data.mjs";
import { kstTime, kstToday, SAVED_INPUT_KEY } from "../../lib/challengers-saved.mjs";
import { expUnits } from "../../lib/challengers-score.mjs";
import {
  COUNTDOWN_END, CRYSTAL_END, DRINK_END, DVA_HUNT, PIGGY_BANK, WARMUP_REWARDS, WINTER_END, snowWeekOf,
} from "../../lib/challengers-exp-sources.mjs";
import { advanceEdits, cleanDayEdits } from "../../lib/challengers-exp-edits.mjs";
import { elapsedPlan, seasonInput } from "../../lib/challengers-exp-plan.mjs";

export const STORAGE_KEY = "maple-challengers-s5-exp-v2";
export const EXAMPLE_DATE = "2026-12-27";
export const DECEMBER = "2026-12-31";
export const ITEM_LIMITS = {
  blueberry: 500, adv: 999999, sauna: 500, potion269: 50, potion279: 50, hyperPotion284: 1,
  coupon4x: 999, coupon3x: 999, booster: 999, frigidCrystal: 150, frozenCrystal: 999, piggyBank: 9999,
};
export const ITEMS = Object.keys(ITEM_LIMITS);
export const TIMING_KEYS = ["blueberry", "adv", "potion269", "potion279", "dvaBomb", "extremePark", "epicDungeon", "hyperPotion"];
export const PASS_NAMES = ["참여 안 함", "무료", "EXP", "프리미엄"];
export const PASSES = ["free", "exp", "premium"];
export const DRINKS = [0, 5, 10, 20, 30, 40, 50];
export const RATES = Array.from({ length: 9 }, (_, i) => String(291 + i));
export const itemSource = key => key === "hyperPotion284" ? "hyperPotion" : key;
export const expiry = key => key === "piggyBank" ? PIGGY_BANK.expiresAt.slice(0, 16)
  : key.endsWith("Crystal") ? "2027-02-18T02:00" : "2027-03-18T02:00";
// 선데이 메이플 몬스터파크. 발표된 날은 확정, 그 뒤는 3주에 한 번으로 본다. 발표가 나오면 여기만 고친다.
export const SUNDAY_PARK = Object.freeze({
  confirmed: ["2026-12-27"], expected: ["2027-01-17", "2027-02-07", "2027-02-28"], pct: 300,
});
export const sundayParkDays = date => [...SUNDAY_PARK.confirmed, ...SUNDAY_PARK.expected].filter(day => day >= date);
// 기본값을 바꿀 때 올린다. 예전 기본값이 저장된 사람에게 새 기본값을 한 번만 적용한다.
export const INPUT_REVISION = 2;
export const defaultGoal = level => level < 280 ? 280 : Math.max(285, level);
// 두 레벨씩 올라 직접 적은 목표를 지나쳤다면 자동 목표로 돌아간다.
function alignGoal(next) {
  if (!next.autoGoal && next.goal >= next.level) return next;
  return { ...next, goal: defaultGoal(next.level), autoGoal: true };
}
// 버닝은 두 레벨씩 오른다. 홀수와 284는 직접 적을 때만 쓴다. 빌드 계산기와 같은 목록이다.
export const usualLevel = level => level >= 285 || (level % 2 === 0 && level !== 284);
// 빌드 계산기가 주소 끝에 붙여 보낸 레벨과 경험치. 경험치가 없으면 같은 레벨에 적어 둔 값을 지킨다.
export function linkedPosition(hash, saved) {
  const data = new URLSearchParams(hash.replace(/^#/, ""));
  const level = Number(data.get("level"));
  if (!validFieldNumber("level", level)) return null;
  const value = data.get("exp")?.trim();
  const exp = value ? Math.floor(Number(value) * 1000 + 1e-6) / 1000 : NaN;
  const written = validFieldNumber("exp", exp), same = level === saved?.level;
  return { level, exp: written ? exp : same ? saved.exp : 0, expSet: written || (same && saved.expSet === true) };
}
export const passLevel = date => Math.min(30, weekOf(date) * 5);
// 목요일의 새 5단계는 계산 첫날에 지급된다. 이미 받은 단계에는 포함하지 않는다.
export const priorPass = date => passLevel(date) - (date === weekRange(weekOf(date)).start && weekOf(date) <= 6 ? 5 : 0);
export const maxClaim = s => s.late ? s.passLevel : passLevel(s.date);
export const maxPassBuy = s => s.late ? Math.max(0, Math.min(30 - s.passLevel,
  (weekOf(s.date) - 1) * 5 - s.passLevel + s.opened)) : 0;
export const maxAttendBuy = s => s.date > "2027-02-17" ? 0 :
  Math.max(0, Math.min(40 - s.attended, (weekOf(s.date) - 1) * 5 - s.attended + s.attendedWeek));
export const extraPct = s => s.extra + s.buff + s.accumulation + s.ring + (s.pendant ? 30 : 0) + s.field;
export const isSunday = date => dayNumber(date) !== null && (dayNumber(date) + 4) % 7 === 0;
export const baseBonus = s => (s.world ? 50 : 0) + (s.burning ? 20 : 0) + (s.pass >= 2 && s.paidOn <= s.date ? 20 : 0);
// 실측 원본은 그대로 두고, 패스 비교에서 바뀐 추가율만 반영한다.
export const measuredRate = s => s.measuredBasis < 0 ? s.measured :
  s.measured * (100 + baseBonus(s)) / (100 + s.measuredBasis);
export function editInput(s, patch) {
  const next = { ...s, ...patch };
  if (patch.dayEdits && !patch.editTimes) next.editTimes = timesFor(next, s);
  // 자동 새로 고침은 changeStart만 거친다. 사용자가 계획을 바꿨다면
  // 새 일과를 변경 전 시각부터 소급 적용하지 않는다.
  if (s.planTime && Object.keys(patch).some(key =>
    !["time", "observed", "planTime"].includes(key) && JSON.stringify(next[key]) !== JSON.stringify(s[key]))) {
    next.planTime = "";
  }
  if (patch.bag && patch.bag.sauna !== s.bag.sauna && !Object.hasOwn(patch, "chargedOwned")) next.chargedOwned = false;
  if (!next.measured) next.measuredBasis = -1;
  else if (next.measured === s.measured && s.measuredBasis < 0 && baseBonus(s) !== baseBonus(next)) {
    next.measuredBasis = baseBonus(s);
  }
  return alignGoal(next);
}
export const todayRuns = s => isSunday(s.date) ? s.sunday : s.park;
export const seasonDate = date => dayNumber(date) !== null && date >= MISSION_START && date <= MISSION_END;
const clock = value => typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const validDue = value => typeof value === "string" && value[10] === "T" && seasonDateOrExpiry(value.slice(0, 10)) &&
  clock(value.slice(11)) && value <= "2027-06-17T00:00";
const seasonDateOrExpiry = date => dayNumber(date) !== null && date >= MISSION_START && date <= "2027-06-17";
const record = x => x && typeof x === "object" && !Array.isArray(x) ? x : {};
const fromKeys = (keys, fn) => Object.fromEntries(keys.map(key => [key, fn(key)]));
const itemFlags = [...ITEMS.map(itemSource), "dvaMech", "dvaBomb", "passBoosters", "supply", "warmup", "extremePark"];
const dayFields = {
  donePark: 0, freeLeft: 2, freeBefore: 2, weekPark: 0, questDone: false, epicDone: false, dailyDone: false, huntDone: false,
  pigUsed: 0, entryDone: false, mechs: 10, bombs: 1, gauge: 0, progress: 0, inField: false,
  attendedWeek: 0, attendedToday: false, buyAttend: 0, snowDone: false,
  opened: 0, logins: 0, weekKills: 0, loginDone: false, bossMissions: 0, buyPass: 0,
  firstSupply: 0, firstSauna: 0, adjustSauna: false,
  saunaTicks: 0, chargedOwned: false, planTime: "",
};

export function initialInput(date = EXAMPLE_DATE) {
  return {
    dayEdits: {}, editTimes: {}, observed: "", level: 274, exp: 40, expSet: false, goal: 280, autoGoal: true, date, time: "00:00", followToday: true,
    burning: true, world: true, hyper: "auto", after285: true,
    hunt: 1, lastHunt: 1, lastPass: 1, kills: 9600, measured: 0, measuredBasis: -1, extra: 0, buff: 0, accumulation: 0, ring: 0, pendant: false, field: 0,
    coupon: true, parkOn: true, park: 2, sunday: 2, freeOnly: true, tickets: 0, special: sundayParkDays(date), specialAuto: true, specialPct: SUNDAY_PARK.pct,
    daily: true, dailyPct: 0, weeklyPct: 0, epic: true, stage: 1, dva: true, bomb: true, mechLimit: 50,
    counted: 0, carryKills: false, mechStages: 0,
    attend: true, attended: 0, attendCoupons: true, pass: 1, late: false, passLevel: passLevel(date),
    paidOn: date, claimFree: priorPass(date), claimExp: 0, claimPremium: 0,
    revision: INPUT_REVISION, pigDaily: 3, pigBefore: 3, pigMode: "both", monster: 0, warm: [], supply: 0, sauna: 0, saunaEven: false,
    snow: false, frozen: 0, frigid: 0, snowHours: 0, steam: 0, parkDrink: 0, dayDrink: 0, huntDrink: 0, winterPower: 0,
    dawnMinutes: 30, farmMinutes: 3, parkMinutes: 3, epicMinutes: 30, dailyMinutes: 20, farmFirst: true,
    limitFarm: false, farmLimit: 3, timeAll: false,
    bag: fromKeys(ITEMS, () => 0), expiry: fromKeys(ITEMS, expiry), use: fromKeys(itemFlags, () => true),
    hold: fromKeys(TIMING_KEYS, () => 0), advRates: fromKeys(RATES, () => 0),
    ticketPrice: 0, meso: 0, doping: 50, dopingPrice: 0,
    prevLevel: 274, prevExp: 0, prevDate: addDays(date, -1), ...dayFields,
  };
}

// 주간 일과와 이벤트가 끝나는 날에는 자정까지 남은 시간만 쓴다.
const timedDays = new Set([
  COUNTDOWN_END, DECEMBER, DVA_HUNT_END, PIGGY_BANK.acquireThrough, PIGGY_BANK.expiresAt.slice(0, 10),
  WINTER_END, CRYSTAL_END, DRINK_END, MISSION_END,
  ...Array.from({ length: WEEKLY.maxWeeks }, (_, i) => weekRange(i + 1).end),
]);

export function todayInput(now = Date.now()) {
  const day = kstToday(now);
  const date = day < MISSION_START ? MISSION_START : day > MISSION_END ? MISSION_END : day;
  const exact = date === day ? kstTime(now) : "00:00:00";
  const time = timedDays.has(date) ? exact.slice(0, 5) : "00:00";
  return exact === time + ":00" ? { date, time } : { date, time, observed: exact };
}

const precise = value => typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value);
const asOf = s => (s.followToday && s.observed) || s.time;
// 평소에는 활동 시간을 자정부터 계산한다. 보유분의 유효 여부가 바뀔 때만 갱신한다.
export function needsClockRefresh(s, today) {
  if (!s.followToday) return false;
  if (s.date !== today.date || s.time !== today.time) return true;
  const next = today.observed || today.time;
  if (timedDays.has(s.date)) return asOf(s) !== next;
  const due = time => s.date + "T" + time.slice(0, 5);
  return ITEMS.some(key => s.bag[key] && (s.expiry[key] <= due(asOf(s))) !== (s.expiry[key] <= due(next)));
}
// 시계만 흐른 차이는 고친 것으로 보지 않는다. 되돌리기 기록을 빈 칸으로 채우지 않게 한다.
export const sameInput = (a, b) => {
  const plain = s => JSON.stringify({ ...s, time: s.followToday ? "" : s.time, observed: "", planTime: "" });
  return plain(a) === plain(b);
};
// 시작일 한 줄만 시각이 필요하다. null은 시각이 없는 옛 저장이다.
function timesFor(s, previous = s, restoring = false) {
  const row = s.dayEdits?.[s.date] ?? {};
  return fromKeys(Object.keys(row), key => {
    const time = previous.editTimes?.[key];
    if (restoring) return precise(time) ? time : null;
    const unchanged = JSON.stringify(previous.dayEdits?.[s.date]?.[key]) === JSON.stringify(row[key]);
    return unchanged && (time === null || precise(time)) ? time : asOf(s);
  });
}

export function changeStart(s, date, time, followToday = false, observed = "") {
  if (s.date === date) {
    // 자동 갱신은 지금 남은 시간만 바꾼다. 전날 계획을 정산할 때 쓸 시각은 유지한다.
    const planTime = followToday && s.followToday ? s.planTime || asOf(s) : "";
    return { ...s, editTimes: timesFor(s), time, observed, planTime, followToday };
  }
  const forward = followToday && s.followToday && date > s.date;
  const dayEdits = forward ? advanceEdits(s.dayEdits, date) : cleanDayEdits(s.dayEdits, date);
  const bag = { ...s.bag };
  const refill = {};
  const activeDva = s.dva && date <= DVA_HUNT_END;
  if (forward) {
    const basis = s.planTime ? { ...s, observed: s.planTime, editTimes: timesFor(s),
      time: timedDays.has(s.date) ? s.planTime.slice(0, 5) : "00:00" } : s;
    const { discarded, dva, saunaTicks, chargedOwned } = elapsedPlan(toEngine(basis), addDays(date, -1));
    Object.assign(refill, { saunaTicks, chargedOwned });
    for (const [key, n] of Object.entries(discarded)) bag[key] = Math.max(0, bag[key] - n);
    if (activeDva && dva) {
      refill.mechs = Math.min(DVA_HUNT.mechStorage, dva.mechsLeft + DVA_HUNT.mechsPerDay);
      refill.bombs = Math.min(DVA_HUNT.bombStorage, Math.floor(dva.bombsLeft) + DVA_HUNT.bombsPerDay);
    }
  }
  const claim = priorPass(date), before = priorPass(s.date), all = passLevel(s.date);
  // 열린 단계를 모두 받아 온 줄만 다음 단계도 받은 것으로 넘긴다. 덜 받은 줄은 그대로 둔다.
  const moved = n => n === before || n >= all ? claim : Math.min(n, claim);
  const sameWeek = followToday && date > s.date && weekOf(s.date) === weekOf(date);
  const keep = sameWeek ? ["weekPark", "questDone", "epicDone", "attendedWeek", "opened", "logins", "weekKills", "bossMissions"] : [];
  if (followToday && date > s.date && snowWeekOf(date) === snowWeekOf(s.date)) keep.push("snowDone");
  return {
    ...s, ...dayFields, ...refill, dayEdits, bag, editTimes: fromKeys(Object.keys(dayEdits[date] ?? {}), () => "00:00"),
    ...fromKeys(keep, k => s[k]), date, time, observed, followToday,
    paidOn: s.paidOn === s.date || s.paidOn < date ? date : s.paidOn,
    special: s.specialAuto ? sundayParkDays(date) : s.special.filter(day => day >= date),
    ...(s.late ? {} : { passLevel: passLevel(date), claimFree: moved(s.claimFree),
      claimExp: s.claimExp ? moved(s.claimExp) : 0, claimPremium: s.claimPremium ? moved(s.claimPremium) : 0 }),
  };
}

// 처음 화면의 예시(274레벨 40%)에서 레벨을 바꾸면 예시 경험치는 남기지 않는다. 직접 적은 40%는 expSet 으로 구별해 지킨다.
export function changeLevel(s, level) {
  const crossed = level >= 280 && s.level < 280 && s.goal <= level;
  const example = initialInput(s.date);
  const exp = !s.expSet && level !== s.level && s.level === example.level && s.exp === example.exp ? 0 : s.exp;
  return alignGoal({ ...s, level, exp, autoGoal: s.autoGoal || crossed });
}

// 저금통은 하루 개수 하나로만 켜고 끈다. 0개가 끈 상태고, 끄기 전 개수는 pigBefore 에 남긴다.
export const pigPatch = (s, n) => ({ pigDaily: n, pigBefore: n || s.pigDaily || s.pigBefore, use: { ...s.use, piggyBank: true },
  ...(n && s.pigMode === "owned" && !s.bag.piggyBank ? { pigMode: "both" } : {}) });

export function withItem(s, key, count) {
  return {
    ...s, bag: { ...s.bag, [key]: count },
    use: count ? { ...s.use, [itemSource(key)]: true } : s.use,
    ...(count && key === "hyperPotion284" ? { hyper: "received" } : {}),
    ...(count && key === "piggyBank" && !s.pigDaily ? { pigDaily: 3, pigMode: "owned" } : {}),
  };
}

// Only known, bounded input fields cross the storage boundary. No computed HTML or results are restored.
const ranges = {
  saunaTicks: [0, 359],
  level: [260, 299], goal: [260, 300], exp: [0, 99.999, .001],
  hunt: [0, 48], lastHunt: [1, 48], lastPass: [1, 3], kills: [1, 50000], measured: [0, 100, .001], extra: [0, 1000, .1],
  buff: [0, 70], accumulation: [0, 20], ring: [0, 15], field: [0, 100, 10],
  park: [0, 7], sunday: [0, 7], tickets: [0, 9999], specialPct: [0, 1000],
  dailyPct: [0, 100, .001], weeklyPct: [0, 100, .001], stage: [0, 2], mechLimit: [0, 50],
  counted: [0, 50000], mechStages: [0, 3], attended: [0, 40], pass: [0, 3], passLevel: [0, 30],
  claimFree: [0, 30], claimExp: [0, 30], claimPremium: [0, 30], pigDaily: [0, 3], pigBefore: [1, 3], monster: [0, 299],
  supply: [0, 7200, 6], sauna: [0, 48, .5], frozen: [0, 10], frigid: [0, 1],
  snowHours: [0, 24, .5], steam: [0, 8], parkDrink: [0, 6], dayDrink: [0, 6], huntDrink: [0, 6],
  winterPower: [0, 15], dawnMinutes: [1, 30], farmMinutes: [1, 30], parkMinutes: [1, 30],
  epicMinutes: [1, 100], dailyMinutes: [1, 100], farmLimit: [0, 500],
  ticketPrice: [0, 1e11], meso: [0, 1e13], doping: [0, 1000, .1], dopingPrice: [0, 1e12],
  prevLevel: [260, 299], prevExp: [0, 99.999, .001], donePark: [0, 7], freeLeft: [0, 2], freeBefore: [0, 2], weekPark: [0, 49],
  pigUsed: [0, 3], mechs: [0, 50], bombs: [0, 5], gauge: [0, 100, 10], progress: [0, 499],
  attendedWeek: [0, 5], buyAttend: [0, 40], opened: [0, 5], logins: [0, 7], weekKills: [0, 9999999],
  bossMissions: [0, 2], buyPass: [0, 30], firstSupply: [0, 86400], firstSauna: [0, 48, .5],
};
const enums = { measuredBasis: [-1, 0, 20, 40, 50, 70, 90], buff: [0, 50, 70], accumulation: [0, 10, 20], ring: [0, 10, 15], winterPower: [0, 1, 5, 15],
  hyper: ["auto", "received", "unclaimed"], pigMode: ["both", "entry", "exchange", "owned"] };
function validNumber(value, [min, max, step = 1]) {
  if (!Number.isFinite(value) || value < min || value > max) return false;
  // 정수 칸은 극소수 오차도 허용하지 않는다. %는 정수 배율로 환산한 뒤 역산해 검증한다.
  if (Number.isInteger(step)) return Number.isSafeInteger(value) && (value - min) % step === 0;
  const scale = 1 / step;
  return Math.round(value * scale) / scale === value;
}
export function fieldRange(key) {
  if (key.startsWith("bag.")) return [0, ITEM_LIMITS[key.slice(4)]];
  if (key.startsWith("advRates.")) return [0, 1e12];
  return ranges[key];
}

// Chrome의 숫자 칸은 정수에 매우 가까운 소수를 허용하기도 한다.
// 실시간 입력, 설정창, 저장 복구에서 같은 정밀도로 검증한다.
export function validFieldNumber(key, value) {
  const range = fieldRange(key);
  return Boolean(range && validNumber(value, range));
}

export function restoreFields(data, today) {
  data = record(data);
  const base = initialInput(seasonDate(data.date) ? data.date : today.date);
  // 저장 기록에는 명시적으로 선택한 유효한 단계만 복구한다.
  const result = { ...base, stage: 0, dayEdits: cleanDayEdits(data.dayEdits, base.date) };
  for (const [key, v] of Object.entries(base)) {
    const x = data[key];
    if (typeof v === "boolean" && typeof x === "boolean") result[key] = x;
    else if (enums[key]?.includes(x)) result[key] = x;
    else if (!enums[key] && ranges[key] && validNumber(x, ranges[key])) result[key] = x;
  }
  // 예전 저장값도 유효한 경험치만 직접 적은 값으로 본다. 복구한 예시 40%는 제외한다.
  result.expSet = validFieldNumber("exp", data.exp) && data.expSet !== false;
  if (clock(data.time)) result.time = data.time;
  result.editTimes = timesFor(result, data, true);
  if (result.followToday && precise(data.observed)) result.observed = data.observed;
  if (result.followToday && precise(data.planTime)) result.planTime = data.planTime;
  if (seasonDate(data.paidOn)) result.paidOn = data.paidOn < result.date ? result.date : data.paidOn;
  if (dayNumber(data.prevDate) !== null && data.prevDate >= "2026-01-01" && data.prevDate <= MISSION_END) result.prevDate = data.prevDate;
  const selected = (list, allow) => [...new Set(Array.isArray(list) ? list.filter(allow) : [])];
  const picked = selected(data.special, day => seasonDate(day) && isSunday(day) && day >= result.date);
  // 예전 저장값에서 비어 있던 저금통과 선데이 메이플은 끈 것이 아니라 옛 기본값이다.
  const earlier = !(data.revision >= INPUT_REVISION);
  if (earlier) {
    result.specialAuto = !picked.length;
    if (!picked.length) result.specialPct = base.specialPct;
    if (!data.pigDaily && data.use?.piggyBank !== false) result.pigDaily = initialInput(result.date).pigDaily;
  }
  if (data.use?.piggyBank === false) result.pigDaily = 0;
  if (!result.specialAuto) result.special = picked;
  result.warm = selected(data.warm, id => typeof id === "string" && Object.hasOwn(WARMUP_REWARDS, id));
  for (const key of ITEMS) {
    if (validNumber(data.bag?.[key], [0, ITEM_LIMITS[key]])) result.bag[key] = data.bag[key];
    if (key !== "piggyBank" && validDue(data.expiry?.[key])) result.expiry[key] = data.expiry[key];
  }
  for (const key of itemFlags) if (typeof data.use?.[key] === "boolean") result.use[key] = data.use[key];
  for (const key of TIMING_KEYS) if (validNumber(data.hold?.[key], [260, 299])) result.hold[key] = data.hold[key];
  for (const key of RATES) if (validNumber(data.advRates?.[key], [0, 1e12])) result.advRates[key] = data.advRates[key];
  result.use.piggyBank = true;
  if (result.monster < 260) result.monster = 0;
  if (!result.measured) result.measuredBasis = -1;
  if (result.hold.hyperPotion <= 284) result.hold.hyperPotion = 0;
  if (!result.frozen && !result.frigid) result.snow = false;
  if (!result.late) result.passLevel = passLevel(result.date);
  if (result.bag.hyperPotion284) result.hyper = "received";
  result.attendedWeek = Math.min(result.attended, result.attendedWeek);
  result.opened = Math.min(result.opened, result.passLevel);
  result.weekPark = Math.max(result.weekPark, result.donePark);
  result.counted = Math.min(result.counted, result.kills);
  result.snowHours = Math.min(result.snowHours, 24 - result.hunt / 2);
  if (extraPct(result) > 1000) result.extra = 0;
  for (const k of ["claimFree", "claimExp", "claimPremium"]) result[k] = Math.min(result[k], maxClaim(result));
  result.buyPass = Math.min(result.buyPass, maxPassBuy(result));
  result.buyAttend = Math.min(result.buyAttend, maxAttendBuy(result));
  return alignGoal(result.followToday ? changeStart(result, today.date, today.time, true, today.observed) : result);
}

function legacyFields(old, today) {
  const { character, routine, speed } = old;
  const p = old.expPlan, ev = p?.events, obs = ev?.whiteArcus, dva = ev?.dvaHunt;
  const exp = expUnits(character?.exp);
  const level = character?.level;
  const w = weekOf(today.date);
  // 구판의 0단계는 패스 미입력일 때도 저장됐다. 명시된 진행도만 가져온다.
  const late = Number.isInteger(p?.passLevel) && p.passLevel > 0 && p.passLevel <= 30;
  return {
    level, exp: exp === null ? undefined : exp / 1000, hunt: routine?.huntHalfHours, park: routine?.parkRuns,
    sunday: routine?.parkRuns, prevLevel: speed?.prevLevel, prevExp: speed?.prevExp, prevDate: speed?.prevDate,
    bag: p?.owned, burning: p?.burning, world: p?.challengersBonus, after285: p?.useBlueberryAfter285,
    measured: p?.huntPctPer30, sauna: p?.saunaHoursPerWeek, extra: p?.extraExpPct,
    daily: p?.daily?.grandis, snowHours: p?.daily?.desertSnowHours, epic: p?.weekly?.epicDungeon, stage: 0,
    questDone: p?.weekly?.skipWeek === w, epicDone: p?.weekly?.skipWeek === w,
    pass: p?.expPass ? 2 : 1, late, passLevel: p?.passLevel,
    claimFree: late ? p.passLevel : priorPass(today.date), claimExp: p?.expPass ? (late ? p.passLevel : priorPass(today.date)) : 0,
    attend: obs?.enabled, attended: obs?.completed, attendedWeek: obs?.week === w ? obs.thisWeek : 0, attendCoupons: obs?.useCoupons,
    dva: dva?.enabled, bomb: dva?.bombs === undefined ? undefined : Number.isInteger(dva.bombs) && dva.bombs > 0,
    mechLimit: Number.isInteger(dva?.mechs) && dva.mechs < 10 ? dva.mechs : undefined,
    steam: ev?.steamEngine ? 8 : 0, warm: ev?.warmup?.newCharacter ? ev.warmup.missions : [],
    snow: ev?.snowRush?.enabled === true && ev.snowRush.manual === true,
    frozen: ev?.snowRush?.weeklyFrozen, frigid: ev?.snowRush?.weeklyFrigid,
    snowDone: ev?.snowRush?.skipWeek === snowWeekOf(today.date), use: { passBoosters: ev?.passBoosters },
  };
}

function decode(text) {
  try { return record(JSON.parse(text)); } catch { return {}; }
}
/** 다른 날 저장해 둔 입력인지. 오늘 날짜로 옮겨도 레벨과 경험치는 그날 값이다. */
export function savedBefore(storage, today) {
  const { date, followToday } = decode(storage.getItem(STORAGE_KEY));
  return followToday !== false && seasonDate(date) && date < today;
}

export function readInput(storage, today = todayInput()) {
  const raw = storage.getItem(STORAGE_KEY);
  const current = decode(raw);
  if (Object.keys(current).length) return restoreFields(current, today);
  const previous = storage.getItem(SAVED_INPUT_KEY);
  if (raw == null && previous == null) return { ...initialInput(today.date), ...today };
  const old = decode(previous);
  return restoreFields(legacyFields(old, today), today);
}

export function writeInput(storage, value) {
  storage.setItem(STORAGE_KEY, JSON.stringify({ ...value, editTimes: timesFor(value) }));
}

// 같은 입력을 열어 둔 두 탭에서 각각 고친 칸을 모은다. 일요일 날짜처럼 한 목록은 통째로 고른다.
export function mergeInputChanges(base, first, last, today = todayInput()) {
  function merge(before, a, b) {
    if (before === b) return a;
    if (before === a || a === b) return b;
    if (Array.isArray(b)) return JSON.stringify(before) === JSON.stringify(b) ? a : b;
    if (b && typeof b === "object") return fromKeys(Object.keys(b), key => merge(before[key], a[key], b[key]));
    return b;
  }
  const withoutEdits = s => ({ ...s, dayEdits: null, editTimes: null });
  const next = merge(withoutEdits(base), withoutEdits(first), withoutEdits(last));
  next.editTimes = {};
  // 날짜별 수정은 고정된 필드 목록이 아니므로 양쪽에서 새로 만든 날짜와 삭제도 병합한다.
  const dates = new Set([base, first, last].flatMap(x => Object.keys(x.dayEdits ?? {})));
  next.dayEdits = {};
  for (const date of dates) {
    const rows = [base, first, last].map(x => x.dayEdits?.[date] ?? {});
    const row = {};
    for (const key of new Set(rows.flatMap(x => Object.keys(x)))) {
      const [old, a, b] = rows.map(x => x[key]);
      const unchanged = JSON.stringify(b) === JSON.stringify(old) &&
        (date !== next.date || last.editTimes?.[key] === base.editTimes?.[key]);
      const value = unchanged ? a : b;
      if (value !== undefined) {
        row[key] = value;
        const owner = unchanged ? first : last;
        if (date === next.date && date === owner.date) next.editTimes[key] = timesFor(owner)[key];
      }
    }
    if (Object.keys(row).length) next.dayEdits[date] = row;
  }
  // 레벨을 바꾸면서 예시 경험치를 0으로 비운 탭보다 직접 입력한 쪽을 우선한다.
  if (!base.expSet && first.expSet !== last.expSet) next.exp = first.expSet ? first.exp : last.exp;
  return restoreFields(next, today);
}

export function toEngine(s) {
  const { date, level, exp } = s;
  const realTimeOnlyForInventory = s.followToday && !timedDays.has(date) && !!s.observed;
  const time = realTimeOnlyForInventory ? s.time : asOf(s);
  const week = weekOf(date);
  const runs = Math.max(0, todayRuns(s) - s.donePark);
  const duration = { parkPerRun: s.parkMinutes, epicDungeon: s.epicMinutes, grandis: s.dailyMinutes };
  const enabled = s.pass !== 0;
  const prior = priorPass(date);
  const alreadyOpened = Math.max(s.claimFree, s.claimExp, s.claimPremium) > prior;
  const paid = s.pass >= 2;
  // 사용 예정분은 가방 입력에서 빼지 않는다. 이미 충전한 한 장만 잔량과 중복되지 않게 한다.
  const ownedLots = ITEMS.map(key => ({
    key, count: s.bag[key] - (key === "sauna" && s.saunaTicks && s.chargedOwned ? 1 : 0), expiresAt: s.expiry[key],
  })).filter(lot => lot.count > 0);
  const toggles = {
    ...s.use, challengersBonus: s.world, park: s.parkOn, dvaBomb: s.bomb && s.use.dvaBomb,
    coupon3x: s.coupon && s.use.coupon3x, coupon4x: s.coupon && s.use.coupon4x,
  };
  return seasonInput({
    ...(s.saunaTicks ? { saunaTicks: s.saunaTicks, chargedOwned: s.chargedOwned } : {}),
    ...(realTimeOnlyForInventory ? { ownedTime: s.observed } : {}),
    ...(s.dayEdits && Object.keys(s.dayEdits).length ? {
      dayEdits: s.dayEdits, editTimes: timesFor(s), completedPark: s.donePark, completedHunt: s.huntDone,
    } : {}),
    current: { date, time, level, exp, expUnit: "percent" }, targetLevel: s.goal, burning: s.burning,
    hyperPotionClaimed: s.hyper === "auto" ? undefined : s.hyper === "received",
    useBlueberryAfter285: s.after285, ownedLots, toggles,
    holdUntil: Object.fromEntries(TIMING_KEYS.filter(k => s.hold[k]).map(k => [k, s.hold[k]])),
    routine: {
      huntHalfHours: s.hunt, killsPer30: s.kills, extraExpPct: extraPct(s),
      huntPctPer30: measuredRate(s) || undefined, measuredIncludesCoupons: true,
      parkRuns: s.park, sundayParkRuns: s.sunday, sundayBonusPctByDate: fromKeys(s.special, () => s.specialPct),
      saunaHoursPerWeek: s.sauna, saunaHoursThisWeek: s.adjustSauna ? s.firstSauna : undefined,
      saunaTiming: s.saunaEven ? "even" : "early", blueberrySeconds: s.farmMinutes * 60,
      blueberryPerDay: s.limitFarm ? s.farmLimit : undefined, dawnBlueberrySeconds: s.dawnMinutes * 60,
      dawnPriority: s.farmFirst ? "farm" : "hunt",
      activityMinutes: s.timeAll || s.parkMinutes !== 3 || s.epicMinutes !== 30 || s.dailyMinutes !== 20 ? duration : undefined,
      advRawByLevel: Object.fromEntries(RATES.filter(lv => s.advRates[lv]).map(lv => [lv, s.advRates[lv]])),
      daily: {
        asOf: date, grandis: s.daily, grandisDone: s.dailyDone, desertSnowHours: s.snowHours,
        grandisPct: s.dailyPct || undefined, freeRunsLeft: s.freeLeft, parkTickets: s.tickets,
        ...(s.donePark ? { parkRunsToday: runs } : {}), ...(s.freeOnly ? {} : { allowPaidPark: true }),
        ...(s.huntDone ? { huntHalfHoursToday: 0 } : {}),
      },
      weekly: { week, parkRunsThisWeek: Math.max(s.weekPark, s.donePark), parkQuestClaimed: s.questDone,
        epicDungeon: s.epic, epicStage: s.stage, epicDone: s.epicDone, ...(s.weeklyPct ? { parkQuestPct: s.weeklyPct } : {}) },
    },
    pass: {
      enabled, expPass: paid, premium: s.pass === 3, ...(paid ? { expOn: s.paidOn } : {}),
      // 제외 비교에서도 이미 받은 단계의 상한은 유지한다. 목요일 지급 전 단계를 사용한다.
      ...(!s.late ? { mode: "calendar", level: alreadyOpened ? passLevel(date) : prior,
        ...(alreadyOpened ? { pointsThisWeek: 500 } : {}) } : {}),
      claimed: { free: s.claimFree, exp: s.claimExp, premium: s.claimPremium },
      ...(s.late ? { level: s.passLevel, pointsThisWeek: s.opened * 100, loginsThisWeek: s.logins,
        killsThisWeek: s.weekKills, bossesThisWeek: s.bossMissions * 6, loginDoneToday: s.loginDone,
        week, asOf: date, buyMissedLevels: s.buyPass } : {}),
    },
    events: {
      whiteArcus: { enabled: s.attend, completed: s.attended, thisWeek: s.attendedWeek, doneToday: s.attendedToday,
        week, asOf: date, useCoupons: s.attendCoupons, buyMissed: s.buyAttend },
      piggyBank: { perDay: s.pigDaily, asOf: date, usedToday: s.pigUsed, entryClaimed: s.entryDone, mode: s.pigMode,
        ...(s.monster ? { monsterLevel: s.monster } : {}), ...(s.ticketPrice ? { mesoPerTicket: s.ticketPrice } : {}) },
      dvaHunt: { enabled: s.dva, asOf: date, mechsLeft: s.mechs, bombsLeft: s.bombs, gaugePct: s.gauge,
        killProgress: s.progress, mechLimit: s.mechLimit, carryKills: s.carryKills, inField: s.inField,
        ...(s.counted ? { countedKillsPer30: s.counted } : {}), ...(s.mechStages ? { stagesPerMech: s.mechStages } : {}) },
      snowRush: { enabled: s.snow, manual: true, weeklyFrozen: s.frozen, weeklyFrigid: s.frigid,
        skipWeek: s.snowDone ? snowWeekOf(date) : 0 },
      steamEngine: s.steam > 0, steamStage: s.steam, winterPower: s.winterPower,
      drink: { hunt: s.huntDrink, park: s.parkDrink, grandis: s.dayDrink },
      warmup: { newCharacter: s.warm.length > 0, missions: s.warm },
      supply: { ready: s.firstSupply, pointsPerWeek: s.supply / 6 * 10000 },
    },
  });
}
