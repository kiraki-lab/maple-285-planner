import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  addDay,
  analyzeMain,
  bossCommunityPreset,
  bossCutoffFor,
  replaceBossSelection,
  bossListWeeklyRaw,
  bossPreset,
  flameModelRaw,
  buildMissionTable,
  compareAlloc,
  compareDesignation,
  huntFieldLevelFor,
  recommendedFieldLevel,
  compareTiers,
  couponRawForLevel,
  defaultMainInput,
  diffDays,
  detectiveDailyPlan,
  FLAME_STOCK_CAP,
  FLAME_WEEKLY_ADD,
  MAIN_SCHEDULE,
  MISSION_STEPS,
  missionCoinsThroughDay,
  normalizeInput,
  plusUnlockedLevel,
  plusLevelSchedule,
  octoberPlusTierOptions,
  octoberPlusRewardLines,
  simulateMain,
  stepRawForLevel,
  stepRewardRawForLevel,
  stepRewardRawForTarget,
} from "../lib/main-planner.mjs";
import { createMainContext } from "./before-818-context.mjs";
import { MOB_BASE_EXP, PERSONAL_BOSS_TABLE } from "../lib/personal-data.mjs";
import { ownedRewardInventory } from "../lib/owned-rewards.mjs";

test("즉시 아이템 환산은 10월 보유분을 읽고 날짜가 다른 회차·만료 보상을 섞지 않는다", () => {
  const input = defaultMainInput("2026-10-21");
  input.items = { crimson: 2, adv: 100, sauna: 1, mech: 3, blue: 4, potion279: 0 };
  input.plusOctober.items = { crimson: 5, adv: 200, sauna: 2 };
  input.attendance = { adv: 300, sauna: 3, potion269: 1, potion279: 2 };
  input.compensation = { adv: 400 };
  const before = structuredClone(input);
  assert.deepEqual(ownedRewardInventory(input), { crimson: 2, adv: 800, sauna: 4, mech: 3, blue: 4, potion269: 1, potion279: 2 });
  assert.deepEqual(input, before, "환산이 입력·저장 재고를 바꾸지 않는다");
  for (const start of ["2026-10-22", "2026-11-18"]) {
    input.start = start;
    assert.deepEqual(ownedRewardInventory(input), { crimson: 5, adv: 500, sauna: 5, mech: 3, blue: 4, potion269: 1, potion279: 2 });
  }
  input.plusOctober.enabled = false;
  assert.equal(ownedRewardInventory(input).crimson, 5, "자동 수령을 꺼도 이미 보유한 수량은 쓸 수 있다");
  input.start = "2026-11-19";
  assert.deepEqual(ownedRewardInventory(input), { crimson: 0, adv: 0, sauna: 0, mech: 3, blue: 4, potion269: 0, potion279: 0 });
});

test("10월 크림슨 마지막 날 사용은 11/18에 한 번만 소비한다", () => {
  const input = rewardOnly("2026-10-22", 285, 0);
  input.end = "2026-11-18";
  input.plusOctober.items.crimson = 2;
  input.crimsonHold = 999;
  const result = simulateMain(input, createMainContext());
  const uses = result.rows.filter(row => row.events.some(event => event.includes("크림슨")));
  assert.deepEqual(uses.map(row => row.date), ["2026-11-18"]);
  assert.equal(result.items.crimsonUsed, 2);
  assert.equal(result.items.octoberExpired.crimson, 0);
});


// 필요 경험치는 app/page.tsx 의 표를 그대로 옮긴 값이다. 표가 바뀌면 아래 연동 테스트가 먼저 깨진다.
const REQ = {
  280: 33_647_601_750_165, 281: 37_012_361_925_181, 282: 40_713_598_117_699, 283: 44_784_957_929_468, 284: 49_263_453_722_414,
  285: 99_512_176_519_276, 286: 109_463_394_171_203, 287: 120_409_733_588_323, 288: 132_450_706_947_155, 289: 145_695_777_641_870,
  290: 294_305_470_836_577, 291: 323_736_017_920_234, 292: 356_109_619_712_257, 293: 391_720_581_683_482, 294: 430_892_639_851_830,
  295: 870_403_132_500_696,
  296: 957_443_445_750_765, 297: 1_053_187_790_325_840, 298: 1_158_506_569_358_420, 299: 1_737_759_854_037_630,
};
// 일과·아이템은 단순한 상수로 둔 시험용 표다. 이 테스트는 엔진의 규칙(일정, 상한, 단계 판정)만 확인한다.
const makeCtx = (overrides = {}) => ({
  levelCap: 296,
  reqRaw: level => REQ[level],
  routineRaw: ({ runs, grandis, sundayKind }) => ({
    monsterPark: runs * 150e9 * (sundayKind === "normal" ? 1.5 : sundayKind === "special" ? 4 : 1),
    grandis: grandis ? 170e9 : 0,
  }),
  weeklyRaw: ({ epicMult }) => ({ extreme: 1.0e12, epic: 1.2e12 * epicMult }),
  itemRaw: (type, level) => ({ crimson: REQ[level] * 0.05, adv: REQ[level] * 0.0001, sauna: REQ[level] * 0.0035, mech: REQ[level] * 0.045, blue: REQ[level] * 0.02, potion279: REQ[level] * 0.4 })[type] || 0,
  plusReward: (level, tier) => {
    const free = { 1: { crimson: 1 }, 2: { sauna: 0.5 }, 4: { adv: 100 }, 5: { sauna: 0.5 }, 7: { adv: 100 }, 8: { sauna: 0.5 }, 10: { adv: 300 } };
    const premium = { 2: { crimson: 1 }, 4: { adv: 1500 }, 5: { crimson: 2 }, 7: { adv: 1500 }, 8: { crimson: 2 }, 10: { adv: 1500 } };
    const prime = { 2: { adv: 3000 }, 3: { crimson: 3 }, 5: { adv: 3000 }, 6: { crimson: 4 }, 8: { adv: 3000 }, 10: { crimson: 4 } };
    const total = { crimson: 0, adv: 0, sauna: 0 };
    const add = row => Object.entries(row || {}).forEach(([k, v]) => { total[k] += v; });
    add(free[level]);
    if (tier !== "free") add(premium[level]);
    if (tier === "prime") add(prime[level]);
    return total;
  },
  ...overrides,
});
const ctx = makeCtx();

test('비교용 쿠폰·도핑은 플래너의 기간 사냥과 보유 4배 쿠폰을 중복 가산하지 않는다', () => {
  const input=defaultMainInput('2026-10-09');
  input.items.coupon4x=4;
  const real=createMainContext(), before=simulateMain(input,real);
  assert.ok(before.sourceRaw.coupon4x>0);
  for(const coupon of [200,300]){
    input.efficiency={bonus:coupon+120,doping:{coupon,extra:70,potion:20,ring:0,pendant:true,title:false,other:0}};
    const after=simulateMain(input,real);
    assert.deepEqual(after.sourceRaw,before.sourceRaw);
    assert.deepEqual(after.items.huntItemsUsed,before.items.huntItemsUsed);
    assert.equal(after.level,before.level);assert.equal(after.exp,before.exp);
    assert.equal(input.routine.huntBonusPct,300);
  }
});

test("PLUS는 지금 레벨과 750포인트 이월로 올라가며 시작 주 추가분은 따로 센다", () => {
  const plan = plusLevelSchedule({ enabled: true, currentLevel: 2, levelPoints: 500, weeklyPoints: 1000, thisWeekRemaining: 250 }, "2026-10-09");
  assert.deepEqual(plan, [
    { date: "2026-10-09", level: 2, levelPoints: 500 },
    { date: "2026-10-14", level: 3, levelPoints: 0 },
    { date: "2026-10-15", level: 4, levelPoints: 250 },
  ]);
  // 749+1은 마지막 수요일에도 Lv.10이 된다. 10/22에는 새 보상이 없다.
  assert.deepEqual(plusLevelSchedule({ enabled: true, currentLevel: 9, levelPoints: 749, weeklyPoints: 0, thisWeekRemaining: 1 }, "2026-10-21"), [{ date: "2026-10-21", level: 10, levelPoints: 0 }]);
  assert.deepEqual(plusLevelSchedule({ enabled: true, currentLevel: 9, levelPoints: 749, weeklyPoints: 2500, thisWeekRemaining: 1 }, "2026-10-22"), []);
  assert.deepEqual(plusLevelSchedule({ enabled: false, currentLevel: 10, weeklyPoints: 2500 }, "2026-10-09"), []);
});

test("PLUS 진행도가 낮으면 못 연 레벨의 보상을 지급하지 않는다", () => {
  const input = isolated();
  Object.assign(input, { start: "2026-10-09", end: "2026-10-21" });
  input.plus = { enabled: true, tier: "free", currentLevel: 2, claimedLevel: 2, levelPoints: 500, weeklyPoints: 1000, thisWeekRemaining: 250 };
  const r = simulateMain(input, createMainContext());
  assert.deepEqual(r.items.plusReceived, { crimson: 0, adv: 100, sauna: 0, coupon4x: 0, booster: 0 });
  assert.ok(r.sourceRaw.adv > 0);
  input.plus = { ...input.plus, tier: "prime", currentLevel: 0, claimedLevel: 0, levelPoints: 0, weeklyPoints: 0, thisWeekRemaining: 0 };
  assert.deepEqual(simulateMain(input, createMainContext()).items.plusReceived, { crimson: 0, adv: 0, sauna: 0, coupon4x: 0, booster: 0 });
});

test("PLUS 등급 비교는 실제로 받은 레벨까지만 위 등급 보상을 더한다", () => {
  const input = isolated();
  input.plus = { enabled: true, tier: "free", currentLevel: 2, claimedLevel: 2, levelPoints: 0, weeklyPoints: 0, thisWeekRemaining: 0 };
  const rows = compareTiers(input, createMainContext());
  assert.deepEqual(rows[1].extra, { crimson: 1, adv: 0, sauna: 0, coupon4x: 0, booster: 10 });
  assert.deepEqual(rows[2].extra, { crimson: 1, adv: 3000, sauna: 0, coupon4x: 2, booster: 10 });
});

test("PLUS와 두 목표 입력도 숫자 문자열·범위를 정리하고 받은 레벨은 지금 레벨을 넘지 않는다", () => {
  const r = normalizeInput({ start: "2026-10-09", plus: { currentLevel: "2", claimedLevel: "10", levelPoints: "900", weeklyPoints: "3000", thisWeekRemaining: "-10" }, personal: { mission: { intervalEnabled: true, secondTarget: { level: "290", exp: "91.978" } } } }, ctx);
  assert.deepEqual(r.plus, { enabled: true, tier: "free", currentLevel: 2, claimedLevel: 2, levelPoints: 749, weeklyPoints: 2500, thisWeekRemaining: 0 });
  assert.deepEqual(r.personal.mission.secondTarget, { level: 290, exp: 91.978 });
  assert.equal(normalizeInput({ plus: { currentLevel: 10, levelPoints: 749 } }, ctx).plus.levelPoints, 0);
  assert.equal(normalizeInput({ personal: { mission: { secondTarget: null } } }, ctx).personal.mission.secondTarget, null);
});

test("두 대표 사례: 원본 아이템 정수로 바로잡아도 10월 보상을 더하면 40·21단계를 지난다", () => {
  const real = createMainContext();
  const main = defaultMainInput("2026-10-09"); main.routine.huntHoursPerWeek=4; // 이전 주4시간 사례 보존
  const a = analyzeMain(main, real).best.summary;
  assert.equal(a.level, 290);
  assert.ok(Math.abs(a.exp - 44.250828562598585) < 1e-9);
  assert.equal(a.stepsCleared, 40);
  Object.assign(main, { level: 286, exp: 68 }); main.plus.tier = "free";
  main.personal.mission = { ...main.personal.mission, stepsDone: 4, nextTarget: { level: 286, exp: 69.714 }, nextRewardPct: 1.888 };
  const b = analyzeMain(main, real).best.summary;
  assert.equal(b.level, 288);
  assert.ok(Math.abs(b.exp - 30.59023919965694) < 1e-9);
  assert.equal(b.stepsCleared, 21);
});

test("직접 옮긴 두 목표의 경험치 간격을 반복한다: 290레벨 4.178%p", () => {
  const r = buildMissionTable({ mode: "screen", stepsDone: 0, nextTarget: { level: 290, exp: 87.8 }, secondTarget: { level: 290, exp: 91.978 }, intervalEnabled: true, nextRewardPct: 0.819 }, createMainContext());
  assert.equal(r.steps[0].exp, 87.8);
  assert.ok(Math.abs(r.steps[1].exp - 91.978) < 1e-9);
  assert.ok(Math.abs(r.steps[2].exp - 96.156) < 1e-9);
  assert.ok(Math.abs(r.intervalRaw - 12_296_082_571_552.2) < 1);
});

test("레벨을 넘는 두 목표는 양쪽 필요 경험치를 더해 잇는다", () => {
  const r = buildMissionTable({ mode: "screen", stepsDone: 25, nextTarget: { level: 289, exp: 99 }, secondTarget: { level: 290, exp: 1 }, intervalEnabled: true }, createMainContext());
  assert.ok(Math.abs(r.intervalRaw - 4_400_012_484_784.47) < 1);
  assert.equal(r.steps[1].level, 290);
  assert.ok(Math.abs(r.steps[1].exp - 1) < 1e-9);
  assert.ok(Math.abs(r.steps[2].exp - 2.495049504950495) < 1e-9);
  assert.ok(Math.abs(r.steps[3].exp - 3.99009900990099) < 1e-9);
});

test("원문 캐릭터 표 다섯 개의 첫 두 목표를 직접 입력하면 그대로 재현한다", () => {
  const { samples } = JSON.parse(readFileSync(new URL("../docs/research/maple-ai-mission-samples.json", import.meta.url), "utf8"));
  assert.equal(samples.length, 5);
  for (const sample of samples) {
    assert.equal(sample.stages.length, 30);
    const [first, second] = sample.stages;
    const r = buildMissionTable({ mode: "screen", stepsDone: 0, nextTarget: { level: first.level, exp: first.percent }, secondTarget: { level: second.level, exp: second.percent }, intervalEnabled: true }, createMainContext());
    assert.ok(Math.abs(r.steps[0].exp - first.percent) < 1e-8);
    assert.equal(r.steps[1].level, second.level);
    assert.ok(Math.abs(r.steps[1].exp - second.percent) < 1e-8);
  }
});

test("두 목표 입력을 끄거나 잘못 넣으면 자동 간격을 유지하고 입력 오류만 알린다", () => {
  const mission = { mode: "screen", stepsDone: 25, nextTarget: { level: 289, exp: 99 }, nextRewardPct: 1.472 };
  const automatic = buildMissionTable(mission, ctx);
  assert.deepEqual(buildMissionTable({ ...mission, secondTarget: { level: 290, exp: 1 }, intervalEnabled: false }, ctx).steps, automatic.steps);
  for (const secondTarget of [{ level: 289, exp: 99 }, { level: 288, exp: 90 }]) {
    const r = buildMissionTable({ ...mission, intervalEnabled: true, secondTarget }, ctx);
    assert.deepEqual(r.steps, automatic.steps);
    assert.match(r.warnings[0], /그다음 목표는 다음 목표보다 뒤/);
  }
  const capped = buildMissionTable({ mode: "screen", stepsDone: 27, nextTarget: { level: 295, exp: 99 }, secondTarget: { level: 295, exp: 99.9 }, intervalEnabled: true }, ctx);
  assert.equal(capped.steps.length, 2);
  assert.equal(capped.steps.at(-1).index, 29);
  assert.match(capped.warnings[0], /30단계부터/);
});

// 9/17 본섭에서 지정한 287레벨·20.162% 캐릭터의 30단계 표 (게시자 표 + 화면 캡처). 08a 조사 원문 §1.
const SAMPLE_TARGETS = [
  [287, 29.741], [287, 39.321], [287, 48.900], [287, 58.480], [287, 68.060], [287, 77.639], [287, 87.219], [287, 96.799],
  [288, 5.870], [288, 14.685], [288, 23.501], [288, 32.316], [288, 41.132], [288, 49.948], [288, 58.763], [288, 67.579], [288, 76.394], [288, 85.210], [288, 94.026],
  [289, 2.611], [289, 10.712], [289, 18.813], [289, 26.914], [289, 35.015], [289, 43.115], [289, 51.216], [289, 59.317], [289, 67.418], [289, 75.519], [289, 83.620],
];
const SAMPLE_REWARD_RAW = [...Array(8).fill(2_093_653_887_402), ...Array(11).fill(2_120_693_506_122), ...Array(11).fill(2_144_810_694_332)];
const coord = (level, exp) => level + exp / 100;

test("성장 미션 단계 크기는 레벨마다 한 값이고 290에서 뛴다", () => {
  assert.ok(Math.abs(stepRawForLevel(287) - 11.5349e12) < 1e6);
  for (let level = 285; level < 289; level += 1) assert.ok(stepRawForLevel(level + 1) > stepRawForLevel(level), `${level}→${level + 1} 단계 크기가 늘어야 한다`);
  const jump = stepRawForLevel(290) / stepRawForLevel(289);
  assert.ok(jump > 1.2 && jump < 1.3, `290 구간 점프 ${jump.toFixed(3)}`);
  assert.ok(stepRawForLevel(295) > stepRawForLevel(290));
});

test("모형이 본섭 287레벨 사례의 30개 목표와 보상을 재현한다 (모형을 맞춘 표본이라 독립 검증은 아니다)", () => {
  const built = buildMissionTable({ mode: "model", designLevel: 287, designExp: 20.162, stepsDone: 0 }, ctx);
  assert.equal(built.steps.length, MISSION_STEPS);
  built.steps.slice(0, 30).forEach(step => {
    const [level, exp] = SAMPLE_TARGETS[step.index - 1];
    const errorPoints = Math.abs(coord(step.level, step.exp) - coord(level, exp)) * 100;
    assert.ok(errorPoints < 0.02, `${step.index}단계 목표 오차 ${errorPoints.toFixed(4)}%p`);
    const rewardError = Math.abs(step.rewardRaw / SAMPLE_REWARD_RAW[step.index - 1] - 1);
    assert.ok(rewardError < 0.002, `${step.index}단계 보상 오차 ${(rewardError * 100).toFixed(3)}%`);
  });
});

test("화면 입력 방식은 1단계 목표와 보상만으로 나머지 단계를 잇는다", () => {
  const rewardPct = SAMPLE_REWARD_RAW[0] / REQ[287] * 100;
  const built = buildMissionTable({ mode: "screen", stepsDone: 0, nextTarget: { level: 287, exp: 29.741 }, nextRewardPct: rewardPct }, ctx);
  assert.equal(built.steps.length, MISSION_STEPS);
  built.steps.slice(0, 30).forEach(step => {
    const [level, exp] = SAMPLE_TARGETS[step.index - 1];
    assert.ok(Math.abs(coord(step.level, step.exp) - coord(level, exp)) * 100 < 0.2, `${step.index}단계`);
  });
  // 13단계까지 끝낸 사용자는 14단계부터 받는다.
  const mid = buildMissionTable({ mode: "screen", stepsDone: 13, nextTarget: { level: 288, exp: 49.948 }, nextRewardPct: 1.601 }, ctx);
  assert.equal(mid.steps[0].index, 14);
  assert.equal(mid.steps.at(-1).index, 45);
  assert.equal(buildMissionTable({ mode: "screen", stepsDone: 30, nextTarget: { level: 289, exp: 83.62 }, nextRewardPct: 1.4 }, ctx).requiresTargetInput, true);
});

test("9/11 테섭 표본 285 이상 6개를 0.007레벨 안쪽으로 맞춘다", () => {
  const samples = [[285, 71.5, 288.6561], [286, 0, 288.8775], [290, 6.3, 291.51851], [291, 0, 292.34842], [293, 8.4, 294.22975], [294, 0, 295.0401]];
  samples.forEach(([level, exp, target]) => {
    const built = buildMissionTable({ mode: "model", designLevel: level, designExp: exp, stepsDone: 0 }, ctx);
    const last = built.steps[29];
    assert.ok(Math.abs(coord(last.level, last.exp) - target) < 0.007, `${level}/${exp}% 30단계 ${coord(last.level, last.exp).toFixed(4)} vs ${target}`);
  });
});

test("단계 보상은 레벨의 몬스터 기본 경험치 × 502,828.8이다 (본섭 화면 네 레벨)", () => {
  // 본섭 화면의 보상 원값. 286은 대표 캐릭터(286레벨 지정), 287~289는 9/17 지정 287레벨 캐릭터.
  const screen = { 286: 2_066_779_207_004, 287: 2_093_653_887_402, 288: 2_120_693_506_122, 289: 2_144_810_694_332 };
  Object.entries(screen).forEach(([level, rawReward]) => {
    const multiple = rawReward / MOB_BASE_EXP[level];
    assert.ok(Math.abs(multiple - 502_828.8) < 0.02, `${level}레벨 배수 ${multiple}`);
    assert.ok(Math.abs(stepRewardRawForLevel(Number(level)) - rawReward) / rawReward < 1e-7);
  });
  // 커뮤니티 296레벨 계산의 보상 0.300%(필요 경험치 957.54조 기준)도 같은 배수의 반올림 범위다.
  const req296 = 2.5911e12 / 0.002706;
  assert.ok(Math.abs(stepRewardRawForLevel(296) / req296 * 100 - 0.300) < 0.0005);
  // 단계표의 보상은 이 값을 그대로 쓴다.
  const built = buildMissionTable({ mode: "model", designLevel: 290, designExp: 6.3, stepsDone: 0 }, ctx);
  built.steps.forEach(step => assert.equal(step.rewardRaw, stepRewardRawForLevel(step.level, step.index)));
});

test("단계 간격은 구간마다 몬스터 기본 경험치의 배수다", () => {
  const multiple = level => stepRawForLevel(level) / MOB_BASE_EXP[level];
  // 286~289 실측 간격은 배수 2,766,980~2,772,069
  [286, 287, 288, 289].forEach(level => assert.ok(multiple(level) > 2_766_000 && multiple(level) < 2_773_000, `${level}: ${multiple(level)}`));
  assert.ok(Math.abs(multiple(285) - 2_779_473) < 1);
  // 290~294는 레벨별 배수(본섭 단계표 역산, 294는 추정). 293레벨 연속 목표 간격 3.886571%p 를 재현한다.
  Object.entries({ 290: 3_072_742, 291: 3_069_898, 292: 3_066_893, 293: 3_063_910, 294: 3_061_178 }).forEach(([level, expected]) => assert.ok(Math.abs(multiple(Number(level)) - expected) < 1, level));
  assert.ok(Math.abs(stepRawForLevel(293) / 391_721_000_000_000 * 100 - 3.886571) < 0.0005);
  assert.ok(Math.abs(stepRawForLevel(292) / 356_110_000_000_000 * 100 - 4.226714) < 0.0005);
  assert.ok(Math.abs(multiple(295) - 3_123_334) < 1);
  Object.entries({ 296: 3_120_168, 297: 3_114_999, 298: 3_110_978 }).forEach(([level, expected]) => assert.ok(Math.abs(multiple(Number(level)) - expected) < 1, level));
  Object.entries({280:2_747_299,281:2_745_798,282:2_744_431,283:2_742_883,284:2_730_206}).forEach(([level,expected])=>assert.ok(Math.abs(multiple(Number(level))-expected)<1));
  // 커뮤니티 296레벨 계산의 단계 간격 1.861%
  const req296 = 2.5911e12 / 0.002706;
  assert.ok(Math.abs(stepRawForLevel(296) / req296 * 100 - 1.861) < 0.0005);
  // 이전 모형은 295에서 간격이 뛰지 않아 295 이상 목표를 약 11% 가깝게 잡았다.
  assert.ok(stepRawForLevel(295) / stepRawForLevel(294) > 1.13);
});

