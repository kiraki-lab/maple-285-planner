import assert from "node:assert/strict";
import test from "node:test";
import { itemConversionRequiredExperience } from "../lib/exp-tables.ts";
import {
  DRONE_EVENT_TOTAL,
  DRONE_LEVEL_RANGE,
  DRONE_MULTIPLIER_BANDS,
  DRONE_MOB_BASE_EXP_200_259,
  DRONE_REQUIRED_EXP_200_259,
} from "../lib/drone-data.mjs";
import {
  charactersToTarget,
  clampDroneField,
  defaultMultiplierAt,
  droneBandAt,
  droneExpAt,
  dronesChargedBy,
  dronesToTarget,
  fieldMobLevel,
  makeDroneTables,
  multiplierFromObserved,
  planDrones,
  remainingEventDrones,
  simulateDroneCharacter,
} from "../lib/drone-planner.mjs";

const tables = makeDroneTables(itemConversionRequiredExperience);
// 예전 단일 배수. 그때 고른 경계 재현 사례(4·5회차 등)는 이 배수에서만 경계에 걸리므로 그대로 이 값으로 돌린다.
const OLD_SINGLE = 106.449;
// 추천 사냥터 표를 비우면 사냥터 칸을 비웠을 때 예전처럼 「내 레벨 사냥터」로 계산한다.
// 추천 사냥터가 들어오기 전에 고른 재현·경계 사례는 그 조건에서만 경계에 걸리므로 이 표로 돌린다.
const OWN = [];

test("드론 표는 200~259 60칸이고 260 이상은 기존 하루1소재 표와 이어진다", () => {
  assert.equal(Object.keys(DRONE_REQUIRED_EXP_200_259).length, 60);
  assert.equal(Object.keys(DRONE_MOB_BASE_EXP_200_259).length, 60);
  const sum = Object.values(DRONE_REQUIRED_EXP_200_259).reduce((a, b) => a + b, 0);
  assert.equal(sum, 4_615_017_820_163); // 나무위키 누적 열 4,626,480,155,393 - 11,462,335,230
  assert.equal(tables.required(260), 1_731_919_984_062);
  assert.equal(tables.base(260), 1_725_461);
  for (let level = 200; level <= 299; level++) {
    assert.ok(tables.required(level) > 0, `required ${level}`);
    assert.ok(tables.base(level) > 0, `base ${level}`);
  }
});

test("공지 규칙: 4만 마리씩 네 번, 늦게 시작해도 같은 날이면 같은 수", () => {
  assert.equal(DRONE_EVENT_TOTAL, 160_000);
  assert.equal(dronesChargedBy("2026-11-18"), 0);
  assert.equal(dronesChargedBy("2026-12-06"), 120_000);
  assert.equal(dronesChargedBy("2026-12-10"), 160_000);
  assert.equal(remainingEventDrones(0), 160_000);
  assert.equal(remainingEventDrones(170_000), 0);
});

test("배수 구간은 200~299 를 빈틈없이 덮고, 경계 284|285·289|290 에서 바뀐다", () => {
  assert.equal(DRONE_MULTIPLIER_BANDS[0].from, 200);
  assert.equal(DRONE_MULTIPLIER_BANDS.at(-1).to, 299);
  for (let i = 1; i < DRONE_MULTIPLIER_BANDS.length; i++) assert.equal(DRONE_MULTIPLIER_BANDS[i].from, DRONE_MULTIPLIER_BANDS[i - 1].to + 1);
  assert.deepEqual([200, 259, 260, 284, 285, 289, 290, 299].map(defaultMultiplierAt), [85.845967, 85.845967, 85.845967, 85.845967, 101.2984545, 101.2984545, 106.449, 106.449]);
  assert.equal(droneBandAt(150).from, 200); // 범위 밖은 레벨을 묶어서 고른다
  assert.equal(droneBandAt(400).to, 299);
});

// 아래 기대값은 엔진과 별개로 쓴 손 계산(과제 폴더 scripts/hand_check.py, 분수·정수 연산, 출력 research/hand-check-bands-output.txt)에서 왔다.
// 대표 실측 반영(2026-12-06, 배수 85.845967·101.2984545) 뒤 값은 scripts/hand_check_v5.py(출력 research/hand-check-v5-output.txt 의 B)로 다시 구했다.
test("대표 실측점: 몬스터 Lv.289 드론 1마리 = 432,087,443, Lv.219 = 26,045,151", () => {
  assert.equal(droneExpAt(289, defaultMultiplierAt, tables), 432_087_443);
  assert.equal(droneExpAt(219, defaultMultiplierAt, tables), 26_045_151);
  // 실측에서 거꾸로 구한 배수도 같은 구간의 기본값과 같은 값을 돌려준다
  assert.equal(droneExpAt(289, multiplierFromObserved(289, 432_087_443, tables), tables), 432_087_443);
  assert.equal(droneExpAt(219, multiplierFromObserved(219, 26_045_151, tables), tables), 26_045_151);
});

test("드론 1마리 경험치 = floor(배수 × 기본 경험치)를 200~299 전부 정수 연산과 대조(부동소수 오차 없음)", () => {
  // 배수를 정수 비로 적어 엔진과 따로 계산한다: 85.845967 = 85845967/10^6, 101.2984545 = 1012984545/10^7, 106.449 = 106449/10^3
  const exact = mob => mob <= 284 ? [85_845_967n, 1_000_000n] : mob <= 289 ? [1_012_984_545n, 10_000_000n] : [106_449n, 1_000n];
  for (let mob = 200; mob <= 299; mob++) {
    const [num, den] = exact(mob);
    assert.equal(droneExpAt(mob, defaultMultiplierAt, tables), Number(num * BigInt(tables.base(mob)) / den), String(mob));
  }
});

test("손 계산 대조 1: 사냥터 레벨별 드론 1마리와 200→201 마릿수", () => {
  const expected = { 200: 8_473_683, 209: 10_672_542, 210: 21_290_057, 219: 26_045_151, 220: 26_566_751, 259: 57_597_493, 260: 148_123_868, 284: 310_271_189, 285: 411_572_075, 289: 432_087_443, 290: 510_243_907, 299: 629_346_287 };
  for (const [mob, value] of Object.entries(expected)) assert.equal(droneExpAt(Number(mob), defaultMultiplierAt, tables), value, mob);
  assert.equal(dronesToTarget({ level: 200, targetLevel: 201, fields: OWN, tables }), 261);
});

// 「내 레벨 사냥터」(추천 표 없음) 기준 값. 추천 사냥터 기준 값은 아래 v3 손 계산 대조에 있다.
test("손 계산 대조 2: 200→220·200→250 마릿수(내 레벨 사냥터)", () => {
  assert.equal(dronesToTarget({ level: 200, targetLevel: 220, fields: OWN, tables }), 9_223);
  assert.equal(dronesToTarget({ level: 200, targetLevel: 250, fields: OWN, tables }), 68_229);
});

