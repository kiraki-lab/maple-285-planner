import assert from "node:assert/strict";
import test from "node:test";
import { BOSS_MISSIONS, LEVEL_MISSIONS, SEASON_MISSIONS, TIERS } from "../lib/challengers-s5-data.mjs";
import { bossBurdenTable, bossRoute, canEnterBoss } from "../lib/challengers-score.mjs";
import {
  expUnits, levelScore, bossScore, scoreGoal, levelTargets, omissions, coinTotals,
} from "../lib/challengers-score.mjs";

const highestOnly = { lowerDifficulty: "highestOnly" };
const all = BOSS_MISSIONS.map(row => row.id);
const maxLevel = { level: 295, exp: 0 };

test("level score boundaries including the mission ceiling", () => {
  for (const [level, points] of [
    [1, 0], [259, 0], [260, 3000], [278, 13200], [279, 14200], [280, 15700],
    [284, 21700], [285, 23700], [289, 31700], [290, 34700], [294, 47700],
    [295, 51900], [299, 51900],
  ]) assert.equal(levelScore(level, 0).points, points, String(level));
  assert.equal(levelScore(259, 99.999).coins, 0);
  assert.equal(levelScore(284, 99.999).points, 21700);
  assert.deepEqual(levelScore(299, 99.999), { points: 51900, coins: 36000 });
  for (const level of [0, 285.5, 351]) assert.throws(() => levelScore(level), /invalidLevel/);
});

test("thresholds use integer thousandths with no rounding into the next reward", () => {
  for (const [level, exp, points] of [
    [285, 49.999, 23700], [285, 49.9999, 23700], [285, "49.99999999999999999", 23700],
    [285, 50, 24700], [285, 50.001, 24700], [290, 19.999, 34700], [290, 20, 35300],
    [290, 20.001, 35300], [290, 39.999, 35300], [290, 40, 35900],
    [291, 79.999, 39500], [291, 80, 40100], [293, 19.999, 43700],
    [293, 20, 44500], [293, 20.001, 44500], [294, 59.999, 49300],
    [294, 60, 50100], [294, 60.001, 50100], [294, 99.999, 50900],
  ]) assert.equal(levelScore(level, exp).points, points, `${level} / ${exp}`);
  assert.equal(expUnits(99.999), 99999);
  assert.equal(expUnits("1.001"), 1001);
  for (const exp of [100, "100", -1, null, "", NaN, Infinity]) {
    assert.throws(() => levelScore(295, exp), /invalidExp/);
  }
});

test("hard alone, normal then hard and duplicate clears give the same rewards", () => {
  const hard = { boss: "lotus", difficulty: "hard" };
  for (const clears of [[hard], ["lotus.normal", hard, "lotus.hard"], [hard, "lotus.normal"]]) {
    const included = bossScore(clears);
    assert.equal(included.points, 1900);
    assert.equal(included.coins, 600);
    assert.equal(included.assumptionMatters, true);
    const top = bossScore(clears, highestOnly);
    assert.equal(top.points, 1500);
    assert.equal(top.coins, 400);
    assert.deepEqual(top.completedIds, ["lotus.normal", "lotus.hard"]);
  }
  assert.equal(bossScore(["lotus.normal"]).assumptionMatters, false);
  assert.throws(() => bossScore(["lotus.easy"]), /invalidBoss/);
  assert.throws(() => bossScore([], { lowerDifficulty: "both" }), /invalidAssumption/);
});

test("the assumption flips gold for level 278 and hard Lotus", () => {
  const input = { character: { level: 278 }, goal: "gold", bossClears: ["lotus.hard"] };
  const included = scoreGoal(input);
  const top = scoreGoal({ ...input, ...highestOnly });
  assert.equal(included.assumptionMatters, true);
  assert.deepEqual([included.total, included.remaining, included.status], [15100, 0, "reached"]);
  assert.deepEqual([top.total, top.remaining, top.status], [14700, 300, "needMore"]);
});