test("본섭 286레벨 캐릭터의 미션 화면을 다음 목표 하나로 재현한다 (5~9단계, 30단계)", () => {
  const real = createMainContext();
  // 화면: 4단계 완료, 5단계 목표 286·69.714%(보상 1.888%), 6·7단계 80.123%·90.532%, 8·9단계 287·0.866%·10.446%, 30단계 289·2.496%
  const built = buildMissionTable({ mode: "screen", stepsDone: 4, nextTarget: { level: 286, exp: 69.714 }, nextRewardPct: 1.888 }, real);
  const at = index => built.steps.find(step => step.index === index);
  const expected = { 5: [286, 69.714], 6: [286, 80.123], 7: [286, 90.532], 8: [287, 0.866], 9: [287, 10.446], 30: [289, 2.496] };
  Object.entries(expected).forEach(([index, [level, exp]]) => {
    const step = at(Number(index));
    assert.equal(step.level, level, `${index}단계 레벨`);
    assert.ok(Math.abs(step.exp - exp) < 0.01, `${index}단계 ${step.exp.toFixed(3)}% vs 화면 ${exp}%`);
  });
  assert.equal(built.steps.length, 41);
  assert.equal(built.scale, 1, "화면 보상 %의 반올림 차이로는 보상을 조정하지 않는다");
  assert.equal(built.warnings.length, 0);
  // 보상: 화면 5단계 2조 667억 7920만 7004, 8단계 2조 936억 5388만 7402, 30단계 2조 1448억 1069만 4332
  assert.ok(Math.abs(at(8).rewardRaw - 2_093_653_887_402) / 2_093_653_887_402 < 1e-7);
  assert.ok(Math.abs(at(30).rewardRaw - 2_144_810_694_332) / 2_144_810_694_332 < 1e-7);
  assert.ok(Math.abs(at(5).rewardRaw - 2_066_779_207_004) / 2_066_779_207_004 < 2e-4, "5단계는 입력한 % 그대로(반올림 오차)");
});

test("입력한 보상이 표와 크게 다르면 입력값 쪽으로 맞추고 알린다", () => {
  const real = createMainContext();
  const built = buildMissionTable({ mode: "screen", stepsDone: 4, nextTarget: { level: 286, exp: 69.714 }, nextRewardPct: 2.5 }, real);
  assert.ok(built.scale > 1.3);
  assert.ok(built.warnings.some(text => text.includes("입력한 단계 보상이 표")));
  const sixth = built.steps.find(step => step.index === 6);
  assert.ok(Math.abs(sixth.exp - 80.123) < 0.01, "목표 위치는 표의 간격 그대로");
  assert.ok(Math.abs(sixth.rewardRaw / stepRewardRawForLevel(286) - built.scale) < 1e-9);
});

const baseInput = (patch = {}) => {
  const input = defaultMainInput("2026-10-04");
  input.routine.dailyTenThousand = false; // 이 묶음은 기존 일과량을 고정해 다른 현상만 검사한다.
  input.plusOctober.enabled = false; input.magnifiers.detectiveFree = false;
  // 이 묶음의 테스트는 교환권이 쌓이는 배분(EXP 3)을 전제로 한다. 기본값은 조각 3이다.
  return { ...input, ...patch, personal: { ...input.personal, ...(patch.personal || {}), flame: { ...input.personal.flame, alloc: { shard: 0, exp: 3, erda: 0 }, ...(patch.personal?.flame || {}) } } };
};

test("플레임 보유량은 36,000을 넘지 않고 넘친 만큼 소실로 센다", () => {
  const result = simulateMain(baseInput({ personal: { flame: { stock: 36_000, killsPerWeek: 0 } } }), ctx);
  result.rows.forEach(row => assert.ok(row.flameStock <= FLAME_STOCK_CAP + 1e-9));
  // 10/8, 10/15, ... 11/12 목요일 6번. 사냥을 안 하니 매번 24,000이 통째로 소실된다.
  assert.equal(result.flame.overflowLost, 6 * FLAME_WEEKLY_ADD);
  assert.equal(result.flame.killed, 0);
});

test("매주 24,000마리를 고르게 잡으면 소실이 없다", () => {
  const result = simulateMain(baseInput(), ctx);
  assert.equal(result.flame.overflowLost, 0);
  assert.ok(result.flame.killed > 100_000);
});

test("퍼스널 원천은 지정 전에는 0이고 지정일부터 돈다", () => {
  const input = baseInput({ personal: { designated: false, designDate: "2026-10-08", mission: { designLevel: 288, designExp: 45 } } });
  const result = simulateMain(input, ctx);
  const before = result.rows.filter(row => diffDays(row.date, "2026-10-08") < 0);
  assert.ok(before.length > 0);
  before.forEach(row => assert.equal(row.steps, 0));
  assert.ok(result.flame.killed > 0);
  // 10/8 이전 주에는 플레임이 없어야 하므로 첫 주(10/4~10/7)에 사냥한 마리 수는 0이다.
  assert.equal(result.weeks[0].kills, 0);
  assert.ok(result.weeks.find(week => week.start === "2026-10-08").kills > 0);
});

test("마감일 뒤에는 단계 보상을 주지 않는다", () => {
  const early = simulateMain(baseInput({ end: "2026-10-10" }), ctx);
  early.mission.newlyCleared.forEach(step => assert.ok(diffDays(step.date, "2026-10-10") <= 0));
  const full = simulateMain(baseInput(), ctx);
  assert.ok(full.mission.stepsCleared >= early.mission.stepsCleared);
  assert.ok(full.mission.coins >= early.mission.coins);
});

test("단계 보상으로 들어온 경험치가 새로 넘은 단계 보상의 합과 같고 코인은 단계당 1,000이다", () => {
  const result = simulateMain(baseInput(), ctx);
  assert.ok(result.mission.newlyCleared.length >= 5, "시험이 의미 있으려면 여러 단계를 넘어야 한다");
  const table = buildMissionTable(baseInput().personal.mission, ctx).steps;
  const expected = result.mission.newlyCleared.reduce((sum, step) => sum + table.find(row => row.index === step.index).rewardRaw, 0);
  assert.ok(Math.abs(result.sourceRaw.missionReward - expected) / expected < 1e-9);
  assert.equal(result.mission.coins, result.mission.newlyCleared.filter(step => step.index <= 30).length * 1000);
  assert.equal(result.mission.stepsCleared, 13 + result.mission.newlyCleared.length);
  // 단계는 번호 순서대로, 같은 날이면 한 번에 넘을 수 있다.
  result.mission.newlyCleared.forEach((step, index) => { if (index) assert.equal(step.index, result.mission.newlyCleared[index - 1].index + 1); });
});

test("큰 경험치 한 방이 목표 여러 개를 한꺼번에 넘긴다", () => {
  const input = baseInput({ items: { adv: 40_000_000 }, plus: { enabled: false } });
  const result = simulateMain(input, ctx);
  const byDay = {};
  result.mission.newlyCleared.forEach(step => { byDay[step.date] = (byDay[step.date] || 0) + 1; });
  assert.ok(Math.max(...Object.values(byDay)) >= 3, "하루에 3단계 이상 넘어야 한다");
});

test("경험치 보존: 원천별 합이 시작과 끝 위치의 차이와 같다", () => {
  const input = baseInput({
    plus: { claimedLevel: 6, tier: "prime" },
    items: { crimson: 2, sauna: 3, adv: 500 },
    personal: { bosses: [{ id: "bellona-hard", party: 1, doneThisWeek: false }] },
  });
  const result = simulateMain(input, ctx);
  const raw = (level, exp) => {
    let sum = 0;
    for (let l = 280; l < level; l += 1) sum += REQ[l];
    return sum + REQ[level] * exp / 100;
  };
  const gained = raw(result.level, result.exp) - raw(input.level, input.exp);
  const summed = Object.values(result.sourceRaw).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(gained - summed) / gained < 1e-6, `차이 ${((gained - summed) / 1e12).toFixed(4)}조`);
});

test("크림슨은 모아 두면 10/21에, 즉시 쓰면 받는 날 쓴다", () => {
  const held = simulateMain(baseInput({ items: { crimson: 5 }, plus: { enabled: false }, crimsonHold: 999 }), ctx);
  assert.equal(held.items.crimsonUsed, 5);
  const heldDay = held.rows.find(row => row.events.some(event => event.startsWith("크림슨")));
  assert.equal(heldDay.date, "2026-10-21");
  const now = simulateMain(baseInput({ items: { crimson: 5 }, plus: { enabled: false }, crimsonHold: 0 }), ctx);
  assert.equal(now.rows[0].events.filter(event => event.startsWith("크림슨")).length, 1, "받는 즉시 쓰면 첫날 쓴다");
  // 같은 5장이라도 더 높은 레벨에서 쓰면 경험치가 달라진다. 시험표에서는 레벨이 오를수록 한 장이 커진다.
  assert.notEqual(Math.round(held.sourceRaw.crimson), Math.round(now.sourceRaw.crimson));
});

test("레벨 상한에 막혀 못 쓴 PLUS 아이템은 10/21에 소멸로 센다", () => {
  const input = baseInput({ level: 295, exp: 99.9, items: { crimson: 3, adv: 100, sauna: 2 }, plus: { enabled: false } });
  const result = simulateMain(input, ctx);
  assert.ok(result.atCap);
  assert.equal(result.items.expired.crimson + result.items.crimsonUsed, 3);
  const afterDeadline = simulateMain(baseInput({ start: "2026-10-23", items: { crimson: 5, sauna: 5, adv: 5 } }), ctx);
  assert.equal(afterDeadline.items.crimsonUsed, 0, "PLUS 마감 뒤에는 보유 크림슨이 이미 없다");
});

test("PLUS는 수령 레벨 다음부터 주차대로 열린다", () => {
  assert.equal(plusUnlockedLevel(0), 3);
  assert.equal(plusUnlockedLevel(1), 6);
  assert.equal(plusUnlockedLevel(2), 10);
  const lagging = simulateMain(baseInput({ start: "2026-09-24", plus: { claimedLevel: 0, tier: "free" } }), ctx);
  const caught = lagging.rows[0].events.join(" ");
  assert.match(caught, /PLUS 보상 수령/);
  const done = simulateMain(baseInput({ plus: { claimedLevel: 10 } }), ctx);
  assert.ok(!done.rows.some(row => row.events.includes("PLUS 보상 수령")), "10레벨까지 받았으면 더 받을 것이 없다");
});

test("프리미엄 6레벨이 아니라 7레벨에서 상급 EXP를 받는다", () => {
  const sixth = ctx.plusReward(6, "premium");
  const seventh = ctx.plusReward(7, "premium");
  assert.equal(sixth.adv, 0);
  assert.equal(seventh.adv, 1500 + 100);
});

test("보스 미션은 9/24부터 주 1회 들어가고 이미 한 주는 건너뛴다", () => {
  const boss = { id: "jupiter-hard", party: 3, doneThisWeek: true };
  const result = simulateMain(baseInput({ personal: { bosses: [boss] } }), ctx);
  // 시작(10/4 일) 주는 이미 처치. 10/8, 10/15, ... 11/12 목요일 6번만 센다.
  assert.equal(result.boss.clears, 6);
  const fresh = simulateMain(baseInput({ personal: { bosses: [{ ...boss, doneThisWeek: false }] } }), ctx);
  assert.equal(fresh.boss.clears, 7);
  assert.ok(fresh.progress > result.progress);
  const early = simulateMain(baseInput({ start: "2026-09-20", personal: { bosses: [{ ...boss, doneThisWeek: false }] } }), ctx);
  assert.ok(!early.rows.slice(0, 4).some(row => row.events.some(event => event.startsWith("보스 미션"))), "9/24 전에는 보스 미션이 없다");
});

test("교환권은 마감 직전에 몰아 써도 만료되지 않는다", () => {
  const input = baseInput({ personal: { couponPolicy: "end" } });
  const result = simulateMain(input, ctx);
  assert.equal(result.coupons.expired, 0);
  assert.equal(result.coupons.used, result.coupons.made);
  const last = result.rows.at(-1);
  assert.match(last.events.join(" "), /교환권/);
});

test("플레임 경험치를 늘리면 결과가 줄지 않는다", () => {
  const low = simulateMain(baseInput({ personal: { flame: { expPerKill: 100_000_000 } } }), ctx);
  const high = simulateMain(baseInput({ personal: { flame: { expPerKill: 300_000_000 } } }), ctx);
  assert.ok(high.progress >= low.progress);
  assert.ok(high.mission.stepsCleared >= low.mission.stepsCleared);
});

test("모든 계산이 같은 입력에서 같은 결과를 낸다", () => {
  const a = simulateMain(baseInput(), ctx);
  const b = simulateMain(baseInput(), ctx);
  assert.equal(JSON.stringify(a.rows), JSON.stringify(b.rows));
});

test("시점 비교는 통과 단계, 마감 위치 순으로 가장 좋은 조합을 고른다", () => {
  const input = baseInput({ items: { crimson: 4 }, plus: { claimedLevel: 6, tier: "prime" } });
  const analysis = analyzeMain(input, ctx);
  assert.ok(analysis.options.length >= 4);
  assert.equal(analysis.options.filter(option => option.best).length, 1);
  analysis.options.forEach(option => {
    assert.ok(analysis.best.summary.stepsCleared >= option.summary.stepsCleared);
    if (option.summary.stepsCleared === analysis.best.summary.stepsCleared) assert.ok(analysis.best.summary.progress >= option.summary.progress - 1e-9);
  });
});

test("마감 후에는 계산할 날이 없고, 시작일이 이벤트 이전이어도 퍼스널은 9/17부터다", () => {
  const over = simulateMain(baseInput({ start: "2026-11-20" }), ctx);
  assert.equal(over.rows.length, 0);
  const early = simulateMain(baseInput({ start: "2026-09-10", personal: { designated: false, designDate: "2026-09-10" } }), ctx);
  assert.ok(early.rows.length > 0);
  assert.ok(early.weeks[0].kills === 0, "9/17 전에는 플레임이 없다");
});

test("일정 상수는 공식 공지와 맞다", () => {
  assert.equal(MAIN_SCHEDULE.personalEnd, "2026-11-18");
  assert.equal(MAIN_SCHEDULE.plusLastUseDay, "2026-10-21");
  assert.equal(MAIN_SCHEDULE.bossStart, "2026-09-24");
  assert.equal(addDay("2026-10-21", 1), "2026-10-22");
});

test("등급 비교는 현재 등급 이상만 보여 주고 캐시를 센다", () => {
  const rows = compareTiers(baseInput({ plus: { claimedLevel: 10, tier: "free" } }), ctx);
  assert.deepEqual(rows.map(row => row.tier), ["free", "premium", "prime"]);
  assert.equal(rows[0].cash, 0);
  assert.equal(rows[1].cash, 29_800);
  assert.equal(rows[2].cash, 69_600, "프라임은 프리미엄을 먼저 사야 한다");
  rows.forEach(row => assert.ok(row.gainProgress >= -1e-9, "위 등급이 더 나쁘면 안 된다"));
  assert.ok(rows[2].extra.adv > rows[1].extra.adv, "이미 받은 레벨의 위 등급 보상도 받는다");
  const premiumOwned = compareTiers(baseInput({ plus: { claimedLevel: 10, tier: "premium" } }), ctx);
  assert.deepEqual(premiumOwned.map(row => row.tier), ["premium", "prime"]);
  assert.equal(premiumOwned[1].cash, 39_800);
  assert.equal(compareTiers(baseInput({ plus: { enabled: false } }), ctx).length >= 1, true);
});

test("지정 시점 비교는 지정 예정일 때만 나오고 늦을수록 나빠지지 않는 쪽이 없다", () => {
  assert.equal(compareDesignation(baseInput(), ctx).length, 0, "이미 지정했으면 비교하지 않는다");
  const planned = compareDesignation(baseInput({ personal: { designated: false, designDate: "2026-10-04", mission: { designLevel: 288, designExp: 45 } } }), ctx);
  assert.equal(planned.length, 3);
  assert.deepEqual(planned.map(row => row.designDate), ["2026-10-04", "2026-10-08", "2026-10-15"]);
  assert.ok(planned[0].summary.progress >= planned[1].summary.progress - 1e-9);
  assert.ok(planned[1].summary.progress >= planned[2].summary.progress - 1e-9);
  assert.ok(planned[0].flameKilled >= planned[2].flameKilled);
});

// ── 실제 경험치 표와 연결 ─────────────────────────────────────────

test("실제 표로 기본 입력을 돌려 앞뒤가 맞는 결과가 나온다", () => {
  const real = createMainContext();
  const input = defaultMainInput("2026-10-04");
  const result = simulateMain(input, real);
  assert.ok(result.rows.length === diffDays("2026-11-18", "2026-10-04") + 1);
  assert.ok(result.progress > result.startPosition);
  assert.ok(result.mission.stepsCleared >= 13);
  assert.ok(result.mission.stepsCleared <= 45);
  // 입력의 13단계 이후만 새로 센다.
  assert.equal(result.mission.stepsCleared, 13 + result.mission.newlyCleared.length);
  // 원천별 합이 위치 차이와 맞는다.
  const raw = (level, exp) => { let sum = 0; for (let l = 280; l < level; l += 1) sum += real.reqRaw(l); return sum + real.reqRaw(level) * exp / 100; };
  const gained = raw(result.level, result.exp) - raw(input.level, input.exp);
  const summed = Object.values(result.sourceRaw).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(gained - summed) / gained < 1e-6);
});

test("실제 표로 보스 프리셋을 넣으면 보스 경험치가 원천에 잡힌다", () => {
  const real = createMainContext();
  const input = defaultMainInput("2026-10-04");
  input.personal.bosses = [];
  const without = simulateMain(input, real);
  const withBosses = simulateMain({ ...input, personal: { ...input.personal, bosses: bossPreset({ cutoffId: "bellona-hard" }) } }, real);
  assert.ok(!without.sourceRaw.boss);
  assert.ok(withBosses.sourceRaw.boss > 0);
  assert.equal(withBosses.boss.clears, 12 * 7, "12개 × (시작 주 1회 + 목요일 6회)");
  assert.ok(withBosses.progress > without.progress);
  // 한 주 합계 × 7주 = 원천 합계
  assert.equal(withBosses.sourceRaw.boss, bossListWeeklyRaw(bossPreset({ cutoffId: "bellona-hard" })) * 7);
});

test("플레임은 몬스터 기본 경험치 ×72, 교환권은 레벨의 기본 경험치 ×480으로 쌓인다", () => {
  const real = createMainContext();
  const input = defaultMainInput("2026-10-04");
  Object.assign(input.personal.flame, { fieldLevel: 288, alloc: { shard: 0, exp: 3, erda: 0 } });
  const result = simulateMain(input, real);
  const killed = result.flame.killed;
  assert.ok(Math.abs(result.sourceRaw.flame - killed * flameModelRaw(288)) / result.sourceRaw.flame < 1e-9);
  // 교환권은 포인트 100p당 1장이고, EXP 3을 배분하면 한 마리당 3포인트가 쌓인다.
  assert.equal(result.coupons.made, Math.floor(killed * 3 / 100));
  // 사냥터를 높이면 플레임 경험치가 같은 비율로 커진다.
  const high = simulateMain({ ...input, personal: { ...input.personal, flame: { ...input.personal.flame, fieldLevel: 295 } } }, real);
  assert.ok(high.sourceRaw.flame > result.sourceRaw.flame);
  assert.ok(Math.abs(high.sourceRaw.flame / result.sourceRaw.flame - flameModelRaw(295) / flameModelRaw(288)) < 1e-9);
  // 입력한 로그 값이 표보다 우선한다.
  const logged = simulateMain({ ...input, personal: { ...input.personal, flame: { ...input.personal.flame, expPerKill: 100_000_000 } } }, real);
  assert.ok(Math.abs(logged.sourceRaw.flame - killed * 100_000_000) / logged.sourceRaw.flame < 1e-9);
});

test("299레벨 끝에서 300 상한에 닿아도 주간 컨텐츠 계산이 깨지지 않는다", () => {
  const real = createMainContext();
  const input = { ...defaultMainInput("2026-10-04"), level: 299, exp: 99, personal: { ...defaultMainInput("2026-10-04").personal, mission: { ...defaultMainInput("2026-10-04").personal.mission, nextTarget: { level: 299, exp: 99.5 } } } };
  const result = simulateMain(input, real);
  assert.ok(result.atCap);
  assert.equal(result.level, 300);
  assert.ok(result.rows.length > 0 && result.rows.every(row => Number.isFinite(row.progress)));
  assert.ok(analyzeMain(input, real).options.every(option => Number.isFinite(option.summary.progress)));
});

test("깨진 입력은 안전한 값으로 바로잡거나 무시한다", () => {
  const real = createMainContext();
  const base = defaultMainInput("2026-10-04");
  const finite = result => [result.level, result.exp, result.progress, ...Object.values(result.sourceRaw)].every(Number.isFinite);
  const cases = [
    { ...base, start: "abc" },
    { ...base, level: 300 }, { ...base, level: NaN }, { ...base, exp: -5 }, { ...base, exp: 150 }, { ...base, exp: "45" },
    { ...base, personal: { ...base.personal, flame: { ...base.personal.flame, stock: -10, killsPerWeek: NaN } } },
    { ...base, personal: { ...base.personal, bosses: [{ id: "없는보스", party: 1 }, { id: "lotus-hard", party: "3" }] } },
    { ...base, routine: { ...base.routine, runsPerDay: 99 } },
    { ...base, plus: { ...base.plus, claimedLevel: 99 } },
    { ...base, items: { ...base.items, crimson: -5, adv: -100 } },
    { ...base, personal: { ...base.personal, mission: { ...base.personal.mission, stepsDone: 40 } } },
  ];
  cases.forEach((input, index) => assert.ok(finite(simulateMain(input, real)), `${index}번째 입력에서 숫자가 깨졌다`));
  assert.equal(simulateMain({ ...base, start: "abc" }, real).start, "2026-09-17", "깨진 날짜는 이벤트 시작일로 둔다");
  // 같은 보스를 여러 번 넣으면 하나만 센다.
  const dup = simulateMain({ ...base, personal: { ...base.personal, bosses: Array.from({ length: 20 }, () => ({ id: "lotus-hard", party: 1 })) } }, real);
  assert.ok(dup.warnings.some(text => text.includes("겹친")));
  assert.equal(dup.boss.clears, 7, "스우 하드 하나 × 7주");
  // 17종을 전부 넣어도 12개까지만 센다.
  const allBosses = bossPreset({ cutoffId: "kaling-extreme", limit: 99 });
  assert.equal(allBosses.length, 12, "프리셋 자체도 12개를 넘지 않는다");
  const families = [...new Set(PERSONAL_BOSS_TABLE.map(entry => entry.boss))].map(name => PERSONAL_BOSS_TABLE.find(entry => entry.boss === name).id);
  assert.equal(families.length, 17);
  const many = simulateMain({ ...base, personal: { ...base.personal, bosses: families.map(id => ({ id, party: 1 })) } }, real);
  assert.ok(many.warnings.some(text => text.includes("12개까지")));
  assert.equal(many.boss.clears, 12 * 7);
});

// ── 독립 검증에서 지적된 경계 (2026-10-04 코덱스 REVISE 반영) ─────────

