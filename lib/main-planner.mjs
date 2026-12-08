// 본섭 퍼스널 버닝 + 모멘텀 PLUS 시점 계산 엔진. 순수 함수만 둔다.
// 경험치 표는 ctx 로 받는다. 이 파일은 화면과 데이터 표를 모른다.
//
// 근거 정리 (일정·제도는 2026-10-22 본섭 공지 대조, 경험치 수치는 아래 개별 근거)
// - 일정·제도: 공식 update-813 (9/24 08:55 수정본), update-815 (10/22 1.2.420)
// - 성장 미션 단계 크기와 보상 비율: 본섭 287레벨·20.162% 사례(9/17 지정)와 9/11 테섭 표본 10개를 경험치 표로 환산한 분석
// - 플레임·교환권: 공식 교환 비율, 게시자 로그와 표 (본섭 실측 아님)
// 값이 불확실한 곳은 입력으로 받아 보정하게 했고, 기본값은 모두 입력으로 덮을 수 있다.

import { BOSS_CUT_ORDER, bossCutCandidates, BOSS_COMMUNITY_PRESETS, BOSS_EXP_UNIT, DEFAULT_BOSS_IDS, MOB_BASE_EXP, PERSONAL_BOSS_TABLE, PERSONAL_COUPON_MULTIPLE, PERSONAL_FLAME_MULTIPLE, WEEKLY_BOSS_LIMIT } from "./personal-data.mjs";
import { MARKET_DEFAULTS, normalizeMarket } from "./market.mjs";
import { normalizeEfficiencyDoping } from "./exp-doping.mjs";

export const MAIN_SCHEDULE = Object.freeze({
  personalStart: "2026-09-17",
  bossStart: "2026-09-24",
  plusStart: "2026-09-17",
  // PLUS 보상은 10/21 23:59 수령, 10/22 02:00 사용 마감이다. 일 단위 모형이라 계산에 포함하는 마지막 날을 10/21로 둔다(다음 날 00:00~02:00은 뺀다).
  plusLastUseDay: "2026-10-21",
  // 프로텍트 아르고 출석 보상은 모두 11/19 02:00까지 사용 가능(공식 813, 출석 이벤트 유의사항).
  attendanceLastUseDay: "2026-11-18",
  // 공식 150276: 10/8 18:12 지급 시작, 수령 10/21 23:59, 사용 10/22 02:00.
  // https://maplestory.nexon.com/News/Notice/Notice/150276
  compensationStart: "2026-10-08",
  compensationLastUseDay: "2026-10-21",
  // 퍼스널 단계·코인샵은 11/18 23:59 종료, 보상 사용은 11/19 02:00까지다. 계산에 포함하는 마지막 날을 11/18로 둔다.
  personalEnd: "2026-11-18",
  expansionStart: "2026-10-22",
  plusOctoberStart: "2026-10-22",
  plusOctoberLastUseDay: "2026-11-18",
  // 아르고호의 가호 효과는 11/25 23:59까지 유지된다(공식 813).
  argoEnd: "2026-11-25",
});

export const FLAME_WEEKLY_ADD = 24_000;
export const FLAME_STOCK_CAP = 36_000;
export const FLAME_POINTS_PER_KILL = 3;
export const COUPON_POINTS = 100;
export const MISSION_STEPS = 45;
export const COIN_MISSION_STEPS = 30;
export const missionCoinsForStep = index => index <= COIN_MISSION_STEPS ? COINS_PER_STEP : 0;
export const COINS_PER_STEP = 1_000;
export const missionCoinsThroughDay = (steps, date) => steps.reduce((sum, step) => sum + (step.date <= date ? missionCoinsForStep(step.index) : 0), 0);
export const LEVEL_CAP = 300;

const TRILLION = 1e12;

// 퍼스널 EXP 교환권 1장 = 캐릭터 레벨의 몬스터 기본 경험치 × 480. 하루1소재 교환권 표와 레벨 260~299 전부 일치한다.
export const mobBaseExp = level => MOB_BASE_EXP[Math.max(260, Math.min(299, Math.floor(level)))];
export const couponRawForLevel = level => PERSONAL_COUPON_MULTIPLE * mobBaseExp(level);

// 성장 미션 보상 기본량. 실제 지급량은 목표 위치에서 몬스터 수를 레벨 경계 너머까지 센다(아래 stepRewardRawForTarget).
// 본섭 286·287·288·289레벨 화면의 보상(2,066,779,207,004 / 2,093,653,887,402 / 2,120,693,506,122 / 2,144,810,694,332)을
// 몬스터 기본 경험치로 나누면 네 값이 모두 502,828.79~502,828.80으로 같다. 커뮤니티의 296레벨 계산(보상 0.300%)도 같은 배수다.
export const STEP_REWARD_MOB_MULTIPLE = 502_828.8;
export const stepRewardRawForLevel = (level, index = 1) => (index > 30 ? 100_569.6 : STEP_REWARD_MOB_MULTIPLE) * mobBaseExp(level);

// 한 레벨 안에서 단계 간격(경험치)은 일정하다. 간격도 몬스터 기본 경험치의 배수로 본다.
// 286~289는 본섭 화면 실측(간격 %가 두 캐릭터에서 같음). 그 밖은 표본에서 구한 구간별 배수다:
//  - 285: 9/11 표본 285·71.5% → 288·65.61%
//  - 280~283: 2026-10-23 본섭 P·Q 연속 목표. 284는 본섭 표본이 없어 기존 값을 유지한다.
//  - 290~294: 9/11 표본 3개(290·6.3%, 291·0%, 293·8.4% 시작)에서 구한 배수 3,063,939~3,072,090의 평균
//  - 295~: 커뮤니티 296레벨 계산의 간격 1.861%에서 구한 배수. 294·0% → 295·4.01% 표본과는 0.13%p 차이
const STEP_MEASURED = Object.freeze({
  286: 11.3940 * TRILLION,
  287: 11.5349 * TRILLION,
  288: 11.6764 * TRILLION,
  289: 11.8027 * TRILLION,
});
const STEP_MOB_MULTIPLE = Object.freeze({ below285: 2_730_206, at285: 2_779_473, from290: 3_068_366, from295: 3_119_741 });

// 290~294는 레벨마다 배수가 조금씩 다르다(레벨이 오를수록 약 2,950씩 줄어든다). 본섭 단계표에서 역산한 값:
// 290 = 288레벨 지정 사례의 연속 목표, 291 = 연속 목표, 292 = 22개 목표 평균(4.226714%p), 293 = 8개 목표 평균(3.886571%p).
// 294는 표본이 없어 같은 기울기로 이어 붙인 추정값이다. 이전에는 다섯 레벨에 평균 3,068,366 하나를 썼고 293레벨 30단계 목표가 0.08%p 높게 나왔다.
// 2026-10-10 본섭 미션 화면 두 장으로 294·295를 확정했다.
// (1) 293·27.162% 지정: 1~8단계 31.049 … 58.255%(간격 3.886571%p, 293 배수 그대로), 30단계 294·40.182% → 294 간격 3.568824%p.
// (2) 지정 확인 창: 14~16단계 295·78.297 / 80.322 / 82.347% → 295 간격 2.025%p.
// 이 두 값으로 테섭 제보(294·0% 지정 → 30단계 295·4.01%)도 4.009%로 재현된다(이전 3.9998%).
const STEP_MOB_MULTIPLE_290S = Object.freeze({ 290: 3_072_742, 291: 3_069_898, 292: 3_066_893, 293: 3_063_910, 294: 3_061_178, 295: 3_123_334, 296: 3_120_168, 297: 3_114_999, 298: 3_110_978, 299: 3_107_000 });
// 296~298도 본섭 화면에서 역산했다. 필요 경험치는 exp-tables.ts의 정수 표를 사용한다.
// 297·36.143% 지정: 1단계 37.852%, 24~30단계 77.179 … 87.438% → 간격 1.709862%p. 다른 297레벨 캐릭터: 11~17단계 70.476 … 80.735%, 30단계 298·2.719% → 298 간격 1.568947%p.
// 296은 295레벨 지정 화면의 30단계 296·9.833%에서 역산. 299는 화면이 없어 같은 흐름으로 이어 붙였다.

// docs/research/claude-followup-280-magnifiers-2026-10-23/REPORT.md 2-1~2-3.
// 281~283은 독립 두 캐릭터 구간의 교집합 중앙값. 280은 경계 역산과 테섭 첫 목표의 교차 근거.
const STEP_MOB_MULTIPLE_280S = Object.freeze({280:2_747_299,281:2_745_798,282:2_744_431,283:2_742_883});

// 목표부터 N마리분을 센다. 레벨업에 쓴 마릿수를 빼고 다음 레벨 몬스터 기본 EXP로 남은 수를 계산한다.
// 본섭 P7·P8·P11 정수 보상과 294·99.991%의 추가 단계 보상: 위 보고서 2-6.
export function stepRewardRawForTarget(level, exp, ctx, index = 1) {
  let current = Math.floor(level);
  let xp = current < ctx.levelCap ? ctx.reqRaw(current) * exp / 100 : 0;
  let units = index > 30 ? 100_569.6 : STEP_REWARD_MOB_MULTIPLE;
  let total = 0;
  while (units > 0 && current < ctx.levelCap) {
    const unit = mobBaseExp(current);
    const remaining = Math.max(0, ctx.reqRaw(current) - xp);
    const needed = remaining / unit;
    if (units <= needed) { total += units * unit; break; }
    total += remaining;
    units -= needed;
    current += 1;
    xp = 0;
  }
  return total;
}

export function stepRawForLevel(level) {
  const l = Math.floor(level);
  if (STEP_MOB_MULTIPLE_280S[l]) return STEP_MOB_MULTIPLE_280S[l] * mobBaseExp(l);
  if (STEP_MEASURED[l]) return STEP_MEASURED[l];
  if (STEP_MOB_MULTIPLE_290S[l]) return STEP_MOB_MULTIPLE_290S[l] * mobBaseExp(l);
  const multiple = l >= 295 ? STEP_MOB_MULTIPLE.from295 : l >= 290 ? STEP_MOB_MULTIPLE.from290 : l === 285 ? STEP_MOB_MULTIPLE.at285 : STEP_MOB_MULTIPLE.below285;
  return multiple * mobBaseExp(l);
}


// 퍼스널 플레임 1마리 경험치 = 사냥터 몬스터의 기본 경험치 × 72. 캐릭터 레벨이 아니라 몬스터 레벨 기준이다(공식 9/24 수정).
// 본섭 9/23 로그 3건(273·275·276레벨 몬스터 183,322,728 / 209,017,728 / 211,652,352)과 정확히 일치한다.
export const flameModelRaw = fieldLevel => PERSONAL_FLAME_MULTIPLE * mobBaseExp(fieldLevel);

// 지금 레벨에서 갈 수 있는 지역의 가장 높은 몬스터 레벨. 지역은 5레벨 단위(…, 285~289 카르시온, 290~294 탈라하트, 295~299 기어드락).
export const recommendedFieldLevel = level => Math.min(299, Math.floor(Math.max(260, level) / 5) * 5 + 4);
// 입력에 따른 사냥터 몬스터 레벨. fieldLevel > 0 이면 고정, fieldKey "same" 이면 내 레벨, 그 밖에는 추천 레벨.
export const huntFieldLevelFor = (flame, level) => (flame.fieldLevel > 0 ? flame.fieldLevel : flame.fieldKey === "same" ? Math.min(299, level) : recommendedFieldLevel(level));
export const ordinaryFieldLevelFor = (routine, flame, level) => (routine.huntFieldKey === "direct" ? routine.huntFieldLevel : routine.huntFieldKey === "same" ? Math.min(299, level) : huntFieldLevelFor(flame, level));

// 공식 813 출석 40일 전체 보상. 이미 쓴 수량이나 다른 캐릭터에 줄 수량은 사용자가 빼서 입력한다.
export const ATTENDANCE_REWARDS = Object.freeze({ potion269: 1, potion279: 1, adv: 6_000, booster: 40, sauna: 4 });

// 퍼스널 보스 미션: 한 번 처치 경험치 = 표 값 × 10,000 ÷ 파티원 수. 레벨과 무관한 고정값이다(하루1소재).
const BOSS_BY_ID = new Map(PERSONAL_BOSS_TABLE.map(entry => [entry.id, entry]));
export const bossEntry = id => BOSS_BY_ID.get(id) || null;
export const bossRaw = (id, party = 1) => {
  const entry = BOSS_BY_ID.get(id);
  if (!entry) return 0;
  const members = Math.max(1, Math.min(entry.maxParty, Math.floor(Number(party) || 1)));
  return Math.floor(BOSS_EXP_UNIT * entry.unitExp / members);
};
export const bossLabel = id => { const entry = BOSS_BY_ID.get(id); return entry ? `${entry.boss} ${entry.difficulty}` : String(id); };