test("Hilde completion is independent of payout and points", () => {
  const others = all.filter(id => !id.startsWith("hilde."));
  for (const [goal, needed, lower] of [
    ["master", "normal", null], ["grandmaster", "hard", "normal"], ["ranking", "extreme", "hard"],
  ]) {
    const input = { character: maxLevel, goal, bossClears: others, ...highestOnly };
    const result = scoreGoal(input);
    assert.deepEqual([result.remaining, result.hildeMet, result.status], [0, false, "scoreOnly"]);
    const withHilde = diff => scoreGoal({ ...input, bossClears: [...others, "hilde." + diff] });
    assert.equal(withHilde(needed).status, "reached");
    assert.equal(withHilde("extreme").status, "reached");
    if (lower) assert.equal(withHilde(lower).status, "scoreOnly");
  }
  const short = scoreGoal({ character: maxLevel, goal: "ranking", bossClears: ["hilde.extreme"] });
  assert.deepEqual([short.hildeMet, short.status], [true, "needMore"]);
});

test("minimum level-only positions and minimum boss deficits", () => {
  assert.deepEqual(levelTargets().map(({ id, target, bossPoints }) =>
    [id, target?.level ?? null, target?.exp ?? null, bossPoints]), [
    ["bronze", 267, 0, 0], ["silver", 275, 0, 0], ["gold", 280, 0, 0],
    ["platinum", 283, 0, 0], ["emerald", 288, 50, 0], ["sapphire", 291, 80, 0],
    ["diamond", 294, 60, 0], ["master", null, null, 18100],
    ["grandmaster", null, null, 58100], ["ranking", null, null, 98100],
  ]);
});

test("each omission is recalculated separately including explicit lower clears", () => {
  const plan = { goal: "gold", character: { level: 279 }, bossClears: ["lotus.normal", "lotus.hard", "damien.normal"] };
  const result = omissions(plan);
  assert.equal(result.allUnneededNow, false);
  assert.deepEqual(result.levelOnlyTarget, { level: 280, exp: 0 });
  assert.deepEqual(result.checks.map(row => [row.id, row.margin, row.canSkip]), [
    ["lotus.normal", 1500, true], ["lotus.hard", 0, true], ["damien.normal", 1100, true],
  ]);
  assert.deepEqual([result.seasonPoints, result.weeklyPoints], [0, 0]);
  assert.equal(omissions({ ...plan, character: { level: 280 } }).allUnneededNow, true);
  const only = omissions({ ...plan, bossClears: ["lotus.hard", "lotus.hard"] });
  assert.deepEqual(only.checks, [{ id: "lotus.hard", total: 14200, margin: -800, hildeMet: true, canSkip: false }]);
});

test("a positive margin cannot replace a required Hilde clear", () => {
  const plan = { goal: "master", character: maxLevel, bossClears: ["hilde.normal", "seren.hard", "lotus.extreme"] };
  const result = omissions(plan);
  assert.equal(result.levelOnlyTarget, null);
  assert.ok(result.checks[0].margin > 0);
  assert.equal(result.checks[0].canSkip, false);
});

test("only distinct missions pay, with separate advanced coins under each assumption", () => {
  const seasonDone = SEASON_MISSIONS.map(row => row.id);
  const input = { character: maxLevel, bossClears: all, seasonDone: [...seasonDone, ...seasonDone], weeklyDone: 3, passUsed: 12 };
  assert.deepEqual(coinTotals(input), { level: 36000, boss: 51000, season: 15400, weekly: 19500, total: 121900, advCoins: 620 });
  assert.deepEqual(coinTotals({ ...input, ...highestOnly }), { level: 36000, boss: 38200, season: 15400, weekly: 19500, total: 109100, advCoins: 500 });
  assert.deepEqual(bossScore(all).totals, { include: 159700, highestOnly: 115900 });
});

