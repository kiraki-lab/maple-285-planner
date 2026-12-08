import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { planDroneAlts } from "../lib/drone-alts.mjs";
import { nextDroneLevel } from "../lib/drone-burning.mjs";
import { planDroneContents } from "../lib/drone-contents.mjs";
import { defaultMultiplierAt, droneExpAt, makeDroneTables, planDrones, simulateDroneCharacter } from "../lib/drone-planner.mjs";
import { droneArcaneDailyRaw } from "../lib/drone-under-200.mjs";
import { formatDroneCount } from "../lib/drone-view.mjs";
import { createMainContext, itemConversionRequiredExperience } from "../lib/exp-tables.ts";

const tables = makeDroneTables(itemConversionRequiredExperience);
const mainContext = createMainContext();
const simulate = args => simulateDroneCharacter({ tables, ...args });

function schedule(args, contents) {
  const droneInput = { tables, ...args };
  const plan = planDrones({ killed: 0, dronesOverride: 0, ...droneInput });
  return planDroneContents({ droneInput, plan, contents, mainContext, today: "2026-12-16" });
}

test("실측 9점의 계산 EXP와 차이는 배율 조사 기록과 일치한다", () => {
  const fit = defaultMultiplierAt(199);
  assert.equal(fit, 85.846180);
  for (const [mobLevel, raw, difference] of [
    [138, 586_844, 0], [147, 788_583, 0], [150, 860_093, -1], [166, 1_584_548, 0],
    [173, 1_959_267, 0], [175, 2_075_159, 0], [184, 2_795_923, 1], [196, 5_224_340, 0], [208, 10_426_302, -26],
  ]) {
    assert.equal(droneExpAt(mobLevel, fit, tables), Math.floor(fit * tables.base(mobLevel)));
    assert.equal(droneExpAt(mobLevel, fit, tables) - raw, difference, `Lv.${mobLevel}`);
  }
  assert.equal(defaultMultiplierAt(208), 85.845967);
});

test("101부터 표가 비지 않고 추천이 없으면 같은 레벨, 직접 넣으면 표의 어림값을 쓴다", () => {
  const lines = readFileSync(new URL("../docs/research/under-200-inputs-2026-12-08/required-exp-101-199-namuwiki.tsv", import.meta.url), "utf8").split(/\r?\n/);
  for (const line of lines.filter(line => /^\d/.test(line))) {
    const [level, raw] = line.split("\t").map(Number);
    assert.equal(tables.required(level), raw);
    if (level > 101) assert.ok(tables.base(level) > tables.base(level - 1));
  }
  const all = simulate({ level: 101, targetLevel: 200, fields: [] });
  assert.equal(all.level, 200);
  assert.ok(all.used > 0);
  assert.equal(all.rows[0].mobLevel, 101);
  assert.equal(all.rows[0].approximate, true);
  const [manual] = simulate({ level: 110, field: 125, drones: 1, multiplier: 85.845967 }).rows;
  assert.equal(manual.mobLevel, 125);
  assert.equal(manual.perDrone, Math.floor(tables.base(125) * 85.845967));
  assert.equal(manual.approximate, true);
});

test("Lv.101~199는 10레벨마다 사냥터를 바꾸되 몬스터 Lv.199를 넘기지 않는다", () => {
  for (const [level, mobLevel] of [[101, 120], [109, 120], [110, 130], [119, 130], [120, 140], [179, 190], [180, 199], [190, 199], [199, 199]]) {
    const [row] = simulate({ level, drones: 1 }).rows;
    assert.equal(row.mobLevel, mobLevel);
    assert.equal(row.fieldLabel, null);
    assert.equal(row.perDrone, Math.floor(tables.base(mobLevel) * 85.846180));
  }
  assert.equal(simulate({ level: 101, targetLevel: 200 }).used, 3305);
  const [manual] = simulate({ level: 110, field: 125, drones: 1 }).rows;
  assert.equal(manual.mobLevel, 125);
  assert.equal(manual.perDrone, Math.floor(tables.base(125) * 85.846180));
  const result = simulate({ level: 199, targetLevel: 201 });
  assert.deepEqual(result.rows.map(row => [row.level, row.mobLevel]), [[199, 199], [200, 219]]);
});

test("드론 어림 마릿수는 1,000 미만 십 단위, 그 이상 백 단위로 표시한다", () => {
  assert.equal(formatDroneCount(516, true), "약 520마리");
  assert.equal(formatDroneCount(994, true), "약 990마리");
  assert.equal(formatDroneCount(995, true), "약 1,000마리");
  assert.equal(formatDroneCount(1049, true), "약 1,000마리");
  assert.equal(formatDroneCount(1050, true), "약 1,100마리");
  assert.equal(formatDroneCount(55_105), "55,105마리");
});

