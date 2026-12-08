import assert from "node:assert/strict";
import test from "node:test";
import { createMainContext, itemConversionRequiredExperience } from "../lib/exp-tables.ts";
import { dronePlanDays, planDroneContents, winterPowerUpAt } from "../lib/drone-contents.mjs";
import { makeDroneTables, planDrones } from "../lib/drone-planner.mjs";

const mainContext = createMainContext();
const tables = makeDroneTables(itemConversionRequiredExperience);
const park = level => mainContext.routineRaw({ level, runs: 1, sundayKind: "none", grandis: false }).monsterPark;

function run({ level = 260, percent = 0, targetLevel = 270, drones = 0, contents = {}, today = "2026-12-08", field } = {}) {
  const droneInput = { level, percent, targetLevel, tables, field };
  const plan = planDrones({ ...droneInput, killed: 0, dronesOverride: drones });
  const combined = planDroneContents({ plan, droneInput, contents, mainContext, today });
  return { plan, combined };
}

test("콘텐츠가 0회면 기존 드론 결과를 그대로 쓴다", () => {
  const { plan, combined } = run({ level: 200, targetLevel: 250, drones: 160_000, contents: { epicMult: 9, epicBonusPct: 200 } });
  assert.equal(combined.active, false);
  assert.equal(combined.all, plan.all);
  assert.equal(combined.needed, plan.toTarget.used);
});

test("260레벨 몬스터파크 1판과 에픽 던전 1번은 본섭 표와 같다", () => {
  const { combined } = run({ today: "2026-12-16", contents: { parkWeekday: 1, epic: true, daily: true } });
  const epic = mainContext.weeklyRaw({ level: 260, epicMult: 1 }).epic;
  const daily = mainContext.routineRaw({ level: 260, runs: 0, sundayKind: "none", grandis: true }).grandis;
  assert.equal(combined.all.totals.daily.raw, daily);
  assert.equal(combined.all.totals.monsterPark.raw, park(260));
  assert.equal(combined.all.totals.epic.raw, epic);
  assert.equal(combined.all.exp, daily + park(260) + epic);
});

test("레벨이 오르면 다음 판에는 새 레벨 보상과 필요 경험치를 쓴다", () => {
  const { combined } = run({ level: 264, percent: 99, today: "2026-12-16", contents: { parkWeekday: 2 } });
  assert.equal(combined.all.level, 265);
  assert.equal(combined.all.totals.monsterPark.raw, park(264) + park(265));
  assert.deepEqual(combined.all.days[0].steps.map(({ level, raw, runs }) => [level, raw, runs]), [[264, park(264), 1], [265, park(265), 1]]);
});

test("260에 닿기 전에는 주간 경험치를 빼고, 몬스터파크로 260에 닿으면 두 주간 보상을 이어서 받는다", () => {
  const contents = { extreme: true, epic: true };
  const input = { level: 259, percent: 99.999, today: "2026-12-16" };
  const locked = run({ ...input, contents }).combined.all;
  assert.equal(locked.totals.extreme.raw, 0);
  assert.equal(locked.totals.epic.raw, 0);
  const unlocked = run({ ...input, contents: { ...contents, parkWeekday: 1 } }).combined.all;
  assert.deepEqual(unlocked.days[0].steps.map(({ key, level }) => [key, level]), [["monsterPark", 259], ["extreme", 260], ["epic", 260]]);
  assert.equal(unlocked.totals.extreme.raw, mainContext.weeklyRaw({ level: 260, epicMult: 1 }).extreme);
  assert.equal(unlocked.totals.epic.raw, mainContext.weeklyRaw({ level: 260, epicMult: 1 }).epic);
});

test("콘텐츠를 합친 목표 필요 드론은 최소 마릿수다", () => {
  for (const [level, targetLevel, contents] of [
    [200, 250, { parkWeekday: 2, parkSunday: 2 }],
    [259, 261, { parkWeekday: 1, extreme: true, epic: true }],
    [260, 270, { daily: true, extreme: true, epic: true }],
    [279, 281, { daily: true, parkWeekday: 7, parkSunday: 7 }],
    [289, 290, { parkWeekday: 7, extreme: true, epic: true, epicMult: 5 }],
  ]) {
    const input = { level, targetLevel, today: "2026-12-10", contents };
    const { plan, combined } = run(input);
    assert.ok(combined.needed > 0 && combined.needed < plan.toTarget.used);
    assert.ok(run({ ...input, drones: combined.needed }).combined.all.level >= targetLevel);
    assert.ok(run({ ...input, drones: combined.needed - 1 }).combined.all.level < targetLevel);
  }
});

test("콘텐츠만으로 목표에 닿으면 필요한 드론은 0마리다", () => {
  const { combined } = run({ level: 260, percent: 99, targetLevel: 261, today: "2026-12-16", contents: { parkWeekday: 1 } });
  assert.equal(combined.needed, 0);
  assert.equal(combined.all.level, 261);
});