test("Hilde entry gates apply before lower rewards, prerequisites and omission checks", () => {
  for (const [difficulty, level, points, coins, advanced] of [
    ["normal", 270, 5000, 1200, 10], ["hard", 280, 14000, 4200, 50], ["extreme", 285, 27000, 9200, 130],
  ]) {
    const id = "hilde." + difficulty;
    for (const [current, eligible] of [[level - 1, false], [level, true]]) {
      const input = { character: { level: current }, goal: "master", bossClears: [id] };
      const boss = bossScore([id], { level: current });
      assert.equal(boss.points, eligible ? points : 0);
      assert.equal(boss.completedIds.includes(id), eligible);
      const score = scoreGoal(input);
      assert.equal(score.total, levelScore(current).points + (eligible ? points : 0));
      assert.equal(score.hildeMet, eligible);
      assert.deepEqual(score.boss, boss);
      const totals = coinTotals(input);
      assert.equal(totals.boss, eligible ? coins : 0);
      assert.equal(totals.advCoins, eligible ? advanced : 0);
      assert.deepEqual(omissions(input).checks.map(check => check.id), eligible ? [id] : []);
    }
  }
  const both = ["hilde.hard", "hilde.extreme"];
  assert.equal(bossScore(both, { level: 284, ...highestOnly }).points, 9000);
  assert.equal(bossScore(both, { level: 284 }).points, 14000);
  const plan = { character: { level: 284 }, goal: "master", bossClears: ["hilde.extreme", "lotus.extreme", "lucid.hard", "mayrin.normal"] };
  assert.equal(scoreGoal(plan).total, 43100);
  assert.equal(scoreGoal(plan).status, "needMore");
  assert.equal(omissions(plan).checks.find(row => row.id === "mayrin.normal").total, 42100);
});

test("levels 300 through 350 keep the final level rewards", () => {
  for (let level = 300; level <= 350; level++) {
    assert.deepEqual(levelScore(level, 99.999), levelScore(295));
    assert.equal(coinTotals({ character: { level } }).total, 36000);
  }
});

test("bossRoute stops at the first actual tier and counts only direct clears", () => {
  const exact = bossRoute({ character: { level: 259 }, goal: "gold", order: "fewest" });
  assert.deepEqual(exact.rows.map(row => [row.id, row.points, row.coins, row.cumulative, row.remaining, row.reaches]),
    [["lotus.extreme", 15000, 5000, 15000, 0, true]]);
  const input = { character: maxLevel, goal: "master", order: "fewest" };
  const route = bossRoute(input);
  assert.deepEqual(route.rows.map(row => [row.id, row.remaining, row.reaches]), [
    ["lotus.extreme", 3100, false], ["hilde.extreme", 0, true],
  ]);
  assert.equal(route.hildeMet, true);
  assert.equal(route.shortBy, undefined);
  const include = bossRoute({ ...input, lowerDifficulty: "include" });
  assert.deepEqual(include.rows.map(row => [row.id, row.points, row.reaches]), [["hilde.extreme", 27000, true]]);
  const easy = bossRoute({ ...input, order: "easy" });
  assert.deepEqual(easy.rows.slice(-2).map(row => [row.id, row.cumulative, row.remaining, row.reaches]), [
    ["darknell.hard", 13500, 4600, false], ["hilde.normal", 18500, 0, true],
  ]);
  assert.equal(easy.hildeMet, true);
  assert.equal(easy.shortBy, undefined);
});

test("bossRoute replays every prefix through bossScore under both assumptions and both orders", () => {
  for (const lowerDifficulty of ["include", "highestOnly"]) {
    for (const order of ["easy", "fewest"]) {
      for (const level of [269, 270, 279, 280, 284, 285, 295]) {
        const character = { level, exp: 50 };
        const input = { character, goal: "ranking", lowerDifficulty, order,
          bossClears: ["lotus.normal", "lotus.hard", "lotus.hard", "hilde.extreme", "magnus.hard"],
          bossSkips: ["kaling.easy", "seren.hard"] };
        const route = bossRoute(input);
        const ids = [];
        const seen = new Map();
        let points = 0, coins = 0, pending = false;
        for (const row of route.rows) {
          const eligible = canEnterBoss(row.id, level);
          assert.equal(!!row.locked, !eligible);
          if (!eligible) {
            assert.equal(row.boss, "hilde");
            assert.deepEqual([row.points, row.coins, row.cumulative], [0, 0, points]);
          }
          assert.ok(!input.bossSkips.includes(row.id));
          assert.ok(!ids.includes(row.id));
          if (lowerDifficulty === "highestOnly" && seen.has(row.boss)) {
            const previous = seen.get(row.boss);
            const rank = id => BOSS_MISSIONS.find(mission => mission.id === id).rank;
            assert.ok(previous.done && !row.done && rank(row.id) > rank(previous.id));
          }
          seen.set(row.boss, row);
          if (eligible && !row.done) assert.ok(row.points > 0);
          assert.equal(row.done, eligible && input.bossClears.includes(row.id));
          if (!row.done) pending = true;
          else assert.ok(!pending);
          ids.push(row.id);
          points += row.points;
          coins += row.coins;
          const boss = bossScore(ids, { level, lowerDifficulty });
          assert.deepEqual([points, coins, row.cumulative], [boss.points, boss.coins, boss.points]);
          const prefix = scoreGoal({ ...input, bossClears: ids });
          assert.equal(row.remaining, prefix.remaining);
          assert.equal(row.scoreReached, prefix.remaining === 0);
          assert.equal(row.hildeMet, prefix.hildeMet);
          assert.equal(row.reaches, prefix.status === "reached");
          if (row.reaches) assert.equal(row, route.rows.at(-1));
        }
        assert.equal(route.rows.filter(row => row.done).at(-1).cumulative, scoreGoal(input).boss.points);
        assert.equal(route.shortBy ?? 0, route.rows.at(-1).remaining);
      }
    }
  }
});