// 일과·PLUS·사냥을 꺼서 한 가지 현상만 보는 입력.
const isolated = () => {
  const x = defaultMainInput("2026-10-04");
  x.routine.dailyTenThousand = false;
  x.end = x.start;
  Object.assign(x.routine, { runsPerDay: 0, grandis: false, extreme: false, epic: false, todayPending: false });
  x.plus.enabled = false; x.plusOctober.enabled = false; x.magnifiers.detectiveFree = false;
  x.personal.mission.stepsDone = 45;
  x.personal.flame.killsPerWeek = 0;
  x.personal.bosses = [];
  x.routine.huntHoursPerWeek = 0;
  return x;
};

const rewardOnly = (date = "2026-10-22", level = 286, exp = 0) => {
  const x = isolated();
  Object.assign(x, { start: date, end: date, level, exp });
  Object.assign(x.routine, { sundayRuns: 0, todayPending: true, weeklyPending: false });
  x.personal.enabled = false;
  return x;
};

test("출석 보상은 PLUS가 끝난 10/22에도 쓰고 11/18까지만 쓴다", () => {
  const real = createMainContext();
  for (const date of ["2026-10-21", "2026-10-22", "2026-11-18", "2026-11-19"]) {
    const x = rewardOnly(date);
    x.attendance = { potion269: 1, potion279: 1, adv: 6000, booster: 0, sauna: 4 };
    x.items.adv = 1000;
    const r = simulateMain(x, real);
    const open = date !== "2026-11-19";
    assert.equal(r.sourceRaw.attendanceAdv || 0, open ? 5_548_914_000_000 : 0);
    assert.equal(r.sourceRaw.attendanceSauna || 0, open ? 3_311_260_902_400 : 0);
    assert.equal(r.sourceRaw.attendancePotion269 || 0, open ? 2_438_047_518_853 : 0);
    assert.equal(r.sourceRaw.attendancePotion279 || 0, open ? 16_657_228_589_191 : 0);
    assert.equal(r.sourceRaw.adv || 0, date === "2026-10-21" ? 924_819_000_000 : 0);
    assert.equal(r.attendance.used.adv + r.attendance.expired.adv + r.attendance.leftover.adv, 6000);
    if (!open) assert.deepEqual(r.attendance.expired, { potion269: 1, potion279: 1, adv: 6000, booster: 0, sauna: 4 });
  }
});

test("PLUS 부스터와 출석 부스터는 같은 사냥 시간에 중복되지 않고 먼저 만료되는 것부터 쓴다", () => {
  const real = createMainContext();
  const x = rewardOnly("2026-10-21");
  Object.assign(x.routine, { huntHoursPerWeek: 3.5, huntBonusPct: 0 });
  x.personal.flame.fieldLevel = 289;
  x.items.booster = 10;
  x.attendance.booster = 40;
  const r = simulateMain(x, real);
  assert.ok(Math.abs(r.sourceRaw.booster - 81_044_291_000) < 1);
  assert.equal(r.sourceRaw.attendanceBooster, 64_835_432_800);
  assert.ok(Math.abs(r.items.huntItemsUsed.booster - 10) < 1e-10);
  assert.equal(r.attendance.leftover.booster, 32);
  x.start = x.end = "2026-10-22";
  const after = simulateMain(x, real);
  assert.equal(after.sourceRaw.booster || 0, 0);
  assert.ok(Math.abs(after.sourceRaw.attendanceBooster - 145_879_723_800) < 1);
});

test("출석 사우나와 부스터는 300 직전 실제 들어간 만큼 쓰고 남은 것을 만료로 센다", () => {
  const real = createMainContext();
  const sauna = rewardOnly("2026-11-18", 299, 99.999);
  sauna.attendance.sauna = 4;
  const a = simulateMain(sauna, real);
  assert.equal(a.level, 300);
  assert.ok(Math.abs(a.sourceRaw.attendanceSauna - 17_377_598_540) < 1);
  assert.ok(a.attendance.used.sauna > 0 && a.attendance.used.sauna < 0.04);
  assert.ok(Math.abs(a.attendance.used.sauna + a.attendance.expired.sauna - 4) < 1e-12);
  const booster = rewardOnly("2026-11-18", 299, 99.999);
  booster.routine.huntHoursPerWeek = 3.5;
  booster.routine.huntMeasuredEokPer30Min = 0.00000001;
  booster.attendance.booster = 40;
  const b = simulateMain(booster, real);
  assert.equal(b.level, 300);
  assert.ok(Math.abs(b.sourceRaw.attendanceBooster - 17_377_598_539) < 2);
  assert.ok(b.attendance.used.booster > 0 && b.attendance.used.booster < 2);
  assert.ok(Math.abs(b.attendance.used.booster + b.attendance.expired.booster - 40) < 1e-10);
});

test("292레벨은 293 몬스터가 일반 사냥에 더 좋고 플레임은 294에 그대로 둘 수 있다", () => {
  const real = createMainContext();
  const x = rewardOnly("2026-10-09", 292);
  x.end = "2026-10-15";
  x.personal.enabled = true;
  Object.assign(x.personal.flame, { stock: 24000, killsPerWeek: 24000, fieldLevel: 294 });
  Object.assign(x.routine, { huntHoursPerWeek: 4, huntBonusPct: 300 });
  const same = simulateMain(x, real);
  x.routine.huntFieldKey = "direct"; x.routine.huntFieldLevel = 293;
  const separate = simulateMain(x, real);
  assert.ok(Math.abs(same.sourceRaw.hunt - 1_697_538_078_720) < 1);
  assert.ok(Math.abs(separate.sourceRaw.hunt - 1_831_763_681_280) < 1);
  assert.ok(Math.abs(separate.sourceRaw.flame - 8_680_592_448_000) < 1);
  assert.equal(separate.sourceRaw.flame, same.sourceRaw.flame);
  // 이전 조사 반례: 사냥·플레임 모두 293으로 옮겨도 294보다 약 0.011%p 더 얻었다.
  x.routine.huntFieldKey = "flame"; x.personal.flame.fieldLevel = 293;
  const both = simulateMain(x, real);
  assert.ok(Math.abs((both.exp - same.exp) - 0.011239632) < 1e-8);
});

test("실측 30분 1,000억은 몬스터·마릿수·버프를 다시 곱하지 않는다", () => {
  const real = createMainContext();
  const x = rewardOnly();
  Object.assign(x.routine, { huntHoursPerWeek: 3.5, huntBonusPct: 3000, huntFieldKey: "direct", huntFieldLevel: 260, huntMeasuredEokPer30Min: 1000 });
  const r = simulateMain(x, real);
  assert.equal(r.sourceRaw.hunt, 100_000_000_000);
  assert.ok(Math.abs(r.exp - 0.091354731) < 1e-8);
  assert.equal(r.sourceRaw.flame || 0, 0);
});

test("일반 사냥의 쿠폰·부스터는 플레임과 별도로 고른 몬스터 경험치를 쓴다", () => {
  const real = createMainContext();
  const x = rewardOnly("2026-10-21", 292);
  Object.assign(x.routine, { huntHoursPerWeek: 3.5, huntFieldKey: "direct", huntFieldLevel: 293 });
  x.personal.flame.fieldLevel = 294;
  x.items.coupon4x = 1; x.items.booster = 1;
  const r = simulateMain(x, real);
  assert.ok(Math.abs(r.sourceRaw.coupon4x - 171_727_845_120) < 1);
  assert.ok(Math.abs(r.sourceRaw.booster - 37_764_225_200) < 1);
});

test("출석 보상과 분리 사냥 입력은 등급·배분·지정 비교에서도 사라지지 않는다", () => {
  const real = createMainContext();
  const x = rewardOnly("2026-10-09");
  x.attendance.adv = "6000";
  x.routine.huntMeasuredEokPer30Min = "1000";
  x.routine.huntHoursPerWeek = 3.5;
  x.routine.huntFieldKey = "direct"; x.routine.huntFieldLevel = "293";
  x.plus.tier = "free";
  x.personal.enabled = true;
  x.personal.designated = false;
  for (const row of compareTiers(x, real)) {
    assert.equal(row.analysis.best.result.sourceRaw.attendanceAdv, 5_548_914_000_000);
    assert.equal(row.analysis.best.result.sourceRaw.hunt, 100_000_000_000);
  }
  assert.equal(compareAlloc(x, real).length, 4);
  assert.equal(compareDesignation(x, real)[0].summary.progress, analyzeMain(x, real).best.summary.progress);
  const clean = normalizeInput({ ...x, attendance: { adv: -5, sauna: "2.5", potion269: null }, routine: { ...x.routine, huntFieldLevel: 400 } }, real);
  assert.deepEqual(clean.attendance, { potion269: 0, potion279: 0, adv: 0, booster: 0, sauna: 2.5 });
  assert.equal(clean.routine.huntFieldLevel, 299);
});

test("출석 부스터는 그날 PLUS를 쓰고 남은 사냥 마릿수만큼 사용한다", () => {
  const x = rewardOnly("2026-10-21");
  x.routine.huntHoursPerWeek = 3.5;
  x.personal.flame.fieldLevel = 289;
  x.items.booster = 1; x.attendance.booster = 40;
  const r = simulateMain(x, createMainContext());
  assert.equal(r.items.huntItemsUsed.booster, 1);
  assert.ok(Math.abs(r.sourceRaw.booster - 32_417_716_400) < 1);
  assert.ok(Math.abs(r.sourceRaw.attendanceBooster - 551_101_178_800) < 1);
  assert.ok(Math.abs(r.attendance.used.booster - 17) < 1e-10);
});

test("새 보상·사냥 경로 324개 조합에서도 경험치와 보유량이 보존된다", () => {
  const real = createMainContext();
  for (const level of [286, 289, 294, 295, 292, 296, 297, 298, 299]) for (const exp of [0, 98.99, 99.999]) for (const date of ["2026-10-21", "2026-10-22", "2026-11-18"]) for (const mode of ["flame", "same", "direct", "measured"]) {
    const x = rewardOnly(date, level, exp);
    x.routine.huntHoursPerWeek = 4;
    x.routine.huntFieldKey = mode === "measured" ? "flame" : mode;
    x.routine.huntFieldLevel = 293;
    x.routine.huntMeasuredEokPer30Min = mode === "measured" ? 1000 : 0;
    x.items.booster = 20; x.items.coupon4x = 4;
    x.attendance = { potion269: 1, potion279: 1, adv: 6000, booster: 40, sauna: 4 };
    const r = simulateMain(x, real);
    let moved = -REQ[level] * exp / 100;
    for (let l = level; l < r.level; l += 1) moved += REQ[l];
    if (r.level < real.levelCap) moved += REQ[r.level] * r.exp / 100;
    const total = Object.values(r.sourceRaw).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(total - moved) < 10, JSON.stringify({ level, exp, date, mode, total, moved }));
    for (const [key, initial] of Object.entries(x.attendance)) {
      assert.ok(Math.abs(r.attendance.used[key] + r.attendance.leftover[key] + r.attendance.expired[key] - initial) < 1e-8, key);
      assert.ok(r.attendance.leftover[key] >= -1e-8 && r.attendance.used[key] >= 0, key);
    }
  }
});

test("평소 사냥터를 내 레벨로 두면 289→290·294→295에서도 남은 시간에 새 몬스터 값을 쓴다", () => {
  for (const [level, expected] of [[289, 219_073_194_484.75876], [294, 254_723_818_801.93042]]) {
    const x = rewardOnly("2026-10-22", level, 99.99);
    Object.assign(x.routine, { huntHoursPerWeek: 3.5, huntFieldKey: "same" });
    // 고정한 플레임 몬스터는 평소 사냥터 선택에 영향을 주지 않는다.
    x.personal.flame.fieldLevel = 260;
    const r = simulateMain(x, createMainContext());
    assert.equal(r.level, level + 1);
    assert.ok(Math.abs(r.sourceRaw.hunt - expected) < 1, String(r.sourceRaw.hunt));
  }
});

test("아이템을 쓰는 도중 미션 보상으로 레벨이 오르면 남은 아이템은 새 레벨 값으로 쓴다", () => {
  const real = createMainContext();
  const input = isolated();
  Object.assign(input, { level: 289, exp: 90 });
  input.items.crimson = 5;
  input.personal.mission = { mode: "screen", stepsDone: 25, nextTarget: { level: 289, exp: 92 }, nextRewardPct: 1.472, designLevel: 287, designExp: 20.162 };
  const result = simulateMain(input, real);

  // 독립 기준: 한 장씩 쓰고 목표를 넘는 순간 보상을 바로 적용한다.
  const table = buildMissionTable(input.personal.mission, real).steps;
  let level = 289;
  let xp = real.reqRaw(289) * 0.9;
  let next = 0;
  const add = raw => {
    xp += raw;
    while (xp >= real.reqRaw(level)) { xp -= real.reqRaw(level); level += 1; }
  };
  const settle = () => {
    while (next < table.length && level + xp / real.reqRaw(level) >= table[next].coordinate - 1e-12) { add(table[next].rewardRaw); next += 1; }
  };
  for (let i = 0; i < 5; i += 1) { add(real.itemRaw("crimson", level)); settle(); }
  assert.ok(Math.abs(result.progress - (level + xp / real.reqRaw(level))) < 1e-9, `${result.progress} vs ${level + xp / real.reqRaw(level)}`);
  assert.ok(result.mission.newlyCleared.length >= 1, "시험이 의미 있으려면 미션 보상이 중간에 나와야 한다");
});

test("교환권도 미션 보상으로 레벨이 오르면 새 레벨 값으로 쓴다", () => {
  const real = createMainContext();
  const input = isolated();
  Object.assign(input, { level: 289, exp: 99 });
  input.personal.flame.couponsOwned = 1000;
  input.personal.mission = { mode: "screen", stepsDone: 29, nextTarget: { level: 289, exp: 99.001 }, nextRewardPct: 1.472, designLevel: 287, designExp: 20.162 };
  input.personal.couponPolicy = "now";
  const result = simulateMain(input, real);
  const table = buildMissionTable(input.personal.mission, real).steps;
  let level = 289;
  let xp = real.reqRaw(289) * 0.99;
  let next = 0;
  for (let i = 0; i < 1000; i += 1) {
    xp += couponRawForLevel(level);
    while (xp >= real.reqRaw(level)) { xp -= real.reqRaw(level); level += 1; }
    while (next < table.length && level + xp / real.reqRaw(level) >= table[next].coordinate - 1e-12) {
      xp += table[next].rewardRaw; next += 1;
      while (xp >= real.reqRaw(level)) { xp -= real.reqRaw(level); level += 1; }
    }
  }
  assert.ok(Math.abs(result.progress - (level + xp / real.reqRaw(level))) < 1e-9);
});

test("공식 종료일(11/18) 뒤에는 계산 종료일을 늘려도 퍼스널 원천이 멈춘다", () => {
  const real = createMainContext();
  const input = isolated();
  Object.assign(input, { start: "2026-11-19", end: "2026-11-25" });
  input.personal.flame.killsPerWeek = 700;
  input.personal.flame.couponsOwned = 21;
  input.personal.bosses = [{ id: "lotus-hard", party: 1, doneThisWeek: false }];
  input.personal.mission = { mode: "screen", stepsDone: 29, nextTarget: { level: 288, exp: 45.001 }, nextRewardPct: 1.601, designLevel: 287, designExp: 20 };
  const result = simulateMain(input, real);
  assert.equal(result.flame.killed, 0);
  assert.equal(result.boss.clears, 0);
  assert.equal(result.coupons.used, 0);
  assert.equal(result.mission.newlyCleared.length, 0);
  assert.equal(result.mission.coins, 0);
  // 종료일 안에서 시작해 종료일을 넘겨 계산해도 11/18 이후는 늘지 않는다.
  const spill = { ...defaultMainInput("2026-11-10"), end: "2026-11-30" };
  const stopped = simulateMain(spill, real);
  const onTime = simulateMain({ ...spill, end: "2026-11-18" }, real);
  assert.equal(stopped.flame.killed, onTime.flame.killed);
  assert.equal(stopped.boss.clears, onTime.boss.clears);
  assert.equal(stopped.mission.stepsCleared, onTime.mission.stepsCleared);
  stopped.mission.newlyCleared.forEach(step => assert.ok(diffDays(step.date, "2026-11-18") <= 0));
  assert.equal(stopped.coupons.used, onTime.coupons.used);
  assert.equal(stopped.coupons.expired, 0);
});

test("커스텀 포인트가 정확히 3이 아니면 플레임이 소환되지 않는다", () => {
  const real = createMainContext();
  const make = alloc => { const x = isolated(); x.end = "2026-10-10"; x.personal.flame.killsPerWeek = 700; x.personal.flame.alloc = alloc; return simulateMain(x, real); };
  const none = make({ shard: 0, exp: 0, erda: 0 });
  assert.equal(none.flame.killed, 0);
  assert.ok(none.warnings.some(text => text.includes("정수 3개로 나뉘어 있지 않아")));
  assert.equal(make({ shard: 3, exp: 3, erda: 3 }).flame.killed, 0, "합이 9여도 사냥하지 않는다");
  assert.equal(make({ shard: 2, exp: 0, erda: 0 }).flame.killed, 0, "합이 2여도 소환 불가");
  const fractional = make({ shard: 1.9, exp: 1.9, erda: 1.9 });
  assert.equal(fractional.flame.killed, 0, "소수 포인트는 합이 5.7이어도 버림으로 3이 되지 않는다");
  assert.ok(fractional.warnings.some(text => text.includes("정수 3개로 나뉘어 있지 않아")));
  assert.equal(make({ shard: 1.5, exp: 1.5, erda: 0 }).flame.killed, 0, "합이 3인 소수도 소환 불가");
  const ok = make({ shard: 1, exp: 1, erda: 1 });
  assert.ok(ok.flame.killed > 0);
  assert.ok(Math.abs(ok.flame.shardFragments - ok.flame.killed / 1500) < 1e-9);
  assert.ok(Math.abs(ok.flame.erdaEnergy - ok.flame.killed / 1500 * 6) < 1e-9);
  assert.equal(ok.coupons.made, Math.floor(ok.flame.killed * 1 / 100));
});

test("숫자 문자열과 깨진 값을 같은 규칙으로 정리한다", () => {
  const real = createMainContext();
  const base = defaultMainInput("2026-10-04");
  const received = { ...base.plus, claimedLevel: 10 };
  const strings = simulateMain({ ...base, level: "288", exp: "45", plus: received, items: { ...base.items, crimson: "2" } }, real);
  const numbers = simulateMain({ ...base, level: 288, exp: 45, plus: received, items: { ...base.items, crimson: 2 } }, real);
  assert.equal(strings.level, numbers.level);
  assert.equal(strings.progress, numbers.progress);
  assert.equal(strings.items.crimsonUsed, 3);
  // 등급 비교에서 문자열이 수량에 이어 붙지 않는다.
  const tiers = compareTiers({ ...base, items: { ...base.items, crimson: "2" }, plus: { ...base.plus, claimedLevel: 10 } }, real);
  const reference = analyzeMain({ ...base, plus: received, items: { ...base.items, crimson: 2 } }, real);
  assert.equal(tiers[0].summary.progress, reference.best.summary.progress);
  // 음수·NaN·모르는 값
  const odd = simulateMain({ ...base, personal: { ...base.personal, mission: { ...base.personal.mission, stepsDone: -2 }, flame: { ...base.personal.flame, stock: "bad", couponsOwned: "bad" }, bosses: [null, 3, { id: "lotus-hard", party: "2" }] } }, real);
  assert.ok(odd.mission.stepsCleared >= 0 && odd.mission.totalCoins >= 0);
  assert.ok(Number.isFinite(odd.flame.endStock) && Number.isFinite(odd.coupons.expired));
  assert.equal(odd.boss.clears, 7, "알 수 있는 보스 하나만 센다");
  // 존재하지 않는 날짜(2/30)는 이월되지 않고 기본 날짜로 돌아간다.
  const badDate = simulateMain({ ...base, start: "2026-02-30", end: "2026-03-02" }, real);
  assert.equal(badDate.start, "2026-09-17");
  assert.ok(badDate.warnings.some(text => text.includes("올바른 날짜가 아니라")));
  // 범위 밖 레벨은 끝값으로 바꾸고 알린다.
  const low = simulateMain({ ...base, level: 279 }, real);
  assert.ok(low.warnings.some(text => text.includes("280~299")));
  const outOfRange = simulateMain({ ...base, level: 300 }, real);
  assert.ok(outOfRange.warnings.some(text => text.includes("299레벨로 계산")));
});

test("300 상한에 닿은 뒤 지정하는 경우는 단계표를 만들지 않는다", () => {
  const real = createMainContext();
  const input = isolated();
  Object.assign(input, { level: 299, exp: 99.9, end: "2026-10-05" });
  input.items.potion279 = 1;
  input.personal.designated = false;
  input.personal.designDate = "2026-10-05";
  const result = simulateMain(input, real);
  assert.ok(result.atCap);
  assert.equal(result.mission.steps.length, 0);
  assert.ok(result.warnings.some(text => text.includes("300레벨에 닿은 뒤")));
});

test("주간 컨텐츠도 직접 입력으로 바꿀 수 있다", () => {
  const real = createMainContext();
  const input = defaultMainInput("2026-10-04");
  input.routine.weeklyMeasuredPercent = 3;
  const result = simulateMain(input, real);
  assert.ok(result.sourceRaw.weekly > 0);
  assert.ok(!result.sourceRaw.extreme && !result.sourceRaw.epic, "표 값은 쓰지 않는다");
  assert.ok(Math.abs(result.sourceRaw.weekly - 6 * real.reqRaw(288) * 0.03) < 1, "목요일 6번 × 288레벨의 3%");
});

test("퍼스널이 이미 끝난 기간만 계산하면 '시작하지 않아' 경고 대신 끝났다는 사실이 남는다", () => {
  const real = createMainContext();
  const input = isolated();
  Object.assign(input, { start: "2026-11-10", end: "2026-11-30" });
  const result = simulateMain(input, real);
  assert.ok(!result.warnings.some(text => text.includes("시작하지 않아")), result.warnings.join(" | "));
  assert.equal(result.start, "2026-11-10");
  assert.ok(result.mission.stepsCleared >= 0);
});

test("등급 비교와 시점 비교도 입력 경고를 잃지 않는다", () => {
  const real = createMainContext();
  const base = defaultMainInput("2026-10-04");
  const bad = { ...base, level: 279, items: { ...base.items, crimson: 1 }, plus: { ...base.plus, tier: "free" } };
  const has = result => result.warnings.filter(text => text.includes("280~299")).length;
  assert.equal(has(analyzeMain(bad, real).best.result), 1, "기준 계산에는 경고가 한 번 있다");
  const tiers = compareTiers(bad, real);
  assert.equal(tiers.length, 3);
  tiers.forEach(tier => assert.equal(has(tier.analysis.best.result), 1, `${tier.tier}: 경고가 남고 중복되지 않는다`));
  const designation = compareDesignation({ ...bad, personal: { ...bad.personal, designated: false, designDate: "2026-10-06" } }, real);
  assert.equal(designation.length, 3);
  designation.forEach(row => assert.equal(has(row.result), 1));
});

test("기본 보스 구성은 하세이카 솔로 12종이다", () => {
  const real = createMainContext();
  const input = defaultMainInput("2026-10-04");
  const ids = input.personal.bosses.map(boss => boss.id);
  assert.equal(ids.length, 12);
  ["damien-hard", "lotus-hard", "lucid-hard", "will-hard", "dunkel-hard", "hilla-hard", "dusk-chaos", "gas-chaos", "seren-hard", "kaling-easy", "kalos-easy", "adversary-easy"].forEach(id => assert.ok(ids.includes(id), id));
  assert.ok(input.personal.bosses.every(boss => boss.party === 1 && boss.doneThisWeek === false));
  const result = simulateMain(input, real);
  assert.equal(result.boss.clears, 12 * 7, "12개 × (시작 주 1회 + 목요일 6회)");
  assert.equal(result.sourceRaw.boss, 8_354_311_700_000);
});

