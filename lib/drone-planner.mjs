// 블루 아카이브 콜라보 Missile 드론 계산(순수 함수). 화면은 app/drone-panel.tsx.
// 260~299 필요 경험치는 exp-tables.ts 에 있어 makeDroneTables 로 받아 쓴다(테스트·화면이 같은 함수를 넘긴다).
import {
  DRONE_CHARGE_DATES,
  DRONE_EVENT_TOTAL,
  DRONE_LEVEL_MAX,
  DRONE_LEVEL_MIN,
  DRONE_LEVEL_RANGE,
  DRONE_MOB_BASE_EXP_200_259,
  DRONE_MULTIPLIER_BANDS,
  DRONE_REQUIRED_EXP_200_259,
  DRONE_TARGET_MAX,
  DRONE_WEEKLY_CHARGE,
} from "./drone-data.mjs";
import { DRONE_FIELD_REGIONS, recommendDroneField } from "./drone-fields.mjs";
import { nextDroneLevel } from "./drone-burning.mjs";
import { DRONE_ESTIMATED_MOB_LEVELS, DRONE_MOB_BASE_EXP_101_199, DRONE_REQUIRED_EXP_101_199 } from "./drone-under-200.mjs";
import { MOB_BASE_EXP } from "./personal-data.mjs";

export function makeDroneTables(requiredFrom260) {
  return Object.freeze({
    required: level => level < 200 ? DRONE_REQUIRED_EXP_101_199[level] || 0
      : level < 260 ? DRONE_REQUIRED_EXP_200_259[level] || 0 : Number(requiredFrom260(level) || 0),
    base: level => level < 200 ? DRONE_MOB_BASE_EXP_101_199[level] || 0
      : level < 260 ? DRONE_MOB_BASE_EXP_200_259[level] || 0 : MOB_BASE_EXP[level] || 0,
  });
}

const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
export const clampDroneLevel = value => Math.max(DRONE_LEVEL_MIN, Math.min(DRONE_LEVEL_MAX, Math.floor(finite(value, DRONE_LEVEL_MIN))));
export const clampDroneTarget = (value, level) => Math.max(level + 1, Math.min(DRONE_TARGET_MAX, Math.floor(finite(value, level + 1))));
// 게임 화면 경험치는 소수 셋째 자리까지라, 더 긴 입력은 넷째 자리부터 버린다(42.1699 → 42.169).
// 시작 표시와 엔진이 이 값 하나에서 같은 정수 경험치를 만든다.
// 글자로 받으면 숫자로 바꾸기 전에 글자에서 자른다: "42.16999999999999999" 를 숫자로 먼저 바꾸면 42.17 로 올라가 버린다(7회차).
// 숫자로 받으면 그 숫자의 가장 짧은 글자(String)에서 자른다(0.29 → "0.29", 이진 소수 찌꺼기가 끼지 않는다).
// 지수 표기("42.16999999999999999e0", 1e-7)도 글자에서 소수점을 옮긴 뒤 자른다(8회차). 음수·글자처럼 위 꼴이 아니면 0.
const DECIMAL_TEXT = /^\+?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;
// 지수의 크기만 보지 않고 자릿수로 소수점을 옮긴다(9회차: "0.000000000000000000001e21" = 1 이 상한으로 묶였다).
function truncateDecimalText(intDigits, fracDigits, exponentText) {
  const exponent = exponentText === undefined ? 0 : Number(exponentText);
  let digits = intDigits + fracDigits;
  let point = intDigits.length + exponent; // 소수점이 digits 안에서 놓일 자리(왼쪽에서 몇 번째 뒤)
  const leadingZeros = digits.length - digits.replace(/^0+/, "").length;
  digits = digits.slice(leadingZeros);
  point -= leadingZeros;
  if (digits === "") return 0;
  // 첫 숫자가 0 이 아니므로: point > 3 이면 1000 이상(상한으로 묶인다), point < -2 면 0.001 미만(셋째 자리에서 버리면 0).
  if (!(point <= 3)) return Infinity;
  if (!(point >= -2)) return 0;
  let padded = digits;
  if (point < 0) { padded = "0".repeat(-point) + padded; point = 0; }
  if (point > padded.length) padded += "0".repeat(point - padded.length);
  return Number(`${padded.slice(0, point) || "0"}.${padded.slice(point, point + 3)}`);
}
export const clampDronePercent = value => {
  const text = typeof value === "string" ? value.trim() : Number.isFinite(Number(value)) ? String(Number(value)) : "";
  const match = DECIMAL_TEXT.exec(text);
  let n;
  if (match && (match[1] || match[2])) {
    n = truncateDecimalText(match[1] || "", match[2] || "", match[3]);
  } else {
    const raw = Math.max(0, Math.min(99.999, finite(text === "" ? 0 : text, 0)));
    n = Math.floor(Number((raw * 1000).toPrecision(15))) / 1000;
  }
  return Math.max(0, Math.min(99.999, n));
};
// 마릿수는 정수 연산이 정확한 범위(2^53 - 1) 안으로 묶는다. 넘으면 인원 분배의 곱셈이 넘쳐 잔여가 -Infinity 가 됐다.
export const clampDroneCount = value => Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(finite(value, 0))));

