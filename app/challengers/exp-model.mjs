import { addDays, dayNumber } from "../../lib/challengers-calendar.mjs";
import { MISSION_END } from "../../lib/challengers-s5-data.mjs";
import {
  DVA_UNITS_PER_STAGE, DVA_UNITS_PER_MECH, DVA_HUNT, eventBonuses, dvaStageUnit, epicReward,
  extremeRaw, fieldRaw, grandisRaw, piggyBankRaw, desertSnowHourly, PIGGY_BANK,
} from "../../lib/challengers-exp-sources.mjs";
import { planExp, freeParkDays, compareRewardTiming, compareMaplePointRoutes } from "../../lib/challengers-exp-plan.mjs";
import { MOB_BASE_EXP } from "../../lib/personal-data.mjs";
import {
  itemConversionRequiredExperience as required, itemConversionRawExperience as itemRaw,
  blueberryRawForLevel, monsterParkRawForLevel, huntLevelFactor,
} from "../../lib/exp-tables.ts";
import { editCount } from "../../lib/challengers-exp-edits.mjs";
import { expUnits } from "../../lib/challengers-score.mjs";
import { baseBonus, extraPct, isSunday, measuredRate, toEngine } from "./exp-input.mjs";

export const names = {
  hunt: "사냥", park: "몬스터파크", extremePark: "몬스터파크 주간 퀘스트", grandis: "그란디스 일퀘",
  epicDungeon: "에픽 던전", whiteArcus: "출석 보상", pass: "챌린저스 패스", passBoosters: "패스 부스터",
  dvaHunt: "D.Va", dvaMech: "D.Va 메카 가동", dvaBomb: "D.Va 자폭",
  blueberry: "블루베리 농장", adv: "상급 EXP 교환권", sauna: "사우나 이용권", saunaBought: "사우나 충전",
  booster: "VIP 부스터", potion269: "성장 비약 269", potion279: "성장 비약 279", hyperPotion284: "284 비약",
  hyperPotion: "284 비약", coupon: "경험치 쿠폰", coupon4x: "4배 쿠폰", coupon3x: "3배 쿠폰",
  warmup: "워밍업 보상", supply: "서플라이", snowRush: "스노우 러시", frozenCrystal: "얼어붙은 결정",
  frigidCrystal: "혹한의 결정", steamEngine: "증기 엔진", desertSnow: "사막의 함박눈", piggyBank: PIGGY_BANK.name,
  passMakeup: "패스 보충", attendanceMakeup: "출석 보충", parkTicket: "몬스터파크 이용권",
  dayEdit: "날짜별 추가", free: "무료 패스", exp: "EXP 패스", premium: "프리미엄 패스", burning: "버닝 BEYOND MAX",
  piggyBankEntry: "첫 응모", piggyBankExchange: "금고 티켓 교환권", owned: "보유분", purchase: "구매분",
  drink: "드링크", winterPower: "윈터 파워업", challengersBonus: "챌린저스 월드", week: "주간 보상",
};
export const fmt = (n, digits = 0) => Number(n).toLocaleString("ko-KR", { maximumFractionDigits: digits });
export const raw = n => fmt(n) + " EXP";
export const mp = n => fmt(n) + " 메포";
export const pct = (n, digits = 2) => n == null ? "—" : n.toFixed(digits) + "%";
export const plus = (n, digits = 2) => (n > 0 ? "+" : "") + pct(n, digits);
// A rounded 100.00% would imply the next level was already reached.
export const gaugePct = n => n > 99.999 && n < 100 ? "99.999% 이상" : pct(n, n >= 99.995 && n < 100 ? 3 : 2);
export const point = p => "Lv." + p.level + (p.level === 300 ? "" : " " + gaugePct(p.percent));
export const md = date => Number(date.slice(5, 7)) + "/" + Number(date.slice(8, 10));
export const koDate = date => Number(date.slice(5, 7)) + "월 " + Number(date.slice(8, 10)) + "일";
export const weekDay = day => "(" + "일월화수목금토"[(dayNumber(day) + 4) % 7] + ")";
export const due = date => date ? md(date) + " " + date.slice(11, 16) : "기한 미입력";
export const minutes = n => !n ? "0분" : n % 60 === 0 ? n / 60 + "시간" : fmt(n, 2) + "분";
export const seconds = n => Math.floor(n / 60) + "분" + (n % 60 ? " " + (n % 60) + "초" : "");
export const sum = values => values.reduce((a, b) => a + b, 0);
export const positive = obj => Object.entries(obj ?? {}).filter(([, v]) => v > 0);
export const bySize = obj => positive(obj).sort((a, b) => b[1] - a[1]);
export const targetText = t => !t.date ? "시즌 내 미달" : !t.days ? "이미 달성" : md(t.date) + " " + weekDay(t.date);
export const eta = r => r.target.date ? targetText(r.target) : point(r.seasonEnd);
export const atLevel = (level, amount) => amount == null ? null : amount * 100 / required(level);
export const cost = plan => plan.maplePoints.toTarget ?? plan.maplePoints.total;
export const tryPlan = s => planExp(toEngine(s), { analysis: false });