/** 선택한 보스까지의 환산 공통 목록 범위에서 보스마다 한 난이도, 실제 파티 경험치가 큰 12개를 고른다. */
export function bossPreset({ cutoffId, partyMode = "solo", limit = WEEKLY_BOSS_LIMIT }) {
  const count = Number(limit);
  const cap = Number.isFinite(count) ? Math.max(0, Math.min(WEEKLY_BOSS_LIMIT, Math.floor(count))) : 0;
  return bossCutCandidates(cutoffId)
    .map(entry => ({ id: entry.id, party: partyMode === "max" ? entry.maxParty : 1, doneThisWeek: false }))
    .sort((a, b) => bossRaw(b.id, b.party) - bossRaw(a.id, a.party))
    .slice(0, cap);
}
/** 버튼은 선택 범위의 전체 후보에서 받는 경험치가 큰 12개를 고른다. */
export function bossCommunityPreset(presetId, partyMode = "solo") {
  const preset = BOSS_COMMUNITY_PRESETS.find(item => item.id === presetId);
  if (!preset) return [];
  if (preset.cutoffId) return bossPreset({ cutoffId: preset.cutoffId, partyMode });
  return preset.ids.map(id => ({ id, party: partyMode === "max" ? BOSS_BY_ID.get(id).maxParty : 1, doneThisWeek: false }));
}
// 주간 처치는 보스마다 한 번이다. 같은 보스의 난이도를 바꿔도 이번 주 처치 여부를 이어 받는다.
export function replaceBossSelection(previous, next) {
  const done = new Set((Array.isArray(previous) ? previous : []).filter(boss => boss?.doneThisWeek && bossEntry(boss.id)).map(boss => bossEntry(boss.id).boss));
  return next.map(boss => ({ ...boss, doneThisWeek: Boolean(boss.doneThisWeek) || done.has(bossEntry(boss.id)?.boss) }));
}
// 저장된 선택의 가장 높은 난이도가 실제 '여기까지' 목록과 같을 때만 기준을 복구한다. 직접 고른 일부 목록은 그대로 둔다.
export function bossCutoffFor(bosses) {
  if (!Array.isArray(bosses) || !bosses.length) return "";
  const ids = new Set(bosses.map(boss => boss?.id));
  const cutoffId = [...BOSS_CUT_ORDER].reverse().find(id => ids.has(id));
  if (!cutoffId) return "";
  return ["solo", "max"].some(mode => { const selected = bossPreset({ cutoffId, partyMode: mode }); return selected.length === ids.size && selected.every(boss => ids.has(boss.id)); }) ? cutoffId : "";
}
export const bossListWeeklyRaw = bosses => bosses.reduce((sum, boss) => sum + bossRaw(boss.id, boss.party), 0);

// 날짜는 KST 달력 날짜 문자열("YYYY-MM-DD")로만 다룬다.
const DAY_MS = 86_400_000;
export const parseDay = key => Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
export const dayKey = ms => new Date(ms).toISOString().slice(0, 10);
export const addDay = (key, n) => dayKey(parseDay(key) + n * DAY_MS);
export const diffDays = (a, b) => Math.round((parseDay(a) - parseDay(b)) / DAY_MS);
export const weekday = key => new Date(parseDay(key)).getUTCDay();
// 이벤트 주차. 9/17(목)부터 목요일마다 새 주차가 시작되고 11/18(수)까지 9주다.
export const EVENT_WEEKS = 9;
export function eventWeek(date) {
  const elapsed = diffDays(date, MAIN_SCHEDULE.personalStart);
  const daysLeft = diffDays(MAIN_SCHEDULE.personalEnd, date);
  if (elapsed < 0 || daysLeft < 0) return { week: 0, total: EVENT_WEEKS, daysLeft: Math.max(0, daysLeft), refillsLeft: 0 };
  const week = Math.floor(elapsed / 7) + 1;
  return { week, total: EVENT_WEEKS, daysLeft, refillsLeft: EVENT_WEEKS - week };
}

// 에픽 던전 EXP 보너스 1단계(기본 보상 + 400% 추가, 주 1회)의 던전 이름과 메이플포인트 가격(하루1소재 에픽던전 표).
export const epicBonusStage1Info = level => (level >= 290 ? { name: "아우룸 레기스", maplePoint: 15_000 } : { name: "악몽선경", maplePoint: 12_500 });

export const weeklyExtremeRawWithBonus = (ctx, level, epicMult, monsterParkBonusPct) =>
  ctx.weeklyRaw({ level, epicMult }).extreme * (1 + monsterParkBonusPct / 100);
export const weeklyEpicRawWithBonus = (ctx, level, epicMult, epicBonusPct) =>
  ctx.weeklyRaw({ level, epicMult }).epic + ctx.weeklyRaw({ level, epicMult: 1 }).epic * epicBonusPct / 100;
export const dailyQuestRawWithBonus = (baseRaw, bonusPct) => baseRaw * (1 + bonusPct / 100);

export const isValidDay = key => typeof key === "string" && /^\d{4}-\d{2}-\d{2}$/.test(key) && Number.isFinite(parseDay(key)) && dayKey(parseDay(key)) === key;

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(value) ? value : lo));
// 화면은 숫자 문자열을 넘길 수 있다. 숫자와 숫자 문자열만 받고 나머지는 기본값으로 돌린다.
const toNumber = (value, fallback) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string" && value.trim() !== "") { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : fallback; }
  return fallback;
};
const num = (value, fallback, lo, hi) => Math.max(lo, Math.min(hi, toNumber(value, fallback)));
const whole = (value, fallback, lo, hi) => Math.floor(num(value, fallback, lo, hi));
const flag = (value, fallback) => (typeof value === "boolean" ? value : value == null ? fallback : Boolean(value));

// ── 성장 미션 단계표 ──────────────────────────────────────────────

// 한 칸(단계 1개)만큼 위치를 올린다. 레벨마다 한 칸의 크기가 달라서 "칸 단위"로 환산해 가며 넘는다.
function advanceOneStep(position, stepRaw, ctx) {
  let { level, xp } = position;
  let need = 1;
  let guard = 0;
  while (need > 1e-12 && level < ctx.levelCap && guard < 64) {
    guard += 1;
    const size = stepRaw(level);
    const available = (ctx.reqRaw(level) - xp) / size;
    if (need <= available) {
      xp += need * size;
      need = 0;
      // 목표가 정확히 100%에 닿아도 다음 레벨로 넘긴다(299·100%는 300 도달).
      if (xp >= ctx.reqRaw(level)) { level += 1; xp = 0; }
    } else { need -= available; level += 1; xp = 0; }
  }
  return { level, xp, capped: level >= ctx.levelCap };
}

const coordinate = (level, xp, ctx) => (level >= ctx.levelCap ? level : level + xp / ctx.reqRaw(level));

// 사용자가 옮긴 연속 목표 사이의 실제 경험치. 레벨 경계를 넘으면 각 레벨의 남은 경험치를 합친다.
function targetDistanceRaw(first, second, ctx) {
  if (second.level < first.level) return -1;
  let raw = 0;
  for (let level = first.level; level <= second.level; level += 1) {
    const from = level === first.level ? first.exp : 0;
    const to = level === second.level ? second.exp : 100;
    raw += ctx.reqRaw(level) * (to - from) / 100;
  }
  return raw;
}

function advanceTargetRaw(position, initialRaw, ctx) {
  let { level, xp } = position;
  let raw = initialRaw;
  while (level < ctx.levelCap && raw > 0) {
    const remaining = ctx.reqRaw(level) - xp;
    if (raw < remaining) { xp += raw; raw = 0; }
    else { raw -= remaining; level += 1; xp = 0; }
  }
  return { level, xp, capped: level >= ctx.levelCap };
}

/**
 * 45단계 목표표를 만든다.
 * mode "screen": 미션 화면의 "다음 단계 목표"에서 시작해 이후 단계를 레벨별 단계 간격으로 잇는다. 본섭 두 캐릭터(286·287레벨 지정)의 30단계 목표를 0.01%p 안쪽으로 재현한다.
 * mode "model": 지정 당시 레벨·경험치에서 레벨별 간격으로 만든다. 280~283은 본섭 P·Q 화면, 284·285는 기존 표본 값을 유지한다.
 * 보상은 목표 위치부터 몬스터 502,828.8마리(31단계부터 100,569.6마리)를 레벨 경계 너머까지 센 값이다. 입력한 보상 %가 이 값과 2% 넘게 다르면 입력값 쪽으로 이후 보상을 맞추고 알린다.
 * 반환 steps[i]: { index(1~45), level, exp(%), coordinate, rewardRaw, done }
 */
export function buildMissionTable(mission, ctx) {
  const stepsDone = whole(mission.stepsDone, 0, 0, MISSION_STEPS);
  const steps = [];
  const warnings = [];
  const markDone = () => { for (let i = 0; i < Math.min(stepsDone, steps.length); i += 1) steps[i].done = true; };
  let scale = 1;
  const rawStep = stepRawForLevel;
  // 공식 813: 300을 넘는 목표는 300 도달로 보정하고 경험치 없이 코인만 지급한다.
  // https://maplestory.nexon.com/News/Update/813 (퍼스널 성장 미션)
  const appendCapped = first => {
    for (let index = first; index <= MISSION_STEPS; index += 1) {
      steps.push({ index, level: ctx.levelCap, exp: 0, coordinate: ctx.levelCap, rewardRaw: 0, done: false });
    }
  };

  if (mission.mode === "screen") {
    if (stepsDone >= MISSION_STEPS) return { steps: [], scale, warnings, stepsDone };
    const targetLevel = whole(mission.nextTarget?.level, 288, 280, ctx.levelCap === 300 ? 300 : ctx.levelCap - 1);
    const targetPct = targetLevel >= ctx.levelCap ? 0 : num(mission.nextTarget?.exp, 0, 0, 99.999);
    const fromLast30 = stepsDone === 30 && mission.targetKind === "last30";
    const rewardPct = fromLast30 ? 0 : num(mission.nextRewardPct, 0, 0, 100);
    let intervalRaw = 0;
    if (!fromLast30 && mission.intervalEnabled && mission.secondTarget && stepsDone < MISSION_STEPS - 1) {
      const secondLevel = whole(mission.secondTarget.level, targetLevel, 280, ctx.levelCap === 300 ? 300 : ctx.levelCap - 1);
      const second = { level: secondLevel, exp: secondLevel >= ctx.levelCap ? 0 : num(mission.secondTarget.exp, 0, 0, 99.999) };
      intervalRaw = targetDistanceRaw({ level: targetLevel, exp: targetPct }, second, ctx);
      if (!(intervalRaw > 0)) { intervalRaw = 0; warnings.push("그다음 목표는 다음 목표보다 뒤여야 합니다. 두 목표의 레벨과 경험치 %를 다시 넣어 주세요."); }
    }
    const firstReward = ctx.reqRaw(targetLevel) * rewardPct / 100;
    const targetReward = stepRewardRawForTarget(targetLevel, targetPct, ctx, stepsDone + 1);
    const ratio = firstReward / targetReward;
    // 30단계 완료 저장값에는 이전 목표와 5배 보상이 남아 있다. 임의로 목표를 잇지 않고 새 화면 입력을 받는다.
    if (!fromLast30 && stepsDone >= 30 && targetLevel < ctx.levelCap && (!(firstReward > 0) || Math.abs(ratio - 1) > 0.02)) {
      warnings.push(`${stepsDone + 1}단계의 다음 목표 레벨·경험치와 보상 %를 게임 화면에서 다시 넣어 주세요.`);
      return { steps: [], scale: 1, warnings, stepsDone, requiresTargetInput: true };
    }
    if (firstReward > 0) {
      // 1~30단계는 기존 입력을 보존한다. 31~45단계는 표의 고정 보상을 쓴다.
      if (Math.abs(ratio - 1) > 0.02) { scale = ratio; warnings.push(`입력한 단계 보상이 표(${(targetReward / ctx.reqRaw(targetLevel) * 100).toFixed(3)}%)와 달라 이후 단계 보상을 입력값 비율로 맞췄습니다. 목표 위치는 표의 간격을 그대로 씁니다.`); }
    }
    let position = { level: targetLevel, xp: ctx.reqRaw(targetLevel) * targetPct / 100 };
    if (fromLast30) position = advanceOneStep(position, rawStep, ctx);
    for (let index = stepsDone + 1; index <= MISSION_STEPS; index += 1) {
      if (index > stepsDone + 1) position = intervalRaw > 0 ? advanceTargetRaw(position, intervalRaw, ctx) : advanceOneStep(position, rawStep, ctx);
      if (position.capped || position.level >= ctx.levelCap) {
        if (ctx.levelCap === 300) appendCapped(index);
        else warnings.push(`${index}단계부터 목표가 ${ctx.levelCap}레벨을 넘어 계산하지 않습니다.`);
        break;
      }
      steps.push({
        index, level: position.level, exp: position.xp / ctx.reqRaw(position.level) * 100,
        coordinate: coordinate(position.level, position.xp, ctx),
        rewardRaw: (index <= 30 && index === stepsDone + 1 && firstReward > 0) ? firstReward : stepRewardRawForTarget(position.level, position.xp / ctx.reqRaw(position.level) * 100, ctx, index) * (index > 30 ? 1 : scale),
        done: false,
      });
    }
    return { steps, scale, warnings, stepsDone, intervalRaw };
  }

  const designLevel = whole(mission.designLevel, 287, 280, ctx.levelCap - 1);
  const designExp = num(mission.designExp, 0, 0, 99.999);
  if (designLevel < 285) warnings.push("285 미만은 단계 간격을 표본 1개로만 맞췄습니다. 미션 화면의 값을 입력하는 편이 정확합니다.");
  let position = { level: designLevel, xp: ctx.reqRaw(designLevel) * designExp / 100 };
  for (let index = 1; index <= MISSION_STEPS; index += 1) {
    position = advanceOneStep(position, rawStep, ctx);
    if (position.capped) {
      if (ctx.levelCap === 300) appendCapped(index);
      else warnings.push(`${index}단계부터 목표가 ${ctx.levelCap}레벨을 넘어 계산하지 않습니다.`);
      break;
    }
    steps.push({
      index, level: position.level, exp: position.xp / ctx.reqRaw(position.level) * 100,
      coordinate: coordinate(position.level, position.xp, ctx),
      rewardRaw: stepRewardRawForTarget(position.level, position.xp / ctx.reqRaw(position.level) * 100, ctx, index),
      done: false,
    });
  }
  markDone();
  return { steps, scale, warnings, stepsDone };
}