test("손 계산 대조 3: 16만 마리를 한 캐릭터에 다 쓰면(내 레벨 사냥터)", () => {
  const from260 = simulateDroneCharacter({ level: 260, drones: 160_000, fields: OWN, tables });
  assert.equal(formatLevelPercent(from260.level, from260.percent, from260), "Lv.271 40.64%");
  assert.equal(from260.used, 160_000);
  assert.equal(from260.left, 0);
  const from200 = simulateDroneCharacter({ level: 200, drones: 160_000, fields: OWN, tables });
  assert.equal(formatLevelPercent(from200.level, from200.percent, from200), "Lv.264 49.13%");
  const mid = simulateDroneCharacter({ level: 245, percent: 50, drones: 30_000, fields: OWN, tables });
  assert.equal(formatLevelPercent(mid.level, mid.percent, mid), "Lv.254 10.93%");
});

test("구간 경계를 넘는 시뮬레이션: 다음 마리부터 새 레벨의 배수를 쓴다", () => {
  assert.equal(dronesToTarget({ level: 280, targetLevel: 290, fields: OWN, tables }), 2_114_617);
  assert.equal(dronesToTarget({ level: 284, targetLevel: 286, fields: OWN, tables }), 400_562);
  assert.equal(dronesToTarget({ level: 289, targetLevel: 291, fields: OWN, tables }), 913_985);
  const rows = simulateDroneCharacter({ level: 283, targetLevel: 292, fields: OWN, tables }).rows;
  const per = Object.fromEntries(rows.map(row => [row.level, row.perDrone]));
  assert.equal(per[284], 310_271_189);
  assert.equal(per[285], 411_572_075);
  assert.equal(per[289], 432_087_443);
  assert.equal(per[290], 510_243_907);
  const at284 = simulateDroneCharacter({ level: 284, drones: 10_000, fields: OWN, tables });
  assert.equal(formatLevelPercent(at284.level, at284.percent, at284), "Lv.284 6.29%");
  const at289 = simulateDroneCharacter({ level: 289, drones: 5_000, fields: OWN, tables });
  assert.equal(formatLevelPercent(at289.level, at289.percent, at289), "Lv.289 1.48%");
});

test("사냥터 몬스터 레벨 고정: 200 캐릭터가 Lv.219 사냥터면 200→220 이 6,318마리", () => {
  assert.equal(dronesToTarget({ level: 200, targetLevel: 220, field: 219, tables }), 6_318);
  assert.equal(dronesToTarget({ level: 200, targetLevel: 250, field: 219, tables }), 65_324);
  const rows = simulateDroneCharacter({ level: 200, targetLevel: 223, field: 219, tables }).rows;
  assert.deepEqual(rows.map(row => row.mobLevel), [...Array(20).fill(219), 220, 221, 222]); // 219 를 넘으면 다시 내 레벨
  // 구간 경계를 넘는 사냥터
  assert.equal(dronesToTarget({ level: 280, targetLevel: 290, field: 284, tables }), 2_099_452);
  assert.equal(dronesToTarget({ level: 280, targetLevel: 290, field: 289, tables }), 1_881_457);
});

test("사냥터 칸: 비우면 내 레벨, 넣으면 드론이 나오는 범위(내 레벨 ~ +20, 299 까지)로 묶는다", () => {
  assert.equal(DRONE_LEVEL_RANGE, 20);
  for (const blank of [null, undefined, "", "   ", "abc"]) assert.equal(clampDroneField(blank, 200), null, String(blank));
  assert.equal(clampDroneField("219", 200), 219);
  assert.equal(clampDroneField(250, 200), 220);
  assert.equal(clampDroneField(150, 200), 200);
  assert.equal(clampDroneField(219.9, 200), 219);
  assert.equal(clampDroneField(330, 290), 299);
  assert.equal(fieldMobLevel(205, null), 205);
  assert.equal(fieldMobLevel(205, 219), 219);
  assert.equal(fieldMobLevel(230, 219), 230);
  // 칸 값이 범위를 벗어나도 엔진은 묶은 값으로 계산한다
  assert.equal(dronesToTarget({ level: 200, targetLevel: 220, field: 999, tables }), dronesToTarget({ level: 200, targetLevel: 220, field: 220, tables }));
  assert.equal(simulateDroneCharacter({ level: 200, field: 999, drones: 0, tables }).field, 220);
});

test("300에 닿으면 멈추고 남은 드론을 돌려준다", () => {
  const result = simulateDroneCharacter({ level: 298, drones: 10_000_000, fields: OWN, tables });
  assert.equal(result.level, 300);
  assert.equal(result.percent, 0);
  assert.equal(result.used, 4_623_932);
  assert.equal(result.left, 10_000_000 - 4_623_932);
  assert.equal(result.reachedTarget, true);
});

test("남은 드론으로 같은 출발점 캐릭터 몇 명을 목표까지", () => {
  const result = charactersToTarget({ level: 200, drones: 160_000, targetLevel: 250, fields: OWN, tables });
  assert.equal(result.perCharacter, 68_229);
  assert.equal(result.count, 2);
  assert.equal(result.leftover, 23_542);
  assert.equal(formatLevelPercent(result.last.level, result.last.percent, result.last), "Lv.231 83.13%");
  // 추천 사냥터(기본): 손 계산 v3 와 같은 값
  const recommended = charactersToTarget({ level: 200, drones: 160_000, targetLevel: 250, tables });
  assert.equal(recommended.perCharacter, 55_105);
  assert.equal(recommended.count, 2);
  assert.equal(recommended.leftover, 49_790);
  assert.equal(formatLevelPercent(recommended.last.level, recommended.last.percent, recommended.last), "Lv.248 15.01%");
  const none = charactersToTarget({ level: 200, drones: 0, targetLevel: 250, tables });
  assert.equal(none.count, 0);
  assert.equal(none.last, null);
});

test("레벨별 줄은 마릿수 합이 사용 수와 같고 누적이 이어진다", () => {
  const result = simulateDroneCharacter({ level: 230, percent: 12.5, drones: 20_000, targetLevel: 250, tables });
  assert.equal(result.rows.reduce((a, row) => a + row.drones, 0), result.used);
  assert.equal(result.rows.at(-1).cumulative, result.used);
  assert.equal(result.rows[0].level, 230);
});

test("채팅창 드론 경험치로 배수를 맞추면 그 레벨 드론 값이 그대로 나온다", () => {
  const mult = multiplierFromObserved(260, 183_673_980, tables);
  assert.ok(Math.abs(mult - 106.4492) < 0.0001, String(mult));
  assert.equal(droneExpAt(260, mult, tables), 183_673_980);
  assert.equal(multiplierFromObserved(260, 0, tables), null);
});