export function quantity(key, n) {
  if (key === "hunt") return minutes(n * 30);
  if (key === "saunaBought" || key === "desertSnow") return seconds(n * 5);
  const unit = key === "park" ? "판" :
    ["blueberry", "adv", "sauna", "coupon4x", "coupon3x", "parkTicket"].includes(key) ? "장" :
    ["piggyBank", "hyperPotion", "hyperPotion284", "potion269", "potion279", "booster", "frozenCrystal", "frigidCrystal"].includes(key) ? "개" : "회";
  if (key === "dvaBomb" && n > 0 && n < .001) return "0.001회 미만";
  return fmt(n, key === "dvaBomb" ? 3 : 0) + unit;
}
// 항목마다 독립 반올림하면 합계가 어긋난다. 남은 0.01%p는 소수 잔여분이 큰 순서로 배분한다.
export function displayedGains(day) {
  const parts = positive(day.percentages).map(([key, n]) => {
    const hundredths = Math.floor(n * 100);
    return { key, hundredths, rest: n * 100 - hundredths };
  });
  const target = Number(day.percentGained.toFixed(2).replace(".", ""));
  const extra = target - sum(parts.map(p => p.hundredths));
  parts.sort((a, b) => b.rest - a.rest);
  return Object.fromEntries(parts.map((p, i) => [p.key, (p.hundredths + Number(i < extra)) / 100]));
}

export const listItems = obj => positive(obj).map(([key, n]) => names[key] + " " + quantity(key, n)).join(" · ");

export function unitValues(s, level = s.level) {
  const events = toEngine(s).events;
  const rates = eventBonuses(s.date, events);
  const levelExp = required(level);
  const huntBase = s.kills * MOB_BASE_EXP[level] * huntLevelFactor(0);
  const field = baseBonus(s) + (s.measured ? 0 : extraPct(s)) + rates.field;
  const sunday = isSunday(s.date) ? s.special.includes(s.date) ? s.specialPct : 50 : 0;
  const epic = epicReward(level, s.stage, rates.epic);
  const monster = s.monster || level;
  const amounts = {
    hunt: s.measured ? Math.round(levelExp * measuredRate(s) / 100) : Math.round(huntBase * (100 + field + rates.hunt) / 100),
    park: Math.round(monsterParkRawForLevel(level) * (100 + sunday + rates.park) / 100),
    extremePark: s.weeklyPct ? Math.round(levelExp * s.weeklyPct / 100) : extremeRaw(level, rates.park),
    grandis: s.dailyPct ? Math.round(levelExp * s.dailyPct / 100) : grandisRaw(level, rates.grandis),
    epicDungeon: epic.raw, desertSnow: desertSnowHourly(level),
    piggyBank: Math.abs(monster - level) > PIGGY_BANK.fieldRange ? 0 : piggyBankRaw(monster),
    dvaMech: dvaStageUnit(level) * (s.mechStages ? s.mechStages * DVA_UNITS_PER_STAGE : DVA_UNITS_PER_MECH),
    dvaBomb: dvaStageUnit(level) * DVA_UNITS_PER_STAGE * DVA_HUNT.bombStages,
    blueberry: blueberryRawForLevel(level), adv: level < 291 ? itemRaw("adv", level) : s.advRates[level] || null,
    sauna: itemRaw("sauna", level) / 2, saunaBought: itemRaw("sauna", level),
    potion269: itemRaw("potion269", level), potion279: itemRaw("potion279", level),
    hyperPotion284: required(284), booster: fieldRaw("booster", level, field),
    frozenCrystal: fieldRaw("frozenCrystal", level, field), frigidCrystal: fieldRaw("frigidCrystal", level, field),
    coupon3x: Math.round(huntBase * 2), coupon4x: Math.round(huntBase * 3),
  };
  return { amounts, rates, epic, levelExp, huntBase, field, sunday, monster };
}