// ── PLUS ────────────────────────────────────────────────────────

const PLUS_WEEKLY_POINTS = 2_500;
const PLUS_POINTS_PER_LEVEL = 750;
const PLUS_MAX_LEVEL = 10;
export const plusUnlockedLevel = weeksElapsed => (weeksElapsed < 0 ? 0
  : Math.min(PLUS_MAX_LEVEL, Math.floor(PLUS_WEEKLY_POINTS * (weeksElapsed + 1) / PLUS_POINTS_PER_LEVEL)));

// 기본 입력만 기존 최대 진행도를 유지한다. 실제 지급 일정은 현재 레벨·남은 포인트·앞으로 획득할 포인트로 만든다.
export function defaultPlusProgress(start) {
  const weeks = isValidDay(start) ? Math.floor(diffDays(start, MAIN_SCHEDULE.plusStart) / 7) : -1;
  const points = Math.max(0, Math.min(PLUS_MAX_LEVEL * PLUS_POINTS_PER_LEVEL, (weeks + 1) * PLUS_WEEKLY_POINTS));
  return { currentLevel: Math.floor(points / PLUS_POINTS_PER_LEVEL), levelPoints: points % PLUS_POINTS_PER_LEVEL };
}

// 목요일마다 입력한 주간 계획만큼 받는다. 시작 주의 추가분은 별도로 입력받아 그 주 수요일에 지급한다.
// 공식 813: 레벨당 750p, 주간 최대 2,500p, 목요일 초기화, 10/21 수령 마감.
export function plusLevelSchedule(plus, start, period = MAIN_SCHEDULE) {
  if (!plus.enabled || diffDays(start, period.plusLastUseDay) > 0) return [];
  const currentLevel = whole(plus.currentLevel, 0, 0, PLUS_MAX_LEVEL);
  let points = Math.min(PLUS_MAX_LEVEL * PLUS_POINTS_PER_LEVEL, currentLevel * PLUS_POINTS_PER_LEVEL + whole(plus.levelPoints, 0, 0, PLUS_POINTS_PER_LEVEL - 1));
  const weekly = whole(plus.weeklyPoints, PLUS_WEEKLY_POINTS, 0, PLUS_WEEKLY_POINTS);
  const remaining = whole(plus.thisWeekRemaining, 0, 0, PLUS_WEEKLY_POINTS);
  const rows = [];
  const record = date => {
    const row = { date, level: Math.floor(points / PLUS_POINTS_PER_LEVEL), levelPoints: points % PLUS_POINTS_PER_LEVEL };
    if (rows.at(-1)?.date === date) rows[rows.length - 1] = row;
    else if (!rows.length || row.level !== rows.at(-1).level || row.levelPoints !== rows.at(-1).levelPoints) rows.push(row);
  };
  if (diffDays(start, period.plusStart) >= 0) record(start);
  let firstWeek = true;
  for (let date = start; diffDays(date, period.plusLastUseDay) <= 0; date = addDay(date, 1)) {
    if (diffDays(date, period.plusStart) < 0) continue;
    if (date !== start && weekday(date) === 4) {
      firstWeek = false;
      points = Math.min(PLUS_MAX_LEVEL * PLUS_POINTS_PER_LEVEL, points + weekly);
      record(date);
    }
    if (firstWeek && weekday(date) === 3) {
      points = Math.min(PLUS_MAX_LEVEL * PLUS_POINTS_PER_LEVEL, points + remaining);
      record(date);
    }
  }
  return rows;
}

// ── 입력 정리 ───────────────────────────────────────────────────

// 옛 단일 수령 레벨은 보유 등급 이하의 보상에 적용한다. 새 입력은 각 줄의 수령 레벨을 따로 보존한다.
export function plusClaimedLevels(plus) {
  return Object.fromEntries(PLUS_TIERS.map((tier, index) => [tier,
    plus.claimedLevels?.[tier] ?? (index <= PLUS_TIERS.indexOf(plus.tier) ? plus.claimedLevel : 0)]));
}

// 본섭 공지 815: 9월 프리미엄만 구매한 경우 10월에는 프라임 줄만 추가 구매한다.
export function octoberPlusTierOptions(september) {
  if (!september.enabled || september.tier === "free") return ["free", "premium", "prime"];
  return september.tier === "premium" ? ["free", "prime"] : ["free"];
}

export function octoberPlusRewardLines(september, selectedTier) {
  const tier = octoberPlusTierOptions(september).includes(selectedTier) ? selectedTier : "free";
  return PLUS_TIERS.filter(line => line === "free" ||
    (line === "premium" && tier !== "free" && (!september.enabled || september.tier === "free")) ||
    (line === "prime" && tier === "prime"));
}

// 옛 하루 사용 횟수는 무료1개와 나머지 구매분으로 나눈다. 새 입력이 있으면 우선한다.
export function detectiveInput(magnifiers = {}, defaults = { detectiveFree: false, detectiveBoughtPerDay: 0 }) {
  const legacy = magnifiers.detectivePerDay != null;
  const old = whole(magnifiers.detectivePerDay, 0, 0, 3);
  return { detectiveFree: flag(magnifiers.detectiveFree, legacy ? old > 0 : defaults.detectiveFree),
    detectiveBoughtPerDay: whole(magnifiers.detectiveBoughtPerDay, legacy ? Math.max(0, old - 1) : defaults.detectiveBoughtPerDay, 0, 3) };
}

// 대표 2026-10-25 보충: 사냥+일퀘로 1만 마리를 채운다고 가정. 사냥 시간/EXP를 보충하지 않는다.
export const DAILY_HUNT_LABEL = "매일 1만 마리 사냥(탐정예티 돋보기 1개 무료)";
export function detectiveDailyPlan(input, ctx = {}, date = MAIN_SCHEDULE.expansionStart) {
  const killsPer30Min = Math.max(0, ctx.huntKillsPer30Min ?? 9600);
  const baseSessions = Math.max(0, input.routine.huntHoursPerWeek) * 2 / 7;
  const selected = typeof input.routine.dailyTenThousand === "boolean" ? input.routine.dailyTenThousand
    : detectiveInput(input.magnifiers).detectiveFree && baseSessions * killsPer30Min >= 10000 - 1e-9;
  const enforce = selected && date >= MAIN_SCHEDULE.expansionStart && date <= MAIN_SCHEDULE.personalEnd;
  const sessions = baseSessions;
  const huntKillsPerDay = sessions * killsPer30Min;
  const free = enforce ? 1 : 0;
  return { baseSessions, sessions, extraSessions: sessions - baseSessions, killsPer30Min, enforce, huntKillsPerDay, free, boughtMax: 3 - free,
    bought: Math.min(3 - free, input.magnifiers.detectiveBoughtPerDay) };
}

export function dailyHuntDescription(input, ctx = {}) {
  if (input.start > MAIN_SCHEDULE.personalEnd) return "돋보기 이벤트가 11/18에 종료되어 추가 사냥과 무료 돋보기를 계산하지 않아요.";
  const daily = detectiveDailyPlan(input, ctx);
  return `하루 30분 사냥은 ${daily.killsPer30Min.toLocaleString("ko-KR")}마리 기준이에요. ` +
    (daily.enforce ? "하루 30분 사냥 + 일일 퀘스트로 1만 마리를 채우면 매일 1개를 써요. 사냥 시간과 경험치는 입력한 만큼만 계산해요." : "선택을 끄면 무료 탐정 돋보기를 계산하지 않아요.") +
    (input.start < MAIN_SCHEDULE.expansionStart ? " 기준일에는 아직 시작 전이며 아래는 10/22부터의 계획이에요." : "");
}

// 화면의 일일 안내는 이벤트 시작 전의 미래 계획과 종료 후를 구분한다. 날짜별 시뮬레이션은 기존 함수를 쓴다.
export function dailyHuntStatus(input, ctx = {}) {
  if (input.start > MAIN_SCHEDULE.personalEnd) return "이벤트 종료 · 무료 돋보기 없음 · 사냥 시간 추가 없음";
  const daily = detectiveDailyPlan(input, ctx);
  return (input.start < MAIN_SCHEDULE.expansionStart ? "10/22부터의 계획 · " : "") +
    `하루 ${Math.floor(daily.huntKillsPerDay + 1e-9).toLocaleString("ko-KR")}마리 사냥 · ${daily.free ? "무료 돋보기 1개 받음" : "무료 돋보기 없음"}` +
    " · 사냥 시간 추가 없음";
}

export function defaultMainInput(start) {
  // 매주 24,000마리를 고르게 잡는 사람이 기준일에 들고 있을 플레임: 다음 목요일 충전까지 남은 날 수만큼.
  const daysToRefill = isValidDay(start) ? ((4 - weekday(start) + 7) % 7 || 7) : 7;
  const defaultFlameStock = Math.round(FLAME_WEEKLY_ADD * daysToRefill / 7);
  return {
    start,
    market: { ...MARKET_DEFAULTS },
    efficiency: { bonus: null, doping: null },
    level: 288,
    exp: 45,
    routine: { dailyTenThousand: true, runsPerDay: 2, sundayRuns: 2, argoMonsterPark: 50, argoGrandis: 10, epicBonus: 0, huntHoursPerWeek: 3.5, huntBonusPct: 300, huntFieldKey: "flame", huntFieldLevel: 0, huntMeasuredEokPer30Min: 0, grandis: true, extreme: true, epic: true, epicMult: 5, specialSundays: 0, todayPending: true, weeklyPending: false, measuredPercentPerDay: 0, weeklyMeasuredPercent: 0 },
    personal: {
      enabled: true,
      designated: true,
      designDate: start,
      mission: {
        mode: "screen", targetKind: "next", stepsDone: 13, nextTarget: { level: 288, exp: 49.948 }, nextRewardPct: 1.601,
        designLevel: 287, designExp: 20.162,
      },
      flame: { stock: defaultFlameStock, expPerKill: 0, killsPerWeek: 24_000, alloc: { shard: 3, exp: 0, erda: 0 }, couponsOwned: 0, expPointsOwned: 0, fieldLevel: 0, fieldKey: "" },
      bosses: DEFAULT_BOSS_IDS.map(id => ({ id, party: 1, doneThisWeek: false })),
      couponPolicy: "end",
    },
    // 기본은 프라임 구매 + 몰아쓰기: 열린 보상은 아직 쓰지 않고 모아 둔 것으로 본다(수령 0 = 기준일에 전부 보유).
    // 시작 주차가 아니어도 같다. 이미 써 버렸다면 수령 레벨을 올리거나 보유 아이템을 직접 넣는다.
    plus: { enabled: true, tier: "prime", claimedLevel: 0, ...defaultPlusProgress(start), weeklyPoints: PLUS_WEEKLY_POINTS, thisWeekRemaining: 0 },
    plusOctober: { enabled: true, tier: "free", purchaseDate: "2026-10-22", currentLevel: 0, claimedLevel: 0, levelPoints: 0, weeklyPoints: 2500, thisWeekRemaining: 2500, items: { crimson: 0, adv: 0, sauna: 0, coupon4x: 0, booster: 0 } },
    magnifiers: { detectiveFree: true, detectiveBoughtPerDay: 0, ordinaryPerDay: 0, killsPerUse: 190, bonusPct: 300, fieldKey: "flame", fieldLevel: 0 },
    items: { crimson: 0, mech: 0, blue: 0, sauna: 0, adv: 0, potion279: 0 },
    attendance: { potion269: 0, potion279: 0, adv: 0, booster: 0, sauna: 0 },
    compensation: { adv: 0, booster: 0 },
    crimsonHold: 0,
    crimsonPlan: "auto", couponPlan: "auto", rewardHold: 0,
  };
}

/**
 * 입력을 계산에 쓸 수 있는 모양으로 바로잡는다. 숫자 문자열은 숫자로, 범위 밖은 끝값으로, 깨진 값은 기본값으로 돌리고
 * 바로잡은 내용 중 사용자가 알아야 할 것은 inputWarnings 에 남긴다. 엔진은 시계를 모르므로 날짜가 깨지면 이벤트 시작일을 쓴다.
 */