test("화면용 계획: 잡은 수를 빼고, 직접 넣은 남은 수가 있으면 그 값을 쓴다", () => {
  const plan = planDrones({ level: 200, percent: 0, killed: 40_000, dronesOverride: null, targetLevel: 250, tables });
  assert.equal(plan.drones, 120_000);
  assert.equal(plan.toTarget.used, 55_105); // 추천 사냥터 기준(손 계산 v3)
  assert.equal(plan.characters.count, 2);
  const own = planDrones({ level: 200, percent: 0, killed: 40_000, dronesOverride: null, targetLevel: 250, fields: OWN, tables });
  assert.equal(own.toTarget.used, 68_229);
  assert.equal(own.characters.count, 1);
  assert.equal(plan.field, null);
  assert.equal("toTargetConservative" in plan, false);
  const fielded = planDrones({ level: 200, percent: 0, killed: 0, dronesOverride: null, targetLevel: 220, field: "219", tables });
  assert.equal(fielded.field, 219);
  assert.equal(fielded.toTarget.used, 6_318);
  const manual = planDrones({ level: 200, percent: 0, killed: 0, dronesOverride: 5000, targetLevel: 250, tables });
  assert.equal(manual.drones, 5000);
  assert.equal(manual.characters.count, 0);
  const bad = planDrones({ level: 999, percent: -5, killed: "x", dronesOverride: null, targetLevel: 100, multiplier: -1, tables });
  assert.equal(bad.all.startLevel, 299);
  assert.equal(bad.all.startPercent, 0);
  assert.equal(bad.toTarget.rows[0].perDrone, 629_346_287); // 범위 밖 배수는 그 구간 기본값
  assert.equal(bad.toTarget.targetLevel, 300);
});

// 독립 검증(Codex 6.2 Sol, 2026-12-06 1회차)이 재현한 경계 결함 3건.
test("결과 %는 입력용 99.999% 상한에 걸리지 않는다", () => {
  const result = simulateDroneCharacter({ level: 280, drones: 91_993, multiplier: OLD_SINGLE, fields: OWN, tables });
  assert.equal(result.level, 280);
  assert.ok(result.percent > 99.999 && result.percent < 100, String(result.percent));
});

test("실측 경험치로 맞춘 배수는 같은 레벨에서 그 값을 1 EXP도 잃지 않고 돌려준다", () => {
  for (const [level, observed] of [[215, 29_607_504], [200, 10_507_368], [260, 183_673_980], [299, 629_347_597]]) {
    const mult = multiplierFromObserved(level, observed, tables);
    assert.equal(droneExpAt(level, mult, tables), observed, `${level}`);
  }
});

test("목표에 닿을 수 없으면 마릿수는 Infinity, 인원은 0명이다", () => {
  const broken = makeDroneTables(() => 0); // 260 이상 필요 경험치가 없다고 가정
  assert.equal(dronesToTarget({ level: 258, targetLevel: 262, tables: broken }), Infinity);
  const result = charactersToTarget({ level: 258, drones: 500_000, targetLevel: 262, tables: broken });
  assert.equal(result.count, 0);
  assert.equal(result.last, null);
  // 2회차 검증: 표가 빈 레벨에서 멈춰도 %는 유한한 값이어야 화면에 Infinity% 가 뜨지 않는다.
  const stuck = simulateDroneCharacter({ level: 258, drones: 500_000, tables: broken });
  assert.equal(stuck.level, 260);
  assert.ok(Number.isFinite(stuck.percent), String(stuck.percent));
});

// 독립 검증 3~5회차(Codex 6.2 Sol)가 재현한 화면 결함. 화면 글자·목표 칸 상태는 lib/drone-view.mjs 순수 함수로 뺐다.
import { clampDroneLevel, clampDroneTarget } from "../lib/drone-planner.mjs";
import { formatLevelPercent, TARGET_FIELD_IDLE, targetFieldBlur, targetFieldChange, targetFieldSource, targetFieldText } from "../lib/drone-view.mjs";

test("% 글자는 소수 찌꺼기로 0.01%p 깎이지 않고, 300 아래에서 100.00% 가 되지 않는다", () => {
  for (const value of [0.01, 0.07, 0.29, 0.57, 12.34, 99.99]) assert.equal(formatLevelPercent(200, value), `Lv.200 ${value.toFixed(2)}%`);
  assert.equal(formatLevelPercent(280, 99.99972840373088), "Lv.280 99.99%");
  assert.equal(formatLevelPercent(245, 99.99999999988694), "Lv.245 99.99%");
  assert.equal(formatLevelPercent(250, Infinity), "Lv.250 0.00%");
  assert.equal(formatLevelPercent(250, Number.NaN), "Lv.250 0.00%");
  assert.equal(formatLevelPercent(300, 0), "Lv.300");
});

test("5회차 재현: Lv.280 99.98% 에서 실측 배수로 100마리 → 75 EXP 모자라 99.98%", () => {
  const multiplier = multiplierFromObserved(280, 33_647_601, tables);
  const result = simulateDroneCharacter({ level: 280, percent: 99.98, drones: 100, multiplier, fields: OWN, tables });
  assert.equal(result.level, 280);
  assert.equal(formatLevelPercent(result.level, result.percent, result), "Lv.280 99.98%");
});

test("99.99% 경계는 1 EXP 차이로 갈린다(Lv.280·Lv.299 실제 필요 경험치)", () => {
  for (const level of [280, 299]) {
    const required = tables.required(level);
    const boundary = (BigInt(required) * 9999n + 9999n) / 10000n; // 99.99% 가 되는 가장 작은 정수 경험치
    assert.equal(formatLevelPercent(level, null, { exp: Number(boundary), required }), `Lv.${level} 99.99%`, `${level} at`);
    assert.equal(formatLevelPercent(level, null, { exp: Number(boundary - 1n), required }), `Lv.${level} 99.98%`, `${level} below`);
    assert.equal(formatLevelPercent(level, null, { exp: required - 1, required }), `Lv.${level} 99.99%`, `${level} last`);
  }
});

test("드론 0마리면 결과 % 글자가 시작 % 글자와 같다(0.29% 등)", () => {
  for (const level of [200, 245, 280, 299]) for (const value of [0.01, 0.07, 0.29, 0.57, 12.34, 99.98, 99.99]) {
    const result = simulateDroneCharacter({ level, percent: value, drones: 0, tables });
    assert.equal(formatLevelPercent(result.level, result.percent, result), formatLevelPercent(level, value), `${level} ${value}`);
  }
});