test("버닝 없음은 기존 Lv.200 결과와 같고, 각 버닝은 상한에서 멈춘다", () => {
  const args = { tables, level: 200, targetLevel: 250, killed: 0 };
  const prior = planDrones(args);
  assert.deepEqual(planDrones({ ...args, burning: "none" }), prior);
  assert.equal(prior.toTarget.used, 55_105);
  assert.equal(prior.all.level, 266);
  assert.equal(simulate({ level: 200, targetLevel: 210 }).used, 1488);
  assert.equal(simulate({ level: 200, targetLevel: 250, burning: "hyper" }).used, 10_086);
  assert.equal(nextDroneLevel(126, "to130"), 129);
  assert.equal(nextDroneLevel(129, "to130"), 130);
  assert.equal(nextDroneLevel(130, "to130"), 131);
  assert.equal(nextDroneLevel(198, "tera"), 200);
  assert.equal(nextDroneLevel(200, "tera"), 201);
  assert.equal(nextDroneLevel(258, "hyper"), 260);
  assert.equal(nextDroneLevel(260, "hyper"), 261);
});

test("버닝으로 건너뛴 레벨의 필요 EXP는 차감하지 않고 넘어온 경험치를 보존한다", () => {
  const r = simulate({ level: 126, startRaw: tables.required(126) - 1, drones: 1, burning: "to130" });
  assert.equal(r.level, 129);
  assert.equal(r.exp, r.rows[0].perDrone - 1);
  const activities = schedule({ level: 200, percent: 99.999, targetLevel: 202, burning: "hyper" }, { daily: true, parkWeekday: 1 });
  assert.equal(activities.needed, 0);
  assert.deepEqual(activities.all.days[0].steps.map(({ key, level }) => [key, level]), [["daily", 200], ["monsterPark", 205]]);
  assert.equal(activities.all.exp, droneArcaneDailyRaw(200) + activities.all.totals.monsterPark.raw
    + activities.all.days[0].start.exp - tables.required(200));
  const park = schedule({ level: 200, percent: 99.999, targetLevel: 202, burning: "hyper" }, { parkWeekday: 1 });
  assert.equal(park.all.level, 205);
});

test("부캐 합계와 남는 드론으로 위 캐릭터를 계산하고 부족한 첫 줄을 알려 준다", () => {
  const alts = [{ level: 101, target: 140 }, { level: 120, target: 200, burning: "to130" }, { level: 200, target: 210 }];
  const mainInput = { level: 200, targetLevel: 210, percent: 0, tables };
  const enough = planDroneAlts({ alts, drones: 160_000, mainInput });
  const expected = [simulate({ level: 101, targetLevel: 140 }).used, 3_036, simulate({ level: 200, targetLevel: 210 }).used];
  assert.deepEqual(enough.rows.map(row => row.needed), expected);
  assert.equal(enough.total, expected.reduce((a, b) => a + b));
  assert.equal(enough.remaining, 160_000 - enough.total);
  assert.equal(enough.main.level, simulate({ level: 200, drones: enough.remaining }).level);
  assert.equal(enough.firstShort, null);
  const short = planDroneAlts({ alts, drones: expected[0] + 1, mainInput });
  assert.equal(short.firstShort, 2);
  assert.equal(short.remaining, 0);
  assert.equal(short.main.level, 200);
});

test("아케인리버 일일 퀘스트는 기록의 지역별 정수를 합하고, 200 전에는 몬스터파크도 제외한다", () => {
  const totals = [[200, 732_132_258], [210, 2_873_790_504], [220, 6_062_888_754], [225, 9_368_076_393],
    [230, 13_766_342_558], [235, 18_297_186_512], [259, 18_297_186_512]];
  for (const [level, expected] of totals) {
    assert.equal(droneArcaneDailyRaw(level), expected);
    const { all } = schedule({ level, targetLevel: 260 }, { daily: true });
    assert.equal(all.totals.daily.raw, expected);
  }
  const winter = schedule({ level: 200 }, { daily: true, winterProgress: 5 });
  assert.equal(winter.all.totals.daily.raw, 915_165_322);
  const locked = schedule({ level: 199 }, { daily: true, parkWeekday: 1 });
  assert.equal(locked.all.totals.daily.raw, 0);
  assert.equal(locked.all.totals.monsterPark.raw, 0);
});
