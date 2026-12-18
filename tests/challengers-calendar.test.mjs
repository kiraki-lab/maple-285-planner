import assert from "node:assert/strict";
import test from "node:test";
import { weekOf, weekRange, weeklyProgress, weeklyRewards, addDays } from "../lib/challengers-calendar.mjs";

test("KST Wednesday 23:59 and Thursday 00:00 belong to adjacent weeks", () => {
  assert.equal(weekOf("2026-12-16"), 0);
  assert.equal(weekOf("2026-12-17"), 1);
  assert.equal(weekOf("2026-12-23"), 1);
  assert.equal(weekOf("2026-12-24"), 2);
  assert.equal(weekOf("2026-12-31"), 3);
  assert.equal(weekOf("2027-01-01"), 3);
  assert.equal(weekOf("2027-03-17"), 13);
  assert.equal(weekOf("2027-03-18"), 14);
  assert.equal(weekOf("2028-01-01"), 14);
});

test("all 13 ranges cover exactly 91 dates", () => {
  assert.equal(weekRange(0), null);
  assert.equal(weekRange(14), null);
  assert.deepEqual(weekRange(1), { start: "2026-12-17", end: "2026-12-23" });
  assert.deepEqual(weekRange(3), { start: "2026-12-31", end: "2027-01-06" });
  assert.deepEqual(weekRange(13), { start: "2027-03-11", end: "2027-03-17" });
  for (let n = 1; n <= 13; n++) {
    const { start, end } = weekRange(n);
    assert.equal(weekOf(start), n);
    assert.equal(weekOf(end), n);
    assert.equal(addDays(start, 6), end);
    assert.equal(weekOf(addDays(end, 1)), n + 1);
  }
});

test("reject normalized dates, timestamps and non-strings", () => {
  for (const bad of ["2027-02-29", "2027-2-01", "2026-12-23T23:59:00+09:00", new Date(), null]) {
    assert.throws(() => weekOf(bad), /invalidDate/);
  }
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

test("passes cover only missed prior weeks during the event", () => {
  for (const date of ["2026-12-16", "2026-12-23", "2027-03-18"]) {
    assert.equal(weeklyProgress(date).available, 0);
  }
  assert.equal(weeklyProgress("2026-12-24").available, 1);
  const weeks = {
    1: { weeklyDone: true }, 2: { passUsed: true },
    4: { passUsed: true }, 5: { weeklyDone: true },
  };
  assert.deepEqual(weeklyProgress("2027-01-07", weeks), {
    week: 4, weeklyDone: 1, passUsed: 1, available: 1, missed: 1, completed: 2, coins: 3000,
  });
  assert.equal(weeklyProgress("2027-01-07", { 4: { weeklyDone: true } }).available, 3);
});

test("12 passes, 13 total, no duplicate credit within a week", () => {
  assert.equal(weeklyProgress("2027-03-11").available, 12);
  const weeks = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, { passUsed: true }]));
  weeks[13] = { weeklyDone: true };
  assert.deepEqual(weeklyProgress("2027-03-17", weeks), {
    week: 13, weeklyDone: 1, passUsed: 12, available: 0, missed: 0, completed: 13, coins: 19500,
  });
  weeks[1].weeklyDone = true;
  assert.equal(weeklyProgress("2027-03-18", weeks).passUsed, 11);
  assert.deepEqual(weeklyRewards(0, 13), { completed: 12, coins: 18000 });
  assert.deepEqual(weeklyRewards(4, 12), { completed: 13, coins: 19500 });
  assert.throws(() => weeklyRewards(-1, 0), /invalidCount/);
});