test("4회차 재현: Lv.209 42.17% 에 41,732마리 — 시작 경험치를 정수(올림)로 두면 0.16 EXP 모자람이 사라져 Lv.246 0.00%, 한 마리 덜이면 Lv.245 99.96%", () => {
  const result = simulateDroneCharacter({ level: 209, percent: 42.17, drones: 41_732, multiplier: OLD_SINGLE, fields: OWN, tables });
  assert.equal(result.level, 246);
  assert.equal(formatLevelPercent(result.level, result.percent, result), "Lv.246 0.00%");
  const oneLess = simulateDroneCharacter({ level: 209, percent: 42.17, drones: 41_731, multiplier: OLD_SINGLE, fields: OWN, tables });
  assert.equal(formatLevelPercent(oneLess.level, oneLess.percent, oneLess), "Lv.245 99.96%");
});

test("엔진 경험치는 끝까지 정수다(시작 %는 그 %가 보이는 가장 작은 정수 경험치)", () => {
  for (const [level, percent, drones] of [[200, 12.34, 5_000], [245, 50, 30_000], [280, 99.98, 100], [299, 0.29, 10]]) {
    const result = simulateDroneCharacter({ level, percent, drones, tables });
    assert.ok(Number.isInteger(result.exp), `${level} ${percent} ${result.exp}`);
  }
});

// 화면과 같은 방식으로 목표를 구한다: 계산 목표 = 지금 레벨에 맞춘 (치는 중인 글자 ?? 저장 목표).
const computedTarget = (field, stored, level) => clampDroneTarget(Number(targetFieldSource(field, stored)), level);

test("목표 칸: Tab 으로 지나가기만 하면 저장 목표를 바꾸지 않는다(레벨 오타 뒤 고침)", () => {
  const stored = "275";
  const typoLevel = clampDroneLevel(2600);
  assert.equal(targetFieldText(TARGET_FIELD_IDLE, computedTarget(TARGET_FIELD_IDLE, stored, typoLevel)), "300");
  const left = targetFieldBlur(TARGET_FIELD_IDLE, typoLevel);
  assert.equal(left.commit, null);
  assert.equal(targetFieldText(left.state, computedTarget(left.state, stored, 260)), "275");
});

test("목표 칸: 저장값 260/250 복원 뒤에도, 포커스 중 레벨이 바뀌어도 칸 글자 = 계산 목표", () => {
  assert.equal(targetFieldText(TARGET_FIELD_IDLE, computedTarget(TARGET_FIELD_IDLE, "250", 260)), "261");
  assert.equal(targetFieldBlur(TARGET_FIELD_IDLE, 260).commit, null);
  // 5회차 재현: 목표 275 에 포커스(입력 없음)인 채 레벨 260 → 280
  assert.equal(targetFieldText(TARGET_FIELD_IDLE, computedTarget(TARGET_FIELD_IDLE, "275", 280)), "281");
});

test("목표 칸: 치는 중에는 저장 목표를 안 바꾸고 계산만 따라가며, 포커스를 잃을 때 지금 레벨에 맞춰 저장한다", () => {
  // 5회차 재현: 레벨 260, 저장 목표 275, 목표 칸에 "27" 입력 중
  let field = targetFieldChange(TARGET_FIELD_IDLE, "27");
  const stored = "275";
  assert.equal(targetFieldText(field, computedTarget(field, stored, 260)), "27");
  assert.equal(computedTarget(field, stored, 260), 261);
  assert.equal(stored, "275"); // 저장 목표는 치는 동안 그대로(화면은 field 만 바꾼다)
  assert.equal(targetFieldBlur(field, 260).commit, "261");
  field = targetFieldChange(field, "");
  assert.equal(computedTarget(field, stored, 260), 261);
  assert.equal(targetFieldBlur(field, 260).commit, "261");
  assert.equal(targetFieldBlur(targetFieldChange(TARGET_FIELD_IDLE, "280"), 260).commit, "280");
  assert.equal(targetFieldBlur(targetFieldChange(TARGET_FIELD_IDLE, "999"), 260).commit, "300");
});

// 독립 검증 6회차(Codex 6.2 Sol)가 재현한 결함과 방어 범위.
import { clampDronePercent } from "../lib/drone-planner.mjs";
import { percentHundredths } from "../lib/drone-view.mjs";

test("경험치 %는 소수 넷째 자리부터 버린다(게임 화면은 셋째 자리까지)", () => {
  assert.equal(clampDronePercent(42.1699), 42.169);
  assert.equal(clampDronePercent(0.0099), 0.009);
  assert.equal(clampDronePercent(99.9999), 99.999);
  assert.equal(clampDronePercent(0.29), 0.29);
  assert.equal(clampDronePercent(12.345), 12.345);
});

test("6회차 재현: 넷째 자리 입력도 드론 0마리면 시작 글자 = 결과 글자(같은 정수 경험치에서 자른다)", () => {
  for (const level of [200, 209, 245, 280, 299]) for (const value of [42.1699, 0.0099, 99.9999, 0.29, 12.34]) {
    const result = simulateDroneCharacter({ level, percent: value, drones: 0, tables });
    const start = formatLevelPercent(result.startLevel, result.startPercent, { exp: result.startExp, required: result.startRequired });
    const end = formatLevelPercent(result.level, result.percent, result);
    assert.equal(end, start, `${level} ${value}`);
  }
  const r = simulateDroneCharacter({ level: 200, percent: 42.1699, drones: 0, tables });
  assert.equal(formatLevelPercent(r.level, r.percent, r), "Lv.200 42.16%");
  const tiny = simulateDroneCharacter({ level: 200, percent: 0.0099, drones: 0, tables });
  assert.equal(formatLevelPercent(tiny.level, tiny.percent, tiny), "Lv.200 0.00%");
  const top = simulateDroneCharacter({ level: 280, percent: 99.9999, drones: 0, tables });
  assert.equal(formatLevelPercent(top.level, top.percent, top), "Lv.280 99.99%");
});

test("방어: 필요 경험치가 1 미만이어도 표시 함수가 죽지 않는다", () => {
  assert.equal(percentHundredths(1, 0.49), 0);
  assert.doesNotThrow(() => formatLevelPercent(250, 10, { exp: 1, required: 0.49 }));
  assert.equal(formatLevelPercent(250, 10, { exp: 1, required: 0.49 }), "Lv.250 10.00%");
});

test("방어: 남은 드론에 아주 큰 수를 넣어도 인원·잔여가 유한한 0 이상 값이다", () => {
  const plan = planDrones({ level: 200, percent: 0, killed: 0, dronesOverride: Number.MAX_VALUE, targetLevel: 250, tables });
  assert.equal(plan.drones, Number.MAX_SAFE_INTEGER);
  assert.ok(Number.isFinite(plan.characters.count) && plan.characters.count > 0);
  assert.ok(Number.isFinite(plan.characters.leftover) && plan.characters.leftover >= 0, String(plan.characters.leftover));
  assert.equal(plan.characters.leftover, Number.MAX_SAFE_INTEGER - plan.characters.count * 55_105); // 추천 사냥터 기준 200→250
});