test("기본 PLUS는 프라임 + 몰아쓰기라 기준일까지 열린 보상을 전부 모아 둔 것으로 본다", () => {
  const real = createMainContext();
  assert.deepEqual(defaultMainInput("2026-10-04").plus, { enabled: true, tier: "prime", claimedLevel: 0, currentLevel: 10, levelPoints: 0, weeklyPoints: 2500, thisWeekRemaining: 0 });
  assert.deepEqual(defaultMainInput("2026-09-17").plus, { enabled: true, tier: "prime", claimedLevel: 0, currentLevel: 3, levelPoints: 250, weeklyPoints: 2500, thisWeekRemaining: 0 });
  const result = analyzeMain(defaultMainInput("2026-10-04"), real);
  assert.ok(result.best.crimsonHold > 0, "추천은 모아서 쓰는 쪽");
  assert.ok(result.best.result.items.crimsonUsed > 10, "프라임 크림슨이 들어와 쓰인다");
  assert.ok(result.best.summary.progress > result.immediate.summary.progress);
});

test("아르고호의 가호: 몬스터파크·그란디스 경험치 증가가 그 두 원천에만 곱해진다", () => {
  const real = createMainContext();
  const make = (mp, gr) => {
    const x = isolated();
    Object.assign(x, { end: "2026-10-10" });
    Object.assign(x.routine, { runsPerDay: 2, grandis: true, argoMonsterPark: mp, argoGrandis: gr });
    return simulateMain(x, real);
  };
  const none = make(0, 0);
  const mp50 = make(50, 0);
  const gr10 = make(0, 10);
  assert.ok(none.sourceRaw.monsterPark > 0 && none.sourceRaw.grandis > 0);
  assert.ok(Math.abs(mp50.sourceRaw.monsterPark / none.sourceRaw.monsterPark - 1.5) < 1e-9);
  assert.ok(Math.abs(mp50.sourceRaw.grandis - none.sourceRaw.grandis) < 1e-6, "몬파 증가는 그란디스에 영향이 없다");
  assert.ok(Math.abs(gr10.sourceRaw.grandis / none.sourceRaw.grandis - 1.1) < 1e-9);
  assert.ok(Math.abs(gr10.sourceRaw.monsterPark - none.sourceRaw.monsterPark) < 1e-6);
  // 기본값은 대표 화면(몬파 Lv6 = 50%, 그란디스 Lv2 = 10%)이고 범위 밖은 끝값으로 바로잡는다.
  const d = defaultMainInput("2026-10-04").routine;
  assert.equal(d.argoMonsterPark, 50);
  assert.equal(d.argoGrandis, 10);
  // 범위 밖 값은 50%와 0%로 바로잡힌다: 결과가 경계 입력과 같아야 한다.
  const fixed = normalizeInput({ ...isolated(), routine: { ...isolated().routine, argoMonsterPark: 999, argoGrandis: -5 } }, real).routine;
  assert.equal(fixed.argoMonsterPark, 50);
  assert.equal(fixed.argoGrandis, 0);
  const wild = make(999, -5);
  const edge = make(50, 0);
  assert.equal(wild.sourceRaw.monsterPark, edge.sourceRaw.monsterPark);
  assert.equal(wild.sourceRaw.grandis, edge.sourceRaw.grandis);
});

test("사냥 경험치는 시간과 추가 경험치에 비례하고 0시간이면 없다", () => {
  const real = createMainContext();
  const make = (hours, bonus) => {
    const x = isolated();
    Object.assign(x, { end: "2026-10-17" });
    Object.assign(x.routine, { huntHoursPerWeek: hours, huntBonusPct: bonus });
    return simulateMain(x, real);
  };
  assert.ok(!make(0, 300).sourceRaw.hunt);
  const pure = make(7, 0);
  // 하루 1시간(30분 2번) × 13일(시작일 제외) × 288레벨 순수 30분 경험치
  // 사냥터를 고르지 않으면 288레벨이 갈 수 있는 지역의 가장 높은 몬스터(289)를 잡는다.
  const perSession = real.huntRaw({ level: 288, fieldLevel: 289 });
  assert.ok(Math.abs(pure.sourceRaw.hunt - perSession * 2 * 13) / pure.sourceRaw.hunt < 1e-9, "레벨이 그대로인 동안은 단순 곱");
  assert.ok(Math.abs(make(7, 300).sourceRaw.hunt / pure.sourceRaw.hunt - 4) < 1e-9);
  assert.ok(Math.abs(make(14, 0).sourceRaw.hunt / pure.sourceRaw.hunt - 2) < 1e-9);
});

test("PLUS의 4배 쿠폰과 VIP 부스터는 사냥해야 쓰이고, 안 쓰면 10/21에 소멸로 센다", () => {
  const real = createMainContext();
  const make = hours => {
    const x = isolated();
    Object.assign(x, { end: "2026-10-25" });
    x.plus = { enabled: true, tier: "prime", claimedLevel: 0 };
    x.crimsonHold = 999;
    Object.assign(x.routine, { huntHoursPerWeek: hours, huntBonusPct: 0 });
    return simulateMain(x, real);
  };
  const none = make(0);
  assert.equal(none.items.plusReceived.coupon4x, 10);
  assert.equal(none.items.plusReceived.booster, 40);
  assert.equal(none.items.expired.coupon4x, 10);
  assert.equal(none.items.expired.booster, 40);
  assert.ok(!none.sourceRaw.coupon4x && !none.sourceRaw.booster);
  // 주 7시간(하루 30분 2번): 10/5~10/21 17일 동안 쿠폰 10장과 부스터 40개를 모두 쓴다.
  const some = make(7);
  assert.ok(Math.abs(some.items.huntItemsUsed.coupon4x - 10) < 1e-9);
  assert.ok(Math.abs(some.items.huntItemsUsed.booster - 40) < 1e-9);
  assert.equal(some.items.expired.coupon4x, 0);
  assert.ok(some.sourceRaw.coupon4x > 0 && some.sourceRaw.booster > 0);
  // 주 6분 사냥이면 다 못 쓴다: 부스터100초라 30분당18개.
  const little = make(0.1);
  const sessions = 17 / 35;
  assert.ok(Math.abs(little.items.huntItemsUsed.coupon4x - sessions) < 1e-9);
  assert.ok(Math.abs(little.items.huntItemsUsed.booster - sessions * 18) < 1e-9);
  assert.ok(Math.abs(little.items.expired.coupon4x - (10 - sessions)) < 1e-9);
  // 무료 등급은 둘 다 받지 않는다.
  const free = (() => { const x = isolated(); x.end = "2026-10-25"; x.plus = { enabled: true, tier: "free", claimedLevel: 0 }; x.routine.huntHoursPerWeek = 7; return simulateMain(x, real); })();
  assert.equal(free.items.plusReceived.booster, 0);
  assert.equal(free.items.plusReceived.coupon4x, 0);
});

test("익스트림 몬스터파크와 에픽 던전에도 추가 경험치가 붙는다", () => {
  const real = createMainContext();
  const make = patch => {
    const x = isolated();
    Object.assign(x, { end: "2026-10-08" });
    Object.assign(x.routine, { extreme: true, epic: true, epicMult: 5, argoMonsterPark: 0, epicBonus: 0, ...patch });
    return simulateMain(x, real);
  };
  const base = make({});
  assert.ok(Math.abs(base.sourceRaw.extreme - real.weeklyRaw({ level: 288, epicMult: 5 }).extreme) < 1);
  assert.ok(Math.abs(make({ argoMonsterPark: 40 }).sourceRaw.extreme / base.sourceRaw.extreme - 1.4) < 1e-9, "커뮤니티 계산의 익스트림 0.1873% = 기본 0.1338% × 1.4");
  // 에픽 던전 추가 경험치는 1배 보상에 한 번만: 288레벨 악몽선경 1배 1,275,400,000,000 × (5 + 0.2) = 6,632,080,000,000 (하루1소재 식)
  assert.equal(base.sourceRaw.epic, 6_377_000_000_000);
  assert.equal(make({ epicBonus: 20 }).sourceRaw.epic, 6_632_080_000_000);
  assert.equal(make({ epicBonus: 20, epicMult: 1 }).sourceRaw.epic, 1_530_480_000_000);
  assert.ok(Math.abs(make({ argoMonsterPark: 40 }).sourceRaw.epic - base.sourceRaw.epic) < 1e-6, "몬파 추가 경험치는 에픽 던전에 안 붙는다");
});

test("기본 플레임 보유량은 다음 목요일 충전까지 남은 날 수만큼이라 기본값에서 소실이 없다", () => {
  const real = createMainContext();
  assert.equal(defaultMainInput("2026-10-08").personal.flame.stock, 24_000, "목요일(충전일)");
  assert.equal(defaultMainInput("2026-10-05").personal.flame.stock, Math.round(24_000 * 3 / 7), "월요일");
  assert.equal(defaultMainInput("2026-10-07").personal.flame.stock, Math.round(24_000 * 1 / 7), "수요일");
  ["2026-10-04", "2026-10-05", "2026-10-06", "2026-10-07", "2026-10-08", "2026-10-09", "2026-10-10"].forEach(day => {
    const result = analyzeMain(defaultMainInput(day), real).best.result;
    assert.ok(result.flame.overflowLost < 1, `${day}: 소실 ${result.flame.overflowLost}`);
  });
});

test("일요일 판수를 따로 넣을 수 있고, 값이 없으면 평일 판수를 따른다", () => {
  const real = createMainContext();
  const make = routine => {
    const x = isolated();
    Object.assign(x, { start: "2026-10-05", end: "2026-10-11" });
    x.personal.designDate = "2026-10-05";
    Object.assign(x.routine, { runsPerDay: 2, argoMonsterPark: 40, ...routine });
    return simulateMain(x, real);
  };
  const perRun = real.routineRaw({ level: 288, runs: 1, sundayKind: "none", grandis: false }).monsterPark;
  // 10/6(화)~10/10(토) 5일 × 2판 × 1.4 + 10/11(일) 7판 × (1 + 0.5 + 0.4)
  const week = make({ sundayRuns: 7 });
  assert.ok(Math.abs(week.sourceRaw.monsterPark - perRun * (5 * 2 * 1.4 + 7 * 1.9)) / week.sourceRaw.monsterPark < 1e-9);
  const same = make({ sundayRuns: 2 });
  assert.ok(Math.abs(same.sourceRaw.monsterPark - perRun * (5 * 2 * 1.4 + 2 * 1.9)) / same.sourceRaw.monsterPark < 1e-9);
  const legacy = (() => { const x = isolated(); Object.assign(x, { start: "2026-10-05", end: "2026-10-11" }); x.personal.designDate = "2026-10-05"; Object.assign(x.routine, { runsPerDay: 3, argoMonsterPark: 40 }); delete x.routine.sundayRuns; return simulateMain(x, real); })();
  assert.ok(Math.abs(legacy.sourceRaw.monsterPark - perRun * (5 * 3 * 1.4 + 3 * 1.9)) / legacy.sourceRaw.monsterPark < 1e-9, "옛 저장값은 평일 판수");
});

  test("같은 날 앞 컨텐츠로 레벨이 오르면 다음 컨텐츠는 새 레벨 값과 에픽 아이콘을 쓴다", async () => {
    const {experienceIcon}=await import('../lib/experience-source-icons.mjs');
  const real = createMainContext();
  // 10/8(목) 289레벨 99.5%: 익몬으로 290이 되면 에픽 던전은 아우룸 레기스 1배 2,174,400,000,000
  const weekly = isolated();
  Object.assign(weekly, { start: "2026-10-08", end: "2026-10-08", level: 289, exp: 99.5 });
  weekly.personal.designDate = "2026-10-08";
  Object.assign(weekly.routine, { extreme: true, epic: true, epicMult: 1, weeklyPending: true, argoMonsterPark: 0, epicBonus: 0 });
  const w = simulateMain(weekly, real);
  assert.equal(w.level, 290);
  assert.equal(w.sourceRaw.epic, 2_174_400_000_000);
    assert.equal(w.rows[0].sourceLevels.epic, 290);
    assert.equal(experienceIcon('epic', w.rows[0].sourceLevels.epic), '/experience-icons/epic-aurum.png');
  // 10/5 294레벨 99.95%: 몬파 1판으로 295가 되면 그란디스 일퀘는 기어드락까지 더한 370,429,319,424
  const daily = isolated();
  Object.assign(daily, { start: "2026-10-05", end: "2026-10-05", level: 294, exp: 99.95 });
  daily.personal.designDate = "2026-10-05";
  Object.assign(daily.routine, { runsPerDay: 1, sundayRuns: 1, grandis: true, todayPending: true, argoMonsterPark: 0, argoGrandis: 0 });
  const d = simulateMain(daily, real);
  assert.equal(d.level, 295);
  assert.equal(d.sourceRaw.grandis, 370_429_319_424);
});

test("추천은 가장 좋은 위치에서 0.05%p 안쪽인 후보 가운데서만 늦게 쓰는 쪽을 고른다", () => {
  const real = createMainContext();
  const input = defaultMainInput("2026-10-20");
  Object.assign(input, { level: 294, exp: 86.039 });
  input.plus.enabled = false;
  input.items.crimson = 11;
  input.personal.bosses = [];
  input.personal.mission.stepsDone = 30;
  input.personal.flame.couponsOwned = 2924;
  input.personal.flame.killsPerWeek = 13_071;
  Object.assign(input.routine, { epicMult: 1, weeklyPending: true, huntHoursPerWeek: 0 });
  const analysis = analyzeMain(input, real);
  const top = Math.max(...analysis.options.filter(option => option.summary.stepsCleared === analysis.best.summary.stepsCleared).map(option => option.summary.progress));
  assert.ok(top - analysis.best.summary.progress <= 0.0005 + 1e-12, `추천이 최고보다 ${((top - analysis.best.summary.progress) * 100).toFixed(4)}%p 낮다`);
  // 모든 기본 시작일에서도 같은 성질이 성립한다.
  ["2026-09-17", "2026-10-05", "2026-10-15", "2026-10-22", "2026-11-10"].forEach(day => {
    const a = analyzeMain(defaultMainInput(day), real);
    const steps = Math.max(...a.options.map(option => option.summary.stepsCleared));
    assert.equal(a.best.summary.stepsCleared, steps);
    const best = Math.max(...a.options.filter(option => option.summary.stepsCleared === steps).map(option => option.summary.progress));
    assert.ok(best - a.best.summary.progress <= 0.0005 + 1e-12, day);
  });
});

test('에픽 보상 자체로 290이 되면 그날 아이콘은 지급 직전의 악몽선경이다', async()=>{
  const {experienceIcon}=await import('../lib/experience-source-icons.mjs');
  const x=rewardOnly('2026-10-29',289,99.99);
  Object.assign(x.routine,{epic:true,epicMult:1,weeklyPending:true});
  const day=simulateMain(x,createMainContext()).rows[0];
  assert.equal(day.level,290);assert.equal(day.sourceLevels.epic,289);
  assert.equal(experienceIcon('epic',day.sourceLevels.epic),'/experience-icons/epic-nightmare.png');
});

test("아르고호의 가호는 11/25까지만 붙는다", () => {
  const real = createMainContext();
  const make = day => {
    const x = isolated();
    Object.assign(x, { start: day, end: day, level: 288, exp: 0 });
    x.personal.designDate = day;
    Object.assign(x.routine, { runsPerDay: 2, sundayRuns: 2, grandis: true, todayPending: true, argoMonsterPark: 50, argoGrandis: 10 });
    return simulateMain(x, real);
  };
  const on = make("2026-11-25");
  assert.ok(Math.abs(on.sourceRaw.monsterPark - 468_053_568_000) < 1);
  assert.ok(Math.abs(on.sourceRaw.grandis - 192_972_251_366.4) < 1);
  const off = make("2026-11-26");
  assert.equal(off.sourceRaw.monsterPark, 312_035_712_000);
  assert.equal(off.sourceRaw.grandis, 175_429_319_424);
});

test("등급을 올릴 때 이미 받은 레벨의 VIP 부스터와 4배 쿠폰도 함께 받는다", () => {
  const real = createMainContext();
  const x = isolated();
  Object.assign(x, { start: "2026-10-05", end: "2026-10-21", level: 288, exp: 0 });
  x.personal.enabled = false;
  x.plus = { enabled: true, tier: "free", claimedLevel: 10 };
  Object.assign(x.routine, { huntHoursPerWeek: 7, huntBonusPct: 0 });
  const rows = compareTiers(x, real);
  const by = Object.fromEntries(rows.map(row => [row.tier, row]));
  // 공식 813 표: 프리미엄 부스터 20·쿠폰 4, 프라임까지 부스터 40·쿠폰 10
  assert.deepEqual([by.free.extra.booster, by.free.extra.coupon4x], [0, 0]);
  assert.deepEqual([by.premium.extra.booster, by.premium.extra.coupon4x], [20, 4]);
  assert.deepEqual([by.prime.extra.booster, by.prime.extra.coupon4x], [40, 10]);
  const used = tier => by[tier].analysis.best.result.items.huntItemsUsed;
  assert.ok(Math.abs(used("premium").coupon4x - 4) < 1e-9 && Math.abs(used("premium").booster - 20) < 1e-9);
  assert.ok(Math.abs(used("prime").coupon4x - 10) < 1e-9 && Math.abs(used("prime").booster - 40) < 1e-9);
  assert.ok(by.prime.analysis.best.result.sourceRaw.booster > by.premium.analysis.best.result.sourceRaw.booster);
});

test("사냥으로 레벨 상한에 닿으면 4배 쿠폰과 부스터를 더 쓰지 않는다", () => {
  const real = createMainContext();
  const x = isolated();
  Object.assign(x, { start: "2026-09-17", end: "2026-10-21", level: 299, exp: 99.95 });
  x.personal.enabled = false;
  x.personal.flame.fieldKey = "same";
  x.plus = { enabled: true, tier: "premium", claimedLevel: 0 };
  Object.assign(x.routine, { huntHoursPerWeek: 4, huntBonusPct: 300 });
  const r = simulateMain(x, real);
  assert.ok(r.atCap);
  // 쓴 만큼만 경험치가 있어야 한다: 상한 뒤에 차감된 것이 없으면 사용량 × 단위 경험치 = 원천 합계
  const perSession = real.huntRaw({ level: 299, fieldLevel: 299 });
  assert.ok(Math.abs((r.sourceRaw.coupon4x || 0) - r.items.huntItemsUsed.coupon4x * 3 * perSession) < 1);
  assert.ok(Math.abs((r.sourceRaw.booster || 0) - r.items.huntItemsUsed.booster * 44_932_613_600) < 1);
  // 받은 것 = 쓴 것 + 소멸
  assert.ok(Math.abs(r.items.plusReceived.coupon4x - r.items.huntItemsUsed.coupon4x - r.items.expired.coupon4x) < 1e-9);
  assert.ok(Math.abs(r.items.plusReceived.booster - r.items.huntItemsUsed.booster - r.items.expired.booster) < 1e-9);
  assert.ok(r.items.expired.coupon4x > 3.9 && r.items.expired.booster > 19, `상한 직후라 거의 전부 남는다: 쿠폰 ${r.items.expired.coupon4x}, 부스터 ${r.items.expired.booster}`);
});

test("단계 보상 배수와 화면 값의 차이는 3.2만 EXP 안쪽이다 (화면 문구의 근거)", () => {
  const screen = { 286: 2_066_779_207_004, 287: 2_093_653_887_402, 288: 2_120_693_506_122, 289: 2_144_810_694_332 };
  const worst = Math.max(...Object.entries(screen).map(([level, raw]) => Math.abs(stepRewardRawForLevel(Number(level)) - raw)));
  assert.ok(worst > 30_000 && worst < 32_000, `가장 큰 차이 ${worst}`);
});

test("사냥터를 고르지 않으면 레벨을 따라 지역의 가장 높은 몬스터를 잡는다", () => {
  const real = createMainContext();
  assert.deepEqual([280, 284, 285, 286, 289, 290, 294, 295, 299].map(recommendedFieldLevel), [284, 284, 289, 289, 289, 294, 294, 299, 299]);
  assert.equal(huntFieldLevelFor({ fieldLevel: 0, fieldKey: "" }, 286), 289);
  assert.equal(huntFieldLevelFor({ fieldLevel: 0, fieldKey: "same" }, 286), 286);
  assert.equal(huntFieldLevelFor({ fieldLevel: 273, fieldKey: "x" }, 286), 273);
  // 289레벨 99%에서 시작해 290이 되면 플레임도 294레벨 몬스터 값으로 바뀐다(고정이면 289 값 그대로).
  const make = flamePatch => {
    const x = isolated();
    Object.assign(x, { start: "2026-10-05", end: "2026-10-08", level: 289, exp: 99.9 });
    x.personal.designDate = "2026-10-05";
    Object.assign(x.personal.flame, { stock: 3000, killsPerWeek: 7000, alloc: { shard: 3, exp: 0, erda: 0 }, ...flamePatch });
    return simulateMain(x, real);
  };
  const follow = make({});
  assert.equal(follow.level, 290);
  assert.ok(follow.sourceRaw.flame > follow.flame.killed * flameModelRaw(289) * 1.05, "레벨업 뒤에는 294레벨 몬스터 값");
  assert.ok(follow.sourceRaw.flame < follow.flame.killed * flameModelRaw(294) + 1);
  const fixed = make({ fieldLevel: 289 });
  assert.ok(Math.abs(fixed.sourceRaw.flame - fixed.flame.killed * flameModelRaw(289)) < 1);
  const same = make({ fieldKey: "same" });
  assert.ok(same.sourceRaw.flame < follow.sourceRaw.flame, "내 레벨과 같은 몬스터(289→290)는 추천(289→294)보다 낮다");
});

test("커스텀 포인트 비교: 같은 단계라면 조각 3, 더 넘길 수 있으면 필요한 만큼만 EXP", () => {
  const real = createMainContext();
  // 프라임·몰아쓰기 기본값은 EXP에 하나도 안 줘도 30단계를 넘는다.
  const richInput = defaultMainInput("2026-10-05"); richInput.routine.huntHoursPerWeek=4;
  const rich = compareAlloc(richInput, real);
  assert.equal(rich.length, 4);
  assert.deepEqual(rich.map(row => row.alloc.exp), [0, 1, 2, 3]);
  assert.deepEqual(rich.map(row => row.summary.stepsCleared), [42, 42, 42, 43]);
  assert.deepEqual(rich.find(row => row.recommended).alloc, { shard: 0, exp: 3, erda: 0 });
  // EXP에 많이 줄수록 교환권은 늘고 조각은 준다. 마감 위치는 줄지 않는다.
  for (let i = 1; i < 4; i += 1) {
    assert.ok(rich[i].couponsMade > rich[i - 1].couponsMade);
    assert.ok(rich[i].shardFragments < rich[i - 1].shardFragments);
    assert.ok(rich[i].summary.progress >= rich[i - 1].summary.progress - 1e-9);
  }
  assert.equal(rich[0].couponsMade, 0);
  assert.ok(Math.abs(rich[0].shardFragments - rich[0].flameKilled * 3 / 1500) < 1e-9);
  // 무료 등급의 286레벨 캐릭터(대표 화면: 68.287%, 4단계 완료)는 30단계에 못 닿으니 단계가 가장 많은 배분을 고른다.
  const poor = defaultMainInput("2026-10-05");
  poor.routine.huntHoursPerWeek=4;
  Object.assign(poor, { level: 286, exp: 68.287 });
  poor.plus.tier = "free";
  poor.personal.mission = { ...poor.personal.mission, mode: "screen", stepsDone: 4, nextTarget: { level: 286, exp: 69.714 }, nextRewardPct: 1.888 };
  const rows = compareAlloc(poor, real);
  const top = Math.max(...rows.map(row => row.summary.stepsCleared));
  assert.ok(top < 30);
  const pick = rows.find(row => row.recommended);
  assert.equal(pick.summary.stepsCleared, top);
  assert.ok(rows.filter(row => row.alloc.exp < pick.alloc.exp).every(row => row.summary.stepsCleared < top), "같은 단계라면 EXP에 덜 준 쪽");
  assert.ok(rows[3].summary.stepsCleared > rows[0].summary.stepsCleared, "이 캐릭터는 EXP에 줘야 단계가 는다");
  // 아직 교환하지 않은 EXP 포인트도 교환권으로 센다.
  const owned = defaultMainInput("2026-10-05");
  owned.personal.flame.expPointsOwned = 1234;
  const r = simulateMain(owned, real);
  assert.equal(r.coupons.used + r.coupons.expired, 12);
});