export function normalizeInput(raw, ctx) {
  const r = raw && typeof raw === "object" ? raw : {};
  const d = defaultMainInput(MAIN_SCHEDULE.personalStart);
  // 다른 함수가 정규화한 입력을 다시 넘겨도 앞서 만든 경고가 이어진다.
  const inputWarnings = Array.isArray(r.inputWarnings) ? r.inputWarnings.filter(text => typeof text === "string") : [];
  const start = isValidDay(r.start) ? r.start : MAIN_SCHEDULE.personalStart;
  if (r.start != null && !isValidDay(r.start) && !inputWarnings.some(text => text.startsWith("기준일이"))) inputWarnings.push("기준일이 올바른 날짜가 아니라 이벤트 시작일(9/17)로 계산했습니다.");
  const end = isValidDay(r.end) ? r.end : MAIN_SCHEDULE.personalEnd;

  const levelRaw = toNumber(r.level, d.level);
  const level = whole(r.level, d.level, 280, ctx.levelCap - 1);
  const levelWarning = `레벨은 280~${ctx.levelCap - 1}만 계산합니다. ${level}레벨로 계산했습니다.`;
  if (r.level != null && Math.floor(levelRaw) !== level && !inputWarnings.includes(levelWarning)) inputWarnings.push(levelWarning);

  const rt = r.routine || {};
  const routine = {
    // 옛 입력에 선택이 없으면 당시 무료 수령 판정을 선택값으로 옮긴다.
    dailyTenThousand: flag(rt.dailyTenThousand, detectiveInput(r.magnifiers || {}).detectiveFree && num(rt.huntHoursPerWeek, d.routine.huntHoursPerWeek, 0, 168) * 2 / 7 * (ctx.huntKillsPer30Min ?? 9600) >= 10000 - 1e-9),
    runsPerDay: whole(rt.runsPerDay, d.routine.runsPerDay, 0, 7),
    // 일요일은 1.5배라 일요일만 더 도는 사람이 많다. 값이 없으면(옛 저장값) 평일 판수를 따른다.
    sundayRuns: whole(rt.sundayRuns, whole(rt.runsPerDay, d.routine.runsPerDay, 0, 7), 0, 7),
    grandis: flag(rt.grandis, d.routine.grandis), extreme: flag(rt.extreme, d.routine.extreme), epic: flag(rt.epic, d.routine.epic),
    epicMult: num(rt.epicMult, d.routine.epicMult, 0, 20),
    specialSundays: whole(rt.specialSundays, d.routine.specialSundays, 0, 12),
    // 아르고호의 가호(전술 마법) 몬스터파크·그란디스 일퀘 경험치 증가 %. 최대 +50%.
    argoMonsterPark: num(rt.argoMonsterPark, d.routine.argoMonsterPark, 0, 50),
    argoGrandis: num(rt.argoGrandis, d.routine.argoGrandis, 0, 50),
    // 에픽 던전 추가 경험치 %(하루1소재의 에픽 던전 「보약」). 사냥은 주간 시간과 추가 경험치 합계 %.
    epicBonus: num(rt.epicBonus, d.routine.epicBonus, 0, 200),
    huntHoursPerWeek: num(rt.huntHoursPerWeek, d.routine.huntHoursPerWeek, 0, 168),
    huntBonusPct: num(rt.huntBonusPct, d.routine.huntBonusPct, 0, 9999),
    huntFieldKey: ["same", "direct"].includes(rt.huntFieldKey) ? rt.huntFieldKey : "flame",
    huntFieldLevel: whole(toNumber(rt.huntFieldLevel, 0) > 0 ? rt.huntFieldLevel : level, level, 260, 299),
    // 실측은 추가 경험치까지 포함한 30분 값. 계산에서 따로 더하는 4배 쿠폰·부스터는 빼고 측정한다.
    huntMeasuredEokPer30Min: num(rt.huntMeasuredEokPer30Min, 0, 0, 1e9),
    todayPending: flag(rt.todayPending, d.routine.todayPending), weeklyPending: flag(rt.weeklyPending, d.routine.weeklyPending),
    measuredPercentPerDay: num(rt.measuredPercentPerDay, 0, 0, 1000),
    weeklyMeasuredPercent: num(rt.weeklyMeasuredPercent, 0, 0, 1000),
  };

  const pl = r.plus || {};
  const defaultProgress = defaultPlusProgress(start);
  const oldClaimed = whole(pl.claimedLevel, 0, 0, PLUS_MAX_LEVEL);
  // currentLevel이 없는 옛 저장값은 기존 해금 레벨로 복구하고, 이미 받은 레벨보다 낮게 두지 않는다.
  const receivedMax = pl.claimedLevels && typeof pl.claimedLevels === "object" ? Math.max(oldClaimed, ...PLUS_TIERS.map(tier => whole(pl.claimedLevels[tier], 0, 0, PLUS_MAX_LEVEL))) : oldClaimed;
  const currentPlusLevel = whole(pl.currentLevel, Math.max(defaultProgress.currentLevel, receivedMax), 0, PLUS_MAX_LEVEL);
  const plus = {
    enabled: flag(pl.enabled, d.plus.enabled),
    tier: PLUS_TIERS.includes(pl.tier) ? pl.tier : "free",
    currentLevel: currentPlusLevel,
    claimedLevel: Math.min(oldClaimed, currentPlusLevel),
    ...(pl.claimedLevels && typeof pl.claimedLevels === "object" && !Array.isArray(pl.claimedLevels) ? {
      claimedLevels: Object.fromEntries(PLUS_TIERS.map((tier, index) => [tier, whole(pl.claimedLevels[tier], index <= PLUS_TIERS.indexOf(pl.tier) ? oldClaimed : 0, 0, currentPlusLevel)])),
    } : {}),
    weeklyPoints: whole(pl.weeklyPoints, PLUS_WEEKLY_POINTS, 0, PLUS_WEEKLY_POINTS),
    levelPoints: currentPlusLevel >= PLUS_MAX_LEVEL ? 0 : whole(pl.levelPoints, pl.currentLevel == null && currentPlusLevel === defaultProgress.currentLevel ? defaultProgress.levelPoints : 0, 0, PLUS_POINTS_PER_LEVEL - 1),
    thisWeekRemaining: whole(pl.thisWeekRemaining, 0, 0, PLUS_WEEKLY_POINTS),
  };

  const it = r.items || {};
  const items = {
    crimson: whole(it.crimson, 0, 0, 1e9), mech: whole(it.mech, 0, 0, 1e9), blue: whole(it.blue, 0, 0, 1e9),
    sauna: num(it.sauna, 0, 0, 1e9), adv: whole(it.adv, 0, 0, 1e9), potion279: whole(it.potion279, 0, 0, 1e9),
    // PLUS로 받아 둔 경험치 4배 쿠폰과 VIP 부스터. 사냥하는 동안 10/21까지만 쓸 수 있다.
    coupon4x: num(it.coupon4x, 0, 0, 1e6), booster: num(it.booster, 0, 0, 1e6),
  };
  const at = r.attendance || {};
  const attendance = {
    potion269: whole(at.potion269, 0, 0, 1e9), potion279: whole(at.potion279, 0, 0, 1e9),
    adv: whole(at.adv, 0, 0, 1e9), booster: num(at.booster, 0, 0, 1e6), sauna: num(at.sauna, 0, 0, 1e9),
  };

  const cp = r.compensation || {};
  const compensation = { adv: whole(cp.adv, 0, 0, 1e9), booster: num(cp.booster, 0, 0, 1e6) };

  const ps = r.personal || {};
  const ms = ps.mission || {};
  // 항목 자체가 없는 직접 엔진 호출은 이전 입력의 의미(10월 이벤트 없음)를 보존한다.
  // 화면 새 방문은 defaultMainInput, 저장 복원은 mergeSaved가 새 항목을 기본값으로 채운다.
  const po = r.plusOctober || {};
  const octLevel = whole(po.currentLevel, 0, 0, 10);
  const octTier = octoberPlusTierOptions(plus).includes(po.tier) ? po.tier : "free";
  const octClaimed = whole(po.claimedLevel, 0, 0, octLevel);
  const plusOctober = { enabled: flag(po.enabled, false), tier: octTier,
    purchaseDate: isValidDay(po.purchaseDate) ? (po.purchaseDate < MAIN_SCHEDULE.plusOctoberStart ? MAIN_SCHEDULE.plusOctoberStart : po.purchaseDate) : MAIN_SCHEDULE.plusOctoberStart,
    currentLevel: octLevel, claimedLevel: octClaimed, levelPoints: octLevel === 10 ? 0 : whole(po.levelPoints, 0, 0, 749),
    weeklyPoints: whole(po.weeklyPoints, 2500, 0, 2500), thisWeekRemaining: whole(po.thisWeekRemaining, 2500, 0, 2500),
    ...(po.claimedLevels && typeof po.claimedLevels === "object" && !Array.isArray(po.claimedLevels) ? { claimedLevels: Object.fromEntries(PLUS_TIERS.map(tier => [tier, whole(po.claimedLevels[tier], octClaimed, 0, octLevel)])) } : {}),
    items: Object.fromEntries(["crimson","adv","sauna","coupon4x","booster"].map(key => [key, (["crimson","adv"].includes(key) ? whole : num)(po.items?.[key], 0, 0, 1e9)])),
  };
  const mg = r.magnifiers || {};
  const magnifiers = { ...detectiveInput(mg), ordinaryPerDay: whole(mg.ordinaryPerDay, 0, 0, 10), killsPerUse: whole(mg.killsPerUse, 190, 0, 1e5), bonusPct: num(mg.bonusPct, 300, 0, 3000), fieldKey: ["flame","same","direct"].includes(mg.fieldKey) ? mg.fieldKey : "flame", fieldLevel: Number(mg.fieldLevel) > 0 ? whole(mg.fieldLevel, 260, 260, 299) : 0 };
  magnifiers.detectiveBoughtPerDay = detectiveDailyPlan({ routine, magnifiers }, ctx).bought;
  const fl = ps.flame || {};
  const al = fl.alloc || {};
  const mission = {
    mode: ms.mode === "model" ? "model" : "screen",
    stepsDone: whole(ms.stepsDone, d.personal.mission.stepsDone, 0, MISSION_STEPS),
    nextTarget: { level: whole(ms.nextTarget?.level, d.personal.mission.nextTarget.level, 280, ctx.levelCap === 300 ? 300 : ctx.levelCap - 1), exp: Number(ms.nextTarget?.level) >= ctx.levelCap ? 0 : num(ms.nextTarget?.exp, d.personal.mission.nextTarget.exp, 0, 99.999) },
    targetKind: whole(ms.stepsDone, d.personal.mission.stepsDone, 0, MISSION_STEPS) === 30 && ms.targetKind === "last30" ? "last30" : "next",
    nextRewardPct: num(ms.nextRewardPct, d.personal.mission.nextRewardPct, 0, 100),
    intervalEnabled: flag(ms.intervalEnabled, false),
    secondTarget: ms.secondTarget && typeof ms.secondTarget === "object" ? { level: whole(ms.secondTarget.level, level, 280, ctx.levelCap === 300 ? 300 : ctx.levelCap - 1), exp: Number(ms.secondTarget.level) >= ctx.levelCap ? 0 : num(ms.secondTarget.exp, 0, 0, 99.999) } : null,
    designLevel: whole(ms.designLevel, d.personal.mission.designLevel, 280, ctx.levelCap - 1),
    designExp: num(ms.designExp, d.personal.mission.designExp, 0, 99.999),
  };
  const flame = {
    stock: Math.floor(num(fl.stock, d.personal.flame.stock, 0, FLAME_STOCK_CAP)),
    expPerKill: num(fl.expPerKill, 0, 0, 1e13),
    killsPerWeek: num(fl.killsPerWeek, d.personal.flame.killsPerWeek, 0, 1e6),
    // 배분을 일부만 적은 입력은 나머지를 0으로 본다(기본 조각 3과 섞이면 합계가 3을 넘는다). 하나도 없을 때만 기본 배분을 쓴다.
    alloc: (() => {
      const given = ["shard", "exp", "erda"].some(key => al[key] != null);
      const base = given ? { shard: 0, exp: 0, erda: 0 } : d.personal.flame.alloc;
      return { shard: num(al.shard, base.shard, 0, 99), exp: num(al.exp, base.exp, 0, 99), erda: num(al.erda, base.erda, 0, 99) };
    })(),
    // 아직 교환하지 않은 퍼스널 EXP 포인트(100P당 교환권 1장).
    expPointsOwned: num(fl.expPointsOwned, 0, 0, 1e9),
    couponsOwned: whole(fl.couponsOwned, 0, 0, 1e9),
    // 몬스터 기본 경험치 표는 260~299레벨이다. 0은 「고르지 않음」, 그 밖의 표에 없는 값은 가장 가까운 레벨로 바꾸고 알린다.
    fieldLevel: (() => { const v = whole(fl.fieldLevel, 0, 0, 1e6); return v === 0 ? 0 : Math.max(260, Math.min(299, v)); })(),
    fieldKey: typeof fl.fieldKey === "string" ? fl.fieldKey : "",
  };
  { const asked = whole(fl.fieldLevel, 0, 0, 1e6); if (asked !== 0 && asked !== flame.fieldLevel) inputWarnings.push(`사냥터 몬스터 레벨은 260~299만 계산합니다. ${flame.fieldLevel}레벨로 계산했습니다.`); }
  const bosses = normalizeBosses(ps.bosses, inputWarnings);

  return {
    start, end, level,
    exp: num(r.exp, d.exp, 0, 99.999),
    routine, plus, plusOctober, magnifiers, items, attendance, compensation,
    market: normalizeMarket(r.market),
    efficiency: normalizeEfficiencyDoping(r.efficiency),
    personal: {
      enabled: flag(ps.enabled, d.personal.enabled),
      designated: flag(ps.designated, d.personal.designated),
      designDate: isValidDay(ps.designDate) ? ps.designDate : start,
      mission, flame, bosses,
      couponPolicy: ["now", "level290", "level295"].includes(ps.couponPolicy) ? ps.couponPolicy : "end",
    },
    crimsonHold: num(r.crimsonHold, 0, 0, 999),
    crimsonPlan: (() => { const valid = (typeof r.crimsonPlan === "number" || (typeof r.crimsonPlan === "string" && r.crimsonPlan.trim() !== "")) && [0, 285, 290, 295, 999].includes(Number(r.crimsonPlan)); return valid ? (Number(r.crimsonPlan) <= level ? 0 : Number(r.crimsonPlan)) : "auto"; })(),
    couponPlan: ["level290", "level295"].includes(r.couponPlan) && Number(r.couponPlan.slice(5)) <= level ? "now" : ["now", "end", "level290", "level295"].includes(r.couponPlan) ? r.couponPlan : "auto",
    rewardHold: [290, 295, 999].includes(Number(r.rewardHold)) && Number(r.rewardHold) > level ? Number(r.rewardHold) : 0,
    inputWarnings,
  };
}