export function calculate(s) {
  const input = toEngine(s);
  const plan = planExp(input);
  // 3/18 02시 전 사용분은 기존 기록에만 있다. 모든 화면 합계와 도달일은 3/17로 맞춘다.
  const days = plan.ledger.filter(d => d.date <= MISSION_END);
  const totals = {};
  for (const day of days) {
    for (const [k, amount] of positive(day.sources)) totals[k] = (totals[k] ?? 0) + amount;
  }
  return { s, input, plan, days, totals, units: unitValues(s) };
}

export function firstArrival({ s, days }, level) {
  if (s.level >= level) return { date: s.date, days: 0 };
  const i = days.findIndex(d => d.level >= level);
  return i < 0 ? { date: null, days: null } : { date: days[i].date, days: i + 1 };
}

// 지금 일과에서 몬파 판수만 바꾼 세 길
export function parkPaths(s) {
  return [["매일 2판", 2, 2, "#8a90a6"], ["월~토 2판 · 일 7판", 2, 7, "#e39a2d"], ["매일 7판", 7, 7, "#2f9d8d"]].map(([label, park, sunday, color]) => {
    const patch = keepParkPlan(s, { parkOn: true, park, sunday });
    const current = s.parkOn && s.park === park && s.sunday === sunday;
    const { target, seasonEnd, maplePoints, ledger } = tryPlan({ ...s, ...patch });
    return { label, color, patch, current, target, seasonEnd, cost: maplePoints.toTarget ?? maplePoints.total,
      days: ledger.filter(d => d.date <= MISSION_END) };
  });
}

// 남는 시간과 보상 순서 때문에 단조성을 전제하지 않고 30분 단위로 직접 확인한다.
export function minimumHunt(s) {
  if (s.level >= s.goal) return { hunt: 0, target: { date: s.date, days: 0 } };
  for (let hunt = 0; hunt <= 48 - 2 * s.snowHours; hunt++) {
    const { target } = tryPlan({ ...s, hunt });
    if (target.date) return { hunt, target };
  }
  return null;
}

export function suggestion({ s, plan }) {
  if (plan.target.days === 0) return null;
  const candidates = [];
  if (!s.daily) candidates.push([{ daily: true }, "그란디스 일퀘 추가"]);
  if (!s.epic) candidates.push([{ epic: true, stage: 0 }, "주 1회 무료 에픽 추가"]);
  if (!s.parkOn || s.park < 2) candidates.push([keepParkPlan(s, { parkOn: true, park: 2, sunday: 2 }), "무료 몬파 두 판"]);
  if (!s.attend && s.date <= "2027-02-17") candidates.push([{ attend: true }, "출석 보상 반영"]);
  if (!s.dva && s.hunt && s.date <= "2027-01-20") candidates.push([{ dva: true }, "D.Va 가동과 자폭"]);
  for (const hunt of [1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 36, 48]) {
    if (hunt > s.hunt && hunt <= s.hunt + 4 && hunt / 2 + s.snowHours <= 24) candidates.push([{ hunt }, "하루 사냥 " + minutes(hunt * 30)]);
  }
  let best;
  for (const [patch, label] of candidates) {
    const candidate = tryPlan({ ...s, ...patch });
    const { target, seasonEnd } = candidate;
    const row = { patch, label, target, seasonEnd, extra: cost(candidate) - cost(plan) };
    if (target.date && (!plan.target.date || target.date < plan.target.date)) return row;
    const end = best?.seasonEnd ?? plan.seasonEnd;
    if (!plan.target.date && (seasonEnd.level > end.level || (seasonEnd.level === end.level && seasonEnd.exp > end.exp))) {
      best = row;
    }
  }
  return best;
}

export function timingRows(input, key, thresholds) {
  return thresholds.map(level => {
    const { comparisons: [comparison] } = compareRewardTiming(input, { source: key, level });
    return { ...comparison, level };
  });
}

export function historySpeed(s) {
  const elapsed = dayNumber(s.date) - dayNumber(s.prevDate);
  if (elapsed <= 0) return { error: "시작일보다 이른 날을 골라 주세요." };
  const gauge = (lv, exp) => BigInt(required(lv)) * BigInt(expUnits(exp)) / 100000n;
  let earned = gauge(s.level, s.exp) - gauge(s.prevLevel, s.prevExp);
  let level = s.prevLevel;
  while (level < s.level) {
    earned += BigInt(required(level));
    level += s.burning && level < 284 ? 2 : 1;
  }
  if (level !== s.level || earned <= 0n) return { error: "버닝 지정과 이전 레벨, 경험치를 확인해 주세요." };
  const distance = planExp({
    current: { date: MISSION_END, time: "23:59", level: s.level, exp: s.exp, expUnit: "percent" },
    burning: s.burning, targetLevel: s.goal, pass: { enabled: false }, toggles: { hyperPotion: s.use.hyperPotion },
    routine: { daily: { grandis: false }, weekly: { epicDungeon: false } },
    events: { dvaHunt: false, snowRush: false, whiteArcus: false },
    hyperPotionClaimed: s.hyper === "auto" ? undefined : s.hyper === "received",
  }, { analysis: false }).shortfall.missingExp;
  const days = Number((BigInt(distance) * BigInt(elapsed) + earned - 1n) / earned);
  return { days, daily: Number(earned) / elapsed, date: days > dayNumber(MISSION_END) - dayNumber(s.date) + 1 ?
    null : addDays(s.date, Math.max(0, days - 1)) };
}