// 사냥터 몬스터 레벨이 속한 배수 구간(lib/drone-data.mjs DRONE_MULTIPLIER_BANDS).
export const droneBandAt = mobLevel => {
  // 200 미만도 녹화 검산에 쓴 첫 배수와 같게 계산한다.
  const level = Math.max(200, clampDroneLevel(mobLevel));
  return DRONE_MULTIPLIER_BANDS.find(band => level >= band.from && level <= band.to) ?? DRONE_MULTIPLIER_BANDS[DRONE_MULTIPLIER_BANDS.length - 1];
};
export const defaultMultiplierAt = mobLevel => droneBandAt(mobLevel).multiplier;

// 배수 하나를 엔진이 받는 범위(1~1000)로 묶는다. 범위 밖이면 그 사냥터 레벨 구간의 기본값.
export const clampDroneMultiplier = (value, mobLevel = DRONE_LEVEL_MIN) => {
  const n = finite(value, Number.NaN);
  return n >= 1 ? Math.min(n, 1000) : defaultMultiplierAt(mobLevel);
};

// 배수 입력을 「사냥터 몬스터 레벨 → 배수」 함수로 바꾼다.
// - 없으면 구간별 기본값, 함수면 그 값을 범위로 묶어서, 숫자면 모든 레벨에 같은 값(테스트·비교용).
export function resolveMultiplierAt(multiplier) {
  if (multiplier === undefined || multiplier === null) return defaultMultiplierAt;
  if (typeof multiplier === "function") return mobLevel => clampDroneMultiplier(multiplier(mobLevel), mobLevel);
  return mobLevel => clampDroneMultiplier(multiplier, mobLevel);
}

// 사냥터 몬스터 레벨 칸. 비우면(null) 레벨마다 추천 사냥터(lib/drone-fields.mjs)로 옮긴다.
// 값이 있으면 드론이 나오는 레벨 범위(내 레벨 ~ 내 레벨 +20, 299 까지) 안으로 묶는다.
// 내 레벨보다 낮은 사냥터는 「레벨이 오르면 다시 내 레벨을 따라간다」 규칙에서 곧바로 내 레벨이 되므로 내 레벨로 묶는다.
export function clampDroneField(value, level) {
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const lv = clampDroneLevel(level);
  return Math.max(lv, Math.min(DRONE_LEVEL_MAX, lv + DRONE_LEVEL_RANGE, Math.floor(n)));
}
// 레벨이 오르는 동안의 사냥터: 칸 값으로 고정하되, 캐릭터 레벨이 그 값을 넘으면 캐릭터 레벨을 따라간다.
export const fieldMobLevel = (level, field) => field === null || field === undefined ? level : Math.min(DRONE_LEVEL_MAX, Math.max(level, field));

// 드론 1마리 경험치. 게임은 정수로 주므로 내림한다. 실측값에서 거꾸로 구한 배수가 소수 오차로 1 EXP 모자라지 않게 아주 작은 여유를 둔다.
// level 은 사냥터 몬스터 레벨이다. multiplier 는 숫자 또는 「사냥터 몬스터 레벨 → 배수」 함수.
export const droneExpAt = (mobLevel, multiplier, tables) => {
  const m = typeof multiplier === "function" ? multiplier(mobLevel) : multiplier;
  return Math.floor(m * tables.base(mobLevel) + 1e-6);
};