test("bossRoute uses notice ties, entry gates and point order without guessing levels", () => {
  const plan = { character: { level: 285 }, goal: "ranking", ...highestOnly };
  const easy = bossRoute(plan);
  assert.deepEqual(easy, bossRoute({ ...plan, order: "easy" }));
  assert.deepEqual(easy.rows.slice(0, 3).map(row => row.id), ["zakum.chaos", "magnus.hard", "vellum.chaos"]);
  assert.deepEqual(easy.rows.slice(-4).map(row => row.id),
    ["adversary.normal", "hilde.extreme", "lotus.extreme", "brilliantOmen.normal"]);
  assert.equal(easy.shortBy, 10400);
  const fewest = bossRoute({ ...plan, order: "fewest" });
  assert.deepEqual(fewest.rows.slice(0, 4).map(row => row.id),
    ["lotus.extreme", "brilliantOmen.normal", "hilde.extreme", "adversary.normal"]);
  const gated = bossRoute({ ...plan, character: { level: 284 }, order: "fewest", bossClears: ["hilde.extreme"] });
  assert.deepEqual(gated.rows.filter(row => row.points === 9000).map(row => row.id),
    ["kaling.easy", "bellona.easy", "hilde.hard"]);
  assert.ok(!gated.rows.some(row => row.id === "hilde.extreme"));
  assert.equal(fewest.shortBy, 10400);
});

test("bossRoute keeps checks first, excludes skipped ids and counts inferred rewards only once", () => {
  const plan = { character: maxLevel, goal: "ranking", bossClears: ["zakum.chaos", "lotus.normal"],
    bossSkips: all.filter(id => !["zakum.chaos", "lotus.normal", "lotus.hard"].includes(id)) };
  const top = bossRoute({ ...plan, ...highestOnly });
  assert.deepEqual(top.rows.map(row => [row.id, row.done, row.points, row.cumulative]), [
    ["zakum.chaos", true, 100, 100], ["lotus.normal", true, 400, 500], ["lotus.hard", false, 1100, 1600],
  ]);
  assert.equal(top.shortBy, 96500);
  const include = bossRoute({ ...plan, lowerDifficulty: "include" });
  assert.deepEqual(include.rows.map(row => [row.id, row.done, row.points, row.cumulative]), [
    ["zakum.chaos", true, 100, 100], ["lotus.normal", true, 400, 500], ["lotus.hard", false, 1500, 2000],
  ]);
  const hard = bossRoute({ ...plan, bossClears: ["lotus.hard"], lowerDifficulty: "include" });
  assert.deepEqual(hard.rows.map(row => [row.id, row.points, row.coins]), [["lotus.hard", 1900, 600], ["zakum.chaos", 100, 100]]);
  assert.equal(hard.rows[0].assumptionMatters, true);
  const none = bossRoute({ ...plan, bossSkips: all });
  assert.deepEqual(none.rows, []);
  assert.equal(none.shortBy, 98100);
});