// 독립 검증 7회차(Codex 6.2 Sol): 소수 16자리 넘는 입력이 숫자로 바뀌며 올라가 0.01%p 크게 보였다.
test("7회차 재현: 긴 소수 글자는 숫자로 바꾸기 전에 셋째 자리까지만 남긴다", () => {
  assert.equal(clampDronePercent("42.16999999999999999"), 42.169);
  assert.equal(clampDronePercent("0.00999999999999999999"), 0.009);
  assert.equal(clampDronePercent("99.99999999999999999"), 99.999);
  assert.equal(clampDronePercent(" 12.3456 "), 12.345);
  assert.equal(clampDronePercent(".5"), 0.5);
  for (const odd of ["", "abc", "-3", "1e-7", null, undefined, Number.NaN]) assert.equal(clampDronePercent(odd), 0, String(odd));
  assert.equal(clampDronePercent("150"), 99.999);
  assert.equal(clampDronePercent("1e3"), 99.999);
  const r = simulateDroneCharacter({ level: 200, percent: "42.16999999999999999", drones: 0, tables });
  assert.equal(formatLevelPercent(r.level, r.percent, r), "Lv.200 42.16%");
  assert.equal(formatLevelPercent(r.startLevel, r.startPercent, { exp: r.startExp, required: r.startRequired }), "Lv.200 42.16%");
});

// 독립 검증 8회차(Codex 6.2 Sol)가 재현한 지수 표기 결함.
test("8회차 재현: 지수 표기 글자도 소수점을 옮긴 뒤 셋째 자리까지만 남긴다", () => {
  assert.equal(clampDronePercent("42.16999999999999999e0"), 42.169);
  assert.equal(clampDronePercent("4.216999999999999999E1"), 42.169);
  assert.equal(clampDronePercent("4216.999999999999999e-2"), 42.169);
  assert.equal(clampDronePercent("5e-1"), 0.5);
  assert.equal(clampDronePercent("1.23456e-1"), 0.123);
  assert.equal(clampDronePercent("0.5e1"), 5);
  assert.equal(clampDronePercent("1e-7"), 0);
  assert.equal(clampDronePercent("1e3"), 99.999);
  assert.equal(clampDronePercent("9e999"), 99.999);
  assert.equal(clampDronePercent("0e5"), 0);
  assert.equal(clampDronePercent(1e-7), 0);
  const r = simulateDroneCharacter({ level: 200, percent: "42.16999999999999999e0", drones: 0, tables });
  assert.equal(formatLevelPercent(r.level, r.percent, r), "Lv.200 42.16%");
  assert.equal(formatLevelPercent(r.startLevel, r.startPercent, { exp: r.startExp, required: r.startRequired }), "Lv.200 42.16%");
});

// 독립 검증 9회차(Codex 6.2 Sol)가 재현한 긴 지수 표기 결함.
test("9회차 재현: 긴 지수 표기도 자릿수로 소수점을 옮겨 정확히 자른다", () => {
  assert.equal(clampDronePercent("0.000000000000000000001e21"), 1);
  assert.equal(clampDronePercent("1000000000000000000000e-21"), 1);
  assert.equal(clampDronePercent("4216999999999999999999e-20"), 42.169);
  assert.equal(clampDronePercent("0.0000000000000000000004216999e23"), 42.169);
  assert.equal(clampDronePercent("1e-3"), 0.001);
  assert.equal(clampDronePercent("9.99e-4"), 0);
  assert.equal(clampDronePercent("0.0009"), 0);
  assert.equal(clampDronePercent("999.9999e-1"), 99.999);
  assert.equal(clampDronePercent("1e2"), 99.999);
  assert.equal(clampDronePercent("1e" + "9".repeat(400)), 99.999);
  assert.equal(clampDronePercent("1e-" + "9".repeat(400)), 0);
  assert.equal(clampDronePercent("000042.1699"), 42.169);
  for (const text of ["0.000000000000000000001e21", "1000000000000000000000e-21"]) {
    const r = simulateDroneCharacter({ level: 200, percent: text, drones: 0, tables });
    assert.equal(formatLevelPercent(r.level, r.percent, r), "Lv.200 1.00%", text);
    assert.equal(formatLevelPercent(r.startLevel, r.startPercent, { exp: r.startExp, required: r.startRequired }), "Lv.200 1.00%", text);
  }
});

// 11회차 전: 채팅창 경험치 입력 칸을 뺐다. 예전 저장값의 측정 키는 버리고 나머지를 되살린다.
import { restoreSavedInput } from "../lib/drone-view.mjs";

test("예전 저장값에 측정 키가 있어도 나머지가 복원된다", () => {
  const defaults = { killed: "0", remaining: String(DRONE_EVENT_TOTAL), useRemaining: false, level: "200", percent: "0", target: "250", field: "" };
  const old = { killed: "1200", remaining: "90000", useRemaining: true, level: "284", percent: "99.999", target: "286", field: "285", multiplier: "106.449", observed: "310271309", observedLevel: "284" };
  const restored = restoreSavedInput(old, defaults);
  assert.deepEqual(restored, { killed: "1200", remaining: "90000", useRemaining: true, level: "284", percent: "99.999", target: "286", field: "285" });
  for (const key of ["multiplier", "observed", "observedLevel"]) assert.equal(Object.hasOwn(restored, key), false, key);
  // 자료형이 다른 값·이상한 저장값은 처음 값으로
  assert.deepEqual(restoreSavedInput({ level: 284, useRemaining: "yes", field: "219" }, defaults), { ...defaults, field: "219" });
  for (const bad of [null, "text", 5, ["level"]]) assert.deepEqual(restoreSavedInput(bad, defaults), defaults, String(bad));
  assert.equal(Object.hasOwn(restoreSavedInput(JSON.parse('{"__proto__":{"level":"299"}}'), defaults), "__proto__"), false);
  // 되살린 입력으로 계산: 사냥터 285 고정, 구간 기본 배수(Lv.285~289 약 101.3배, 대표 실측 반영 뒤 값 — 손 계산 v5)
  assert.equal(dronesToTarget({ level: 284, percent: "99.999", targetLevel: 286, field: 285, tables }), 241_787);
});

// ---- 추천 사냥터(v3) ----
// 기대값은 엔진과 별개로 쓴 손 계산(과제 폴더 scripts/hand_check_v3.py: 레벨 구간표를 손으로 옮겨 정수 연산)에서 왔다.
import { DRONE_FIELD_REGIONS, forceText, recommendDroneField } from "../lib/drone-fields.mjs";
import { droneSpotAt } from "../lib/drone-planner.mjs";
import { fieldSegments, longerRows } from "../lib/drone-view.mjs";