// 드론 1마리 경험치로 그 사냥터 몬스터 레벨의 배수를 거꾸로 구한다(테스트·비교용. 화면은 쓰지 않는다).
export function multiplierFromObserved(mobLevel, observedExp, tables) {
  const base = tables.base(clampDroneLevel(mobLevel));
  const exp = finite(observedExp, 0);
  return base > 0 && exp > 0 ? exp / base : null;
}

// 날짜(YYYY-MM-DD)까지 충전된 드론 수. 소급 규칙이라 이벤트를 늦게 시작해도 같은 날이면 같은 수다.
export const dronesChargedBy = date => DRONE_WEEKLY_CHARGE * DRONE_CHARGE_DATES.filter(day => day <= date).length;
export const remainingEventDrones = killed => Math.max(0, DRONE_EVENT_TOTAL - clampDroneCount(killed));

// 그 레벨에서 잡는 사냥터: 칸을 비웠으면 추천 사냥터(없으면 내 레벨), 넣었으면 그 값(캐릭터 레벨이 넘으면 내 레벨).
export function droneSpotAt(level, fixedField, fields = DRONE_FIELD_REGIONS) {
  if (fixedField !== null && fixedField !== undefined) {
    const mobLevel = fieldMobLevel(level, fixedField);
    return { mobLevel, label: null, force: null, ...(DRONE_ESTIMATED_MOB_LEVELS.includes(mobLevel) && { approximate: true }) };
  }
  const spot = recommendDroneField(level, fields);
  if (spot) {
    const { mobLevel, label, force = null, observedExp, approximate } = spot;
    return { mobLevel, label, force, ...(observedExp && { observedExp }), ...(approximate && { approximate }) };
  }
  return { mobLevel: level, label: null, force: null, ...(level < 200 && { approximate: true }) };
}

// 한 캐릭터가 드론을 잡아 레벨을 올린다. 사냥터는 기본으로 레벨이 오를 때마다 추천 사냥터로 옮기고, field 를 주면 그 몬스터 레벨로 고정한다
// (캐릭터 레벨이 넘으면 내 레벨). 다음 드론은 그 순간 사냥터 몬스터 레벨 기준이다. 넘친 경험치는 다음 레벨로 넘어간다. 300에서 멈춘다.
// fields 는 추천 사냥터 표(테스트에서 바꿔 넣는다).
/** @typedef {{
 * level: number | string,
 * percent?: number | string,
 * startRaw?: number,
 * drones?: number,
 * targetLevel?: number | string,
 * multiplier?: number | ((mobLevel: number) => number),
 * field?: number | string | null,
 * fields?: typeof DRONE_FIELD_REGIONS,
 * tables: { required: (level: number) => number, base: (level: number) => number },
 * burning?: string
 * }} DroneSimulationInput */
