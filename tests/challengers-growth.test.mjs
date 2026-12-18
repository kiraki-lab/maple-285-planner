import assert from "node:assert/strict";
import test from "node:test";
import { itemConversionRequiredExperience } from "../lib/exp-tables.ts";
import { predictRoutine, predictSpeed } from "../lib/challengers-growth.mjs";

const previous = { level: 260, exp: 0, date: "2026-12-30" };
const current = { level: 261, exp: 0, date: "2026-12-31" };
const target = { level: 263, exp: 0 };
const fixed = () => 100;
const estimate = changes => predictSpeed({ previous, current, target, ...changes }, fixed);

test("one level per day crosses New Year and includes the exact final day", () => {
  assert.deepEqual(estimate(), { dailyExp: 100, date: "2027-01-02", days: 2, unreachableBy: null, warnings: [] });
  assert.equal(estimate({ target: current }).days, 0);
  assert.equal(estimate({ target: previous }).days, 0);
  assert.equal(estimate({ target: { ...target, exp: 0.001 } }).days, 3);
});

test("partial first and last levels and each intermediate level use their own requirements", () => {
  const required = level => ({ 260: 100, 261: 200, 262: 400, 263: 800 })[level];
  // (50 + 200 + 100) / 2 = 175 per day. Remaining 300 + 400 = 700.
  const result = predictSpeed({
    previous: { ...previous, exp: 50 },
    current: { level: 262, exp: 25, date: "2027-01-01" },
    target: { level: 263, exp: 50 },
  }, required);
  assert.equal(result.dailyExp, 175);
  assert.equal(result.days, 4);
  assert.equal(result.date, "2027-01-05");
});

test("real EXP table requires more than a day for the next level", () => {
  const result = predictSpeed({ previous, current, target: { level: 262, exp: 0 } }, itemConversionRequiredExperience);
  assert.equal(result.dailyExp, 1731919984062);
  assert.equal(result.days, 2);
  assert.equal(result.date, "2027-01-02");
});

test("a complete level in one day returns the exact integer from each table row", () => {
  for (let level = 260; level < 299; level++) {
    const now = { ...current, level: level + 1 };
    const result = predictSpeed({ previous: { ...previous, level }, current: now, target: now });
    assert.equal(result.dailyExp, itemConversionRequiredExperience(level), String(level));
  }
});

test("fractional daily averages land on the exact day even at level 299", () => {
  const result = predictSpeed({
    previous: { level: 299, exp: 99.997, date: "2026-12-24" },
    current: { level: 299, exp: 99.998, date: "2026-12-31" },
    target: { level: 299, exp: 99.999 },
  });
  assert.equal(result.days, 7);
});

test("1000 days is inclusive and the limit is a date, not a prediction", () => {
  const slow = { ...current, level: 260, exp: 0.001 };
  assert.equal(estimate({ current: slow, target: { level: 260, exp: 1.001 } }).days, 1000);
  const result = estimate({ current: slow, target: { level: 260, exp: 1.002 } });
  assert.equal(result.date, null);
  assert.equal(result.days, null);
  assert.equal(result.unreachableBy, "2029-09-26");
});

test("reversed records, no progress and suspicious speed are distinct", () => {
  assert.equal(estimate({ previous: { ...previous, level: 262 } }).error, "swapped");
  assert.equal(estimate({ previous: { ...previous, date: "2027-01-01" } }).error, "swapped");
  assert.equal(estimate({ previous: { ...previous, date: current.date } }).error, "noProgress");
  assert.equal(estimate({ current: { ...current, level: 260 } }).error, "noProgress");
  const fast = estimate({ current: { ...current, level: 263 }, target: { level: 264, exp: 0 } });
  assert.deepEqual(fast.warnings, ["suspiciousSpeed"]);
  assert.equal(fast.days, 1);
  assert.deepEqual(estimate({ current: { ...current, level: 262, exp: 99.999 } }).warnings, []);
});

test("growth rejects dates and positions beyond the table", () => {
  for (const change of [{ level: 259 }, { level: 300 }, { exp: -1 }, { exp: 100 }]) {
    assert.equal(estimate({ current: { ...current, ...change } }).error, "invalidPosition");
  }
  assert.equal(estimate({ previous: { ...previous, date: "2026-02-29" } }).error, "invalidDate");
});

test("routine forecasts always identify the approximation, including invalid and zero input", () => {
  const sample = {
    current: { ...current, level: 270, exp: 10 }, target: { level: 280, exp: 0 },
    parkRuns: 7, huntHalfHours: 2,
  };
  for (const changes of [{}, { parkRuns: 0, huntHalfHours: 0 }, { parkRuns: -1 }, { target: current }]) {
    const result = predictRoutine({ ...sample, ...changes });
    assert.equal(result.approximate, true);
    assert.deepEqual(result.warnings, ["noWorldMultiplier", "noDoping", "noWeeklyContent", "noBurningBeyondMax"]);
  }
});