const pick = level => { const spot = recommendDroneField(level); return spot && `${spot.label}|${spot.mobLevel}`; };

// 동점이면 옮기지 않는다(앞 지역). 경계 마릿수는 손 계산 v4(scripts/hand_check_v4.py)와 같다 — 몬스터 레벨이 그대로라 v3 값과도 같다.
test("추천 사냥터 경계: 동점이면 옮기지 않아 209→210·214→215 는 블랙헤븐, 259→260 은 리멘 그대로, 219→220·264→265 에서 바뀐다", () => {
  assert.equal(pick(200), "블랙헤븐 내부 미로7|219");
  assert.equal(pick(209), "블랙헤븐 내부 미로7|219");
  assert.equal(pick(210), "블랙헤븐 내부 미로7|219"); // 츄츄도 219 → 앞 지역 그대로
  assert.equal(pick(214), "블랙헤븐 내부 미로7|219");
  assert.equal(pick(215), "블랙헤븐 내부 미로7|219"); // 얌얌도 219 → 그대로
  assert.equal(pick(219), "블랙헤븐 내부 미로7|219");
  assert.equal(pick(220), "레헬른 악몽의 시계탑 4층|228");
  assert.equal(pick(259), "리멘 세계가 끝나는 곳 2-5|264");
  assert.equal(pick(260), "리멘 세계가 끝나는 곳 2-5|264"); // 불타는 세르니움도 264 → 그대로
  assert.equal(pick(264), "리멘 세계가 끝나는 곳 2-5|264");
  assert.equal(pick(265), "호텔 아르크스 종착지 없는 횡단열차 6|269");
  assert.equal(pick(299), "기어드락 고브의 작업실 8|299");
  // 경계 레벨 한 칸씩의 마릿수(손 계산 v4)
  for (const [from, count] of [[209, 235], [210, 282], [214, 429], [215, 514], [219, 726], [220, 727], [259, 1_551], [260, 11_035], [264, 11_483], [265, 12_553]]) {
    assert.equal(dronesToTarget({ level: from, targetLevel: from + 1, tables }), count, String(from));
  }
});

test("추천 사냥터 규칙: 맨 위 사냥터가 L+20 을 넘으면 그 지역의 아래 사냥터, L-20 아래로 떨어진 사냥터는 빠진다", () => {
  const regions = [
    { region: "가", entry: 190, fields: [{ label: "가1", mobLevel: 219 }] },
    { region: "나", entry: 205, fields: [{ label: "나-위", mobLevel: 240 }, { label: "나-아래", mobLevel: 228 }] },
  ];
  assert.equal(recommendDroneField(205, regions).label, "가1"); // 나-위 240·나-아래 228 모두 225 초과
  assert.equal(recommendDroneField(208, regions).label, "나-아래"); // 228 ≤ 228, 240 은 넘음
  assert.equal(recommendDroneField(220, regions).label, "나-위"); // 240 ≤ 240
  // 가1(219)은 L=239 까지는 들고(219 ≥ 219), L=240 부터는 L-20 아래라 빠진다
  const only = [regions[0]];
  assert.equal(recommendDroneField(239, only).label, "가1");
  assert.equal(recommendDroneField(240, only), null);
  assert.deepEqual(droneSpotAt(240, null, only), { mobLevel: 240, label: null, force: null }); // 맞는 곳이 없으면 내 레벨
  // 입장 레벨 미만 지역은 보지 않는다
  assert.equal(recommendDroneField(204, [regions[1]]), null);
  // 같은 몬스터 레벨이면 옮기지 않는다: 앞 지역(입장 레벨이 낮은 쪽, 같으면 표에서 앞)
  const tie = [{ region: "앞", entry: 200, fields: [{ label: "앞", mobLevel: 210 }] }, { region: "뒤", entry: 200, fields: [{ label: "뒤", mobLevel: 210 }] }];
  assert.equal(recommendDroneField(200, tie).label, "앞");
  const tieEntry = [{ region: "낮은", entry: 190, fields: [{ label: "낮은", mobLevel: 219 }] }, { region: "높은", entry: 210, fields: [{ label: "높은", mobLevel: 219 }] }];
  assert.equal(recommendDroneField(215, tieEntry).label, "낮은");
  // 12회차 재현: 표 순서를 뒤집어 넘겨도(입장 205 → 200) 입장 레벨이 낮은 쪽을 고른다
  const reversed = [{ region: "입장205", entry: 205, fields: [{ label: "입장205", mobLevel: 219 }] }, { region: "입장200", entry: 200, fields: [{ label: "입장200", mobLevel: 219 }] }];
  assert.equal(recommendDroneField(210, reversed).label, "입장200");
  assert.equal(recommendDroneField(210, [...reversed].reverse()).label, "입장200");
  // 입장 레벨까지 같으면 넘겨받은 표에서 앞
  const sameEntry = [{ region: "둘째", entry: 200, fields: [{ label: "둘째", mobLevel: 219 }] }, { region: "첫째", entry: 200, fields: [{ label: "첫째", mobLevel: 219 }] }];
  assert.equal(recommendDroneField(210, sameEntry).label, "둘째");
  // 몬스터 레벨이 더 높으면 입장 레벨과 상관없이 그쪽
  assert.equal(recommendDroneField(210, [{ region: "높은", entry: 210, fields: [{ label: "높은", mobLevel: 220 }] }, ...reversed]).label, "높은");
  // 기본 표를 뒤집어 넘겨도 200~299 추천이 기본 표와 같다
  const flipped = [...DRONE_FIELD_REGIONS].reverse();
  for (let level = 200; level <= 299; level++) assert.deepEqual(recommendDroneField(level, flipped), recommendDroneField(level), String(level));
});

test("추천 사냥터 표: 지역마다 입장 레벨 오름차순, 몬스터 레벨은 입장 ~ 입장+30 안이다", () => {
  for (let i = 1; i < DRONE_FIELD_REGIONS.length; i++) assert.ok(DRONE_FIELD_REGIONS[i].entry >= DRONE_FIELD_REGIONS[i - 1].entry, DRONE_FIELD_REGIONS[i].region);
  for (const r of DRONE_FIELD_REGIONS) for (const f of r.fields) {
    assert.ok(f.mobLevel >= r.entry && f.mobLevel <= r.entry + 30, `${r.region} ${f.mobLevel}`);
    assert.doesNotMatch(f.label, /숨겨진/);
  }
});