/** @param {DroneSimulationInput} input */
export function simulateDroneCharacter({ level, percent = 0, startRaw, drones = Infinity, targetLevel = DRONE_TARGET_MAX, multiplier, field, fields = DRONE_FIELD_REGIONS, tables, burning }) {
  const startLevel = clampDroneLevel(level);
  const startPercent = clampDronePercent(percent);
  const target = clampDroneTarget(targetLevel, startLevel);
  const multiplierAt = resolveMultiplierAt(multiplier);
  const fixedField = clampDroneField(field, startLevel);
  let budget = drones === Infinity ? Infinity : clampDroneCount(drones);
  let current = startLevel;
  // 시작 %를 경험치로: 게임 경험치는 정수이고 화면 %는 내림 표시라, 그 %가 보이는 가장 작은 정수 경험치(올림)로 둔다.
  // %는 소수 셋째 자리까지만 쓰고 정수 연산으로 올림해, 이후 경험치가 끝까지 정수로 유지된다(% 글자를 정확히 자르기 위함).
  const startRequired = Math.round(tables.required(startLevel));
  const startThousandths = Math.round(startPercent * 1000);
  // 날짜별 계산은 앞날의 남은 EXP를 표시용 %로 바꾸지 않고 이어받는다.
  const startExp = startRaw ?? (startRequired > 0 && startThousandths > 0 ? Number((BigInt(startRequired) * BigInt(startThousandths) + 99_999n) / 100_000n) : 0);
  let exp = startExp;
  let used = 0;
  const rows = [];
  while (current < target) {
    const required = tables.required(current);
    const { mobLevel, label: fieldLabel, force: fieldForce, observedExp, approximate } = droneSpotAt(current, fixedField, fields);
    const perDrone = (multiplier == null ? observedExp : undefined) ?? droneExpAt(mobLevel, multiplierAt, tables);
    const row = { level: current, mobLevel, fieldLabel, fieldForce, perDrone, ...(approximate && { approximate }) };
    if (!required || perDrone <= 0) break;
    const need = Math.max(0, Math.ceil((required - exp) / perDrone));
    if (need > budget) {
      exp += budget * perDrone;
      used += budget;
      rows.push({ ...row, drones: budget, full: false });
      budget = 0;
      break;
    }
    exp += need * perDrone - required;
    used += need;
    if (budget !== Infinity) budget -= need;
    rows.push({ ...row, drones: need, full: true });
    current = nextDroneLevel(current, burning);
  }
  const atCap = current >= DRONE_TARGET_MAX;
  // 남은 경험치는 늘 그 레벨 필요 경험치보다 작다(넘으면 위에서 레벨이 오른다). 입력용 99.999% 상한을 결과에 걸지 않는다.
  // 필요 경험치 표가 비어 있는 레벨에서 멈췄으면(정상 표에서는 없음) Infinity% 대신 0 을 낸다.
  const endRequired = tables.required(current);
  const endPercent = atCap || !endRequired ? 0 : exp / endRequired * 100;
  let cumulative = 0;
  return {
    startLevel,
    startPercent,
    // 시작 표시도 결과 표시와 같은 정수 경험치에서 자른다(lib/drone-view.mjs).
    startExp,
    startRequired,
    targetLevel: target,
    field: fixedField,
    level: current,
    percent: endPercent,
    // 화면이 % 글자를 정수로 정확히 자르도록 남은 경험치와 그 레벨 필요 경험치도 함께 준다(lib/drone-view.mjs).
    exp: atCap || !endRequired ? 0 : exp,
    required: atCap ? 0 : endRequired,
    used,
    left: budget === Infinity ? Infinity : budget,
    reachedTarget: current >= target,
    rows: rows.map(row => ({ ...row, cumulative: (cumulative += row.drones) })),
  };
}

// 목표에 닿지 못하면(표가 없는 레벨 등) Infinity 를 돌려준다.
export const dronesToTarget = args => {
  const result = simulateDroneCharacter({ ...args, drones: Infinity });
  return result.reachedTarget ? result.used : Infinity;
};

// 같은 출발점(레벨·%) 캐릭터 여러 명을 차례로 목표까지 올릴 때 몇 명이 닿고, 마지막 사람은 어디까지 가나.
export function charactersToTarget({ drones, ...input }) {
  const perCharacter = dronesToTarget(input);
  const total = clampDroneCount(drones);
  if (!Number.isFinite(perCharacter) || perCharacter <= 0) return { perCharacter, count: 0, leftover: total, last: null };
  const count = Math.floor(total / perCharacter);
  const leftover = Math.max(0, total - count * perCharacter);
  const last = leftover > 0 ? simulateDroneCharacter({ ...input, drones: leftover }) : null;
  return { perCharacter, count, leftover, last };
}

// 화면 한 장에 필요한 값을 한 번에 만든다.
// multiplier 를 비우면 구간별 기본값, field 를 비우면 레벨마다 추천 사냥터.
// 화면은 multiplier·fields 를 넘기지 않는다(구간별 기본값·기본 추천 표만). 숫자·함수 배수와 다른 추천 표는 테스트·비교용이다.
/** @param {{ level: number, percent: number | string, killed: number, dronesOverride?: number | null, targetLevel: number, multiplier?: number | ((mobLevel: number) => number), field?: number | null, fields?: any, tables: any, burning?: string }} input */
export function planDrones({ killed, dronesOverride, targetLevel, ...input }) {
  const drones = dronesOverride === null || dronesOverride === undefined || dronesOverride === "" ? remainingEventDrones(killed) : clampDroneCount(dronesOverride);
  const all = simulateDroneCharacter({ ...input, drones });
  const toTarget = simulateDroneCharacter({ ...input, targetLevel, drones: Infinity });
  const characters = charactersToTarget({ ...input, drones, targetLevel });
  return { drones, field: all.field, all, toTarget, characters };
}