// 알려진 보스만 받고, 같은 보스는 먼저 적은 난이도 하나만 두고, 12개를 넘으면 앞의 12개만 쓴다.
function normalizeBosses(list, warnings) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  let dropped = 0;
  list.forEach(item => {
    const entry = item && typeof item === "object" ? BOSS_BY_ID.get(item.id) : null;
    if (!entry || seen.has(entry.boss)) { dropped += 1; return; }
    seen.add(entry.boss);
    out.push({ id: entry.id, party: whole(item.party, 1, 1, entry.maxParty), doneThisWeek: flag(item.doneThisWeek, false) });
  });
  if (dropped) warnings.push(`알 수 없거나 같은 보스가 겹친 보스 ${dropped}개를 뺐습니다. 보스는 난이도 하나씩만 셉니다.`);
  if (out.length > WEEKLY_BOSS_LIMIT) { warnings.push(`주간 보스는 ${WEEKLY_BOSS_LIMIT}개까지라 앞의 ${WEEKLY_BOSS_LIMIT}개만 계산합니다.`); out.length = WEEKLY_BOSS_LIMIT; }
  return out;
}

// ── 시뮬레이션 ──────────────────────────────────────────────────

/**
 * ctx
 *   reqRaw(level): 해당 레벨의 필요 경험치(실제 경험치 수치)
 *   levelCap: 이 레벨에 닿으면 멈춘다 (300)
 *   routineRaw({ level, runs, sundayKind, grandis, monsterParkBonusPct }) -> { monsterPark, grandis }
 *   huntRaw({ level, fieldLevel }): (선택) 사냥 30분의 순수 경험치. 없으면 사냥·부스터·4배 쿠폰을 계산하지 않는다
 *   boosterRaw(fieldLevel): VIP 부스터의 추가 경험치 적용 전 기본량. 레벨 차 배율은 적용하지 않는다.
 *   huntKillsPer30Min, boosterKills: (선택) VIP 부스터 계산용
 *   weeklyRaw({ level, epicMult }) -> { extreme, epic }
 *   itemRaw(type, level): 아이템 1개(사우나는 1시간)의 경험치
 *   plusReward(level, tier) -> { crimson, adv, sauna, coupon4x, booster }
 *   flameModelRaw(level): (선택) 플레임 1마리 경험치 모형. 없으면 이 파일의 기본 모형을 쓴다
 */