test("highestOnly upgrades checked Lotus and Will within the cap in either order", () => {
  const gold = { character: { level: 269 }, goal: "gold", bossClears: ["lotus.normal"],
    difficultyCap: "lotus.hard", ...highestOnly };
  const grandmaster = { character: { level: 285, exp: "26.1392" }, goal: "grandmaster",
    bossClears: [
      "zakum.chaos", "magnus.hard", "vellum.chaos", "papulatus.chaos", "lotus.normal", "lotus.hard",
      "damien.normal", "slime.normal", "slime.chaos", "lucid.hard", "will.easy", "will.normal",
      "dusk.normal", "dusk.chaos", "verusHilla.hard", "darknell.normal", "darknell.hard", "blackMage.hard",
      "seren.normal", "seren.hard", "kalos.easy", "kalos.normal", "adversary.easy", "adversary.normal",
      "kaling.easy", "bellona.easy", "mayrin.normal",
    ],
    bossSkips: ["lucid.easy", "hilde.normal"], difficultyCap: "hilde.extreme", ...highestOnly };
  for (const order of ["easy", "fewest"]) {
    for (const [input, boss, gain, total] of [[gold, "lotus", 1100, 15000], [grandmaster, "will", 1500, 110000]]) {
      const route = bossRoute({ ...input, order });
      assert.deepEqual(route.rows.filter(row => row.boss === boss).map(row => [row.id, row.done, row.points]), [
        [boss + ".normal", true, boss === "lotus" ? 400 : 1000], [boss + ".hard", false, gain],
      ]);
      assert.deepEqual([route.status, route.projected.total, route.rows.at(-1).reaches], ["reached", total, true]);
      const [row] = bossBurdenTable({ ...input, order, positions: [input.character] });
      assert.deepEqual([row.feasible, row.projectedTotal, row.blockedReason], [true, total, null]);
      assert.deepEqual(row.recommendedBossIds, route.rows.filter(item => !item.done).map(item => item.id));
      if (input === gold) {
        // Keeping Zakum from the old 14,000-point route gives 15,100. The new route can omit it.
        assert.ok(!row.recommendedBossIds.includes("zakum.chaos"));
        const ids = [...input.bossClears, ...row.recommendedBossIds, "zakum.chaos"];
        assert.equal(scoreGoal({ ...input, bossClears: ids }).total, 15100);
      } else {
        assert.deepEqual(row.recommendedBossIds.toSorted(), ["hilde.extreme", "will.hard"]);
        assert.equal(scoreGoal({ ...input, bossClears: [...input.bossClears, "hilde.extreme"] }).total, 108500);
      }
    }
  }
});

test("highestOnly counts upgrades when removing a cap or replaying a future Hilde gate", () => {
  const lotus = ["lotus.normal", "lotus.hard"];
  const input = { character: { level: 279 }, goal: "gold", bossClears: ["lotus.normal"],
    bossSkips: all.filter(id => !lotus.includes(id)), ...highestOnly };
  assert.equal(bossRoute({ ...input, difficultyCap: "lotus.normal" }).status, "difficultyCapBlocked");
  assert.equal(bossRoute(input).status, "reached");
  const allowed = [...lotus, "darknell.hard", "hilde.normal", "hilde.hard"];
  const gated = { ...input, character: { level: 269 }, bossSkips: all.filter(id => !allowed.includes(id)) };
  const route = bossRoute(gated);
  assert.deepEqual([route.status, route.needsLevel.id, route.projected.total], ["needsLevel", "hilde.normal", 10200]);
  assert.equal(bossRoute({ ...gated, bossSkips: [...gated.bossSkips, "lotus.hard"] }).needsLevel.id, "hilde.hard");
});

test("bossRoute distinguishes enough level rewards from checked points, including score-only goals", () => {
  for (const [character, goal, bossClears, reason, hildeMet] of [
    [{ level: 294, exp: 60 }, "diamond", [], "levelEnough", true],
    [{ level: 278 }, "gold", ["lotus.hard"], "reached", true],
    [maxLevel, "master", ["lotus.extreme", "hilde.normal"], "reached", true],
  ]) {
    const route = bossRoute({ character, goal, bossClears, lowerDifficulty: "include" });
    assert.deepEqual([route.rows, route.reason, route.hildeMet, route.status], [[], reason, hildeMet, "reached"]);
  }
  const route = bossRoute({ character: maxLevel, goal: "master", lowerDifficulty: "include",
    bossClears: ["lotus.extreme", "kalos.normal"] });
  assert.equal(route.current.status, "scoreOnly");
  assert.deepEqual(route.rows.map(row => [row.id, row.done, row.scoreReached, row.reaches]), [
    ["lotus.extreme", true, false, false], ["kalos.normal", true, true, false], ["hilde.normal", false, true, true],
  ]);
  assert.equal(route.projected.status, "reached");
});