test("추천 사냥터 구간: 200~299 를 같은 사냥터끼리 묶으면 16줄, 필요 포스는 게임 데이터 값 그대로", () => {
  const rows = simulateDroneCharacter({ level: 200, targetLevel: 300, tables }).rows;
  const segments = fieldSegments(rows).map(s => `${s.from}-${s.to} ${s.label} ${s.mobLevel} ${forceText(s.force) || "-"}`);
  assert.deepEqual(segments, [
    "200-219 블랙헤븐 내부 미로7 219 -",
    "220-224 레헬른 악몽의 시계탑 4층 228 아케인포스 240",
    "225-229 아르카나 정령의 나무 밑 동굴 240 아케인포스 360",
    "230-234 모라스 그날의 트뤼에페4 245 아케인포스 520",
    "235-239 에스페라 거울에 비친 빛의 신전4 249 아케인포스 640",
    "240-244 셀라스 별이 삼켜진 심해 4 251 아케인포스 670",
    "245-249 문브릿지 공허의 파도3 254 아케인포스 730",
    "250-254 고통의 미궁 최심부1 259 아케인포스 820",
    "255-264 리멘 세계가 끝나는 곳 2-5 264 아케인포스 880",
    "265-269 호텔 아르크스 종착지 없는 횡단열차 6 269 어센틱포스 100",
    "270-274 오디움 잠긴 문 뒤 실험실 4 274 어센틱포스 200",
    "275-279 도원경 참혹한 흔적의 겨울 5 279 어센틱포스 300",
    "280-284 아르테리아 최상층 통로 8 284 어센틱포스 400",
    "285-289 카르시온 숨이 멎어드는 동굴 4 289 어센틱포스 500",
    "290-294 탈라하트 밤의 길 4 294 어센틱포스 700",
    "295-299 기어드락 고브의 작업실 8 299 어센틱포스 810",
  ]);
  // 표의 포스 값(위컴알 맵 정보 barrierArc/barrierAut)
  const forces = Object.fromEntries(DRONE_FIELD_REGIONS.map(r => [r.region, forceText(r.fields[0].force)]));
  assert.equal(forces["블랙헤븐"], "");
  assert.equal(forces["소멸의 여로"], "아케인포스 60");
  assert.equal(forces["츄츄 아일랜드"], "아케인포스 160");
  assert.equal(forces["세르니움"], "어센틱포스 30");
  assert.equal(forces["불타는 세르니움"], "어센틱포스 50");
  assert.equal(forceText(null), "");
});

test("구간 묶기: 이어진 같은 사냥터만 묶고, 떨어져 있거나 몬스터 레벨이 다르면 나눈다", () => {
  const rows = [
    { level: 200, mobLevel: 219, fieldLabel: "가" }, { level: 201, mobLevel: 219, fieldLabel: "가" },
    { level: 202, mobLevel: 219, fieldLabel: "나" }, { level: 203, mobLevel: 219, fieldLabel: "가" },
    { level: 204, mobLevel: 220, fieldLabel: null }, { level: 205, mobLevel: 221, fieldLabel: null },
  ];
  assert.deepEqual(fieldSegments(rows), [
    { from: 200, to: 201, label: "가", mobLevel: 219, force: null },
    { from: 202, to: 202, label: "나", mobLevel: 219, force: null },
    { from: 203, to: 203, label: "가", mobLevel: 219, force: null },
    { from: 204, to: 204, label: null, mobLevel: 220, force: null },
    { from: 205, to: 205, label: null, mobLevel: 221, force: null },
  ]);
  const withForce = fieldSegments([{ level: 220, mobLevel: 228, fieldLabel: "레", fieldForce: { kind: "arc", value: 240 } }, { level: 221, mobLevel: 228, fieldLabel: "레", fieldForce: { kind: "arc", value: 240 } }]);
  assert.deepEqual(withForce, [{ from: 220, to: 221, label: "레", mobLevel: 228, force: { kind: "arc", value: 240 } }]);
  assert.deepEqual(fieldSegments([]), []);
  const a = { rows: [1, 2] }, b = { rows: [1, 2, 3] };
  assert.equal(longerRows(a, b), b.rows);
  assert.equal(longerRows(b, a), b.rows);
});

test("추천 사냥터 기본 계산(손 계산 v3): 5개 숫자", () => {
  const all200 = simulateDroneCharacter({ level: 200, drones: 160_000, tables });
  assert.equal(formatLevelPercent(all200.level, all200.percent, all200), "Lv.266 91.05%");
  assert.equal(dronesToTarget({ level: 200, targetLevel: 250, tables }), 55_105);
  assert.equal(dronesToTarget({ level: 200, targetLevel: 220, tables }), 6_318);
  const split = charactersToTarget({ level: 200, drones: 160_000, targetLevel: 250, tables });
  assert.deepEqual([split.count, split.leftover], [2, 49_790]);
  assert.equal(formatLevelPercent(split.last.level, split.last.percent, split.last), "Lv.248 15.01%");
  const all260 = simulateDroneCharacter({ level: 260, drones: 160_000, tables });
  assert.equal(formatLevelPercent(all260.level, all260.percent, all260), "Lv.271 61.96%");
  // 줄마다 사냥터 이름이 붙는다
  assert.equal(simulateDroneCharacter({ level: 200, targetLevel: 202, tables }).rows[0].fieldLabel, "블랙헤븐 내부 미로7");
});

test("사냥터를 직접 넣으면 추천으로 바뀌지 않고 그 값에 고정된다", () => {
  const rows = simulateDroneCharacter({ level: 200, targetLevel: 223, field: 219, tables }).rows;
  assert.deepEqual(rows.map(row => row.mobLevel), [...Array(20).fill(219), 220, 221, 222]);
  assert.ok(rows.every(row => row.fieldLabel === null));
  // 추천이면 220 부터 레헬른 228
  const rec = simulateDroneCharacter({ level: 200, targetLevel: 223, tables }).rows;
  assert.deepEqual(rec.slice(19).map(row => row.mobLevel), [219, 228, 228, 228]);
  assert.equal(planDrones({ level: 200, percent: 0, killed: 0, dronesOverride: null, targetLevel: 250, field: 219, tables }).toTarget.used, 65_324);
});

test("저장값 복원 회귀: 비운 사냥터 칸은 추천, 넣은 칸은 그 값", () => {
  const defaults = { killed: "0", remaining: String(DRONE_EVENT_TOTAL), useRemaining: false, level: "200", percent: "0", target: "250", field: "" };
  const blank = restoreSavedInput({ level: "200", target: "250", field: "", observed: "1" }, defaults);
  assert.equal(clampDroneField(blank.field, 200), null);
  assert.equal(dronesToTarget({ level: 200, targetLevel: 250, field: clampDroneField(blank.field, 200), tables }), 55_105);
  const fixed = restoreSavedInput({ level: "200", target: "220", field: "219" }, defaults);
  assert.equal(dronesToTarget({ level: 200, targetLevel: 220, field: clampDroneField(fixed.field, 200), tables }), 6_318);
});