// 기존 숫자형 수정표도 후보 일과를 대입하기 전에 시작일 계획을 기록한다.
export function keepParkPlan(s, patch) {
  const row = s.dayEdits?.[s.date];
  if (typeof row?.park !== "number") return patch;
  const planned = s.donePark + (tryPlan({ ...s, dayEdits: {} }).ledger[0]?.quantities.park ?? 0);
  const park = { count: row.park, planned };
  return { ...patch, dayEdits: { ...s.dayEdits, [s.date]: { ...row, park } } };
}

// 무료 비교를 실제 적용할 때에도 해당 날짜의 무료분과 보유 티켓만 남긴다.
// 일과가 두 판이어도 사용자가 날짜별로 추가한 유료 판은 원래 설정에서 유지한다.
export function withoutPaidPark(s, patch, preserveTickets = false) {
  patch = keepParkPlan(s, patch);
  const tickets = preserveTickets && s.tickets > 0;
  if (!tickets && !Object.values(s.dayEdits ?? {}).some(row => editCount(row.park) > 0)) return patch;
  const dayEdits = { ...(patch.dayEdits ?? s.dayEdits) };
  let changed = false;
  const days = preserveTickets ? freeParkDays(toEngine(s)) : tryPlan({ ...s, ...patch }).ledger;
  for (const day of days) {
    const row = dayEdits[day.date];
    if (!day.park) continue;
    const count = day.park.free + day.park.tickets;
    // 평소 일과는 무료 두 판으로 낮추되, 이미 보유한 입장권을 쓰던 날은 보존한다.
    if (tickets && day.park.tickets && row?.park === undefined) {
      const daily = isSunday(day.date) ? patch.sunday : patch.park;
      const remaining = Math.max(0, daily - (day.date === s.date ? s.donePark : 0));
      if (count > remaining) {
        dayEdits[day.date] = { ...row, park: day.date === s.date ? { count, planned: s.donePark + count } : count };
        changed = true;
      }
      continue;
    }
    if (!row?.park || (preserveTickets ? editCount(row.park) <= count : !day.park.paid)) continue;
    // 무료 경로에서 취소한 판은 이미 돈 판이 아니다. 원래 완료한 수만 고정한다.
    const park = row.park.planned === undefined ? count :
      { count, planned: Math.max(0, row.park.planned - row.park.count) + count };
    dayEdits[day.date] = { ...row, park };
    changed = true;
  }
  return changed ? { ...patch, dayEdits } : patch;
}

export function routePatch(s, row) {
  if (row.freeOnly) return withoutPaidPark(s, {
    park: Math.min(2, s.park), sunday: Math.min(2, s.sunday), freeOnly: true, stage: 0, sauna: 0,
    adjustSauna: false, buyAttend: 0, buyPass: 0,
  }, true);
  return keepParkPlan(s, { park: row.parkRuns, sunday: row.sundayParkRuns, stage: row.epicStage,
    sauna: row.saunaHoursPerWeek, adjustSauna: row.saunaHoursThisWeek !== row.saunaHoursPerWeek, firstSauna: row.saunaHoursThisWeek });
}

// 첫날 남은 판수는 일과를 바꾸면 함께 달라진다. 실제 적용할 설정과 같은 값으로 비교한다.
export function routes(s, input) {
  const { rows } = compareMaplePointRoutes(input);
  const pinned = keepParkPlan(s, {});
  return rows.map(row => {
    const patch = { ...pinned, ...routePatch({ ...s, ...pinned }, row) };
    if (!row.freeOnly && !s.donePark) return { ...row, patch };
    const plan = tryPlan({ ...s, ...patch });
    return { ...row, patch, target: plan.target, seasonEnd: plan.seasonEnd,
      maplePoints: plan.maplePoints.toTarget, seasonCost: plan.maplePoints.total };
  });
}