test("몬스터파크 추가 경험치는 일반과 익스트림에, 에픽 추가 경험치는 기본 보상에 붙는다", () => {
  const { combined } = run({ today: "2026-12-16", contents: { parkWeekday: 1, extreme: true, epic: true, epicMult: 5, monsterParkBonusPct: 50, epicBonusPct: 20 } });
  const weekly = mainContext.weeklyRaw({ level: 260, epicMult: 1 });
  assert.equal(combined.all.totals.monsterPark.raw, park(260) * 1.5);
  assert.equal(combined.all.totals.extreme.raw, weekly.extreme * 1.5);
  assert.equal(combined.all.totals.epic.raw, mainContext.weeklyRaw({ level: 260, epicMult: 5 }).epic + weekly.epic * 0.2);
});

test("200~259 몬스터파크 지역 값은 조사 기록과 일치한다", () => {
  for (const [first, last, reward] of [
    [200, 209, 359_915_080], [210, 219, 1_285_078_680], [220, 224, 3_217_660_990],
    [225, 229, 4_707_573_370], [230, 234, 5_993_511_040], [235, 239, 6_919_667_370],
    [240, 244, 8_712_814_920], [245, 249, 11_716_616_500], [250, 254, 14_058_901_000],
    [255, 259, 15_552_557_400],
  ]) {
    for (let level = first; level <= last; level += 1) assert.equal(park(level), reward, `Lv.${level}`);
  }
});

test("기간은 오늘과 마감일을 포함하고 다음 날부터 계획이 사라진다", () => {
  assert.equal(dronePlanDays("2026-12-08"), 9);
  assert.equal(dronePlanDays("2026-12-16"), 1);
  assert.equal(dronePlanDays("2026-12-17"), 0);
  assert.equal(run({ today: "2026-12-17", contents: { daily: true, parkWeekday: 7 } }).combined.active, false);
});

test("12/13에는 일요일 판수와 1.5배를 쓰고 다른 날에는 평일 판수와 기본 배율을 쓴다", () => {
  const { all } = run({ contents: { parkWeekday: 1, parkSunday: 2 } }).combined;
  assert.deepEqual(all.days.map(day => day.date), Array.from({ length: 9 }, (_, index) => `2026-12-${String(8 + index).padStart(2, "0")}`));
  for (const day of all.days) {
    const sunday = day.date === "2026-12-13";
    const step = day.steps[0];
    assert.equal(step.sunday, sunday, day.date);
    assert.equal(step.runs, sunday ? 2 : 1, day.date);
    assert.equal(step.raw, park(step.level) * (sunday ? 3 : 1), day.date);
  }
});

test("주간 보상은 첫날과 목요일에 받으며 이미 했어요는 선택한 콘텐츠의 첫날만 뺀다", () => {
  const weeklyDates = (contents, key) => run({ contents }).combined.all.days.filter(day => day.steps.some(step => step.key === key)).map(day => day.date);
  const both = { extreme: true, epic: true };
  assert.deepEqual(weeklyDates(both, "extreme"), ["2026-12-08", "2026-12-10"]);
  assert.deepEqual(weeklyDates(both, "epic"), ["2026-12-08", "2026-12-10"]);
  assert.deepEqual(weeklyDates({ ...both, extremeDone: true }, "extreme"), ["2026-12-10"]);
  assert.deepEqual(weeklyDates({ ...both, extremeDone: true }, "epic"), ["2026-12-08", "2026-12-10"]);
  assert.deepEqual(weeklyDates({ ...both, epicDone: true }, "epic"), ["2026-12-10"]);
});

test("12/10에 4만 마리가 들어오고 하루 사이 정수 EXP를 그대로 넘긴다", () => {
  const input = { level: 200, percent: 0.001, targetLevel: 250, drones: 160_000, contents: { daily: true }, field: 200 };
  const { all } = run(input).combined;
  assert.deepEqual(all.days.filter(day => day.allotted > 0).map(day => [day.date, day.allotted]), [["2026-12-08", 120_000], ["2026-12-10", 40_000]]);
  assert.equal(all.days[2].charged, 40_000);
  assert.equal(all.days[2].start, all.days[1].end);
  assert.equal(all.totals.drone.runs, 160_000);
  const below = run({ ...input, drones: 39_999 }).combined.all;
  assert.equal(below.days[0].allotted, 39_999);
  assert.equal(below.days[2].allotted, 0);
});

test("윈터 파워업의 기간·획득 단계와 콘텐츠별 증가량이 분리된다", () => {
  assert.deepEqual(winterPowerUpAt("2026-11-18", 5), { park: 0, daily: 0 });
  assert.deepEqual(winterPowerUpAt("2026-11-19", 1), { park: 25, daily: 0 });
  assert.deepEqual(winterPowerUpAt("2026-12-30", 5), { park: 25, daily: 25 });
  assert.deepEqual(winterPowerUpAt("2026-12-31", 5), { park: 0, daily: 0 });
  const { all } = run({ today: "2026-12-13", contents: {
    daily: true, parkSunday: 1, extreme: true, epic: true, winterProgress: 5, monsterParkBonusPct: 10,
  } }).combined;
  const [daily, parkStep, extreme, epic] = all.days[0].steps;
  assert.equal(daily.raw, daily.baseRaw * 1.25);
  assert.equal(parkStep.raw, parkStep.baseRaw * 1.85);
  assert.equal(extreme.raw, extreme.baseRaw * 1.35);
  assert.equal(epic.raw, epic.baseRaw);
  assert.equal(extreme.sunday, undefined);
});
