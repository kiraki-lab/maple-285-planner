import assert from "node:assert/strict";
import test from "node:test";
import {
  LEVEL_MISSIONS, BOSS_MISSIONS, SEASON_MISSIONS, TIERS, WEEKLY,
  RULES_VERSION, MISSION_START, MISSION_END, GROWTH_END, LEAPS,
} from "../lib/challengers-s5-data.mjs";

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

test("notice 211 mission counts and independent reward totals", () => {
  assert.equal(RULES_VERSION, "tw-1.2.209");
  assert.deepEqual([LEVEL_MISSIONS.length, BOSS_MISSIONS.length, SEASON_MISSIONS.length], [61, 37, 33]);
  assert.equal(sum(LEVEL_MISSIONS, "points"), 51900);
  assert.equal(sum(LEVEL_MISSIONS, "coins"), 36000);
  assert.equal(sum(BOSS_MISSIONS, "points"), 159700);
  assert.equal(sum(BOSS_MISSIONS, "coins"), 51000);
  assert.equal(sum(BOSS_MISSIONS, "advCoins"), 620);
  assert.equal(sum(SEASON_MISSIONS, "coins"), 15400);
});

test("level thresholds are strictly ordered and mission keys are unique", () => {
  let previous = 0;
  for (const { level, exp } of LEVEL_MISSIONS) {
    assert.ok(level * 100 + exp > previous);
    previous = level * 100 + exp;
  }
  for (const rows of [BOSS_MISSIONS, SEASON_MISSIONS, TIERS]) {
    assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  }
  const ranks = new Map();
  for (const { boss, rank } of BOSS_MISSIONS) {
    assert.equal(rank, (ranks.get(boss) ?? 0) + 1);
    ranks.set(boss, rank);
  }
  assert.equal(ranks.size, 21);
});

test("tier thresholds and required clears through ranking eligibility", () => {
  assert.deepEqual(TIERS.map(t => t.points), [5000, 10000, 15000, 20000, 30000, 40000, 50000, 70000, 110000, 150000]);
  assert.deepEqual(TIERS.map(t => t.hilde), [...Array(7).fill(null), "normal", "hard", "extreme"]);
});

test("mission end precedes growth end and final leap", () => {
  assert.deepEqual(WEEKLY, { coins: 1500, maxWeeks: 13, maxPasses: 12, passPrice: 10000 });
  assert.deepEqual([MISSION_START, MISSION_END, GROWTH_END], ["2026-12-17", "2027-03-17", "2027-03-18"]);
  assert.deepEqual(LEAPS, [
    { start: "2027-01-21", end: "2027-02-17" },
    { start: "2027-02-18", end: "2027-03-17" },
    { start: "2027-03-18", end: "2027-03-31" },
  ]);
});