export function simulateMain(rawInput, ctx) {
  const o = normalizeInput(rawInput, ctx);
  const start = o.start;
  const end = o.end;
  const days = Math.max(0, diffDays(end, start) + 1);
  const levelCap = ctx.levelCap;
  const personal = o.personal;
  const warnings = [...new Set([...(Array.isArray(rawInput?.inputWarnings) ? rawInput.inputWarnings : []), ...o.inputWarnings])];

  let level = o.level;
  let xp = ctx.reqRaw(level) * o.exp / 100;
  const position = () => (level >= levelCap ? levelCap : level + xp / ctx.reqRaw(level));
  const startPosition = position();

  const sourceRaw = {};
  let daySourceRaw = {};
  let dayLevelSources = {};
  let dayLevelUps = [];
  let daySourceLevels = {};
  const hunting = { sessions: 0, extraSessions: 0 };
  const magnifiersUsed = { free: 0, bought: 0, ordinary: 0 };
  const addSource = (id, raw) => {
    sourceRaw[id] = (sourceRaw[id] || 0) + raw;
    daySourceRaw[id] = (daySourceRaw[id] || 0) + raw;
    if (week) week.sourceRaw[id] = (week.sourceRaw[id] || 0) + raw;
  };

  // 미션 상태
  let table = null;
  let nextStepIndex = 0;
  // 지정 예정이면 아직 통과한 단계가 없다. 이미 지정했으면 입력한 단계 수에서 시작한다.
  let stepsCleared = personal.designated && personal.mission.stepsDone ? Math.min(MISSION_STEPS, Math.floor(personal.mission.stepsDone)) : 0;
  const stepsAtStart = stepsCleared;
  let missionActive = false;
  const clearedSteps = [];
  let missionRewardRaw = 0;
  let coinsEarned = 0;
  let currentDay = start;
  // 성장 미션 단계·코인은 공식 종료일(11/18 23:59)까지만 지급한다. 계산 종료일을 늘려도 이어지지 않는다.
  const missionOpen = () => missionActive && diffDays(currentDay, MAIN_SCHEDULE.personalEnd) <= 0;

  const buildTableFor = (mission, designDay) => {
    const built = buildMissionTable(mission, ctx);
    if (mission.mode === "screen" && mission.targetKind === "last30" && mission.nextTarget.level + mission.nextTarget.exp / 100 > position() + 1e-9) {
      built.steps = []; built.requiresTargetInput = true;
      built.warnings.push("완료한 30단계 목표가 현재 경험치보다 높습니다. 30단계 목표를 게임 화면에서 다시 넣어 주세요.");
    }
    warnings.push(...built.warnings.map(w => (designDay ? `${designDay} 지정: ${w}` : w)));
    table = built;
    nextStepIndex = 0;
    // 이미 끝낸 단계와, 현재 위치가 이미 넘은 단계는 건너뛴다. 게임은 목표를 넘는 순간 자동 지급하므로
    // 넘었는데 남아 있다는 것은 모형 오차다.
    while (nextStepIndex < table.steps.length && (table.steps[nextStepIndex].done || (table.steps[nextStepIndex].index <= 30 && table.steps[nextStepIndex].coordinate <= position() + 1e-9))) {
      if (!table.steps[nextStepIndex].done && table.steps[nextStepIndex].index > stepsAtStart && personal.designated) {
        warnings.push(`${table.steps[nextStepIndex].index}단계 목표가 현재 위치보다 낮아 이미 통과한 것으로 봅니다. 입력한 통과 단계 수와 단계표가 어긋납니다.`);
      }
      nextStepIndex += 1;
    }
    // 화면에서 옮겨 적는 「다음 단계 목표」는 늘 지금 위치에서 한 단계 안쪽에 있다. 그보다 멀면 예시값이 남았거나 잘못 적은 것이다.
    // 이 상태에서는 통과한 단계 수를 바꿔도 목표 위치가 그대로라 결과가 달라지지 않는다.
    if (personal.designated && mission.mode === "screen" && nextStepIndex === 0 && table.steps.length > 0) {
      const first = table.steps[0];
      // 레벨마다 단계 간격이 달라서, 레벨 구간별로 「남은 경험치 ÷ 그 레벨의 단계 간격」을 더해 단계 수를 센다.
      let stepsAhead = 0;
      for (let l = level; l <= first.level && l < levelCap; l += 1) {
        const from = l === level ? xp : 0;
        const to = l === first.level ? ctx.reqRaw(l) * first.exp / 100 : ctx.reqRaw(l);
        stepsAhead += Math.max(0, to - from) / (built.intervalRaw || stepRawForLevel(l));
      }
      if (stepsAhead > 1.05) {
        warnings.push(`다음 단계 목표(${first.level}레벨 ${first.exp.toFixed(3)}%)가 지금 위치보다 ${stepsAhead.toFixed(1)}단계만큼 앞에 있습니다. 미션 화면의 「다음 목표」는 항상 한 단계 안쪽이니, 화면 값을 다시 넣어 주세요. 이대로면 통과한 단계 수를 바꿔도 결과가 달라지지 않습니다.`);
      }
    }
  };

  // 300에 닿으면 남는 경험치는 버린다.
  const applyRawCore = (initial, source) => {
    let raw = initial;
    let applied = 0;
    let guard = 0;
    while (raw > 1e-6 && level < levelCap && guard < 32) {
      guard += 1;
      const remaining = ctx.reqRaw(level) - xp;
      const gain = raw + 1e-6 < remaining ? raw : remaining;
      daySourceLevels[source] ??= level;
      const bySource = dayLevelSources[level] ||= {};
      bySource[source] = (bySource[source] || 0) + gain;
      if (raw + 1e-6 < remaining) { xp += raw; applied += raw; raw = 0; } else {
        applied += remaining; raw -= remaining;
        dayLevelUps.push({ from: level, to: level + 1, source });
        level += 1; xp = 0;
      }
    }
    return applied;
  };
  const checkSteps = date => {
    if (!table) return;
    let guard = 0;
    while (missionOpen() && nextStepIndex < table.steps.length && guard < MISSION_STEPS + 2) {
      guard += 1;
      const step = table.steps[nextStepIndex];
      if (step.index > 30 && date < MAIN_SCHEDULE.expansionStart) break;
      if (position() + 1e-12 < step.coordinate) break;
      const applied = applyRawCore(step.rewardRaw, "missionReward");
      missionRewardRaw += applied;
      addSource("missionReward", applied);
      coinsEarned += missionCoinsForStep(step.index);
      stepsCleared = Math.max(stepsCleared, step.index);
      clearedSteps.push({ index: step.index, date, level: step.level, exp: step.exp });
      events.push(`${step.index}단계 통과 (+${(step.rewardRaw / TRILLION).toFixed(2)}조)`);
      nextStepIndex += 1;
    }
  };
  let events = [];
  const apply = (raw, source, date) => {
    if (!(raw > 0) || level >= levelCap) return 0;
    const applied = applyRawCore(raw, source);
    addSource(source, applied);
    checkSteps(date);
    return applied;
  };

  // 같은 값이 여러 번 들어오는 원천(사냥 시간, 플레임 마릿수, 쿠폰·부스터 개수)을 적용한다.
  // 한 개당 경험치가 레벨과 사냥터 몬스터에 따라 달라지므로, 레벨업 지점에서 끊어 남은 개수는 새 값으로 계산한다.
  // 쓴 개수를 돌려준다(레벨 상한에 닿으면 남는다).
  const applyUnits = (count, unitRawNow, source, date) => {
    let left = Math.max(0, count);
    let used = 0;
    let guard = 0;
    while (left > 1e-12 && level < levelCap && guard < MISSION_STEPS + levelCap - o.level + 4) {
      guard += 1;
      const unit = unitRawNow();
      if (!(unit > 0)) break;
      // 레벨업 지점과 다음 미션 목표 가운데 가까운 곳에서 끊는다. 목표를 넘으면 보상이 바로 들어와 레벨이 오를 수 있다.
      const toLevelUp = ctx.reqRaw(level) - xp;
      const toTarget = rawToNextTarget();
      const stop = Number.isFinite(toTarget) && toTarget > 0 ? Math.min(toLevelUp, toTarget) : toLevelUp;
      const chunk = Math.min(left, stop / unit * (1 + 1e-12) + 1e-12);
      const wanted = unit * chunk;
      const applied = apply(wanted, source, date);
      // 경험치가 실제로 들어간 만큼만 썼다고 센다(레벨 상한에서 잘리거나 값이 너무 작아 0이면 쓰지 않은 것).
      if (!(applied > 0)) break;
      const spent = chunk * Math.min(1, applied / wanted);
      left -= spent;
      used += spent;
      if (applied < wanted * (1 - 1e-9)) break;
    }
    // 여러 번 끊어 더하면 3,500이 3,499.9999999999995처럼 남는다. 다 쓴 것이면 원래 개수로 돌려 정수 계산(교환권 수)이 틀어지지 않게 한다.
    const total = Math.max(0, count);
    return Math.abs(total - used) <= total * 1e-9 ? total : used;
  };

  // 지금 위치에서 다음 미션 목표까지 남은 경험치. 열려 있는 미션이 없으면 Infinity.
  const rawToNextTarget = () => {
    if (!table || !missionOpen() || nextStepIndex >= table.steps.length) return Infinity;
    const step = table.steps[nextStepIndex];
    if (step.index > 30 && currentDay < MAIN_SCHEDULE.expansionStart) return Infinity;
    if (step.level < level) return 0;
    let raw = step.level === level ? ctx.reqRaw(level) * step.exp / 100 - xp : ctx.reqRaw(level) - xp;
    for (let l = level + 1; l < step.level; l += 1) raw += ctx.reqRaw(l);
    if (step.level > level) raw += ctx.reqRaw(step.level) * step.exp / 100;
    return Math.max(0, raw);
  };

  // 아이템 사용. 단위 경험치가 레벨마다 달라서 레벨이 바뀌면 다시 계산한다.
  // 한 번에 쓰는 묶음은 레벨업 직전과 다음 미션 목표 직전에서 끊는다. 목표를 넘으면 보상이 바로 들어와
  // 레벨이 오를 수 있고, 그 뒤 아이템은 새 레벨 값으로 써야 한다.
  const consumeItems = (type, count, source, date) => {
    if (type === "sauna") return applyUnits(count, () => ctx.itemRaw(type, level), source, date);
    let remaining = Math.floor(Math.max(0, count));
    let used = 0;
    let guard = 0;
    while (remaining > 1e-9 && level < levelCap && guard < 4096) {
      guard += 1;
      const unit = ctx.itemRaw(type, level);
      if (!(unit > 0)) break;
      const needed = ctx.reqRaw(level) - xp;
      const toTarget = rawToNextTarget();
      const stop = Math.min(needed, Number.isFinite(toTarget) ? Math.max(toTarget, 1e-6) : Infinity);
      const batch = Math.min(remaining, Math.max(1, Math.ceil(stop / unit - 1e-9)));
      apply(unit * batch, source, date);
      remaining -= batch;
      used += batch;
    }
    return used;
  };

  // 9월 재고는 10/21에 비우고, 10월 재고는 10/22에 별도로 넣어 11/18까지 쓴다.
  const inv = { crimson: Math.max(0, o.items.crimson), mech: Math.max(0, o.items.mech), blue: Math.max(0, o.items.blue), sauna: Math.max(0, o.items.sauna), adv: Math.max(0, o.items.adv), potion279: Math.max(0, o.items.potion279), coupon4x: Math.max(0, o.items.coupon4x || 0), booster: Math.max(0, o.items.booster || 0) };
  const plusTypes = new Set(["crimson", "adv", "sauna"]);
  const expired = { crimson: 0, adv: 0, sauna: 0, coupon4x: 0, booster: 0 };
  let activePlusDeadline = MAIN_SCHEDULE.plusLastUseDay;
  const octoberReceived = { crimson: 0, adv: 0, sauna: 0, coupon4x: 0, booster: 0 };
  const octoberExpired = { ...octoberReceived };
  let octoberInventoryLoaded = false;
  let crimsonUsed = 0;
  let plusItemsReceived = { crimson: 0, adv: 0, sauna: 0, coupon4x: 0, booster: 0 };
  const huntItemsUsed = { coupon4x: 0, booster: 0 };
  // PLUS와 출석 재고는 합치지 않는다. 기한과 미사용 수량을 따로 가진다.
  const attendanceInv = { ...o.attendance };
  const attendanceUsed = { potion269: 0, potion279: 0, adv: 0, booster: 0, sauna: 0 };
  const attendanceExpired = { ...attendanceUsed };
  const expireAttendance = () => { Object.keys(attendanceInv).forEach(key => { attendanceExpired[key] += attendanceInv[key]; attendanceInv[key] = 0; }); };
  if (diffDays(start, MAIN_SCHEDULE.attendanceLastUseDay) > 0) expireAttendance();

  const compensationInv = { ...o.compensation };
  const compensationUsed = { adv: 0, booster: 0 };
  const compensationExpired = { adv: 0, booster: 0 };
  const expireCompensation = () => { Object.keys(compensationInv).forEach(key => { compensationExpired[key] += compensationInv[key]; compensationInv[key] = 0; }); };
  if (diffDays(start, MAIN_SCHEDULE.compensationLastUseDay) > 0) expireCompensation();

  // PLUS 아이템은 10/22 02:00에 사라진다. 그 뒤 날짜로 계산하면 보유분도 이미 없다.
  if (diffDays(start, MAIN_SCHEDULE.plusLastUseDay) > 0) { Object.keys(expired).forEach(key => { expired[key] += inv[key]; inv[key] = 0; }); }

  // PLUS 수령 일정
  const plusBatches = new Map();
  if (o.plus.enabled && diffDays(MAIN_SCHEDULE.plusLastUseDay, start) >= 0) {
    let claimed = Math.floor(clamp(o.plus.claimedLevel, 0, PLUS_MAX_LEVEL));
    const claimedLevels = plusClaimedLevels(o.plus);
    const scheduleClaim = (date, unlocked) => {
      if (!o.plus.claimedLevels && unlocked <= claimed) return;
      const batch = { crimson: 0, adv: 0, sauna: 0, coupon4x: 0, booster: 0 };
      if (o.plus.claimedLevels) {
        // ctx.plusReward는 누적 등급 표라 바로 아래 등급을 빼 해당 줄의 보상만 더한다.
        for (let index = 0; index <= PLUS_TIERS.indexOf(o.plus.tier); index += 1) {
          const tier = PLUS_TIERS[index];
          for (let l = claimedLevels[tier] + 1; l <= unlocked; l += 1) {
            const reward = ctx.plusReward(l, tier);
            const lower = index > 0 ? ctx.plusReward(l, PLUS_TIERS[index - 1]) : {};
            Object.keys(batch).forEach(key => { batch[key] += (reward[key] || 0) - (lower[key] || 0); });
          }
          claimedLevels[tier] = Math.max(claimedLevels[tier], unlocked);
        }
      } else for (let l = claimed + 1; l <= unlocked; l += 1) {
        const reward = ctx.plusReward(l, o.plus.tier);
        batch.crimson += reward.crimson || 0; batch.adv += reward.adv || 0; batch.sauna += reward.sauna || 0;
        batch.coupon4x += reward.coupon4x || 0; batch.booster += reward.booster || 0;
      }
      if (!o.plus.claimedLevels || Object.values(batch).some(value => value > 0)) plusBatches.set(date, batch);
      claimed = unlocked;
    };
    plusLevelSchedule(o.plus, start).forEach(row => scheduleClaim(row.date, row.level));
  }

  const octoberBatches = new Map();
  if (o.plusOctober.enabled && start <= MAIN_SCHEDULE.plusOctoberLastUseDay) {
    const oct = o.plusOctober;
    const from = start < MAIN_SCHEDULE.plusOctoberStart ? MAIN_SCHEDULE.plusOctoberStart : start;
    const period = { plusStart: MAIN_SCHEDULE.plusOctoberStart, plusLastUseDay: MAIN_SCHEDULE.plusOctoberLastUseDay };
    const plan = plusLevelSchedule(oct, from, period);
    if (oct.purchaseDate > from && oct.purchaseDate <= period.plusLastUseDay) {
      const state = plan.filter(row => row.date <= oct.purchaseDate).at(-1);
      if (state) plan.push({ ...state, date: oct.purchaseDate });
    }
    plan.sort((a,b) => a.date.localeCompare(b.date));
    const received = plusClaimedLevels(oct);
    for (const row of plan) {
      const tier = row.date >= oct.purchaseDate ? oct.tier : "free";
      const batch = { ...octoberReceived };
      for (const line of octoberPlusRewardLines(o.plus, tier)) {
        // 표는 누적값이므로 프리미엄 줄을 받지 않아도 프라임 몫은 프리미엄 누적값을 뺀다.
        const index = PLUS_TIERS.indexOf(line);
        for(let l=received[line]+1; l<=row.level; l++) {
          const reward=ctx.plusReward(l,line), lower=index ? ctx.plusReward(l,PLUS_TIERS[index-1]) : {};
          Object.keys(batch).forEach(key=>{batch[key]+=(reward[key]||0)-(lower[key]||0);});
        }
        received[line]=Math.max(received[line],row.level);
      }
      if(Object.values(batch).some(value=>value>0)) octoberBatches.set(row.date,batch);
    }
  }

  // 플레임·교환권·보스 상태
  const flame = personal.flame;
  let flameStock = Math.max(0, Math.min(FLAME_STOCK_CAP, flame.stock));
  let flameKilled = 0;
  let flameOverflow = 0;
  const alloc = flame.alloc;
  // 포인트 3개를 모두 나눠 써야 플레임이 소환된다(공식). 합이 3이 아니면 사냥을 계산하지 않는다.
  const flameSummonable = Number.isInteger(alloc.shard) && Number.isInteger(alloc.exp) && Number.isInteger(alloc.erda) && alloc.shard + alloc.exp + alloc.erda === 3;
  if (personal.enabled && !flameSummonable) warnings.push("커스텀 포인트가 정수 3개로 나뉘어 있지 않아(합계가 3이 아니거나 소수) 플레임이 소환되지 않습니다. 플레임 사냥과 교환권은 계산에서 뺐습니다. 조각·EXP·솔 에르다에 정확히 3개를 나눠 주세요.");
  let expPoints = flame.expPointsOwned % COUPON_POINTS;
  let coupons = Math.max(0, Math.floor(flame.couponsOwned)) + Math.floor(flame.expPointsOwned / COUPON_POINTS);
  let couponsMade = 0;
  let couponsExpiredByDeadline = 0;
  let couponsUsed = 0;
  const couponRawAt = lv => couponRawForLevel(lv);
  const bossState = personal.bosses.map(b => ({ ...b, name: bossLabel(b.id), raw: bossRaw(b.id, b.party), done: Boolean(b.doneThisWeek) }));
  let bossClears = 0;
  const weeks = [];
  let week = null;
  const openWeek = date => { week = { start: date, sourceRaw: {}, kills: 0, overflow: 0, bosses: 0, couponsUsed: 0, stockEnd: flameStock, levelEnd: level, expEnd: 0, steps: stepsCleared }; weeks.push(week); };

  // 사냥터 몬스터 레벨: 직접 고르면 그 레벨로 고정, 「내 레벨과 같은 몬스터」는 레벨이 오르면 따라가고,
  // 고르지 않으면 지금 레벨에서 갈 수 있는 지역의 가장 높은 몬스터(예: 285~289레벨은 289)를 따라간다.
  const fieldLevelNow = () => huntFieldLevelFor(flame, level);
  const ordinaryFieldNow = () => ordinaryFieldLevelFor(o.routine, flame, level);
  const flameRawPerKill = () => (flame.expPerKill > 0 ? flame.expPerKill : (ctx.flameModelRaw || flameModelRaw)(fieldLevelNow()));
  const consumeCoupons = (date, count) => {
    let remaining = Math.max(0, Math.floor(count));
    let used = 0;
    let guard = 0;
    while (remaining > 0 && level < levelCap && guard < 4096) {
      guard += 1;
      const unit = couponRawAt(level);
      if (!(unit > 0)) break;
      const needed = ctx.reqRaw(level) - xp;
      const toTarget = rawToNextTarget();
      const stop = Math.min(needed, Number.isFinite(toTarget) ? Math.max(toTarget, 1e-6) : Infinity);
      const n = Math.min(remaining, Math.max(1, Math.ceil(stop / unit - 1e-9)));
      apply(unit * n, "coupon", date);
      remaining -= n; used += n;
    }
    couponsUsed += used; coupons -= used;
    if (week) week.couponsUsed += used;
    return used;
  };

  // 설계 시점 이전에는 퍼스널 원천이 없다.
  const designDay = personal.designated ? start : personal.designDate;
  let personalOn = false;
  let personalBlocked = false;
  let personalEverOn = false;
  let flameJustStarted = false;
  // 교환권을 마감 직전에 쓰는 날: 계산 종료일과 공식 종료일(11/18) 중 빠른 날. 그 날이 지나면 남은 교환권은 소멸한다.
  const couponDeadline = diffDays(end, MAIN_SCHEDULE.personalEnd) > 0 ? MAIN_SCHEDULE.personalEnd : end;

  // 아르고호의 가호는 11/25까지만 붙는다.
  const argoBonus = (date, pct) => (diffDays(date, MAIN_SCHEDULE.argoEnd) <= 0 ? pct : 0);

  // 경험치 아이템은 목표 레벨까지 보관해도 각자 기한 또는 계산 마지막 날에 반드시 사용을 시도한다.
  const rewardReady = (date, deadline) => level >= o.rewardHold || diffDays(date, deadline) >= 0 || date === end;
  const rows = [];
  let weeklyPendingUsed = false;
  let sundaysSeen = 0;
  let todayPendingUsed = false;
  const crimsonHoldLevel = o.crimsonHold > 0 ? o.crimsonHold : 0;
  const releaseCrimson = date => {
    if (inv.crimson <= 0) return;
    const deadline = diffDays(date, activePlusDeadline) >= 0;
    if (!(level >= crimsonHoldLevel || deadline || date === end)) return;
    const used = consumeItems("crimson", inv.crimson, "crimson", date);
    if (used > 0) { inv.crimson -= used; crimsonUsed += used; events.push(`크림슨 ${used}장 사용`); }
  };

  const releaseExperienceRewards = (date, group) => {
    const plusOpen = diffDays(date, activePlusDeadline) <= 0;
    if (group === "plus" && inv.adv > 0 && (plusOpen || !plusTypes.has("adv")) && rewardReady(date, activePlusDeadline)) { const used = consumeItems("adv", inv.adv, "adv", date); inv.adv -= used; if (used) events.push(`상급 EXP ${used.toLocaleString("en-US")}장`); }
    if (group === "plus" && inv.sauna > 0 && plusOpen && rewardReady(date, activePlusDeadline)) { const used = consumeItems("sauna", inv.sauna, "sauna", date); inv.sauna -= used; if (used > 0.0001) events.push(`사우나 ${used.toFixed(1)}시간`); }
    const attendanceOpen = diffDays(date, MAIN_SCHEDULE.attendanceLastUseDay) <= 0;
    if (group === "other" && attendanceOpen && rewardReady(date, MAIN_SCHEDULE.attendanceLastUseDay)) {
      for (const [key, source] of [["adv", "attendanceAdv"], ["sauna", "attendanceSauna"], ["potion269", "attendancePotion269"], ["potion279", "attendancePotion279"]]) {
        const used = key === "sauna" ? applyUnits(attendanceInv[key], () => ctx.itemRaw(key, level), source, date) : consumeItems(key, attendanceInv[key], source, date);
        attendanceInv[key] -= used; attendanceUsed[key] += used;
        if (used > 0) events.push(`출석·보유 보상 사용`);
      }
    }

    const compensationOpen = diffDays(date, MAIN_SCHEDULE.compensationStart) >= 0 && diffDays(date, MAIN_SCHEDULE.compensationLastUseDay) <= 0;
    if (group === "other" && compensationOpen && compensationInv.adv > 0 && rewardReady(date, MAIN_SCHEDULE.compensationLastUseDay)) {
      const used = consumeItems("adv", compensationInv.adv, "compensationAdv", date);
      compensationInv.adv -= used; compensationUsed.adv += used;
      if (used) events.push(`사과 보상 상급 EXP ${used.toLocaleString("en-US")}장`);
    }

  };

  for (let d = 0; d < days; d += 1) {
    const date = addDay(start, d);
    currentDay = date;
    daySourceRaw = {};
    dayLevelSources = {};
    dayLevelUps = [];
    daySourceLevels = {};
    const dayStart = { level, exp: level >= levelCap ? 0 : xp / ctx.reqRaw(level) * 100, steps: stepsCleared };
    activePlusDeadline = date >= MAIN_SCHEDULE.plusOctoberStart ? MAIN_SCHEDULE.plusOctoberLastUseDay : MAIN_SCHEDULE.plusLastUseDay;
    events = [];
    const thursday = weekday(date) === 4;
    if (d === 0 || thursday) openWeek(date);

    // 퍼스널은 공식 종료일(11/18)까지만 돈다. 그 뒤에는 플레임·보스·미션·교환권이 모두 멈춘다.
    const personalPast = diffDays(date, MAIN_SCHEDULE.personalEnd) > 0;
    if (personalPast && personalOn) { personalOn = false; missionActive = false; }

    // 퍼스널 활성화 (이미 지정이면 첫날부터, 지정 예정이면 그날 단계표를 만든다)
    if (personal.enabled && !personalOn && !personalBlocked && !personalPast && diffDays(date, designDay) >= 0 && diffDays(date, MAIN_SCHEDULE.personalStart) >= 0) {
      if (level >= levelCap) {
        // 300에 닿은 캐릭터는 퍼스널 버닝에 새로 지정할 수 없다(공식 813).
        personalBlocked = true;
        warnings.push(`${levelCap}레벨에 닿은 뒤라 퍼스널 지정과 성장 미션을 계산하지 않습니다.`);
      } else {
        personalOn = true;
        personalEverOn = true;
        missionActive = true;
        if (personal.designated) buildTableFor(personal.mission, "");
        else buildTableFor({ mode: "model", designLevel: level, designExp: xp / ctx.reqRaw(level) * 100, stepsDone: 0 }, date);
        flameJustStarted = !personal.designated;
        if (flameJustStarted) flameStock = Math.max(0, Math.min(FLAME_STOCK_CAP, flame.stock));
        events.push(personal.designated ? "퍼스널 진행 중" : "퍼스널 지정");
      }
    }

    // 목요일 0시: 플레임 추가, 보스 초기화
    if (thursday && d > 0) {
      if (personalOn && !flameJustStarted) {
        const room = FLAME_STOCK_CAP - flameStock;
        const added = Math.min(FLAME_WEEKLY_ADD, Math.max(0, room));
        flameOverflow += FLAME_WEEKLY_ADD - added;
        if (week) week.overflow += FLAME_WEEKLY_ADD - added;
        flameStock += added;
      }
      bossState.forEach(b => { b.done = false; });
    }
    flameJustStarted = false;

    checkSteps(date);
    if (!octoberInventoryLoaded && date >= MAIN_SCHEDULE.plusOctoberStart) {
      octoberInventoryLoaded = true;
      Object.keys(o.plusOctober.items).forEach(key => {
        if (date <= MAIN_SCHEDULE.plusOctoberLastUseDay) inv[key] += o.plusOctober.items[key];
        else { octoberExpired[key] += o.plusOctober.items[key]; }
      });
    }
    const octBatch = octoberBatches.get(date);
    if (octBatch) {
      Object.keys(octoberReceived).forEach(key=>{inv[key]+=octBatch[key];octoberReceived[key]+=octBatch[key];});
      events.push("10월 PLUS 보상 수령");
    }
    // PLUS 수령과 즉시 사용 아이템
    const batch = plusBatches.get(date);
    if (batch) {
      inv.crimson += batch.crimson; inv.adv += batch.adv; inv.sauna += batch.sauna; inv.coupon4x += batch.coupon4x; inv.booster += batch.booster;
      plusItemsReceived = { crimson: plusItemsReceived.crimson + batch.crimson, adv: plusItemsReceived.adv + batch.adv, sauna: plusItemsReceived.sauna + batch.sauna, coupon4x: plusItemsReceived.coupon4x + batch.coupon4x, booster: plusItemsReceived.booster + batch.booster };
      events.push("PLUS 보상 수령");
    }
    releaseExperienceRewards(date, "plus");
    if (inv.blue > 0) { const used = consumeItems("blue", inv.blue, "blue", date); inv.blue -= used; if (used) events.push(`블루베리 ${used}장`); }
    if (inv.mech > 0) { const used = consumeItems("mech", inv.mech, "mech", date); inv.mech -= used; if (used) events.push(`메카베리 ${used}장`); }
    if (inv.potion279 > 0 && rewardReady(date, MAIN_SCHEDULE.attendanceLastUseDay)) { const used = consumeItems("potion279", inv.potion279, "potion", date); inv.potion279 -= used; if (used) events.push(`성장의 비약 ${used}개`); }
    releaseExperienceRewards(date, "other");
    const attendanceOpen = diffDays(date, MAIN_SCHEDULE.attendanceLastUseDay) <= 0;
    const compensationOpen = diffDays(date, MAIN_SCHEDULE.compensationStart) >= 0 && diffDays(date, MAIN_SCHEDULE.compensationLastUseDay) <= 0;

    // 주간 컨텐츠 (목요일, 또는 시작일에 이번 주 분이 남았을 때)
    const weeklyDue = (thursday && d > 0) || (d === 0 && o.routine.weeklyPending && !weeklyPendingUsed);
    if (weeklyDue && level < levelCap) {
      weeklyPendingUsed = true;
      const names = [];
      if (o.routine.weeklyMeasuredPercent > 0) {
        apply(ctx.reqRaw(o.level) * o.routine.weeklyMeasuredPercent / 100, "weekly", date);
        names.push("주간 컨텐츠(직접 입력)");
      } else {
        // 익스트림 몬스터파크에도 몬스터파크 추가 경험치가 붙는다(공식 813, 메이플로드 계산기, 커뮤니티 계산과 일치).
        // 앞 컨텐츠로 레벨이 오르면 다음 컨텐츠는 새 레벨 값을 쓴다(290에서 에픽 던전이 아우룸 레기스로 바뀐다).
        if (o.routine.extreme) { apply(weeklyExtremeRawWithBonus(ctx, level, o.routine.epicMult, argoBonus(date, o.routine.argoMonsterPark)), "extreme", date); names.push("익몬"); }
        // 에픽 던전 추가 경험치는 1배 보상에 한 번만 붙는다: 기본 × (보상 배수 + 추가%). 하루1소재 식.
        if (o.routine.epic && level < levelCap) { apply(weeklyEpicRawWithBonus(ctx, level, o.routine.epicMult, o.routine.epicBonus), "epic", date); names.push("에픽 던전"); }
      }
      if (names.length) events.push(names.join(" · "));
    }

    // 일과
    const dailyDue = d > 0 || (o.routine.todayPending && !todayPendingUsed);
    if (dailyDue && level < levelCap) {
      todayPendingUsed = true;
      if (o.routine.measuredPercentPerDay > 0) {
        apply(ctx.reqRaw(o.level) * o.routine.measuredPercentPerDay / 100, "routine", date);
      } else {
        const sunday = weekday(date) === 0;
        const sundayKind = sunday ? (sundaysSeen < o.routine.specialSundays ? "special" : "normal") : "none";
        if (sunday) sundaysSeen += 1;
        const routineNow = () => ctx.routineRaw({ level, runs: clamp(sunday ? o.routine.sundayRuns : o.routine.runsPerDay, 0, 7), sundayKind, grandis: o.routine.grandis, monsterParkBonusPct: argoBonus(date, o.routine.argoMonsterPark) });
        apply(routineNow().monsterPark, "monsterPark", date);
        // 몬스터파크로 레벨이 오르면 그란디스 일퀘는 새 레벨 값(295에서 기어드락 일퀘가 더해진다)으로 계산한다.
        if (level < levelCap) apply(dailyQuestRawWithBonus(routineNow().grandis, argoBonus(date, o.routine.argoGrandis)), "grandis", date);
      }
    }

    // 사냥: 주간 시간을 하루에 고르게 나눈다(시작일은 일과와 같이 「오늘 일과 남음」일 때만). 30분 한 번 = ctx.huntRaw. 추가 경험치 합계 %는 순수 경험치에 곱한다.
    // PLUS의 4배 쿠폰(30분, 순수 경험치의 3배가 더 붙음)과 VIP 부스터(100초·190마리)는 사냥하는 동안에만 쓸 수 있다.
    const dailyHunt = detectiveDailyPlan(o, ctx, date);
    if (dailyDue && ctx.huntRaw && dailyHunt.sessions > 0 && level < levelCap) {
      const sessions = dailyHunt.sessions;
      const perSessionNow = () => ctx.huntRaw({ level, fieldLevel: ordinaryFieldNow() });
      // PLUS·사과·출석 부스터 모두 추가 경험치만 적용한다. 레벨 차 보정은 없다.
      // 근거: docs/research/magnifier-live-check-2026-10-23.md C절(하루1소재 식·VIP 불꽃 분석).
      const boosterNow = () => (ctx.boosterRaw ? ctx.boosterRaw(ordinaryFieldNow()) : 0) * (1 + o.routine.huntBonusPct / 100);
      const measured = o.routine.huntMeasuredEokPer30Min * 1e8;
      if (measured > 0 || perSessionNow() > 0) {
        const usedSessions = applyUnits(sessions, () => measured > 0 ? measured : perSessionNow() * (1 + o.routine.huntBonusPct / 100), "hunt", date);
        hunting.sessions += usedSessions;
        const boosterRoom = ctx.boosterRaw && ctx.boosterKills > 0 ? sessions * (ctx.boosterUsesPer30Min ?? ((ctx.huntKillsPer30Min || 0) / ctx.boosterKills)) : 0;
        const boosterUsedBefore = huntItemsUsed.booster;
        if (diffDays(date, activePlusDeadline) <= 0) {
          // 레벨 상한에 닿으면 실제로 쓴 만큼만 차감한다(남은 것은 10/21에 소멸로 집계).
          const spend = (key, count, unitRawNow, source) => {
            const used = applyUnits(count, unitRawNow, source, date);
            inv[key] -= used; huntItemsUsed[key] += used;
          };
          spend("coupon4x", Math.min(inv.coupon4x, sessions), () => 3 * perSessionNow(), "coupon4x");
          spend("booster", Math.min(inv.booster, boosterRoom), boosterNow, "booster");
        }
        // 같은 사냥 시간에 부스터를 두 번 넣지 않는다. PLUS/사과(10/21) 뒤 출석(11/18) 순서.
        let boosterRoomLeft = Math.max(0, boosterRoom - (huntItemsUsed.booster - boosterUsedBefore));
        if (compensationOpen && compensationInv.booster > 0) {
          const used = applyUnits(Math.min(compensationInv.booster, boosterRoomLeft), boosterNow, "compensationBooster", date);
          compensationInv.booster -= used; compensationUsed.booster += used; boosterRoomLeft = Math.max(0, boosterRoomLeft - used);
        }
        if (attendanceOpen && attendanceInv.booster > 0) {
          const used = applyUnits(Math.min(attendanceInv.booster, boosterRoomLeft), boosterNow, "attendanceBooster", date);
          attendanceInv.booster -= used; attendanceUsed.booster += used;
        }
      }
    }

    if (dailyDue && date >= MAIN_SCHEDULE.expansionStart && date <= MAIN_SCHEDULE.personalEnd) {
      const mg=o.magnifiers;
      const fieldNow=()=>mg.fieldKey==="same"?level:mg.fieldKey==="direct"&&mg.fieldLevel>0?mg.fieldLevel:huntFieldLevelFor(flame,level);
      const daily = dailyHunt;
      const freeKills = applyUnits(daily.free*mg.killsPerUse,()=>800*mobBaseExp(fieldNow()),"detectiveFreeMagnifier",date);
      if (freeKills > 0) magnifiersUsed.free += 1;
      const boughtKills = applyUnits(daily.bought*mg.killsPerUse,()=>800*mobBaseExp(fieldNow()),"detectiveBoughtMagnifier",date);
      if (boughtKills > 0) magnifiersUsed.bought += Math.ceil(boughtKills / mg.killsPerUse - 1e-9);
      const ordinaryKills = applyUnits(mg.ordinaryPerDay*mg.killsPerUse,()=>10*mobBaseExp(fieldNow())*(1+mg.bonusPct/100),"ordinaryMagnifier",date);
      if (ordinaryKills > 0) magnifiersUsed.ordinary += Math.ceil(ordinaryKills / mg.killsPerUse - 1e-9);
    }
    // 퍼스널 플레임 사냥 → 경험치, 포인트
    if (personalOn && flameSummonable && level < levelCap && flameStock > 0) {
      const perDay = Math.max(0, flame.killsPerWeek) / 7;
      const planned = Math.min(flameStock, perDay);
      // 레벨 상한에 닿으면 그 뒤 마릿수는 잡지 않은 것으로 본다: 재고·처치 수·포인트 모두 실제로 잡은 만큼만.
      const kills = planned > 0 ? applyUnits(planned, flameRawPerKill, "flame", date) : 0;
      if (kills > 0) {
        flameStock -= kills; flameKilled += kills;
        if (week) week.kills += kills;
        expPoints += kills * alloc.exp;
        const made = Math.floor(expPoints / COUPON_POINTS + 1e-9);
        if (made > 0) { expPoints = Math.max(0, expPoints - made * COUPON_POINTS); coupons += made; couponsMade += made; }
      }
    }

    // 퍼스널 보스 미션 (9/24부터, 목요일 초기화 후 아직 안 한 것을 그날 처치)
    if (personalOn && diffDays(date, MAIN_SCHEDULE.bossStart) >= 0) {
      bossState.forEach(b => {
        if (b.done || !(b.raw > 0) || (bossEntry(b.id)?.availableFrom && date < bossEntry(b.id).availableFrom)) return;
        b.done = true; bossClears += 1;
        if (week) week.bosses += 1;
        apply(b.raw, "boss", date);
        events.push(`보스 미션 ${b.name || b.id || ""}`.trim());
      });
    }

    // 교환권 사용 정책
    if (personalOn && coupons > 0) {
      if (personal.couponPolicy === "now" || (personal.couponPolicy === "level290" && level >= 290) || (personal.couponPolicy === "level295" && level >= 295) || date === couponDeadline) { const used = consumeCoupons(date, coupons); if (used > 0) events.push(`교환권 ${used}장`); }
    }
    // 공식 종료일이 지나면 남은 교환권은 사라진다(11/19 02:00 사용 마감을 계산 마지막 날 11/18로 단순화).
    if (date === MAIN_SCHEDULE.personalEnd && coupons > 0) { couponsExpiredByDeadline += coupons; coupons = 0; }

    // 목표 레벨에 닿은 날도 남겨 둔 경험치 보상을 사용한다.
    if (o.rewardHold > 0) {
      releaseExperienceRewards(date, "plus");
      if (inv.potion279 > 0 && rewardReady(date, MAIN_SCHEDULE.attendanceLastUseDay)) { const used = consumeItems("potion279", inv.potion279, "potion", date); inv.potion279 -= used; }
      releaseExperienceRewards(date, "other");
    }

    // 크림슨 모아쓰기
    releaseCrimson(date);

    // PLUS 마감 직후 소멸 집계 (마지막 사용일이 끝난 날)
    if (date === MAIN_SCHEDULE.plusLastUseDay) { expired.crimson += inv.crimson; expired.adv += inv.adv; expired.sauna += inv.sauna; expired.coupon4x += inv.coupon4x; expired.booster += inv.booster; inv.crimson = 0; inv.adv = 0; inv.sauna = 0; inv.coupon4x = 0; inv.booster = 0; }
    if (date === MAIN_SCHEDULE.plusOctoberLastUseDay) { Object.keys(octoberExpired).forEach(key=>{octoberExpired[key]+=inv[key];inv[key]=0;}); }
    if (date === MAIN_SCHEDULE.attendanceLastUseDay) expireAttendance();
    if (date === MAIN_SCHEDULE.compensationLastUseDay) expireCompensation();

    if (week) { week.stockEnd = flameStock; week.levelEnd = level; week.expEnd = level >= levelCap ? 0 : xp / ctx.reqRaw(level) * 100; week.steps = stepsCleared; }
    rows.push({
      date, level, exp: level >= levelCap ? 0 : xp / ctx.reqRaw(level) * 100, progress: position(), steps: stepsCleared,
      flameStock, events, sourceRaw: { ...daySourceRaw }, totalRaw: Object.values(daySourceRaw).reduce((sum, value) => sum + value, 0),
      start: dayStart, levelSources: dayLevelSources, levelUps: dayLevelUps, sourceLevels: daySourceLevels,
    });
  }

  // 마감 후 남은 것
  const couponsExpired = Math.max(0, coupons) + couponsExpiredByDeadline;
  const finalPosition = position();
  const nextStep = table && nextStepIndex < table.steps.length ? table.steps[nextStepIndex] : null;
  let shortfall = null;
  if (nextStep) {
    const remainingRaw = nextStep.level === level ? ctx.reqRaw(level) * (nextStep.exp / 100) - xp
      : (ctx.reqRaw(level) - xp) + (() => { let sum = 0; for (let l = level + 1; l < nextStep.level; l += 1) sum += ctx.reqRaw(l); return sum + ctx.reqRaw(nextStep.level) * nextStep.exp / 100; })();
    shortfall = { index: nextStep.index, level: nextStep.level, exp: nextStep.exp, remainingRaw: Math.max(0, remainingRaw), remainingStepsCount: MISSION_STEPS - stepsCleared };
  }
  if (!personalEverOn && !personalBlocked && personal.enabled) warnings.push("퍼스널이 이 기간에 시작하지 않아 계산에서 제외됐습니다.");

  return {
    start, end, rows, weeks,
    level, exp: level >= levelCap ? 0 : xp / ctx.reqRaw(level) * 100,
    progress: finalPosition, startPosition, atCap: level >= levelCap,
    mission: { requiresTargetInput: Boolean(table?.requiresTargetInput), steps: table ? table.steps : [], stepsCleared, stepsAtStart, newlyCleared: clearedSteps, coins: coinsEarned, totalCoins: Math.min(30, stepsCleared) * COINS_PER_STEP, rewardRaw: missionRewardRaw, nextStep, shortfall, scale: table ? table.scale : 1 },
    flame: {
      killed: flameKilled, overflowLost: flameOverflow, endStock: flameStock, expPoints,
      // 같은 사냥으로 받는 다른 보상. 조각·솔 에르다 기운은 공식 교환 비율(1,500p)로 환산했다.
      shardFragments: flameKilled * alloc.shard / 1500, erdaEnergy: flameKilled * alloc.erda / 1500 * 6,
    },
    coupons: { made: couponsMade, used: couponsUsed, expired: couponsExpired },
    boss: { clears: bossClears },
    items: { crimsonUsed, expired, plusReceived: plusItemsReceived, octoberReceived, octoberExpired, huntItemsUsed, leftover: { ...inv } },
    attendance: { used: attendanceUsed, expired: attendanceExpired, leftover: { ...attendanceInv } },
    compensation: { used: compensationUsed, expired: compensationExpired, leftover: { ...compensationInv } },
    sourceRaw,
    hunting: { ...hunting, hours: hunting.sessions / 2, extraHours: hunting.extraSessions / 2 },
    magnifiers: { ...magnifiersUsed, freeRaw: sourceRaw.detectiveFreeMagnifier || 0 },
    warnings,
  };
}

