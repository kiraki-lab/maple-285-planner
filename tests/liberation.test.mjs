import test from "node:test";
import assert from "node:assert/strict";
import {
  BOSSES, STAGES, initialLiberation, restoreLiberation, liberationOnDate,
  planLiberation, compareThisMonth,
} from "../lib/liberation.mjs";

const start = "2026-12-31";
function empty() {
  const s = initialLiberation();
  for (const b of Object.values(s.bosses)) b.mode = "none";
  s.blackMage.on = false;
  return s;
}

test("12월 마지막 목요일부터 32일, 이번 달만 건너뛰면 10일 더 걸린다", () => {
  const s = { ...initialLiberation(), pass: true };
  const copy = structuredClone(s);
  const { ledger, ...plan } = planLiberation(s, start);
  assert.deepEqual(plan, {
    date: "2027-02-01", days: 32, need: 6500, weekly: 465, monthly: 1800, firstDate: "2027-01-01",
  });
  assert.deepEqual(ledger.map(row => row.total), [2265, 4065, 4530, 4995, 5460, 5925, 6500]);
  assert.deepEqual(compareThisMonth(s, start), {
    deadline: start, kill: "2027-02-01", skip: "2027-02-11", days: 10,
  });
  const skip = planLiberation(s, start, { skipThisMonth: true });
  assert.deepEqual(skip.ledger.filter(r => r.blackMage).map(r => r.date), ["2027-01-01", "2027-02-01"]);
  assert.deepEqual(s, copy);
});

test("모든 난이도 보상과 단계 순서", () => {
  const s = initialLiberation();
  assert.equal(planLiberation(s, start).weekly, 155);
  s.bosses.lotus.mode = s.bosses.damien.mode = "hard";
  assert.equal(planLiberation(s, start).weekly, 235);
  s.bosses.lotus.mode = "extreme";
  assert.equal(planLiberation(s, start).weekly, 235);
  assert.deepEqual(BOSSES.map(b => Object.values(b.modes)), [
    [10, 50, 50], [10, 50], [15, 20, 65], [15, 25, 75], [20, 65], [45, 90], [25, 75],
  ]);
  assert.deepEqual(STAGES.map(s => s.key), ["von-leon", "arkarium", "magnus", "lotus", "damien", "will", "lucid", "verus-hilla"]);
  assert.deepEqual(STAGES.map(stage => planLiberation({ stage: stage.key }, start).need),
    [6500, 6000, 5500, 5000, 4000, 3000, 2000, 1000]);
});

test("파티별로 먼저 버리고 배수를 적용한다. 패스 시작·종료는 잡는 날 기준", () => {
  const s = empty();
  s.pass = true;
  s.bosses.lotus = { mode: "normal", party: 6, done: false };
  s.bosses.damien = { mode: "normal", party: 6, done: false };
  s.blackMage = { on: true, party: 4, done: false };
  for (const [day, expected] of [["2026-12-16", 152], ["2026-12-17", 456], ["2027-03-17", 456], ["2027-03-18", 152]]) {
    assert.equal(planLiberation(s, day).ledger[0].gain, expected);
  }
  const plan = planLiberation(s, "2027-03-17");
  assert.equal(plan.ledger[1].gain, 2);
  assert.equal(plan.ledger.find(r => r.date === "2027-04-01").gain, 152);
});

test("완료한 몫은 시작일만 빼고 목요일과 1일에 각각 복귀한다", () => {
  const s = initialLiberation();
  s.blackMage.done = s.bosses.will.done = true;
  const result = planLiberation(s, start);
  assert.deepEqual(result.ledger.slice(0, 3), [
    { date: start, gain: 130, total: 130, blackMage: false },
    { date: "2027-01-01", gain: 600, total: 730, blackMage: true },
    { date: "2027-01-07", gain: 155, total: 885, blackMage: false },
  ]);
  assert.equal(compareThisMonth(s, start), null);
  s.blackMage = { on: false, party: 1, done: false };
  assert.equal(compareThisMonth(s, start), null);
});