test("다음 단계 목표가 한 단계 넘게 멀면 알린다 (레벨만 바꾸고 예시 목표를 그대로 둔 경우)", () => {
  const real = createMainContext();
  // 대표 화면에서 실제로 있었던 입력: 286레벨 45%인데 다음 목표가 예시값 288레벨 49.948% 그대로
  const stale = defaultMainInput("2026-10-05");
  Object.assign(stale, { level: 286, exp: 45 });
  const far = simulateMain(stale, real);
  assert.ok(far.warnings.some(text => text.includes("다음 단계 목표(288레벨 49.948%)") && text.includes("통과한 단계 수를 바꿔도")), far.warnings.join(" | "));
  // 통과 단계 수만 바꾸면 마감 위치가 같다(그래서 알려야 한다). 무료 등급처럼 끝까지 못 가는 경우.
  const at = stepsDone => { const x = structuredClone(stale); x.plus.tier = "free"; x.personal.mission.stepsDone = stepsDone; return simulateMain(x, real).progress; };
  assert.equal(at(4), at(10));
  // 화면 값을 제대로 넣으면 경고가 없고, 통과 단계 수가 적을수록(남은 보상이 많을수록) 프라임 기본값의 마감 위치가 높다.
  const good = structuredClone(stale);
  Object.assign(good, { level: 286, exp: 68.287 });
  good.personal.mission = { ...good.personal.mission, stepsDone: 4, nextTarget: { level: 286, exp: 69.714 }, nextRewardPct: 1.888 };
  const ok = simulateMain(good, real);
  assert.ok(!ok.warnings.some(text => text.includes("다음 단계 목표(")), ok.warnings.join(" | "));
  const end = stepsDone => { const x = structuredClone(good); x.personal.mission.stepsDone = stepsDone; return analyzeMain(x, real).best.summary.progress; };
  assert.ok(end(4) > end(15) && end(15) > end(25));
  // 기본 예시값(288레벨 45%, 다음 목표 288레벨 49.948%)은 한 단계 안쪽이라 경고가 없다.
  assert.ok(!simulateMain(defaultMainInput("2026-10-05"), real).warnings.some(text => text.includes("다음 단계 목표(")));
});

test("레벨 경계에 걸친 다음 목표는 한 단계 안쪽이면 경고하지 않는다", () => {
  const real = createMainContext();
  const make = (level, exp, target) => {
    const x = defaultMainInput("2026-10-05");
    Object.assign(x, { level, exp });
    x.personal.mission = { ...x.personal.mission, mode: "screen", stepsDone: 10, nextTarget: target, nextRewardPct: 0 };
    return simulateMain(x, real).warnings.filter(text => text.includes("다음 단계 목표("));
  };
  // 289·99.9% → 290·4.936%, 294·99.9% → 295·1.966% 는 레벨별 간격으로 딱 한 단계다.
  assert.deepEqual(make(289, 99.9, { level: 290, exp: 4.936 }), []);
  assert.deepEqual(make(294, 99.9, { level: 295, exp: 1.966 }), []);
  assert.deepEqual(make(288, 45, { level: 288, exp: 53.8 }), []);
  // 한 단계를 분명히 넘으면 경고하고, 단계 수를 레벨별로 센다: 289·50% → 290·4.936% 는 50/8.1008 + 4.936/4.987… ≈ 7.2단계
  const far = make(289, 50, { level: 290, exp: 4.936 });
  assert.equal(far.length, 1);
  assert.match(far[0], /7\.[0-9]단계만큼/);
});

test("하루 안에서 레벨이 오르면 남은 사냥과 플레임은 새 사냥터 몬스터 값으로 계산한다", () => {
  const real = createMainContext();
  // 10/5 하루, 289레벨 99.99%, 사냥 주 4시간·추가 300%. 기대값은 코덱스가 레벨업 지점에서 나눠 따로 계산한 값.
  const hunt = isolated();
  Object.assign(hunt, { start: "2026-10-05", end: "2026-10-05", level: 289, exp: 99.99 });
  hunt.personal.enabled = false;
  hunt.plus.enabled = false;
  Object.assign(hunt.routine, { huntHoursPerWeek: 4, huntBonusPct: 300, todayPending: true });
  const h = simulateMain(hunt, real);
  assert.equal(h.level, 290);
  assert.ok(Math.abs(h.sourceRaw.hunt - 241_346_231_454.38) < 1, `사냥 ${h.sourceRaw.hunt}`);
  // 플레임 1,000마리: 289레벨 몬스터로 잡다가 290이 되면 294레벨 몬스터 값
  const fl = isolated();
  Object.assign(fl, { start: "2026-10-05", end: "2026-10-05", level: 289, exp: 99.99 });
  fl.personal.designDate = "2026-10-05";
  fl.plus.enabled = false;
  Object.assign(fl.personal.flame, { stock: 1000, killsPerWeek: 7000, alloc: { shard: 3, exp: 0, erda: 0 } });
  const f = simulateMain(fl, real);
  assert.ok(Math.abs(f.sourceRaw.flame - 359_102_253_989.34) < 1, `플레임 ${f.sourceRaw.flame}`);
  assert.equal(f.flame.killed, 1000);
});

test("표에 없는 사냥터 레벨은 260~299로 바꾸고 알리며, 사냥과 플레임이 같은 레벨을 쓴다", () => {
  const real = createMainContext();
  const x = isolated();
  Object.assign(x, { start: "2026-10-05", end: "2026-10-06", level: 288, exp: 0 });
  x.personal.designDate = "2026-10-05";
  Object.assign(x.personal.flame, { stock: 7, killsPerWeek: 7, fieldLevel: 259, alloc: { shard: 3, exp: 0, erda: 0 } });
  Object.assign(x.routine, { huntHoursPerWeek: 7, huntBonusPct: 0 });
  const r = simulateMain(x, real);
  assert.ok(r.warnings.some(text => text.includes("사냥터 몬스터 레벨은 260~299만")));
  assert.ok(Math.abs(r.sourceRaw.flame - r.flame.killed * flameModelRaw(260)) < 1);
  assert.ok(r.sourceRaw.hunt > 0, "사냥도 260레벨 몬스터로 계산된다");
  assert.equal(normalizeInput({ ...x, personal: { ...x.personal, flame: { ...x.personal.flame, fieldLevel: 5000 } } }, real).personal.flame.fieldLevel, 299);
  assert.equal(normalizeInput({ ...x, personal: { ...x.personal, flame: { ...x.personal.flame, fieldLevel: 0 } } }, real).personal.flame.fieldLevel, 0);
});

test("배분을 일부만 적으면 나머지는 0이다 (기본 조각 3과 섞이지 않는다)", () => {
  const real = createMainContext();
  const base = defaultMainInput("2026-10-05");
  const partial = normalizeInput({ ...base, personal: { ...base.personal, flame: { ...base.personal.flame, alloc: { exp: 3 } } } }, real).personal.flame.alloc;
  assert.deepEqual(partial, { shard: 0, exp: 3, erda: 0 });
  const none = normalizeInput({ ...base, personal: { ...base.personal, flame: { stock: 5 } } }, real).personal.flame.alloc;
  assert.deepEqual(none, { shard: 3, exp: 0, erda: 0 });
});

test("미션 목표를 넘어 보상으로 레벨이 오르면 남은 플레임은 새 값으로 계산한다", () => {
  const real = createMainContext();
  // 10/5 하루, 289레벨 98.99%, 29단계 완료, 다음 목표 289·99%(보상 1.472%), 플레임 1,000마리·조각 3. 기대값은 코덱스가 따로 계산.
  const x = isolated();
  Object.assign(x, { start: "2026-10-05", end: "2026-10-05", level: 289, exp: 98.99 });
  x.personal.designDate = "2026-10-05";
  x.plus.enabled = false;
  x.personal.mission = { ...x.personal.mission, mode: "screen", stepsDone: 29, nextTarget: { level: 289, exp: 99 }, nextRewardPct: 1.472 };
  Object.assign(x.personal.flame, { stock: 1000, killsPerWeek: 7000, alloc: { shard: 3, exp: 0, erda: 0 } });
  const r = simulateMain(x, real);
  assert.equal(r.level, 290);
  assert.ok(Math.abs(r.sourceRaw.flame - 359_102_253_989.34) < 1, `플레임 ${r.sourceRaw.flame}`);
  assert.ok(Math.abs(r.exp - 0.350730) < 1e-5, `최종 ${r.exp}`);
  assert.equal(r.mission.stepsCleared, 30);
});

test("레벨 상한에 닿으면 그 뒤 플레임은 잡지 않은 것으로 센다", () => {
  const real = createMainContext();
  // 10/21 하루, 299레벨 99.999%, 플레임 재고 1,000·EXP 3. 상한까지 약 40.823400마리.
  const x = isolated();
  Object.assign(x, { start: "2026-10-21", end: "2026-10-21", level: 299, exp: 99.999 });
  x.personal.designDate = "2026-10-21";
  x.plus.enabled = false;
  Object.assign(x.personal.flame, { stock: 1000, killsPerWeek: 7000, alloc: { shard: 0, exp: 3, erda: 0 } });
  const r = simulateMain(x, real);
  assert.ok(r.atCap);
  assert.ok(Math.abs(r.flame.killed - 40.823400) < 1e-4, `처치 ${r.flame.killed}`);
  assert.ok(Math.abs(r.flame.endStock - (1000 - r.flame.killed)) < 1e-9);
  assert.equal(r.coupons.made, 1, "약 40.82마리 × 3포인트 = 122포인트라 교환권 한 장이 생긴다");
  assert.equal(r.coupons.expired, 1);
  assert.ok(Math.abs(r.sourceRaw.flame - r.flame.killed * flameModelRaw(299)) < 1);
});

test("경험치가 0으로 들어가는 아이템은 쓰지 않은 것으로 센다", () => {
  const tiny = makeCtx({ huntRaw: () => 1, boosterRaw: () => 1e-8, huntKillsPer30Min: 9600, boosterKills: 1710 });
  const x = isolated();
  Object.assign(x, { start: "2026-10-21", end: "2026-10-21" });
  x.personal.enabled = false;
  x.plus.enabled = false;
  x.items.booster = 10;
  Object.assign(x.routine, { huntHoursPerWeek: 4, huntBonusPct: 0, todayPending: true });
  const r = simulateMain(x, tiny);
  assert.equal(r.items.huntItemsUsed.booster, 0);
  assert.equal(r.items.expired.booster, 10);
  assert.ok(!r.sourceRaw.booster);
});

test("끊어 계산해도 다 잡은 플레임은 정수로 세어 교환권이 한 장 덜 생기지 않는다", () => {
  const real = createMainContext();
  // 11/18 하루, 291레벨 98.99%, 29단계 완료, 다음 목표 291·99.09%, 플레임 3,500마리, 조각 2·EXP 1 → 3,500포인트 = 교환권 35장
  const x = isolated();
  Object.assign(x, { start: "2026-11-18", end: "2026-11-18", level: 291, exp: 98.99 });
  x.personal.designDate = "2026-11-18";
  x.plus.enabled = false;
  x.personal.mission = { ...x.personal.mission, mode: "screen", stepsDone: 29, nextTarget: { level: 291, exp: 99.09 }, nextRewardPct: 0 };
  Object.assign(x.personal.flame, { stock: 3500, killsPerWeek: 24_500, alloc: { shard: 2, exp: 1, erda: 0 } });
  const r = simulateMain(x, real);
  assert.ok(!r.atCap);
  assert.equal(r.flame.killed, 3500);
  assert.equal(r.flame.endStock, 0);
  assert.equal(r.coupons.made, 35);
  assert.ok(r.flame.expPoints < 1e-6);
});

test("이벤트 주차: 9/17이 1주차, 목요일마다 넘어가고 11/18이 9주차다", async () => {
  const P = await import("../lib/main-planner.mjs");
  assert.deepEqual(P.eventWeek("2026-09-17"), { week: 1, total: 9, daysLeft: 62, refillsLeft: 8 });
  assert.equal(P.eventWeek("2026-09-23").week, 1);
  assert.equal(P.eventWeek("2026-09-24").week, 2);
  assert.deepEqual(P.eventWeek("2026-10-09"), { week: 4, total: 9, daysLeft: 40, refillsLeft: 5 });
  assert.deepEqual(P.eventWeek("2026-11-18"), { week: 9, total: 9, daysLeft: 0, refillsLeft: 0 });
  assert.equal(P.eventWeek("2026-09-16").week, 0);
  assert.equal(P.eventWeek("2026-11-19").week, 0);
});

test("에픽 던전 EXP 1단계가 더해 주는 양은 교환권 장수로 딱 떨어진다: 악몽선경 2,520장, 아우룸 레기스 3,780장", async () => {
  const P = await import("../lib/main-planner.mjs");
  const T = await import("../lib/exp-tables.ts");
  for (const level of [285, 286, 287, 288, 289]) assert.ok(Math.abs(4 * T.epicDungeonBaseRaw(level) / P.couponRawForLevel(level) - 2520) < 1, `${level}`);
  for (const level of [290, 292, 294]) assert.ok(Math.abs(4 * T.epicDungeonBaseRaw(level) / P.couponRawForLevel(level) - 3780) < 1.5, `${level}`);
  assert.deepEqual(P.epicBonusStage1Info(289), { name: "악몽선경", maplePoint: 12_500 });
  assert.deepEqual(P.epicBonusStage1Info(290), { name: "아우룸 레기스", maplePoint: 15_000 });
});

test("본섭 미션 화면(2026-10-10): 293·27.162% 지정의 1~8단계와 30단계, 295레벨 연속 목표, 테섭 294·0% 제보를 재현한다", async () => {
  const P = await import("../lib/main-planner.mjs");
  const T = await import("../lib/exp-tables.ts");
  const ctx = T.createMainContext();
  const steps = P.buildMissionTable({ mode: "model", stepsDone: 0, designLevel: 293, designExp: 27.162 }, ctx).steps;
  const shown = [31.049, 34.935, 38.822, 42.708, 46.595, 50.481, 54.368, 58.255];
  shown.forEach((exp, index) => { assert.equal(steps[index].level, 293); assert.ok(Math.abs(steps[index].exp - exp) < 0.0006, `${index + 1}단계 ${steps[index].exp}`); });
  assert.equal(steps[29].level, 294);
  assert.ok(Math.abs(steps[29].exp - 40.182) < 0.0006, `30단계 ${steps[29].exp}`);
  // 보상: 293레벨 2,498,544,731,662 (0.638%), 294레벨 2,525,955,919,914 (0.586%)
  // 화면 정수와는 1억분의 1 수준(약 1만~3만 EXP)까지만 맞는다.
  assert.ok(Math.abs(P.stepRewardRawForLevel(293) / 2_498_544_731_662 - 1) < 2e-8);
  assert.ok(Math.abs(P.stepRewardRawForLevel(294) / 2_525_955_919_914 - 1) < 2e-8);
  // 295레벨 14~16단계 78.297 / 80.322 / 82.347
  assert.ok(Math.abs(P.stepRawForLevel(295) / ctx.reqRaw(295) * 100 - 2.025) < 0.0005);
  // 테섭 제보: 294·0% 지정 → 30단계 295·4.01%
  const ptr = P.buildMissionTable({ mode: "model", stepsDone: 0, designLevel: 294, designExp: 0 }, ctx).steps[29];
  assert.equal(ptr.level, 295);
  assert.ok(Math.abs(ptr.exp - 4.01) < 0.005, `${ptr.exp}`);
});

test("본섭 화면 5장: 실제 필요 경험치로 293·295·297 지정과 297 연속 목표를 재현한다", () => {
  const real = createMainContext();
  const near = (step, level, exp) => {
    assert.equal(step.level, level);
    assert.ok(Math.abs(step.exp - exp) <= 0.001, `단계${step.index}: ${step.exp} / 화면 ${exp}`);
  };
  const a = buildMissionTable({ mode: "model", designLevel: 297, designExp: 36.143 }, real).steps;
  near(a[0], 297, 37.852); near(a[23], 297, 77.179); near(a[29], 297, 87.438);
  const b = buildMissionTable({ mode: "screen", stepsDone: 10, nextTarget: { level: 297, exp: 70.476 }, nextRewardPct: 0.276 }, real).steps;
  near(b.find(s => s.index === 17), 297, 80.735); near(b.find(s => s.index === 30), 298, 2.719);
  const c = buildMissionTable({ mode: "screen", stepsDone: 13, nextTarget: { level: 295, exp: 78.297 } }, real).steps;
  near(c.find(s => s.index === 16), 295, 82.347); near(c.find(s => s.index === 30), 296, 9.833);
  const d = buildMissionTable({ mode: "model", designLevel: 293, designExp: 27.162 }, real).steps;
  near(d[29], 294, 40.182);
  const e = buildMissionTable({ mode: "screen", stepsDone: 18, nextTarget: { level: 293, exp: 38.900 } }, real).steps;
  near(e.find(s => s.index === 25), 293, 62.219); near(e.find(s => s.index === 30), 293, 81.652);
  assert.ok(Math.abs(stepRewardRawForLevel(297) - 2_906_893_519_104) < 1);
  assert.ok(Math.abs(stepRewardRawForLevel(298) - 2_937_852_688_320) < 1);
  assert.equal(Number((2_906_893_519_104 / real.reqRaw(297) * 100).toFixed(3)), 0.276);
  assert.equal(Number((2_937_852_688_320 / real.reqRaw(298) * 100).toFixed(3)), 0.254);
});

test("공식300레벨 보정 목표는 45단계를 유지하고 첫 30단계만 코인을 준다", () => {
  const real = createMainContext();
  const table = buildMissionTable({ mode: "model", designLevel: 299, designExp: 99.999 }, real);
  assert.equal(table.steps.length, 45);
  assert.ok(table.steps.every(s => s.level === 300 && s.exp === 0 && s.rewardRaw === 0));
  const x = rewardOnly("2026-11-18", 299, 99.999);
  x.personal.enabled = true;
  x.personal.mission = { mode: "model", designLevel: 299, designExp: 99.999, stepsDone: 0 };
  Object.assign(x.personal.flame, { stock: 1000, killsPerWeek: 7000, alloc: { shard: 0, exp: 3, erda: 0 } });
  const r = simulateMain(x, real);
  assert.equal(r.level, 300); assert.equal(r.exp, 0);
  assert.equal(r.mission.stepsCleared, 45); assert.equal(r.mission.coins, 30_000);
  assert.equal(r.mission.rewardRaw, 0);
  assert.ok(Math.abs(r.sourceRaw.flame - 17_377_598_540) < 1);
  const manual = buildMissionTable({ mode: "screen", stepsDone: 29, nextTarget: { level: 300, exp: 95 }, nextRewardPct: 1 }, real);
  assert.deepEqual(manual.steps.map(s => [s.index, s.level, s.exp, s.rewardRaw]), Array.from({length:16}, (_,i)=>[30+i,300,0,0]));
  const exact = buildMissionTable({ mode: "model", designLevel: 299, designExp: 98.94294013874703 }, real);
  assert.deepEqual([exact.steps[0].level, exact.steps[0].exp, exact.steps[0].rewardRaw], [300, 0, 0], "한 단계 끝이 정확히 299·100%여도 300 목표다");
});

test("296~299 입력도 등급·배분·지정 비교를 유지하고 295의 다음 지역을 기다리지 않는다", () => {
  const real = createMainContext();
  for (const level of [296, 297, 298, 299]) {
    const x = defaultMainInput("2026-10-09");
    x.level = level; x.exp = 20;
    x.personal.mission = { mode: "model", designLevel: level, designExp: 20, stepsDone: 0 };
    assert.equal(normalizeInput(x, real).level, level);
    assert.equal(recommendedFieldLevel(level), 299);
    const a = analyzeMain(x, real);
    assert.ok(a.options.every(option => Number.isFinite(option.summary.progress)));
    assert.deepEqual([...new Set(a.options.map(option => option.crimsonHold))], [0, 999]);
    assert.equal(compareTiers(x, real).length, 1);
    assert.equal(compareAlloc(x, real).length, 4);
    x.personal.designated = false;
    assert.ok(compareDesignation(x, real).every(row => Number.isFinite(row.summary.progress)));
  }
});


test("10/8 사과 보상은 상급 EXP 2,000장과 VIP 부스터 10개이며 10/21까지만 쓴다", () => {
  const real = createMainContext();
  for (const date of ["2026-10-07", "2026-10-08", "2026-10-21", "2026-10-22"]) {
    const x = rewardOnly(date); x.compensation = { adv: 2000, booster: 10 };
    x.routine.huntHoursPerWeek = 7; x.routine.huntFieldKey = "same";
    const r = simulateMain(x, real);
    const open = date === "2026-10-08" || date === "2026-10-21";
    assert.equal(r.sourceRaw.compensationAdv || 0, open ? 1_849_638_000_000 : 0);
    assert.equal(r.sourceRaw.compensationBooster || 0, open ? 312_383_104_000 : 0);
    assert.equal(r.compensation.used.adv, open ? 2000 : 0);
    assert.equal(r.compensation.used.booster, open ? 10 : 0);
    assert.equal(r.compensation.expired.adv, date === "2026-10-22" ? 2000 : 0);
  }
});

test("PLUS·사과·출석 부스터는 하루 사냥 마릿수를 공유하고 기한 순서로 쓴다", () => {
  const x = rewardOnly("2026-10-21");
  x.routine.huntHoursPerWeek = 3.5; // 하루 30분, 부스터100초씩 최대18개
  x.items.booster = 2; x.compensation = { adv: 0, booster: 2 }; x.attendance.booster = 10;
  const r = simulateMain(x, createMainContext());
  assert.equal(r.items.huntItemsUsed.booster, 2);
  assert.equal(r.compensation.used.booster, 2);
  assert.ok(Math.abs(r.attendance.used.booster - 10) < 1e-10);
  assert.equal(r.compensation.expired.booster, 0);
  assert.ok(Math.abs(r.attendance.leftover.booster - 0) < 1e-10);
});

test("300 직전의 사과 부스터는 실제로 들어간 분량만 쓰고 나머지는 만료된다", () => {
  const x = rewardOnly("2026-10-21", 299, 99.999);
  x.compensation = { adv: 0, booster: 10 }; x.routine.huntHoursPerWeek = 7;
  const real = createMainContext();
  const r = simulateMain(x, { ...real, huntRaw: () => 1e-20, boosterRaw: () => 100_000_000_000 });
  assert.equal(r.level, 300);
  assert.ok(Math.abs(r.compensation.used.booster - 0.043443996350625) < 1e-9);
  assert.ok(Math.abs(r.compensation.expired.booster - 9.956556003649375) < 1e-9);
  assert.ok(Math.abs(r.sourceRaw.compensationBooster - 17_377_598_540.25) < 1);
});