// ── 시점 비교 ───────────────────────────────────────────────────

export const CRIMSON_HOLD_CANDIDATES = Object.freeze([285, 290, 295]);

function summarize(result) {
  return { level: result.level, exp: result.exp, progress: result.progress, stepsCleared: result.mission.stepsCleared, coins: result.mission.coins };
}

/**
 * 크림슨 사용 시점(즉시 / 285 / 290 / 295까지 모음 / 10/21까지 모음) × 교환권 사용 시점(바로 / 마감 직전)을 모두 돌려
 * 교환권도 290/295에 도달한 뒤 쓰는 경우를 포함한다. 통과 단계 수, 마감 위치 순으로 고른다.
 */
export function analyzeMain(rawInput, ctx) {
  const o = normalizeInput(rawInput, ctx);
  const holdLevels = [0, ...CRIMSON_HOLD_CANDIDATES.filter(l => l > o.level && l < ctx.levelCap), 999];
  const couponPolicies = ["now", ...[290, 295].filter(l => l > o.level && l < ctx.levelCap).map(l => `level${l}`), "end"];
  const options = [];
  for (const crimsonHold of holdLevels) {
    for (const couponPolicy of couponPolicies) {
      const input = { ...o, crimsonHold, personal: { ...o.personal, couponPolicy } };
      const result = simulateMain(input, ctx);
      options.push({ crimsonHold, couponPolicy, result, summary: summarize(result), best: false });
    }
  }
  // 단계 수가 같고 마감 위치 차이가 0.05%p 안쪽이면 모아 쓰는 쪽(크림슨은 늦게, 교환권은 마감 직전)을 고른다.
  // 차이가 이 정도면 계산 오차 안이고, 모아 두면 쓸 곳을 나중에 바꿀 수 있어 몰아쓰기를 기본으로 본다(대표 지시 2026-10-04).
  // 먼저 가장 좋은 결과(단계 수, 그다음 위치)를 구하고, 그 위치에서 0.05%p 안쪽인 후보들 중에서만 늦게 쓰는 쪽을 고른다.
  // 후보끼리 차례로 비교하면 작은 차이가 쌓여 가장 좋은 후보보다 0.05%p 넘게 낮은 것이 뽑힐 수 있다.
  const TIE = 0.0005;
  const topSteps = Math.max(...options.map(option => option.summary.stepsCleared));
  const finalists = options.filter(option => option.summary.stepsCleared === topSteps);
  const topProgress = Math.max(...finalists.map(option => option.summary.progress));
  const near = finalists.filter(option => topProgress - option.summary.progress <= TIE);
  let best = near[0];
  near.forEach(option => {
    if (option.crimsonHold !== best.crimsonHold) { if (option.crimsonHold > best.crimsonHold) best = option; return; }
    const couponOrder = policy => ({ now: 0, level290: 1, level295: 2, end: 3 })[policy];
    if (couponOrder(option.couponPolicy) > couponOrder(best.couponPolicy)) best = option;
  });
  best.best = true;
  const immediate = options.find(option => option.crimsonHold === 0 && option.couponPolicy === "now") || options[0];
  const chosenHold = o.crimsonPlan === "auto" ? best.crimsonHold : o.crimsonPlan;
  const chosenPolicy = o.couponPlan === "auto" ? best.couponPolicy : o.couponPlan;
  const chosen = options.find(option => option.crimsonHold === chosenHold && option.couponPolicy === chosenPolicy) || best;
  return {
    best, chosen, options, immediate,
    gainProgress: (best.summary.progress - immediate.summary.progress) * 100,
    gainSteps: best.summary.stepsCleared - immediate.summary.stepsCleared,
  };
}

