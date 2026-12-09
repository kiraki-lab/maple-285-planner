import assert from "node:assert/strict";
import test from "node:test";
import { clampDroneAltMembers, planDroneAlts } from "../lib/drone-alts.mjs";
import { DRONE_BURNING, nextDroneLevel, normalizeDroneBurning } from "../lib/drone-burning.mjs";
import { planDroneContents } from "../lib/drone-contents.mjs";
import { makeDroneTables, planDrones } from "../lib/drone-planner.mjs";
import { createMainContext, itemConversionRequiredExperience } from "../lib/exp-tables.ts";

const tables = makeDroneTables(itemConversionRequiredExperience);
const mainInput = { level: 200, tables };
const group = { level: 101, target: 200, burning: "mega" };
const alts = (rows, drones) => planDroneAlts({ alts: rows, drones, mainInput });

test("한 줄의 필요 드론·잔여량은 인원수를 곱하고 부족 순서는 실제 캐릭터를 센다", () => {
  const result = alts([{ ...group, members: "3" }, { ...group, burning: "tera", members: 2 }], 10_500);
  assert.deepEqual(result.rows.map(({ count, needed }) => [count, needed]), [[3, 9_276], [2, 2_138]]);
  assert.equal(result.total, 11_414);
  assert.equal(result.remaining, 0);
  assert.equal(result.firstShort, 5);
  const enough = alts([{ ...group, members: 3 }], 10_000);
  assert.equal(enough.remaining, 724);
  assert.equal(enough.firstShort, null);
  assert.equal(alts([{ ...group, members: 3 }], 3_092).firstShort, 2);
});

test("인원이 없는 옛 입력은 한 명, 기존 to130 값은 메가 버닝으로 읽는다", () => {
  const legacy = JSON.parse('{"level":"101","target":"200","burning":"to130"}');
  const [row] = alts([legacy], 10_000).rows;
  assert.equal(normalizeDroneBurning(legacy.burning), "mega");
  assert.equal(row.count, 1);
  assert.equal(row.needed, 3_092);
  assert.deepEqual([undefined, "", 0, -1, 2.9, 25].map(clampDroneAltMembers), [1, 1, 1, 1, 2, 20]);
});

test("버닝 종류별로 상한과 증가량을 적용하고 지원 레벨 밖 효과는 없다", () => {
  assert.deepEqual(Object.keys(DRONE_BURNING), ["none", "burning", "mega", "tera", "hyper"]);
  const result = alts(Object.keys(DRONE_BURNING).map(burning => ({ ...group, burning })), 160_000);
  assert.deepEqual(result.rows.map(row => row.needed), [3_305, 3_305, 3_092, 1_069, 627]);
  for (const [key, level, next] of [
    ["burning", 100, 101], ["mega", 126, 129], ["mega", 129, 130], ["mega", 130, 131],
    ["tera", 198, 200], ["tera", 200, 201], ["hyper", 200, 205], ["hyper", 258, 260], ["hyper", 260, 261],
  ]) assert.equal(nextDroneLevel(level, key), next);
});

test("주 캐릭터 드론과 날짜별 일일 퀘스트 모두 선택한 버닝을 따른다", () => {
  for (const [burning, needed] of [["tera", 1_488], ["hyper", 235]]) {
    const droneInput = { ...mainInput, targetLevel: 210, burning };
    assert.equal(planDrones({ ...droneInput, percent: 0, killed: 0 }).toTarget.used, needed);
    const plan = planDrones({ ...droneInput, percent: 99.999, killed: 0, dronesOverride: 0 });
    const schedule = planDroneContents({ plan, droneInput, contents: { daily: true }, mainContext: createMainContext(), today: "2026-12-16" });
    assert.equal(schedule.all.level, burning === "hyper" ? 205 : 201);
  }
});