test("교환권은 290에 닿은 날 쓰거나 못 닿으면 11/18에 쓴다", () => {
  const x = rewardOnly("2026-10-21", 289, 99.99); x.personal.enabled = true;
  x.personal.couponPolicy = "level290"; x.personal.flame.couponsOwned = 100;
  x.routine.todayPending = true; x.routine.measuredPercentPerDay = 0.02;
  const r = simulateMain(x, createMainContext());
  assert.equal(r.level, 290); assert.equal(r.coupons.used, 100);
  assert.equal(r.sourceRaw.coupon, 230_079_264_000);
  const y = rewardOnly("2026-11-18", 286); y.personal.enabled = true;
  y.personal.couponPolicy = "level295"; y.personal.flame.couponsOwned = 100;
  assert.equal(simulateMain(y, createMainContext()).sourceRaw.coupon, 197_294_592_000);
});

test("상급 EXP·사우나·비약은 도달한 날 쓰고 각 보상의 마지막 날에도 남기지 않는다", () => {
  const x = rewardOnly("2026-10-20", 289, 99.99); x.rewardHold = 290;
  x.routine.measuredPercentPerDay = 0.02; x.compensation.adv = 2000; x.end = "2026-10-21";
  const r = simulateMain(x, createMainContext());
  assert.equal(r.sourceRaw.compensationAdv, 2_156_994_000_000);
  for (const date of ["2026-10-21", "2026-11-18"]) {
    const y = rewardOnly(date); y.rewardHold = 999;
    y.items.adv = 1; y.compensation.adv = 1; y.attendance.adv = 1;
    const z = simulateMain(y, createMainContext());
    assert.equal(z.sourceRaw.attendanceAdv, 924_819_000);
    assert.equal(z.sourceRaw.compensationAdv || 0, date === "2026-10-21" ? 924_819_000 : 0);
  }
});

test("기한이 지난 PLUS 보유량도 미사용 소멸 수량에 들어간다", () => {
  const x = rewardOnly("2026-10-22"); x.items.adv = 2000; x.items.booster = 10;
  const r = simulateMain(x, createMainContext());
  assert.equal(r.items.expired.adv, 2000); assert.equal(r.items.expired.booster, 10);
});


test("216조합: 경험치 합·주간 내역·플레임 재고가 보존된다", () => {
  const real = createMainContext();
  const cumulative = (level, exp) => {
    let raw = 0; for (let l = 280; l < level; l += 1) raw += REQ[l];
    return raw + (level < 300 ? REQ[level] * exp / 100 : 0);
  };
  for (const start of ["2026-09-17", "2026-10-12"]) for (const level of [285, 287, 289, 290, 293, 296])
    for (const tier of ["free", "premium", "prime"]) for (const epicMult of [1, 5]) for (const count of [0, 8, 10]) {
      const x = defaultMainInput(start); x.level = level; x.exp = 0;
      x.personal.mission = { mode: "model", stepsDone: 0, designLevel: level, designExp: 0 };
      x.personal.bosses = x.personal.bosses.slice(0, count); x.personal.flame.stock = 24_000;
      x.plus.tier = tier; x.routine.epicMult = epicMult; x.routine.weeklyPending = true;
      const r = simulateMain(x, real);
      const total = Object.values(r.sourceRaw).reduce((sum, raw) => sum + raw, 0);
      assert.ok(Math.abs(total - (cumulative(r.level, r.exp) - cumulative(level, 0))) < 2);
      for (const [source, raw] of Object.entries(r.sourceRaw)) {
        assert.ok(raw >= 0);
        assert.ok(Math.abs(raw - r.weeks.reduce((sum, week) => sum + (week.sourceRaw[source] || 0), 0)) < 2);
      }
      const refills = r.rows.slice(1).filter(row => new Date(row.date + "T00:00:00Z").getUTCDay() === 4).length;
      assert.ok(Math.abs(24_000 + refills * 24_000 - r.flame.overflowLost - r.flame.killed - r.flame.endStock) < 1e-6);
      assert.ok(r.flame.endStock >= -1e-6 && r.flame.endStock <= 36_000);
    }
});


test("지난 레벨에 모으던 저장값과 깨진 빈칸은 즉시·자동으로 정리한다", () => {
  const real = createMainContext();
  const a = normalizeInput({ level: 291, crimsonPlan: 290, couponPlan: "level290", rewardHold: 290 }, real);
  assert.equal(a.crimsonPlan, 0); assert.equal(a.couponPlan, "now"); assert.equal(a.rewardHold, 0);
  for (const broken of ["", "  ", false, [], {}, null, undefined]) assert.equal(normalizeInput({ crimsonPlan: broken }, real).crimsonPlan, "auto");
});

test("모으기 0은 기존 아이템 순서를 유지하고 옛 비약도 고른 시점에 쓴다", () => {
  const x = rewardOnly("2026-10-12", 284, 99); x.routine.todayPending = false;
  x.items.mech = 10; x.attendance.adv = 100;
  const a = simulateMain(x, createMainContext());
  assert.equal(a.sourceRaw.mech, 49_772_313_043_200);
  assert.equal(a.sourceRaw.attendanceAdv, 91_416_800_000);
  const y = rewardOnly("2026-10-12"); y.end = "2026-11-18"; y.rewardHold = 295; y.items.potion279 = 3;
  const b = simulateMain(y, createMainContext());
  assert.equal(b.rows.find(row => row.events.some(event => event.startsWith("성장의 비약")))?.date, "2026-11-18");
  assert.equal(b.sourceRaw.potion, 49_971_685_767_573);
});

test("직접 고른 사용 시점은 현재 결과와 등급·배분 비교에 같이 적용된다", () => {
  const x = defaultMainInput("2026-10-12"); x.plus.tier = "free"; x.crimsonPlan = 0; x.couponPlan = "now";
  const real = createMainContext(); const selected = analyzeMain(x, real).chosen;
  assert.equal(selected.crimsonHold, 0); assert.equal(selected.couponPolicy, "now");
  assert.equal(compareTiers(x, real)[0].summary.exp, selected.summary.exp);
  assert.equal(compareAlloc(x, real)[0].summary.exp, selected.summary.exp);
});

test("여기까지 선택 21개는 독립 원본의 보스 12종과 주간 EXP에 모두 일치한다", () => {
  const fixture = JSON.parse(readFileSync(new URL("./boss-selection-fixture.json", import.meta.url), "utf8"));
  assert.equal(fixture.solo.length, 21);
  for (const expected of fixture.solo) {
    const picked = bossPreset({ cutoffId: expected.id.replace("cut-", "") });
    assert.deepEqual(picked.map(boss => boss.id), expected.ids, expected.label);
    assert.equal(bossListWeeklyRaw(picked), expected.weeklyRaw, expected.label);
    assert.equal(picked.length, 12);
    assert.equal(new Set(picked.map(boss => PERSONAL_BOSS_TABLE.find(entry => entry.id === boss.id).boss)).size, 12);
  }
});

test("환산 표시 순서와 경험치 순서를 혼동하지 않는다: 익세·하카, 노림·카칼", () => {
  const seren = bossPreset({ cutoffId: "seren-extreme" }).map(boss => boss.id);
  assert.ok(!seren.includes("kaling-hard"), "경험치가 익세보다 작아도 하카는 선택한 범위 밖이다");
  assert.ok(seren.includes("kaling-normal"));
  assert.deepEqual(bossPreset({ cutoffId: "limbo-normal" }).map(boss => boss.id), [
    "kalos-chaos", "limbo-normal", "bellona-normal", "kaling-normal", "star-normal", "lotus-extreme",
    "adversary-normal", "seren-hard", "hilla-hard", "dunkel-hard", "will-hard", "dusk-chaos",
  ]);
  assert.equal(bossListWeeklyRaw(bossPreset({ cutoffId: "limbo-normal" })), 4_340_838_100_000);
});

test("최대 파티는 보스별 인원과 실제 받는 EXP 순으로 고르고 나눗셈을 매번 내린다", () => {
  const limbo = bossPreset({ cutoffId: "limbo-normal", partyMode: "max" });
  assert.deepEqual(limbo.map(boss => [boss.id, boss.party]), [
    ["limbo-normal", 3], ["bellona-normal", 3], ["lotus-extreme", 2], ["star-normal", 3], ["kalos-chaos", 6],
    ["adversary-normal", 3], ["kaling-normal", 6], ["seren-hard", 6], ["hilla-hard", 6], ["dunkel-hard", 6], ["will-hard", 6], ["dusk-chaos", 6],
  ]);
  assert.equal(bossListWeeklyRaw(limbo), 1_222_093_149_996);
  const top = bossPreset({ cutoffId: "jupiter-hard" });
  assert.equal(bossListWeeklyRaw(top), 25_293_088_600_000);
  assert.equal(bossListWeeklyRaw(bossPreset({ cutoffId: "jupiter-hard", partyMode: "max" })), 7_058_212_866_663);
  assert.equal(top.length, 12);
  assert.equal(bossPreset({ cutoffId: "jupiter-hard", limit: 99 }).length, 12);
  assert.deepEqual(bossPreset({ cutoffId: "jupiter-hard", limit: NaN }), []);
  assert.deepEqual(bossPreset({ cutoffId: "jupiter-hard", limit: -1 }), []);
});

test("추가 상위 구성은 실제 일별 계산에서도 주간 EXP를 한 번만 더한다", () => {
  const x = defaultMainInput("2026-10-12");
  x.end = x.start; x.level = 296; x.exp = 0; x.plus.enabled = false;
  x.personal.mission.stepsDone = 30;
  x.personal.flame.stock = 0; x.personal.flame.killsPerWeek = 0;
  Object.assign(x.routine, { runsPerDay: 0, sundayRuns: 0, grandis: false, extreme: false, epic: false, huntHoursPerWeek: 0 });
  x.personal.bosses = bossPreset({ cutoffId: "jupiter-hard" });
  const result = simulateMain(x, createMainContext());
  assert.equal(result.boss.clears, 12);
  assert.equal(result.sourceRaw.boss, 25_293_088_600_000);
  assert.ok(Math.abs(result.exp - 2.641731865443687) < 0.000001);
  x.personal.bosses.forEach(boss => { boss.doneThisWeek = true; });
  assert.equal(simulateMain(x, createMainContext()).sourceRaw.boss || 0, 0);
});

test("묶음·여기까지 선택은 같은 보스의 이번 주 처치를 난이도가 바뀌어도 유지한다", () => {
  const previous = [{ id: "lotus-hard", party: 6, doneThisWeek: true }, { id: "kaling-easy", party: 1, doneThisWeek: false }];
  const selected = replaceBossSelection(previous, bossPreset({ cutoffId: "kaling-normal" }));
  assert.equal(selected.find(boss => boss.id === "lotus-extreme").doneThisWeek, true);
  assert.equal(selected.find(boss => boss.id === "kaling-normal").doneThisWeek, false);
  assert.equal(selected.filter(boss => boss.doneThisWeek).length, 1);
  assert.equal(selected.length, 12);
  assert.equal(bossListWeeklyRaw(selected.filter(boss => !boss.doneThisWeek)), 2_342_670_300_000);
  assert.deepEqual(previous, [{ id: "lotus-hard", party: 6, doneThisWeek: true }, { id: "kaling-easy", party: 1, doneThisWeek: false }]);
  assert.equal(bossPreset({ cutoffId: "kaling-normal" }).some(boss => boss.doneThisWeek), false);
});

test("저장된 여기까지 목록의 기준은 복구하지만 직접 고른 일부 목록을 채우지 않는다", () => {
  assert.equal(bossCutoffFor([{ id: "lotus-hard" }, { id: "damien-hard" }, { id: "lucid-hard" }, { id: "will-hard" }]), "will-hard");
  assert.equal(bossCutoffFor(bossPreset({ cutoffId: "jupiter-hard", partyMode: "max" })), "jupiter-hard");
  assert.equal(bossCutoffFor(defaultMainInput("2026-10-12").personal.bosses), "kaling-easy", "기본 선택도 하세이카 버튼과 같다");
  assert.equal(bossCutoffFor([{ id: "limbo-normal" }]), "");
  assert.equal(bossCutoffFor([]), "");
  assert.equal(bossCutoffFor(null), "");
});


test("네 보스 구간의 주간 경험치와 기본 하세이카 12마리를 확인한다", () => {
  const cases = [["geommitsol",406_564_200_000,8],["minimum",1_193_473_100_000,12],["nokal-nojeok",1_772_901_500_000,12],["nohyung-exlotus",2_517_486_100_000,12]];
  for (const [id,raw,count] of cases) { const b=bossCommunityPreset(id);assert.equal(bossListWeeklyRaw(b),raw);assert.equal(b.length,count); }
  const initial=defaultMainInput("2026-10-09").personal.bosses;
  assert.equal(initial.length,12);
  assert.equal(bossListWeeklyRaw(initial),1_193_473_100_000);
  assert.ok(initial.some(b=>b.id==="kalos-easy"));
  assert.ok(initial.some(b=>b.id==="adversary-easy"));
  assert.ok(bossCommunityPreset("minimum").some(b=>b.id==="kalos-easy"));
  assert.ok(bossCommunityPreset("minimum").some(b=>b.id==="adversary-easy"));
});


test("무료 보상 수령 뒤 늦은 구매는 유료 보상만 한 번 받는다", () => {
  const ctx=createMainContext();
  const x=defaultMainInput("2026-10-13");x.end=x.start;
  x.plus={...x.plus,currentLevel:10,claimedLevel:10,claimedLevels:{free:10,premium:0,prime:0}};
  const expected={free:{crimson:0,adv:0,sauna:0,coupon4x:0,booster:0},premium:{crimson:5,adv:4500,sauna:0,coupon4x:4,booster:20},prime:{crimson:16,adv:13500,sauna:0,coupon4x:10,booster:40}};
  for(const tier of ["free","premium","prime"]){x.plus.tier=tier;assert.deepEqual(simulateMain(x,ctx).items.plusReceived,expected[tier]);}
  x.plus.tier="prime";x.plus.claimedLevels.premium=10;
  assert.deepEqual(simulateMain(x,ctx).items.plusReceived,{crimson:11,adv:9000,sauna:0,coupon4x:6,booster:20});
  x.end="2026-10-21";
  assert.deepEqual(simulateMain(x,ctx).items.plusReceived,{crimson:11,adv:9000,sauna:0,coupon4x:6,booster:20},"여러 날 계산해도 중복되지 않는다");
  x.start="2026-10-22";x.end=x.start;
  assert.deepEqual(simulateMain(x,ctx).items.plusReceived,expected.free);
});

test("옛 수령 입력과 같은 등급별 입력은 기존 결과·등급 비교를 유지한다", () => {
  const ctx=createMainContext();
  for(const tier of ["free","premium","prime"]) for(const received of [0,5,10]) {
    const x=defaultMainInput("2026-10-13");x.plus.tier=tier;x.plus.claimedLevel=received;
    const split=structuredClone(x);split.plus.claimedLevels={free:received,premium:tier!=="free"?received:0,prime:tier==="prime"?received:0};
    assert.deepEqual(simulateMain(split,ctx),simulateMain(x,ctx));
    const a=compareTiers(x,ctx),b=compareTiers(split,ctx);
    assert.deepEqual(b.map(r=>r.summary),a.map(r=>r.summary));
    assert.deepEqual(b.map(r=>r.extra),a.map(r=>r.extra));
  }
});

test("새 등급별 수령 입력의 범위·문자열·빈칸을 정리한다", () => {
  const clean=normalizeInput({start:"2026-10-13",plus:{tier:"prime",currentLevel:5,claimedLevels:{free:"10",premium:-1,prime:2.8}}},createMainContext());
  assert.deepEqual(clean.plus.claimedLevels,{free:5,premium:0,prime:2});
  assert.ok(!("claimedLevels" in normalizeInput({plus:{claimedLevels:null}},createMainContext()).plus));
});


test("9/17 지정 후 10/13 늦은 구매: 다섯 레벨×보스 없음/12마리×세 등급을 재현한다", () => {
  const fixture=JSON.parse(readFileSync(new URL("./late-buy-fixture.json",import.meta.url),"utf8"));
  const ctx=createMainContext();
  for(const row of fixture.rows) {
    const seed=defaultMainInput("2026-09-17");seed.routine.huntHoursPerWeek=4;Object.assign(seed,{level:row.designLevel,exp:0,end:"2026-10-12",crimsonPlan:0});
    seed.plus.tier="free";seed.personal.mission={mode:"model",stepsDone:0,designLevel:row.designLevel,designExp:0};
    if(row.bosses===0) seed.personal.bosses=[];
    const before=simulateMain(seed,ctx);
    assert.equal(before.level,row.before.level);assert.equal(before.mission.stepsCleared,row.before.steps);assert.ok(Math.abs(before.exp-row.before.exp)<1e-8);
    for(const tier of ["free","premium","prime"]) {
    const x=structuredClone(row.input);x.plus.tier=tier;
    const r=analyzeMain(x,ctx).chosen;
    assert.equal(r.summary.level,row.outcomes[tier].level, row.designLevel+" "+row.bosses+" "+tier);
    assert.equal(r.summary.stepsCleared,row.outcomes[tier].stepsCleared);
    assert.ok(Math.abs(r.summary.exp-row.outcomes[tier].exp)<1e-8);
    assert.equal(r.result.items.plusReceived.sauna,0,"무료 사우나를 두 번 지급하지 않는다");
    if(tier==="free") assert.equal(r.result.items.plusReceived.crimson,0);
    else assert.equal(r.result.items.plusReceived.crimson,tier==="premium"?5:16);
    }
  }
});

test("등급별 미수령 보상은 현재 레벨과 이후 목요일에 열리는 레벨을 각각 한 번만 준다", () => {
  const x=defaultMainInput("2026-10-04");x.end="2026-10-21";
  x.plus={...x.plus,tier:"prime",currentLevel:1,weeklyPoints:750,levelPoints:0,thisWeekRemaining:0,claimedLevels:{free:1,premium:0,prime:0}};
  const ctx=makeCtx({plusReward:(_level,tier)=>({crimson:1,adv:tier!=="free"?100:0,booster:tier==="prime"?2:0})});
  assert.deepEqual(simulateMain(x,ctx).items.plusReceived,{crimson:2,adv:300,sauna:0,coupon4x:0,booster:6});
  x.plus.enabled=false;
  assert.deepEqual(simulateMain(x,ctx).items.plusReceived,{crimson:0,adv:0,sauna:0,coupon4x:0,booster:0});
});


test("등급 비교 extra는 새 입력에서도 이미 받은 레벨의 추가 보상만 센다", () => {
  const x=defaultMainInput("2026-10-13");x.plus.tier="free";x.plus.claimedLevels={free:3,premium:0,prime:0};
  const row=compareTiers(x,createMainContext()).find(r=>r.tier==="premium");
  assert.deepEqual(row.extra,{crimson:1,adv:0,sauna:0,coupon4x:2,booster:10});
  assert.deepEqual(row.analysis.chosen.result.items.plusReceived,{crimson:5,adv:5000,sauna:1,coupon4x:4,booster:20});
});

test("본섭280~283 간격과 레벨 경계 보상을 반영한 여덟 지정 레벨의 1~30단계 회귀", () => {
  const rows=JSON.parse(readFileSync(new URL('./mission-first30-fixture.json',import.meta.url),'utf8'));
  const real=createMainContext();
  for(const row of rows) {
    const actual=buildMissionTable(row.mission,real).steps.slice(0,30);
    if(row.mission.designLevel<297) assert.deepEqual(actual,row.steps);
    else {
      // 정본 결정으로 297 필요EXP가 1 작아졌다. 단계·보상은 같고 % 표시에만 1e-12 미만 차이가 난다.
      assert.equal(actual.length,row.steps.length);
      actual.forEach((step,i)=>{
        const {exp,coordinate,...rest}=step,{exp:priorExp,coordinate:priorCoordinate,...prior}=row.steps[i];
        assert.deepEqual(rest,prior);
        assert.ok(Math.abs(exp-priorExp)<1e-12);assert.ok(Math.abs(coordinate-priorCoordinate)<1e-12);
      });
    }
  }
  assert.equal(stepRewardRawForLevel(286,31),413_371_629_158.4);
  assert.ok(Math.abs(stepRewardRawForLevel(290,45)-482_062_073_932.8)<0.001);
});

test("부스터 추가 경험치를 제외한 10/21까지 아홉 계산에 12/17 사우나 정수를 적용한다", () => {
  const rows=JSON.parse(readFileSync(new URL('./pre-october-fixture.json',import.meta.url),'utf8'));
  for(const row of rows) {
    const x={...row.input,plusOctober:defaultMainInput().plusOctober,magnifiers:defaultMainInput().magnifiers};
    // 역사 스냅샷은 추가 경험치 적용 전190마리 부스터다. +300%(×4)만 상쇄하고 나머지 계산은 고정한다.
    const real=createMainContext();assert.equal(x.routine.huntBonusPct,300);
    const r=simulateMain(x,{...real,boosterRaw:field=>real.boosterRaw(field)/4,huntLevelFactor:()=>1});
    assert.deepEqual({level:r.level,exp:r.exp,steps:r.mission.stepsCleared,coins:r.mission.coins,sourceRaw:r.sourceRaw},row.expected);
  }
});

test("이미 넘은 31단계는 10/22에 열리고 경험치만 받으며 코인은 30,000개를 넘지 않는다", () => {
  const x=rewardOnly('2026-10-21',290,90);x.personal.enabled=true;
  x.personal.mission={mode:'screen',stepsDone:30,nextRewardPct:0.164,nextTarget:{level:290,exp:80},secondTarget:{level:290,exp:95},intervalEnabled:true};
  const a=simulateMain(x,createMainContext());assert.equal(a.mission.stepsCleared,30);assert.equal(a.mission.rewardRaw,0);
  x.end='2026-10-22';const b=simulateMain(x,createMainContext());
  assert.equal(b.mission.stepsCleared,31);assert.equal(b.mission.coins,0);assert.equal(b.mission.totalCoins,30_000);
  assert.deepEqual(b.mission.newlyCleared.map(s=>[s.index,s.date]),[[31,'2026-10-22']]);
  assert.ok(Math.abs(b.mission.rewardRaw-482_062_073_932.8)<0.001);
});

test("299레벨 45단계 보정 문턱은 52.432% 부근이고 보정된 단계는 경험치가 없다", () => {
  const a=buildMissionTable({mode:'model',designLevel:299,designExp:52.431},createMainContext());
  assert.equal(a.steps[44].level,299);assert.ok(Math.abs(a.steps[44].exp-99.99869375638349)<1e-8);
  const b=buildMissionTable({mode:'model',designLevel:299,designExp:52.433},createMainContext());
  assert.deepEqual([b.steps[44].level,b.steps[44].exp,b.steps[44].rewardRaw],[300,0,0]);
});

test("10월 PLUS는 새 0레벨에서 시작해 3주차에 10레벨이 되고 9월 프라임 구매자는 무료만 받는다", () => {
  const period={plusStart:'2026-10-22',plusLastUseDay:'2026-11-18'};
  assert.deepEqual(plusLevelSchedule({enabled:true,currentLevel:0,levelPoints:0,weeklyPoints:2500,thisWeekRemaining:2500},'2026-10-22',period).map(r=>[r.date,r.level]),[['2026-10-22',0],['2026-10-28',3],['2026-10-29',6],['2026-11-05',10]]);
  for(const tier of ['prime']) {
    const x=rewardOnly('2026-10-22');x.end='2026-11-18';x.plus.tier=tier;x.plus.enabled=true;
    x.plusOctober={...defaultMainInput().plusOctober,tier:'prime'};
    assert.equal(normalizeInput(x,createMainContext()).plusOctober.tier,'free');
    assert.deepEqual(simulateMain(x,createMainContext()).items.octoberReceived,{crimson:1,adv:500,sauna:1.5,coupon4x:0,booster:0});
  }
});