// ── 패스 등급과 지정 시점 비교 ────────────────────────────────────

export const PLUS_TIERS = Object.freeze(["free", "premium", "prime"]);
export const PLUS_PREMIUM_CASH = 29_800;
export const PLUS_PRIME_CASH = 39_800;
// 프라임은 프리미엄을 먼저 사야 해서 프라임까지 가려면 두 상품을 모두 산다.
export const plusTierCash = (tier, ownedTier = "free") => {
  const rank = tier => PLUS_TIERS.indexOf(tier);
  let cash = 0;
  if (rank(tier) >= 1 && rank(ownedTier) < 1) cash += PLUS_PREMIUM_CASH;
  if (rank(tier) >= 2 && rank(ownedTier) < 2) cash += PLUS_PRIME_CASH;
  return cash;
};

/**
 * 지금 등급에서 한 단계 이상 올릴 때의 결과를 비교한다.
 * 이미 받은 레벨의 위 등급 보상은 구매하는 순간 받을 수 있다고 본다(공식 문구는 효과 적용 기간만 밝힌다).
 */
export function compareTiers(rawInput, ctx) {
  const o = normalizeInput(rawInput, ctx);
  const owned = PLUS_TIERS.includes(o.plus.tier) ? o.plus.tier : "free";
  // extra는 이미 받은 현재 등급 레벨에서 업그레이드로 더 받는 몫이다. 이후 열리는 보상은 포함하지 않는다.
  const claimed = Math.floor(clamp(o.plus.claimedLevels?.[owned] ?? o.plus.claimedLevel, 0, PLUS_MAX_LEVEL));
  const rows = [];
  for (const tier of PLUS_TIERS) {
    if (PLUS_TIERS.indexOf(tier) < PLUS_TIERS.indexOf(owned)) continue;
    const extra = { crimson: 0, adv: 0, sauna: 0, coupon4x: 0, booster: 0 };
    if (o.plus.enabled && diffDays(MAIN_SCHEDULE.plusLastUseDay, o.start) >= 0) {
      for (let l = 1; l <= claimed; l += 1) {
        const have = ctx.plusReward(l, owned);
        const want = ctx.plusReward(l, tier);
        Object.keys(extra).forEach(key => { extra[key] += Math.max(0, (want[key] || 0) - (have[key] || 0)); });
      }
    }
    const items = { ...o.items };
    if (!o.plus.claimedLevels) Object.keys(extra).forEach(key => { items[key] = (items[key] || 0) + extra[key]; });
    const input = { ...o, plus: { ...o.plus, tier }, items };
    const analysis = analyzeMain(input, ctx);
    rows.push({ tier, cash: plusTierCash(tier, owned), extra, summary: analysis.chosen.summary, analysis });
  }
  const base = rows[0];
  rows.forEach(row => {
    row.gainProgress = (row.summary.progress - base.summary.progress) * 100;
    row.gainSteps = row.summary.stepsCleared - base.summary.stepsCleared;
  });
  return rows;
}

/**
 * 커스텀 포인트 3개를 퍼스널 EXP에 0~3개 주는 네 가지를 비교한다(나머지는 솔 에르다 조각).
 * 추천은 통과 단계가 가장 많은 것 가운데 EXP에 가장 적게 준 것: 30단계를 어차피 넘는 사람은 조각 3,
 * 못 넘는 사람은 넘을 수 있는 만큼만 EXP에 준다. 게임에서는 배분을 초기화해 다시 정할 수 있지만 여기서는 끝까지 같은 배분으로 본다.
 */
export function compareAlloc(rawInput, ctx) {
  const o = normalizeInput(rawInput, ctx);
  if (!o.personal.enabled) return [];
  const rows = [0, 1, 2, 3].map(exp => {
    const alloc = { shard: 3 - exp, exp, erda: 0 };
    const analysis = analyzeMain({ ...o, personal: { ...o.personal, flame: { ...o.personal.flame, alloc } } }, ctx);
    const result = analysis.chosen.result;
    return { alloc, summary: analysis.chosen.summary, couponsMade: result.coupons.made, shardFragments: result.flame.shardFragments, flameKilled: result.flame.killed, recommended: false };
  });
  const topSteps = Math.max(...rows.map(row => row.summary.stepsCleared));
  const pick = rows.find(row => row.summary.stepsCleared === topSteps);
  pick.recommended = true;
  return rows;
}

/** 아직 지정하지 않은 사용자의 지정일 후보 비교: 오늘, 다음 목요일, 그다음 목요일. */
export function compareDesignation(rawInput, ctx) {
  const o = normalizeInput(rawInput, ctx);
  if (o.personal.designated) return [];
  const first = diffDays(o.start, MAIN_SCHEDULE.personalStart) < 0 ? MAIN_SCHEDULE.personalStart : o.start;
  const dates = [first];
  let d = addDay(first, 1);
  while (dates.length < 3 && diffDays(d, o.end) <= 0) {
    if (weekday(d) === 4) dates.push(d);
    d = addDay(d, 1);
  }
  return dates.map(designDate => {
    const input = { ...o, personal: { ...o.personal, designDate } };
    const result = simulateMain(input, ctx);
    return { designDate, summary: summarize(result), flameKilled: result.flame.killed, result };
  });
}