test("bossRoute orders direct clears and locked notices by mission points, counting lower rewards once", () => {
  const input = { character: { level: 259 }, goal: "ranking", lowerDifficulty: "include" };
  const route = bossRoute(input);
  assert.deepEqual(route, bossRoute({ ...input, order: "easy" }));
  assert.deepEqual(route, bossRoute({ ...input, order: "unknown" }));
  const ids = route.rows.map(row => row.id);
  const direct = BOSS_MISSIONS.filter(row => row.boss === "hilde" ||
    !BOSS_MISSIONS.some(other => other.boss === row.boss && other.rank > row.rank));
  assert.deepEqual(ids, direct.sort((a, b) => a.points - b.points).map(row => row.id));
  assert.deepEqual(route.rows.filter(row => !row.locked).map(row => row.id).length, 20);
  assert.deepEqual(route.projected.boss.completedIds, all.filter(id => !id.startsWith("hilde.")));
  assert.equal(route.projected.boss.points, 132700);
  assert.equal(route.status, "needsLevel");
  assert.equal(route.needsLevel.entryLevel, 285);
  const points = new Map(BOSS_MISSIONS.map(row => [row.id, row.points]));
  assert.deepEqual(ids.filter(id => points.get(id) === 9000), ["kaling.easy", "bellona.easy", "hilde.hard"]);
  assert.deepEqual(ids.filter(id => points.get(id) === 15000), ["lotus.extreme", "brilliantOmen.normal"]);
});

test("bossRoute leaves locked missions unpaid and picks the first sufficient gate in either order", () => {
  const input = { character: { level: 259 }, goal: "silver", bossClears: ["hilde.extreme"],
    bossSkips: all.filter(id => !id.startsWith("hilde.")) };
  for (const order of ["easy", "fewest"]) {
    for (const lowerDifficulty of ["include", "highestOnly"]) {
      const route = bossRoute({ ...input, order, lowerDifficulty });
      const difficulty = lowerDifficulty === "include" ? "hard" : "extreme";
      assert.equal(route.rows.length, lowerDifficulty === "include" ? 3 : 1);
      for (const row of route.rows) {
        assert.equal(row.locked, true);
        assert.equal(row.done, false);
        assert.deepEqual([row.points, row.coins, row.cumulative, row.remaining, row.scoreReached, row.reaches],
          [0, 0, 0, 10000, false, false]);
      }
      const gate = route.rows.find(row => row.difficulty === difficulty);
      assert.equal(gate.entryLevel, difficulty === "hard" ? 280 : 285);
      assert.deepEqual(route.needsLevel, { id: gate.id, boss: "hilde", difficulty, entryLevel: gate.entryLevel });
      assert.equal(route.shortBy, 10000);
      assert.equal(bossRoute({ ...input, order, lowerDifficulty, goal: "emerald" }).needsLevel, undefined);
    }
  }
});

test("bossRoute counts only the unlocked part of a mixed route and keeps mandatory Hilde separate", () => {
  const input = { character: { level: 269 }, goal: "grandmaster" };
  const route = bossRoute(input);
  assert.equal(route.hildeMet, false);
  assert.equal(route.needsLevel.id, "hilde.hard");
  assert.equal(route.needsLevel.entryLevel, 280);
  assert.equal(route.shortBy, 1400);
  assert.equal(route.rows.at(-1).cumulative, 102900);
  assert.equal(route.rows.some(row => row.reaches), false);
  const index = route.rows.findIndex(row => row.locked);
  assert.ok(index > 0 && index < route.rows.length - 1);
  assert.equal(route.rows[index].cumulative, route.rows[index - 1].cumulative);
  const mixed = bossRoute({ ...input, goal: "master" });
  assert.equal(mixed.rows.at(-1).scoreReached, true);
  assert.equal(mixed.rows.at(-1).reaches, false);
  assert.equal(mixed.hildeMet, false);
  assert.equal(mixed.projected.status, "scoreOnly");
  assert.equal(mixed.status, "needsLevel");
  assert.equal(mixed.needsLevel.entryLevel, 270);
});