test("10월 늦은 프라임 구매일에 지난 유료 보상만 받아 무료 보상을 중복하지 않는다", () => {
  const x=rewardOnly('2026-10-22');x.plus.tier='free';x.end='2026-10-29';
  x.plusOctober={...defaultMainInput().plusOctober,tier:'prime',purchaseDate:'2026-10-30'};
  const a=simulateMain(x,createMainContext());
  assert.deepEqual(a.items.octoberReceived,{crimson:1,adv:100,sauna:1,coupon4x:0,booster:0});
  x.end='2026-10-30';const b=simulateMain(x,createMainContext());
  assert.deepEqual(b.items.octoberReceived,{crimson:11,adv:7600,sauna:1,coupon4x:6,booster:20});
  x.plusOctober={...x.plusOctober,currentLevel:10,claimedLevels:{free:10,premium:0,prime:0},purchaseDate:'2026-10-22'};
  x.end=x.start;
  assert.deepEqual(simulateMain(x,createMainContext()).items.octoberReceived,{crimson:16,adv:13_500,sauna:0,coupon4x:10,booster:40});
});

test("9월 재고는 10/21에 끝나고 10월 재고만 11/18까지 쓰며 이후에는 재지급하지 않는다", () => {
  const x=rewardOnly('2026-10-22');x.items.adv=100;x.plusOctober.items.adv=200;
  const r=simulateMain(x,createMainContext());
  assert.equal(r.items.expired.adv,100);assert.ok(Math.abs(r.sourceRaw.adv-200*createMainContext().itemRaw('adv',286))<1);
  x.start=x.end='2026-11-18';x.plusOctober.items={booster:40,coupon4x:10};
  const last=simulateMain(x,createMainContext());assert.equal(last.items.octoberExpired.booster,40);assert.equal(last.items.octoberExpired.coupon4x,10);
  x.start=x.end='2026-11-19';x.plusOctober.enabled=true;x.plusOctober.currentLevel=10;
  const after=simulateMain(x,createMainContext());assert.equal(after.items.octoberReceived.crimson,0);assert.equal(after.items.octoberExpired.booster,40);assert.equal(after.items.huntItemsUsed.booster,0);
});

test("돋보기는 10/22부터 일과를 하는 날만 쓰고 탐정 유령에는 추가 경험치가 붙지 않는다", () => {
  const x=rewardOnly('2026-10-22',293,0);x.magnifiers={detectiveFree:false,detectiveBoughtPerDay:1,ordinaryPerDay:1,killsPerUse:190,bonusPct:300,fieldKey:'direct',fieldLevel:294};
  const a=simulateMain(x,createMainContext());
  assert.equal(a.sourceRaw.detectiveBoughtMagnifier,763_570_632_000);assert.equal(a.sourceRaw.ordinaryMagnifier,38_178_531_600);
  x.magnifiers.bonusPct=0;const b=simulateMain(x,createMainContext());assert.equal(b.sourceRaw.detectiveBoughtMagnifier,763_570_632_000);assert.equal(b.sourceRaw.ordinaryMagnifier,9_544_632_900);
  for(const date of ['2026-10-21','2026-11-19']) {x.start=x.end=date;assert.equal(simulateMain(x,createMainContext()).sourceRaw.detectiveBoughtMagnifier||0,0);}
  x.start=x.end='2026-10-22';x.routine.todayPending=false;assert.equal(simulateMain(x,createMainContext()).sourceRaw.detectiveBoughtMagnifier||0,0);
  x.routine.todayPending=true;x.level=299;x.exp=99.999;const cap=simulateMain(x,createMainContext());
  assert.equal(cap.level,300);assert.ok(Math.abs(cap.sourceRaw.detectiveBoughtMagnifier-17_377_598_540)<1);assert.equal(cap.sourceRaw.ordinaryMagnifier||0,0);
  const n=normalizeInput({...x,magnifiers:{detectivePerDay:'9',ordinaryPerDay:'30',killsPerUse:'-1',fieldKey:'direct',fieldLevel:'250'}},createMainContext());
  assert.deepEqual([n.magnifiers.detectiveFree,n.magnifiers.detectiveBoughtPerDay,n.magnifiers.ordinaryPerDay,n.magnifiers.killsPerUse,n.magnifiers.fieldLevel],[true,2,10,0,260]);
});

test("익스트림 림보·발드릭스는 청크 정수와 같고 실제 입장일 10/23 전에는 지급하지 않는다", () => {
  const real=createMainContext();const x=rewardOnly('2026-10-21');x.personal.enabled=true;
  x.personal.bosses=[{id:'limbo-extreme',party:3},{id:'baldrix-extreme',party:3}];
  assert.equal(simulateMain(x,real).sourceRaw.boss||0,0);
  x.start=x.end='2026-10-22';assert.equal(simulateMain(x,real).sourceRaw.boss||0,0);
  x.start=x.end='2026-10-23';const r=simulateMain(x,real);
  assert.equal(r.sourceRaw.boss,4_810_077_633_333);assert.equal(r.boss.clears,2);
});

test("개방 전 시작한 신규 보스는 10/23에 지급하고 다음 목요일에만 다시 지급한다", () => {
  const input = rewardOnly("2026-10-22", 290, 0);
  input.end = "2026-10-29";
  input.personal.enabled = true;
  input.personal.bosses = [{ id: "limbo-extreme", party: 1 }, { id: "baldrix-extreme", party: 1 }];
  const result = simulateMain(input, createMainContext());
  const bossDays = result.rows.filter(row => row.events.some(event => event.startsWith("보스 미션")));
  assert.deepEqual(bossDays.map(row => row.date), ["2026-10-23", "2026-10-29"]);
  assert.equal(result.sourceRaw.boss, 14_430_232_900_000 * 2);
  assert.equal(result.boss.clears, 4);
});

test("285·287·290 지정의 9월 프라임과 10월 프라임 여섯 사례를 재현한다", () => {
  const expected=[
    [285,'prime',288,57.77498274529932,35],[285,'free',288,58.43824288125889,35],
    [287,'prime',290,5.317756990321228,35],[287,'free',290,5.583916057407925,35],
    [290,'prime',291,67.35858070925798,34],[290,'free',291,67.51617391315212,34],
  ];
  for(const [level,tier,targetLevel,targetExp,steps] of expected) {
    const x=defaultMainInput('2026-09-17'); x.routine.huntHoursPerWeek=4;
    Object.assign(x,{level,exp:0});x.plus.tier=tier;
    x.personal.mission={mode:'model',designLevel:level,designExp:0,stepsDone:0};x.plusOctober.tier='prime';
    const r=analyzeMain(x,createMainContext()).chosen;
    assert.equal(r.summary.level,targetLevel);assert.ok(Math.abs(r.summary.exp-targetExp)<1e-8);assert.equal(r.summary.stepsCleared,steps);
    assert.equal(r.result.items.octoberReceived.crimson,tier==='prime'?1:17);assert.equal(r.result.mission.totalCoins,30_000);
  }
});

test("옛 30단계 완료 화면 값으로는 새 목표를 만들지 않고 실제 31단계 입력을 받는다", () => {
  const mission={mode:'screen',stepsDone:30,nextTarget:{level:290,exp:44.965},nextRewardPct:0.819};
  const old=buildMissionTable(mission,createMainContext());
  assert.equal(old.requiresTargetInput,true);assert.equal(old.scale,1);assert.deepEqual(old.steps,[]);
  assert.match(old.warnings[0],/31단계.*게임 화면에서 다시 넣어/);
  for (const value of [0, null, undefined, '']) assert.equal(buildMissionTable({...mission,nextRewardPct:value},createMainContext()).requiresTargetInput,true);
  const actual=buildMissionTable({...mission,nextTarget:{level:290,exp:49.969538},nextRewardPct:0.164},createMainContext());
  assert.equal(actual.steps.length,15);assert.equal(actual.steps[0].index,31);assert.equal(actual.scale,1);
  assert.equal(actual.steps[0].exp,49.969538);
  assert.ok(Math.abs(actual.steps[0].rewardRaw-482_062_073_932.8)<0.001);
  assert.ok(Math.abs(actual.steps[1].rewardRaw-482_062_073_932.8)<0.001);
  const x=rewardOnly('2026-10-22',290,40);x.personal.enabled=true;x.personal.mission=mission;
  const r=simulateMain(x,createMainContext());assert.equal(r.mission.requiresTargetInput,true);assert.equal(r.mission.stepsCleared,30);assert.equal(r.mission.rewardRaw,0);
});

test("9월 미참여자는 기본 등급 값이 남아 있어도 10월 프라임을 살 수 있다", () => {
  const x=rewardOnly('2026-10-22');x.end='2026-11-18';x.plus.tier='prime';x.plus.enabled=false;
  x.plusOctober={...defaultMainInput().plusOctober,tier:'prime'};
  assert.equal(normalizeInput(x,createMainContext()).plusOctober.tier,'prime');
  assert.deepEqual(simulateMain(x,createMainContext()).items.octoberReceived,{crimson:17,adv:14000,sauna:1.5,coupon4x:10,booster:40});
  x.plus.enabled=true;assert.equal(normalizeInput(x,createMainContext()).plusOctober.tier,'free');
});

test("10월 남은 PLUS는 9월 소멸량에 합산하지 않는다", () => {
  const x=rewardOnly('2026-11-18',299,99.999);x.plusOctober={...defaultMainInput().plusOctober,items:{crimson:2,adv:1000}};
  const r=simulateMain(x,createMainContext());
  assert.deepEqual(r.items.expired,{crimson:0,adv:0,sauna:0,coupon4x:0,booster:0});
  assert.equal(r.items.octoberExpired.crimson,3);assert.equal(r.items.octoberExpired.adv,983);assert.equal(r.items.octoberExpired.sauna,0.5);
});

test("10월 항목이 없는 직접 엔진 입력은 옛 계산을 유지하고 새 방문 기본값과 구분한다", () => {
  const legacy=normalizeInput({start:'2026-10-18'},createMainContext());
  assert.equal(legacy.plusOctober.enabled,false);assert.equal(legacy.magnifiers.detectiveFree,false);assert.equal(legacy.magnifiers.detectiveBoughtPerDay,0);
  const fresh=normalizeInput(defaultMainInput('2026-10-18'),createMainContext());
  assert.equal(fresh.plusOctober.enabled,true);assert.equal(fresh.magnifiers.detectiveFree,true);assert.equal(fresh.magnifiers.detectiveBoughtPerDay,0);
});

test("코인 시점 비교의 합계와 차이는 모두 30단계까지만 센다", () => {
  const rows=[{index:29,date:'2026-10-20'},{index:30,date:'2026-10-21'},{index:31,date:'2026-10-22'},{index:45,date:'2026-11-18'}];
  assert.equal(missionCoinsThroughDay(rows,'2026-10-20'),1000);
  assert.equal(missionCoinsThroughDay(rows,'2026-10-21'),2000);
  assert.equal(missionCoinsThroughDay(rows,'2026-11-18'),2000);
  assert.equal(missionCoinsThroughDay(rows.slice(2),'2026-11-18'),0);
});

test("10/22 전에도 완료한 30단계 목표를 직접 넣으면 31단계부터 이어 볼 수 있다", () => {
  const mission={mode:'screen',targetKind:'last30',stepsDone:30,nextTarget:{level:290,exp:34.956},nextRewardPct:0.819};
  const table=buildMissionTable(mission,createMainContext());
  assert.equal(table.steps.length,15);assert.equal(table.steps[0].index,31);
  assert.ok(Math.abs(table.steps[0].exp-39.960538140622795)<1e-9);
  assert.ok(Math.abs(table.steps[0].rewardRaw-482_062_073_932.8)<0.001);
  assert.equal(table.steps[14].level,291);assert.ok(Math.abs(table.steps[14].exp-9.206344012892561)<1e-9);
  const x=rewardOnly('2026-10-18',290,40);x.end='2026-10-21';x.personal.enabled=true;x.personal.mission=mission;
  const before=simulateMain(x,createMainContext());assert.equal(before.mission.requiresTargetInput,false);assert.equal(before.mission.stepsCleared,30);assert.equal(before.mission.rewardRaw,0);
  x.end='2026-10-22';const after=simulateMain(x,createMainContext());assert.equal(after.mission.stepsCleared,31);assert.deepEqual(after.mission.newlyCleared.map(s=>[s.index,s.date]),[[31,'2026-10-22']]);
  assert.ok(Math.abs(after.mission.rewardRaw-482_062_073_932.8)<0.001);
  x.personal.mission.nextTarget.exp=44.965;assert.equal(simulateMain(x,createMainContext()).mission.requiresTargetInput,true,'이미 완료한 목표는 지금 위치보다 앞일 수 없다');
});

test("PLUS·출석·사과 부스터는 추가 경험치만 받고 레벨 차 보정은 받지 않는다", () => {
  for(const kind of ['plus','attendance','compensation']) {
    const x=rewardOnly('2026-10-21',288,0);
    Object.assign(x.routine,{huntHoursPerWeek:3.5,huntBonusPct:300,huntFieldKey:'direct',huntFieldLevel:288});
    if(kind==='plus') x.items.booster=1;else x[kind].booster=1;
    const r=simulateMain(x,{...createMainContext(),huntRaw:()=>1e-20});
    const source={plus:'booster',attendance:'attendanceBooster',compensation:'compensationBooster'}[kind];
    assert.equal(r.sourceRaw[source],32_053_197_600,'10×190×4,217,526×4');
    assert.equal(kind==='plus'?r.items.huntItemsUsed.booster:r[kind].used.booster,1);
    x.routine.huntBonusPct=0;
    assert.equal(simulateMain(x,{...createMainContext(),huntRaw:()=>1e-20}).sourceRaw[source],8_013_299_400);
  }
});

test("일반 돋보기와 VIP 부스터는 레벨 차와 무관하게 같은 몬스터·추가 경험치에서 같은 양이다", () => {
  const x=rewardOnly('2026-10-22',290,0);
  Object.assign(x.routine,{huntHoursPerWeek:3.5,huntBonusPct:300,huntFieldKey:'direct',huntFieldLevel:288});
  x.attendance.booster=1;x.magnifiers={detectiveFree:false,detectiveBoughtPerDay:1,ordinaryPerDay:1,killsPerUse:190,bonusPct:300,fieldKey:'direct',fieldLevel:288};
  const r=simulateMain(x,{...createMainContext(),huntRaw:()=>1e-20});
  assert.ok(Math.abs(r.sourceRaw.attendanceBooster-32_053_197_600)<0.001);assert.ok(Math.abs(r.sourceRaw.ordinaryMagnifier-32_053_197_600)<0.001);
  assert.equal(r.sourceRaw.detectiveBoughtMagnifier,641_063_952_000,'탐정은 레벨 차 +2여도 ×800만 적용');
  x.magnifiers.bonusPct=0;
  const zero=simulateMain(x,{...createMainContext(),huntRaw:()=>1e-20});
  assert.ok(Math.abs(zero.sourceRaw.ordinaryMagnifier-8_013_299_400)<0.001);assert.equal(zero.sourceRaw.detectiveBoughtMagnifier,641_063_952_000);
});

test("부스터 한 개 도중 레벨이 오르면 나머지 분량은 새 몬스터 값으로 다시 계산한다", () => {
  const x=rewardOnly('2026-10-21',289,99.99);
  Object.assign(x.routine,{huntHoursPerWeek:3.5,huntBonusPct:300,huntFieldKey:'same'});x.items.booster=1;
  const r=simulateMain(x,{...createMainContext(),huntRaw:()=>1e-20});
  assert.equal(r.level,290);assert.equal(r.items.huntItemsUsed.booster,1);
  // 289에서 14,569,577,764.187 EXP를 채운 뒤 남은 비율에 290레벨 단가 36,429,216,800 EXP 적용.
  assert.ok(Math.abs(r.sourceRaw.booster-34_626_317_844.75287)<2);
  const zero=simulateMain(x,{...createMainContext(),huntRaw:()=>1e-20,huntLevelFactor:()=>0});
  assert.equal(zero.items.huntItemsUsed.booster,1);assert.equal(zero.items.expired.booster,0);assert.equal(zero.sourceRaw.booster,r.sourceRaw.booster,"레벨 차 함수를 참조하지 않는다");
});


test("9월 프리미엄만 사면 10월은 무료·프라임만 받고 프리미엄 줄을 중복 지급하지 않는다", () => {
  const x=rewardOnly('2026-10-22');x.end='2026-11-18';x.plus.enabled=true;x.plus.tier='premium';
  x.plusOctober={...defaultMainInput().plusOctober,tier:'prime'};
  assert.deepEqual(octoberPlusTierOptions(x.plus),['free','prime']);
  assert.deepEqual(octoberPlusRewardLines(x.plus,'prime'),['free','prime']);
  assert.deepEqual(simulateMain(x,createMainContext()).items.octoberReceived,{crimson:12,adv:9500,sauna:1.5,coupon4x:6,booster:20});
  x.plusOctober.tier='premium';assert.equal(normalizeInput(x,createMainContext()).plusOctober.tier,'free');
  assert.deepEqual(simulateMain(x,createMainContext()).items.octoberReceived,{crimson:1,adv:500,sauna:1.5,coupon4x:0,booster:0});
  x.plus.enabled=false;assert.deepEqual(octoberPlusTierOptions(x.plus),['free','premium','prime']);
  assert.deepEqual(octoberPlusRewardLines(x.plus,'prime'),['free','premium','prime']);
});

test("9월 프리미엄의 10월 늦은 프라임 구매는 그날 지난 프라임 줄만 받고 무료는 한 번만 받는다", () => {
  const x=rewardOnly('2026-10-22');x.plus.enabled=true;x.plus.tier='premium';x.end='2026-10-29';
  x.plusOctober={...defaultMainInput().plusOctober,tier:'prime',purchaseDate:'2026-10-30'};
  assert.deepEqual(simulateMain(x,createMainContext()).items.octoberReceived,{crimson:1,adv:100,sauna:1,coupon4x:0,booster:0});
  x.end='2026-10-30';
  assert.deepEqual(simulateMain(x,createMainContext()).items.octoberReceived,{crimson:8,adv:6100,sauna:1,coupon4x:4,booster:0});
  x.start=x.end='2026-11-05';x.plusOctober.currentLevel=10;x.plusOctober.claimedLevels={free:10,premium:0,prime:0};x.plusOctober.purchaseDate=x.start;
  assert.deepEqual(simulateMain(x,createMainContext()).items.octoberReceived,{crimson:11,adv:9000,sauna:0,coupon4x:6,booster:20});
  x.plusOctober.claimedLevels.prime=10;
  assert.deepEqual(simulateMain(x,createMainContext()).items.octoberReceived,{crimson:0,adv:0,sauna:0,coupon4x:0,booster:0});
});

test("285·287·290 지정의 9월 프리미엄·10/22 프라임 구매는 무료와 프라임 줄로 이어진다", () => {
  for(const [level,targetLevel,targetExp,steps] of [[285,288,58.2269805107896,35],[287,290,5.53599108151936,35],[290,291,67.4391224936646,34]]) {
    const x=defaultMainInput('2026-09-17'); x.routine.huntHoursPerWeek=4;
    Object.assign(x,{level,exp:0});x.plus.tier='premium';
    x.personal.mission={mode:'model',designLevel:level,designExp:0,stepsDone:0};x.plusOctober.tier='prime';x.plusOctober.purchaseDate='2026-10-22';
    const r=analyzeMain(x,createMainContext()).chosen;
    assert.equal(x.personal.bosses.length,12);assert.equal(r.summary.level,targetLevel);assert.ok(Math.abs(r.summary.exp-targetExp)<1e-8);assert.equal(r.summary.stepsCleared,steps);
    assert.deepEqual(r.result.items.octoberReceived,{crimson:12,adv:9500,sauna:1.5,coupon4x:6,booster:20});assert.equal(r.result.mission.totalCoins,30000);
  }
});

test("부스터가 없는 18사례는 게시본45d2861 입력과 12/17 사우나로 10/21까지 위치·단계·경험치 내역·재고를 재현한다", () => {
  const fixture=JSON.parse(readFileSync(new URL('./booster-zero-fixture.json',import.meta.url),'utf8'));
  assert.equal(fixture.baseline,'45d2861');assert.equal(fixture.rows.length,18);
  for(const row of fixture.rows) {
    const r=simulateMain(row.input,createMainContext());
    assert.equal(r.items.plusReceived.booster,0);assert.equal(r.sourceRaw.booster||0,0);assert.equal(r.sourceRaw.attendanceBooster||0,0);assert.equal(r.sourceRaw.compensationBooster||0,0);
    // 10월 판의 추가 재고 칸은 모두 0이어야 하며, 게시본에 있던 칸만 같은 구조로 비교한다.
    const {octoberReceived,octoberExpired,...septemberItems}=r.items;
    assert.deepEqual(octoberReceived,{crimson:0,adv:0,sauna:0,coupon4x:0,booster:0});
    assert.deepEqual(octoberExpired,{crimson:0,adv:0,sauna:0,coupon4x:0,booster:0});
    assert.deepEqual({level:r.level,exp:r.exp,steps:r.mission.stepsCleared,sourceRaw:r.sourceRaw,items:septemberItems,flame:r.flame},row.expected);
  }
});


test("본섭 P·Q의 281~283 연속 목표는 시작행을 바꿔도 누적 표시 오차 안쪽이다", () => {
  const live=JSON.parse(readFileSync(new URL('../docs/research/claude-followup-280-magnifiers-2026-10-23/live-samples.json',import.meta.url),'utf8'));
  for(const sample of live.missionScreens280) {
    for(const start of [21,22,24]) {
      const targets=sample.targets.filter(t=>t[0]>=start),first=targets[0];
      const built=buildMissionTable({mode:'screen',stepsDone:start-1,nextTarget:{level:first[1],exp:first[2]},nextRewardPct:0},createMainContext());
      for(const[index,level,exp]of targets){const got=built.steps.find(s=>s.index===index);assert.ok(Math.abs((got.level-level)*100+got.exp-exp)<(start===21?0.001:0.0015),sample.id+' '+start+'→'+index);}
    }
  }
  const first=buildMissionTable({mode:'model',designLevel:280,designExp:0},createMainContext()).steps[0];
  assert.equal(first.level,280);assert.ok(Math.abs(first.exp-28.055)<0.0005,'독립 테섭 슬라이드 첫 목표');
});

test("본섭 정수 보상3건은 표시 목표의 반올림·버림 범위에서 레벨 넘김으로 재현한다", () => {
  const ctx=createMainContext();
  // 목표는 소수셋째자리 표시여서 실제 위치는 반올림/버림의 합집합[-0.0005,+0.001)%p에 있다.
  // N=502828.8도 화면 정수와 비경계에서 최대4.2만EXP 차이가 있어 그 범위만 별도 허용한다.
  for(const[level,exp,index,observed,calculated]of [[273,80.466,7,1283034328078,1283033943902.602],[274,99.872,8,1458835917903,1458830579347.8804],[276,93.532,11,1487539147116,1487539344057.496]]) {
    const actual=stepRewardRawForTarget(level,exp,ctx,index);
    assert.ok(Math.abs(actual-calculated)<1);
    const edges=[exp-0.0005,exp+0.001].map(p=>stepRewardRawForTarget(level,p,ctx,index));
    assert.ok(observed>=Math.min(...edges)-42000&&observed<=Math.max(...edges)+42000,'원본 정수가 표시 정밀도 범위 안');
  }
});