test("목요일인 1일은 두 몫을 딱 한 줄에 적고 시작일이어도 중복 지급하지 않는다", () => {
  for (const day of ["2027-03-31", "2027-04-01"]) {
    const { ledger } = planLiberation(initialLiberation(), day);
    assert.deepEqual(ledger.filter(r => r.date === "2027-04-01").map(r => r.gain), [755]);
  }
  const s = initialLiberation();
  for (const b of Object.values(s.bosses)) b.done = true;
  s.blackMage.done = true;
  assert.equal(planLiberation(s, "2027-04-01").ledger[0].date, "2027-04-08");
});

test("1차가 지난 단계, 1차만 충족한 시작일, 이미 끝난 경우와 윤년 월말", () => {
  assert.equal(planLiberation({ stage: "damien" }, start).firstDate, null);
  assert.equal(planLiberation({ stage: "lotus", traces: 1000 }, start).firstDate, start);
  const s = { stage: "verus-hilla", traces: 1000 };
  assert.deepEqual(planLiberation(s, start), {
    date: start, days: 0, need: 0, firstDate: null, weekly: 155, monthly: 600, ledger: [],
  });
  const day = "2028-02-01";
  assert.deepEqual(compareThisMonth(s, day), { deadline: "2028-02-29", kill: day, skip: day, days: 0 });
  assert.equal(planLiberation({ ...empty(), traces: 6500 }, start).date, start);
});

test("수입 없음, 1,500일 초과, 비교 한쪽만 도달", () => {
  const s = empty();
  assert.deepEqual(planLiberation(s, start), {
    date: null, days: null, need: 6500, weekly: 0, monthly: 0, firstDate: null, ledger: [],
  });
  s.bosses.lotus = { mode: "normal", party: 6, done: false };
  const p = planLiberation(s, start);
  assert.equal(p.date, null);
  assert.equal(p.ledger.length, 215);
  s.bosses.lotus.mode = "none";
  s.blackMage = { on: true, party: 6, done: false };
  s.traces = 1500;
  const comparison = compareThisMonth(s, "2027-01-01");
  assert.equal(comparison.kill, "2031-02-01");
  assert.equal(comparison.skip, null);
  assert.equal(comparison.days, null);
});

test("깨진 값과 낯선 키를 버리고 유효한 항목은 살린다", () => {
  const clean = initialLiberation();
  for (const value of [null, 3, "x", [], { pass: 1, traces: 6501, stage: "unknown", bosses: { lotus: null } },
    { blackMage: { on: 0, party: -1, done: "true" }, bosses: { will: { mode: "constructor", party: 1.5 } } },
    { bosses: { lotus: { mode: ["hard"] }, dusk: { mode: "hard" } }, traces: 3.5 }]) {
    assert.deepEqual(restoreLiberation(value), clean);
  }
  assert.deepEqual(restoreLiberation({ bosses: { will: { mode: "easy", party: 7, done: true } } }).bosses.will,
    { mode: "easy", party: 1, done: true });
  assert.throws(() => planLiberation(clean, "2027-02-29"), RangeError);
});

test("저장한 주와 달이 바뀐 표시만 해제하고 원본은 보존한다", () => {
  const s = initialLiberation();
  s.bosses.lotus.done = s.blackMage.done = true;
  for (const [from, to, week, month] of [
    [start, start, true, true], [start, "2027-01-01", true, false],
    ["2026-12-30", start, false, true], ["2027-03-31", "2027-04-01", false, false],
    [null, start, false, false], ["2027-01-07", "2027-01-06", false, true],
  ]) {
    const restored = liberationOnDate(s, from, to);
    assert.equal(restored.bosses.lotus.done, week);
    assert.equal(restored.blackMage.done, month);
  }
  assert.ok(s.bosses.lotus.done && s.blackMage.done);
});