test("a checked lower clear keeps its single payout and the next necessary gate", () => {
  const input = { character: { level: 270 }, goal: "gold", ...highestOnly,
    bossSkips: all.filter(id => !id.startsWith("hilde.")) };
  for (const bossClears of [[], ["hilde.normal"]]) {
    const route = bossRoute({ ...input, bossClears });
    assert.deepEqual(route.rows.map(row => [row.id, row.cumulative]), [["hilde.normal", 5000]]);
    assert.equal(route.needsLevel.id, "hilde.hard");
    assert.equal(route.shortBy, 3600);
  }
});

test("all 2,440 routes meet every attainable tier including Hilde at the minimum easy ceiling", () => {
  let checked = 0, attainable = 0, missingHilde = 0;
  const points = new Map(BOSS_MISSIONS.map(row => [row.id, row.points]));
  for (const { level, exp } of LEVEL_MISSIONS) {
    for (const { id: goal, hilde } of TIERS) {
      for (const lowerDifficulty of ["highestOnly", "include"]) {
        const input = { character: { level, exp }, goal, lowerDifficulty };
        const possible = scoreGoal({ ...input, bossClears: all }).status === "reached";
        for (const order of ["easy", "fewest"]) {
          const label = [level, exp, goal, lowerDifficulty, order].join("/");
          const route = bossRoute({ ...input, order });
          const picks = route.rows.filter(row => !row.done && !row.locked);
          const replay = scoreGoal({ ...input, bossClears: picks.map(row => row.id) });
          checked++;
          assert.deepEqual(route.projected, replay, label);
          assert.equal(new Set(picks.map(row => row.boss)).size, picks.length, label);
          assert.equal(route.status === "reached", possible, label);
          assert.equal(route.rows.filter(row => row.reaches).length, Number(possible && picks.length > 0), label);
          if (!possible) {
            assert.notEqual(replay.status, "reached", label);
            continue;
          }
          attainable++;
          if (hilde && !replay.boss.completedIds.includes("hilde." + hilde)) missingHilde++;
          assert.equal(replay.status, "reached", label);
          if (picks.length) assert.equal(route.rows.at(-1).reaches, true, label);
          if (order === "easy" && picks.length) {
            const costs = picks.map(row => points.get(row.id));
            assert.deepEqual(costs, costs.toSorted((a, b) => a - b), label);
            const cheaper = all.filter(id => points.get(id) < costs.at(-1));
            assert.notEqual(scoreGoal({ ...input, bossClears: cheaper }).status, "reached", label);
          } else if (order === "fewest") {
            assert.deepEqual(picks, picks.toSorted((a, b) => b.points - a.points ||
              points.get(a.id) - points.get(b.id) || all.indexOf(a.id) - all.indexOf(b.id)), label);
          }
        }
      }
    }
  }
  assert.equal(checked, 2440);
  assert.ok(attainable > 0);
  assert.equal(missingHilde, 0);
});

test("required Hilde can replace a checked normal clear with only the incremental payout", () => {
  for (const [lowerDifficulty, gain, coins] of [["highestOnly", 4000, 1800], ["include", 9000, 3000]]) {
    for (const order of ["easy", "fewest"]) {
      const input = { character: maxLevel, goal: "grandmaster", bossClears: ["hilde.normal", "lotus.extreme",
        "brilliantOmen.normal", "adversary.normal", "kalos.normal", "seren.hard"], lowerDifficulty, order,
        difficultyCap: "kaling.easy" };
      const route = bossRoute(input);
      assert.equal(route.current.status, "scoreOnly");
      assert.deepEqual(route.rows.filter(row => !row.done).map(row => [row.id, row.points, row.coins, row.reaches]),
        [["hilde.hard", gain, coins, true]]);
      assert.equal(route.projected.total, route.current.total + gain);
      assert.equal(route.status, "reached");
      assert.equal(bossRoute({ ...input, difficultyCap: "seren.hard" }).status, "difficultyCapBlocked");
      assert.equal(bossRoute({ ...input, difficultyCap: null, bossSkips: ["hilde.hard"] }).rows.at(-1).id, "hilde.extreme");
    }
  }
});