// 실사용 점검(verify/calc-live-check-20261206.md) 반영: 범위 밖 입력 알림, 드론 수 상한, 0명 문장.
import { charactersSentence, countNotice, DRONE_NOTICES, droneCountInput, fieldNotice, levelNotice, percentNotice, targetNotice } from "../lib/drone-view.mjs";

test("알림 문구는 주문 문구 그대로다", () => {
  assert.deepEqual({ ...DRONE_NOTICES }, {
    level: "레벨은 101~299까지 넣을 수 있어요",
    target: "목표 레벨은 지금 레벨보다 높아야 해요",
    percent: "경험치는 0~99.999% 사이로 넣어 주세요",
    field: "드론은 내 레벨에서 20레벨 차이 안쪽의 사냥터에서만 나와요. 그 안으로 맞춰 계산했어요",
    count: "드론은 모두 160,000마리까지 들어와요",
  });
});

test("레벨 알림: 100·300·빈 칸·글자·음수는 알리고, 101~299 와 범위 안 소수는 알리지 않는다", () => {
  for (const text of ["100", "300", "", "abc", "-5", "1e3"]) assert.equal(levelNotice(text), DRONE_NOTICES.level, text);
  for (const text of ["101", "199", "200", "299", "215.7", "299.5", " 250 "]) assert.equal(levelNotice(text), null, text);
  // 칸에서 벗어나면 칸 글자는 계산에 쓴 값이 된다(300 → 299, 100 → 101)
  assert.equal(String(clampDroneLevel(Number("300"))), "299");
  assert.equal(String(clampDroneLevel(Number("100"))), "101");
});

test("목표 알림: 지금 레벨 이하·빈 칸이면 알리고, 칸에서 벗어나면 계산 목표로 맞춘다", () => {
  for (const text of ["200", "150", "", "abc"]) assert.equal(targetNotice(text, 200), DRONE_NOTICES.target, text);
  for (const text of ["201", "250", "999"]) assert.equal(targetNotice(text, 200), null, text);
  assert.equal(targetNotice("250", 260), DRONE_NOTICES.target); // 레벨을 목표보다 높게 바꾼 경우
  const { commit } = targetFieldBlur(targetFieldChange(TARGET_FIELD_IDLE, "150"), 200);
  assert.equal(commit, "201");
});

test("경험치 알림: 빈 칸은 0이라 조용하고, 음수·100 이상은 알린다. 넷째 자리 버림은 알리지 않는다", () => {
  for (const text of ["", "0", "42.169", "99.999", "99.9999"]) assert.equal(percentNotice(text), null, text);
  for (const text of ["100", "250", "-10", "abc"]) assert.equal(percentNotice(text), DRONE_NOTICES.percent, text);
  assert.equal(String(clampDronePercent("100")), "99.999");
  assert.equal(String(clampDronePercent("-10")), "0");
});

test("사냥터 알림: 내 레벨과 21레벨 이상 차이 나면 알리고 그 안으로 맞춘 값으로 계산한다", () => {
  assert.equal(fieldNotice("221", 200), DRONE_NOTICES.field);
  assert.equal(fieldNotice("179", 200), DRONE_NOTICES.field);
  assert.equal(fieldNotice("219", 250), DRONE_NOTICES.field); // 레벨을 올려 사냥터가 범위 밖이 된 경우
  for (const [text, level] of [["", 200], ["220", 200], ["180", 200], ["200", 200], ["300", 290]]) assert.equal(fieldNotice(text, level), null, `${text}@${level}`);
  assert.equal(clampDroneField("221", 200), 220);
  assert.equal(clampDroneField("179", 200), 200);
});

test("드론 수: 160,000 을 넘으면 160,000 으로 맞추고 알린다(남은 드론·잡은 드론 같음)", () => {
  assert.equal(droneCountInput("1000000"), 160_000);
  assert.equal(droneCountInput("99999999999999999999"), 160_000);
  assert.equal(droneCountInput("160000"), 160_000);
  assert.equal(droneCountInput("123.7"), 123);
  assert.equal(droneCountInput("-5"), 0);
  assert.equal(droneCountInput("abc"), 0);
  for (const text of ["160001", "1000000", "99999999999999999999"]) assert.equal(countNotice(text), DRONE_NOTICES.count, text);
  for (const text of ["160000", "0", "", "-5", "160000.9"]) assert.equal(countNotice(text), null, text);
  // 남은 드론 1,000,000 을 넣어도 계산은 160,000마리 기준(점검 때는 Lv.283·18명이 나왔다)
  const big = planDrones({ level: 200, percent: 0, killed: 0, dronesOverride: droneCountInput("1000000"), targetLevel: 250, tables });
  const base = planDrones({ level: 200, percent: 0, killed: 0, dronesOverride: null, targetLevel: 250, tables });
  assert.equal(big.drones, 160_000);
  assert.deepEqual([big.all.level, big.characters.count, big.characters.leftover], [base.all.level, base.characters.count, base.characters.leftover]);
  // 잡은 드론이 160,000 을 넘어도 남은 드론은 0
  assert.equal(planDrones({ level: 200, percent: 0, killed: droneCountInput("500000"), dronesOverride: null, targetLevel: 250, tables }).drones, 0);
});

test("나눠 쓰기 문장: 0명이면 「한 명 더」 대신 남은 드론을 다 쓴 결과를 말한다", () => {
  const zero = planDrones({ level: 285, percent: 0, killed: 0, dronesOverride: null, targetLevel: 290, tables });
  assert.equal(zero.characters.count, 0);
  assert.equal(charactersSentence(zero.characters, 290), "한 명도 Lv.290까지는 못 가요. 남은 160,000마리를 다 쓰면 Lv.285 69.47%까지 올라요.");
  const two = planDrones({ level: 200, percent: 0, killed: 0, dronesOverride: null, targetLevel: 250, tables });
  assert.equal(charactersSentence(two.characters, 250), "Lv.250까지 한 명에 55,105마리. 남은 49,790마리로 한 명 더 Lv.248 15.01%까지.");
  const none = planDrones({ level: 200, percent: 0, killed: 0, dronesOverride: 0, targetLevel: 250, tables });
  assert.equal(charactersSentence(none.characters, 250), "한 명도 Lv.250까지는 못 가요.");
  // 명 수가 천을 넘을 수 있다(200→201 은 한 명에 몇십 마리) — 화면은 쉼표를 넣어 보인다
  const many = planDrones({ level: 200, percent: 0, killed: 0, dronesOverride: null, targetLevel: 201, tables });
  assert.ok(many.characters.count >= 1000);
  assert.match(many.characters.count.toLocaleString("ko-KR"), /^\d{1,3}(,\d{3})+$/);
});