test("294·99.991% 추가단계는 다음 레벨 몬스터로 이어 보상0.131%를 재현하고 입력을 차단하지 않는다", () => {
  const ctx=createMainContext(),raw=stepRewardRawForTarget(294,99.991,ctx,37);
  assert.ok(Math.abs(raw-562752195193.7423)<1);
  assert.equal((raw/ctx.reqRaw(294)*100).toFixed(3),'0.131');
  const table=buildMissionTable({mode:'screen',stepsDone:36,nextTarget:{level:294,exp:99.991},nextRewardPct:0.131},ctx);
  assert.ok(!table.requiresTargetInput);assert.equal(table.scale,1);assert.ok(Math.abs(table.steps[0].rewardRaw-562752195193.7423)<1);
});

test("레벨 경계 보상은 단계30·31의 서로 다른 마릿수와 300 종료를 지킨다", () => {
  const ctx=createMainContext();
  assert.ok(Math.abs(stepRewardRawForTarget(290,99.999,ctx,30)-2437184259906.167)<1);
  assert.ok(Math.abs(stepRewardRawForTarget(290,99.999,ctx,31)-487429090395.7671)<1);
  assert.ok(Math.abs(stepRewardRawForTarget(299,99.999,ctx,45)-17377598540.25)<1);
  assert.equal(stepRewardRawForTarget(300,0,ctx,45),0);
});


test("일일 안내는 시작 전 미래 계획·종료 후·무료 사용 선택을 구분한다", async () => {
  const {dailyHuntDescription,dailyHuntStatus}=await import('../lib/main-planner.mjs');
  const input=defaultMainInput('2026-10-21');input.routine.huntHoursPerWeek=0;
  assert.match(dailyHuntDescription(input),/아직 시작 전/);
  assert.match(dailyHuntStatus(input),/^10\/22부터의 계획/);
  input.start='2026-10-22';assert.doesNotMatch(dailyHuntStatus(input),/부터의 계획/);
  assert.match(dailyHuntStatus(input),/무료 돋보기 1개 받음/);
  input.start='2026-11-19';assert.match(dailyHuntDescription(input),/종료/);
  assert.equal(dailyHuntStatus(input),'이벤트 종료 · 무료 돋보기 없음 · 사냥 시간 추가 없음');
  input.start='2026-11-18';input.routine.dailyTenThousand=false;input.routine.huntHoursPerWeek=4;input.magnifiers.detectiveFree=false;
  assert.match(dailyHuntStatus(input),/무료 돋보기 없음/);
});

test("하루30분 기본1회이며 1만마리 선택은 일퀘 가정만 더하고 사냥EXP는 보충하지 않는다", () => {
  assert.equal(defaultMainInput('2026-10-09').routine.huntHoursPerWeek * 2 / 7,1);
  const x=rewardOnly('2026-10-23',293,0);x.routine.dailyTenThousand=true;
  Object.assign(x.magnifiers,{detectiveFree:false,detectiveBoughtPerDay:3,fieldKey:'direct',fieldLevel:294});
  const ctx={...createMainContext(),huntRaw:()=>100e9};
  let result=simulateMain(x,ctx);
  assert.equal(result.sourceRaw.hunt||0,0);assert.equal(result.hunting.extraHours,0);
  assert.equal(result.magnifiers.free,1);assert.equal(result.magnifiers.bought,2);
  assert.equal(result.magnifiers.freeRaw,763_570_632_000);
  x.routine.huntHoursPerWeek=3.5;result=simulateMain(x,ctx);
  assert.equal(result.sourceRaw.hunt,400e9);assert.equal(result.hunting.hours,0.5);
  assert.equal(detectiveDailyPlan(x,ctx).huntKillsPerDay,9600);
  x.routine.dailyTenThousand=false;x.routine.huntHoursPerWeek=7;x.magnifiers.detectiveFree=true;
  result=simulateMain(x,ctx);assert.equal(result.magnifiers.free,0);assert.equal(result.magnifiers.bought,3);
});

test("하루30분 횟수는 실측EXP·쿠폰·부스터 시간에 쓰고 실측에 추경을 재적용하지 않는다", () => {
  const x=rewardOnly('2026-11-18',293,0);
  Object.assign(x.routine,{huntHoursPerWeek:3.5,huntMeasuredEokPer30Min:1000,huntBonusPct:3000});
  x.plusOctober.items={booster:40,coupon4x:10};
  const r=simulateMain(x,createMainContext());
  assert.equal(r.sourceRaw.hunt,100e9);assert.equal(r.items.huntItemsUsed.coupon4x,1);assert.equal(r.items.huntItemsUsed.booster,18);
  assert.equal(r.hunting.extraHours,0);assert.equal(r.magnifiers.free,0);
});

test("일퀘 가정의 무료 돋보기는 이벤트 양끝·오늘 완료·300상한을 지킨다", () => {
  const x=rewardOnly('2026-10-21',293,0);x.routine.dailyTenThousand=true;x.end='2026-10-23';
  const ctx=createMainContext();let r=simulateMain(x,ctx);
  assert.equal(r.magnifiers.free,2);assert.equal(r.hunting.hours,0);
  x.start='2026-11-18';x.end='2026-11-19';x.routine.todayPending=false;
  assert.equal(simulateMain(x,ctx).magnifiers.free,0);
  x.routine.todayPending=true;assert.equal(simulateMain(x,ctx).magnifiers.free,1);
  x.start=x.end='2026-10-23';x.level=299;x.exp=99.999;
  r=simulateMain(x,ctx);assert.equal(r.level,300);assert.equal(r.magnifiers.free,1);assert.ok(Math.abs(r.magnifiers.freeRaw-17_377_598_540.25)<1);
  x.routine.huntHoursPerWeek=3.5;r=simulateMain(x,ctx);assert.equal(r.magnifiers.free,0);assert.ok(r.hunting.hours<0.5);
});

test("주간 저장은 하루30분 횟수로 손실 없이 표시하고 구 무료 판정은 선택으로 옮긴다", async () => {
  const {mergeSaved,parseSaved,serializeSaved}=await import('../lib/saved-input.mjs');
  for(const hours of [0,2,3.5,4,7.123456]){
    const old=rewardOnly('2026-10-23',287,20.162);old.routine.huntHoursPerWeek=hours;
    delete old.routine.dailyTenThousand;old.magnifiers.detectiveFree=true;
    const saved=mergeSaved(old,'2026-10-25');saved.end=old.end;
    assert.equal(saved.routine.huntHoursPerWeek,hours);
    assert.equal(saved.routine.dailyTenThousand,hours*2/7*9600>=10000);
    assert.ok(Math.abs(saved.routine.huntHoursPerWeek*2/7*7*0.5-hours)<1e-14);
    const a=simulateMain(old,createMainContext()),b=simulateMain(saved,createMainContext());
    assert.equal(a.exp,b.exp);assert.deepEqual(a.sourceRaw,b.sourceRaw);
    for(const selected of [false,true]){saved.routine.dailyTenThousand=selected;assert.equal(parseSaved(serializeSaved(saved),'2026-10-26').routine.dailyTenThousand,selected);}
  }
});

test("날짜별 전 출처 합계는 기간·주차 합계 및 실제 시작→종료 EXP와 맞는다", async () => {
  const {EXPERIENCE_SOURCE_LABELS,roundedExperienceSources,dailyExperienceBreakdown}=await import('../lib/experience-breakdown.mjs');
  const ctx=createMainContext();
  for(const start of ['2026-10-09','2026-10-21','2026-10-22','2026-11-18'])for(const cap of [false,true]){
    const x=defaultMainInput(start);if(cap){x.level=299;x.exp=99.999;}
    x.magnifiers.ordinaryPerDay=2;x.magnifiers.detectiveBoughtPerDay=2;
    x.attendance={adv:6000,sauna:4,booster:40,potion269:1,potion279:1};x.compensation={adv:2000,booster:10};
    const r=analyzeMain(x,ctx).chosen.result,totals={};
    const display=dailyExperienceBreakdown(r.rows,r.sourceRaw);
    assert.equal(display.days.reduce((sum,day)=>sum+day.total,0),display.period.total);
    for(const source of display.period.entries)assert.equal(display.days.reduce((sum,day)=>sum+(day.entries.find(e=>e.id===source.id)?.shown||0),0),source.shown);
    for(const [i,day]of display.days.entries()){
      assert.equal(day.entries.reduce((sum,e)=>sum+e.shown,0),day.total);
      for(const entry of day.entries)assert.ok(Math.abs(entry.shown-r.rows[i].sourceRaw[entry.id])<1);
    }
    let priorLevel=x.level,priorExp=x.exp;
    for(const day of r.rows){
      for(const [id,raw]of Object.entries(day.sourceRaw)){assert.ok(EXPERIENCE_SOURCE_LABELS[id],id);assert.ok(raw>=0);totals[id]=(totals[id]||0)+raw;}
      assert.equal(day.totalRaw,Object.values(day.sourceRaw).reduce((a,b)=>a+b,0));
      let gain=0;for(let level=priorLevel;level<=day.level&&level<300;level++)gain+=ctx.reqRaw(level)*((level===day.level?day.exp:100)-(level===priorLevel?priorExp:0))/100;
      assert.ok(Math.abs(gain-day.totalRaw)<2,`${day.date}: ${gain-day.totalRaw} EXP`);
      const shown=roundedExperienceSources(day.sourceRaw);assert.equal(shown.entries.reduce((sum,e)=>sum+e.shown,0),shown.total);
      priorLevel=day.level;priorExp=day.exp;
    }
    assert.deepEqual(Object.keys(totals).sort(),Object.keys(r.sourceRaw).sort());
    for(const [id,raw]of Object.entries(r.sourceRaw)){
      assert.ok(Math.abs(totals[id]-raw)<2,id);
      assert.ok(Math.abs(r.weeks.reduce((sum,w)=>sum+(w.sourceRaw[id]||0),0)-raw)<2,id);
    }
  }
  assert.deepEqual(roundedExperienceSources({}),{entries:[],total:0});
  assert.equal(roundedExperienceSources({futureSource:0.7,hunt:0.7}).entries.reduce((sum,e)=>sum+e.shown,0),1);
});

test("획득시점 레벨별 비율은 한 출처의 레벨 경계·뒤 출처·300상한에서 실제 오른 %와 맞는다", async () => {
  const {dailyExperienceBreakdown}=await import('../lib/experience-breakdown.mjs');
  const x=rewardOnly('2026-10-23',288,90);
  x.routine.runsPerDay=1;x.routine.grandis=true;x.routine.argoGrandis=0;
  const ctx={...createMainContext(),reqRaw:level=>level===288?100:200,routineRaw:()=>({monsterPark:30,grandis:20})};
  let r=simulateMain(x,ctx),d=r.rows[0];
  assert.deepEqual(d.start,{level:288,exp:90,steps:x.personal.mission.stepsDone});
  assert.equal(d.level,289);assert.equal(d.exp,20);
  assert.deepEqual(d.levelSources,{288:{monsterPark:10},289:{monsterPark:20,grandis:20}});
  assert.deepEqual(d.levelUps,[{from:288,to:289,source:'monsterPark'}]);
  let b=dailyExperienceBreakdown(r.rows,r.sourceRaw,ctx.reqRaw);
  assert.equal(b.days[0].percent,30);assert.equal(b.period.percent,30);
  assert.equal(b.days[0].entries.find(e=>e.id==='monsterPark').percent,20);
  assert.deepEqual(b.days[0].entries.find(e=>e.id==='monsterPark').parts.map(p=>[p.level,p.percent]),[[288,10],[289,10]]);
  x.level=299;x.exp=95;r=simulateMain(x,ctx);d=r.rows[0];
  assert.deepEqual(d.levelSources,{299:{monsterPark:10}});assert.equal(d.level,300);
  b=dailyExperienceBreakdown(r.rows,r.sourceRaw,ctx.reqRaw);assert.equal(b.days[0].percent,5);
});

test("전 출처의 레벨별EXP·획득%·시작끝 위치와 단계보상 연쇄는 보존된다", async () => {
  const {dailyExperienceBreakdown}=await import('../lib/experience-breakdown.mjs');
  const ctx=createMainContext();
  for(const [date,level,exp]of [['2026-10-09',288,45],['2026-10-22',280,99.9],['2026-10-23',287,99.9],['2026-11-18',299,99.99]]){
    const x=defaultMainInput(date);Object.assign(x,{level,exp});
    x.magnifiers.ordinaryPerDay=2;x.magnifiers.detectiveBoughtPerDay=2;
    x.personal.mission={...x.personal.mission,mode:'model',stepsDone:0,designLevel:level,designExp:exp};
    const r=simulateMain(x,ctx),b=dailyExperienceBreakdown(r.rows,r.sourceRaw,ctx.reqRaw);
    let from={level:x.level,exp:x.exp};
    r.rows.forEach((day,i)=>{
      assert.equal(day.start.level,from.level);assert.ok(Math.abs(day.start.exp-from.exp)<1e-9);
      const raw={};for(const sources of Object.values(day.levelSources))for(const [id,value]of Object.entries(sources))raw[id]=(raw[id]||0)+value;
      for(const [id,value]of Object.entries(day.sourceRaw))assert.ok(Math.abs(value-(raw[id]||0))<1,id);
      const gain=(day.level-day.start.level)*100+day.exp-day.start.exp;
      assert.ok(Math.abs(gain-b.days[i].percent)<1e-8,day.date);
      assert.equal(Math.round(b.days[i].entries.reduce((sum,e)=>sum+Math.round(e.shownPercent*100),0)),Math.round(b.days[i].shownPercent*100));
      assert.equal(b.days[i].shownPercent,Math.round(gain*100)/100);
      for(const entry of b.days[i].entries)assert.equal(entry.parts.reduce((sum,p)=>sum+Math.round(p.shownPercent*100),0),Math.round(entry.shownPercent*100));
      assert.deepEqual(day.levelUps.map(up=>up.to),Array.from({length:day.level-day.start.level},(_,j)=>day.start.level+j+1));
      from=day;
    });
    assert.ok(Math.abs(b.period.percent-((r.level-x.level)*100+r.exp-x.exp))<1e-8);
    assert.equal(b.period.entries.reduce((sum,e)=>sum+Math.round(e.shownPercent*100),0),Math.round(b.period.shownPercent*100));
    assert.equal(b.days.reduce((sum,day)=>sum+Math.round(day.shownPercent*100),0),Math.round(b.period.shownPercent*100));
  }
});

test('몬파 아이콘의 지역은 날짜 시작/끝이 아니라 실제 지급 직전 레벨로 연결한다',async()=>{
  const {monsterParkRegion,experienceIcon}=await import('../lib/experience-source-icons.mjs');
  const x=rewardOnly('2026-10-23',284,99);
  x.routine.runsPerDay=1;
  const ctx={...createMainContext(),reqRaw:()=>100,routineRaw:()=>({monsterPark:10,grandis:0})};
  const day=simulateMain(x,ctx).rows[0];
  assert.equal(day.level,285);assert.equal(day.sourceLevels.monsterPark,284);
  assert.equal(monsterParkRegion(day.sourceLevels.monsterPark),'arteria');
  assert.equal(experienceIcon('monsterPark',day.sourceLevels.monsterPark),'/experience-icons/monster-park-arteria.png');
  for(const [level,region]of [[280,'arteria'],[284,'arteria'],[285,'carcion'],[289,'carcion'],[290,'tallahart'],[294,'tallahart'],[295,'geardrak'],[299,'geardrak']]){
    assert.equal(monsterParkRegion(level),region);
    assert.equal(experienceIcon('monsterPark',level),`/experience-icons/monster-park-${region}.png`);
  }
});

test("옛 돋보기0~3개 입력은 하루1만마리 이상일 때 ca0ec4a 입력과 12/17 사우나로 마감 위치·단계·경험치를 재현한다", () => {
  const fixture=JSON.parse(readFileSync(new URL('./detective-legacy-fixture.json',import.meta.url),'utf8'));
  assert.equal(fixture.baseline,'ca0ec4a');assert.equal(fixture.rows.length,4);
  for(const row of fixture.rows){const r=simulateMain(row.input,createMainContext());assert.equal(r.level,row.expected.level);assert.ok(Math.abs(r.exp-row.expected.exp)<1e-8);assert.equal(r.mission.stepsCleared,row.expected.steps);
    const {detectiveFreeMagnifier=0,detectiveBoughtMagnifier=0,...sources}=r.sourceRaw;
    if(detectiveFreeMagnifier+detectiveBoughtMagnifier>0)sources.detectiveMagnifier=detectiveFreeMagnifier+detectiveBoughtMagnifier;
    assert.deepEqual(Object.keys(sources).sort(),Object.keys(row.expected.sourceRaw).sort());
    for(const key of Object.keys(sources))assert.ok(Math.abs(sources[key]-row.expected.sourceRaw[key])<2,key);
  }
});


test("부스터와 일반 돋보기는 레벨 차 함수 없이 같은 레벨에서도32053197600EXP이고 일반 사냥 보정은 유지한다", () => {
  const x=rewardOnly('2026-10-22',288,0);
  Object.assign(x.routine,{huntHoursPerWeek:3.5,huntBonusPct:300,huntFieldKey:'direct',huntFieldLevel:288});x.attendance.booster=1;
  x.magnifiers={detectiveFree:false,detectiveBoughtPerDay:0,ordinaryPerDay:1,killsPerUse:190,bonusPct:300,fieldKey:'direct',fieldLevel:288};
  const ctx={...createMainContext(),huntRaw:()=>1e-20,huntLevelFactor:()=>{throw Error('아이템에서 레벨 차 함수를 부르면 안 됨');}};
  const r=simulateMain(x,ctx);assert.equal(r.sourceRaw.attendanceBooster,32053197600);assert.equal(r.sourceRaw.ordinaryMagnifier,32053197600);
  const real=createMainContext();assert.equal(real.huntLevelFactor(0),1.2);assert.equal(real.huntRaw({level:288,fieldLevel:288}),48585899520);assert.equal(real.huntRaw({level:290,fieldLevel:288}),44537074560);
});

test("부스터·일반 돋보기0개인6사례는 db3bac6 입력과 12/17 사우나로 위치·단계·경험치 내역·재고를 재현한다", () => {
  const f=JSON.parse(readFileSync(new URL('./no-booster-magnifier-fixture.json',import.meta.url),'utf8'));assert.equal(f.base,'db3bac6');assert.equal(f.rows.length,6);
  for(const row of f.rows){const r=simulateMain(row.input,createMainContext());for(const key of ['booster','attendanceBooster','compensationBooster','ordinaryMagnifier'])assert.equal(r.sourceRaw[key]||0,0);
    assert.deepEqual({level:r.level,exp:r.exp,steps:r.mission.stepsCleared,sourceRaw:r.sourceRaw,items:r.items},row.expected);
  }
});

test("깨진 10월 수령 레벨·magnifiers null은 NaN이나 오류 없이 기본값으로 정리한다", () => {
  const ctx = createMainContext();
  const x = defaultMainInput("2026-10-25");
  x.plusOctober = { ...x.plusOctober, enabled: true, currentLevel: 5, claimedLevel: "abc", claimedLevels: {} };
  const clean = normalizeInput(x, ctx);
  assert.deepEqual(clean.plusOctober.claimedLevels, { free: 0, premium: 0, prime: 0 });
  assert.equal(clean.plusOctober.claimedLevel, 0);
  const zero = structuredClone(x); zero.plusOctober.claimedLevel = 0;
  assert.deepEqual(simulateMain(x, ctx).items.octoberReceived, simulateMain(zero, ctx).items.octoberReceived);
  assert.ok(simulateMain(zero, ctx).items.octoberReceived.adv > 0, "열린 10월 보상이 실제로 지급된다");
  // 일부 등급만 저장돼 있으면 나머지는 정리된 claimedLevel을 따른다.
  x.plusOctober.claimedLevel = 3; x.plusOctober.claimedLevels = { free: 2 };
  assert.deepEqual(normalizeInput(x, ctx).plusOctober.claimedLevels, { free: 2, premium: 3, prime: 3 });
  assert.deepEqual(normalizeInput(normalizeInput(x, ctx), ctx).plusOctober, normalizeInput(x, ctx).plusOctober, "두 번 정리해도 같다");

  const nullMagnifiers = { ...defaultMainInput("2026-10-25"), magnifiers: null };
  assert.doesNotThrow(() => simulateMain(nullMagnifiers, ctx));
  assert.deepEqual(normalizeInput(nullMagnifiers, ctx).magnifiers, normalizeInput({ ...nullMagnifiers, magnifiers: {} }, ctx).magnifiers);
});

test("선택이 없던 옛 입력의 무료 돋보기 판정은 실제로 계산할 주간 사냥 시간과 같다", () => {
  const ctx = createMainContext();
  const legacy = hours => normalizeInput({ start: "2026-10-25", routine: hours == null ? {} : { huntHoursPerWeek: hours }, magnifiers: { detectiveFree: true } }, ctx).routine;
  const missing = legacy();
  assert.equal(missing.huntHoursPerWeek, defaultMainInput("2026-10-25").routine.huntHoursPerWeek);
  assert.equal(missing.dailyTenThousand, missing.huntHoursPerWeek * 2 / 7 * 9600 >= 10000, "판정과 계산 시간이 어긋나지 않는다");
  assert.equal(legacy(3.5).dailyTenThousand, false, "하루 9,600마리는 1만 마리 미만");
  assert.equal(legacy(4).dailyTenThousand, true);
});

test("eventWeek은 9/17 1주차부터 11/18 마지막 날까지 남은 충전과 일수를 센다", async () => {
  const { eventWeek } = await import("../lib/main-planner.mjs");
  for (const date of ["2026-09-16", "2026-11-19"]) assert.equal(eventWeek(date).week, 0, date);
  assert.equal(eventWeek("2026-09-17").week, 1);
  assert.equal(eventWeek("2026-11-18").daysLeft, 0);
  assert.ok(eventWeek("2026-09-17").refillsLeft > eventWeek("2026-11-12").refillsLeft);
  assert.equal(eventWeek("2026-11-12").refillsLeft, 0);
});

test("엔진이 지급하는 290~299 에픽(아우룸 ×1·×5·×9와 보약)과 295~299 몬파(기어드락)는 하루1소재 10/25 원표와 같다", () => {
  const { tables } = JSON.parse(readFileSync(new URL("../docs/research/haru1sojae-crosscheck-2026-10-25.json", import.meta.url), "utf8"));
  const real = createMainContext();
  const aurum = tables.b.value, zones = tables.d.value;
  for (let level = 290; level <= 299; level += 1) {
    // 10/22(목) 주간 지급. 0%에서 시작해 한 번 지급으로 레벨이 바뀌지 않는다.
    for (const [epicMult, stage] of [[1, "stage0"], [5, "stage1"], [9, "stage2"]]) for (const epicBonus of [0, 100]) {
      const x = isolated();
      Object.assign(x, { start: "2026-10-22", end: "2026-10-22", level, exp: 0 });
      x.personal.designDate = x.start;
      Object.assign(x.routine, { epic: true, epicMult, epicBonus, weeklyPending: true });
      const r = simulateMain(x, real);
      assert.equal(r.sourceRaw.epic, aurum[level][stage] + aurum[level].stage0 * epicBonus / 100, `${level} ×${epicMult} +${epicBonus}%`);
      assert.equal(r.rows[0].sourceLevels.epic, level);
    }
    // 10/27(화) 몬파 3판, 아르고 +50%. 290~294 탈라하트, 295~299 기어드락.
    const x = isolated();
    Object.assign(x, { start: "2026-10-27", end: "2026-10-27", level, exp: 0 });
    x.personal.designDate = x.start;
    Object.assign(x.routine, { runsPerDay: 3, todayPending: true, argoMonsterPark: 50 });
    const zone = level >= 295 ? "기어드락" : "탈라하트";
    assert.equal(simulateMain(x, real).sourceRaw.monsterPark, zones[zone] * 3 * 1.5, `${level} ${zone}`);
  }
});