test("caps, exclusions and level gates keep their own reason even when points are sufficient", () => {
  const others = all.filter(id => !id.startsWith("hilde."));
  for (const order of ["easy", "fewest"]) {
    const input = { character: maxLevel, goal: "grandmaster", bossClears: others, order };
    for (const [patch, status] of [
      [{ difficultyCap: "seren.hard" }, "difficultyCapBlocked"],
      [{ bossSkips: ["hilde.hard", "hilde.extreme"] }, "requiredBossExcluded"],
      [{ character: { level: 279 } }, "needsLevel"],
    ]) {
      const route = bossRoute({ ...input, ...patch });
      assert.equal(route.status, status);
      assert.equal(route.projected.status, "scoreOnly");
      assert.equal(route.hildeMet, false);
      assert.ok(route.rows.every(row => !row.reaches && (row.done || row.locked)));
      assert.equal(route.needsLevel?.entryLevel, status === "needsLevel" ? 280 : undefined);
    }
    const capped = bossRoute({ character: { level: 286 }, goal: "grandmaster", order, difficultyCap: "hilde.hard" });
    assert.deepEqual([capped.status, capped.hildeMet, capped.shortBy], ["difficultyCapBlocked", true, 8900]);
    assert.ok(capped.rows.every(row => BOSS_MISSIONS.find(item => item.id === row.id).points <= 9000));
    assert.equal(bossRoute({ ...input, goal: "ranking", character: { level: 285 }, bossClears: [] }).status, "shortBy");
    assert.throws(() => bossRoute({ ...input, difficultyCap: "unknown" }), /invalidDifficultyCap/);
  }
});

test("burden rows match route projections, checks, gates and direct recommendations", () => {
  const defaults = bossBurdenTable({ goal: "master" });
  assert.equal(defaults.length, 61);
  assert.deepEqual(defaults.map(row => [row.level, row.exp]), LEVEL_MISSIONS.map(row => [row.level, row.exp]));
  for (const input of [
    { goal: "master", lowerDifficulty: "highestOnly", order: "easy" },
    { goal: "grandmaster", bossClears: ["lotus.extreme", "hilde.normal"], bossSkips: ["seren.hard"],
      lowerDifficulty: "include", difficultyCap: "hilde.hard", order: "fewest" },
    { goal: "diamond", positions: [{ level: 260 }, maxLevel], lowerDifficulty: "highestOnly", order: "easy" },
    { goal: "ranking", positions: [maxLevel], bossSkips: ["hilde.extreme"], lowerDifficulty: "include" },
  ]) {
    const tier = TIERS.find(row => row.id === input.goal);
    const table = bossBurdenTable(input);
    assert.equal(table.length, input.positions?.length ?? 61);
    for (const row of table) {
      const { level, exp } = row;
      const args = { ...input, character: { level, exp } };
      const route = bossRoute(args);
      const ids = route.rows.filter(item => !item.done && !item.locked).map(item => item.id);
      const before = scoreGoal(args);
      const after = scoreGoal({ ...args, bossClears: [...(input.bossClears ?? []), ...ids] });
      const hardest = BOSS_MISSIONS.filter(item => ids.includes(item.id)).sort((a, b) => a.points - b.points).at(-1);
      assert.deepEqual(row, {
        level, exp, levelPoints: before.level.points, requiredBossPoints: Math.max(0, tier.points - before.level.points),
        clearedBossPoints: before.boss.points, remainingBossPoints: before.remaining,
        bossCount: ids.length, hardestBossId: hardest?.id ?? null, recommendedBossIds: ids,
        projectedTotal: after.total, margin: after.total - tier.points, hildeRequired: tier.hilde, hildeMet: after.hildeMet,
        feasible: after.status === "reached", shortBy: after.remaining, needsLevel: route.needsLevel?.entryLevel ?? null,
        blockedReason: after.status === "reached" ? null : route.status,
      });
    }
  }
});
