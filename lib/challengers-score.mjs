import { HILDE_ENTRY, MAX_LEVEL, LEVEL_MISSIONS, BOSS_MISSIONS, SEASON_MISSIONS, TIERS } from "./challengers-s5-data.mjs";
import { weeklyRewards } from "./challengers-calendar.mjs";

// Truncate the original digits before conversion, even for "49.99999999999999999".
export function expUnits(exp) {
  if (typeof exp === "number" && exp >= 0 && exp < 0.001) return 0;
  if (typeof exp !== "number" && typeof exp !== "string") return null;
  const text = String(exp).trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  if (Number(whole) >= 100) return null;
  return Number(whole) * 1000 + Number(fraction.slice(0, 3).padEnd(3, "0"));
}

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

export function levelScore(level, exp = 0) {
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) throw new RangeError("invalidLevel");
  const units = expUnits(exp);
  if (units === null) throw new RangeError("invalidExp");
  const rows = LEVEL_MISSIONS.filter(row =>
    row.level < level || (row.level === level && row.exp * 1000 <= units));
  return { points: sum(rows, "points"), coins: sum(rows, "coins") };
}

const bossById = new Map(BOSS_MISSIONS.map(row => [row.id, row]));

export function canEnterBoss(id, level) {
  const row = bossById.get(id);
  return row.boss !== "hilde" || level >= HILDE_ENTRY[row.difficulty];
}

function checkedIds(clears, level) {
  const ids = clears.map(clear => typeof clear === "string" ? clear : `${clear.boss}.${clear.difficulty}`);
  if (ids.some(id => !bossById.has(id))) throw new RangeError("invalidBoss");
  return [...new Set(ids)].filter(id => canEnterBoss(id, level));
}

function highestPerBoss(rows) {
  const highest = new Map();
  for (const row of rows) {
    if (!highest.has(row.boss) || highest.get(row.boss).rank < row.rank) highest.set(row.boss, row);
  }
  return highest;
}

export function bossScore(bossClears = [], { lowerDifficulty = "include", level = MAX_LEVEL } = {}) {
  if (!["include", "highestOnly"].includes(lowerDifficulty)) throw new RangeError("invalidAssumption");
  const highest = highestPerBoss(checkedIds(bossClears, level).map(id => bossById.get(id)));

  // Lower clears count for prerequisites. Paying their rewards is an assumption.
  const completed = BOSS_MISSIONS.filter(row => row.rank <= highest.get(row.boss)?.rank);
  const top = [...highest.values()];
  const paid = lowerDifficulty === "include" ? completed : top;
  const totals = { include: sum(completed, "points"), highestOnly: sum(top, "points") };
  return {
    points: totals[lowerDifficulty], coins: sum(paid, "coins"), advCoins: sum(paid, "advCoins"),
    completedIds: completed.map(row => row.id), totals,
    assumptionMatters: totals.include !== totals.highestOnly,
  };
}

function tierFor(goal) {
  const tier = TIERS.find(row => row.id === goal);
  if (!tier) throw new RangeError("invalidGoal");
  return tier;
}

export function scoreGoal({ character, goal, bossClears, lowerDifficulty }) {
  const tier = tierFor(goal);
  const level = levelScore(character.level, character.exp);
  const boss = bossScore(bossClears, { lowerDifficulty, level: character.level });
  const total = level.points + boss.points;
  const remaining = Math.max(0, tier.points - total);
  const hildeMet = !tier.hilde || boss.completedIds.includes(`hilde.${tier.hilde}`);
  const status = remaining > 0 ? "needMore" : hildeMet ? "reached" : "scoreOnly";
  return { level, boss, total, remaining, hildeMet, status, assumptionMatters: boss.assumptionMatters };
}

// Only Hilde has published gates. Ungated missions precede gated ones on ties.
function entryLevel(row) {
  return row.boss === "hilde" ? HILDE_ENTRY[row.difficulty] : 0;
}

export function bossRoute({ character, goal, bossClears, bossSkips, lowerDifficulty = "highestOnly", order = "easy" }) {
  const skips = new Set(bossSkips);
  const checked = checkedIds(bossClears ?? [], character.level).filter(id => !skips.has(id));
  const current = scoreGoal({ character, goal, bossClears: checked, lowerDifficulty });
  const tier = tierFor(goal);
  const need = tier.points - current.level.points;
  if (need <= 0 || current.remaining === 0) {
    return { rows: [], reason: need <= 0 ? "levelEnough" : "reached", hildeMet: current.hildeMet };
  }

  const direct = checked.map(id => bossById.get(id));
  const single = lowerDifficulty === "highestOnly";
  const done = single ? [...highestPerBoss(direct).values()] : direct;
  const fixed = new Set(done.map(row => row.boss));
  const available = BOSS_MISSIONS.filter(row => !skips.has(row.id) && !checked.includes(row.id));
  const options = { lowerDifficulty, level: character.level };
  const locked = available.filter(row => !canEnterBoss(row.id, character.level));
  // Keep today's level mission points fixed. Replay each gate with the same payout rules.
  const open = available.filter(row => canEnterBoss(row.id, character.level) && !(single && fixed.has(row.boss)));
  const projectedIds = [...checked, ...open.map(row => row.id), ...locked.map(row => row.id)];
  const gate = locked.sort((a, b) => entryLevel(a) - entryLevel(b)).find(row => {
    const projected = bossScore(projectedIds, { lowerDifficulty, level: entryLevel(row) });
    return projected.points >= need && (!tier.hilde || projected.completedIds.includes(`hilde.${tier.hilde}`));
  });
  let candidates = available;
  if (single) {
    // Never replace a payable clear with a locked one. Show a gate if the whole boss is locked.
    const best = highestPerBoss(open);
    for (const row of locked) {
      if (!best.has(row.boss)) best.set(row.boss, gate?.boss === row.boss ? gate : row);
    }
    candidates = available.filter(row => !fixed.has(row.boss) && best.get(row.boss) === row);
  }
  // Stable sort retains notice order when both keys tie.
  const direction = order === "fewest" ? -1 : 1;
  candidates.sort((a, b) => direction * (a.points - b.points) || entryLevel(a) - entryLevel(b));

  const rows = [];
  const ids = [];
  let score = bossScore([], options);
  for (const mission of [...done, ...candidates]) {
    const { id, boss, difficulty } = mission;
    const isDone = checked.includes(id);
    // Higher clears can already pay lower rewards. Show only the change in payout.
    if (!isDone && score.completedIds.includes(id)) continue;
    const isLocked = !canEnterBoss(id, character.level);
    const previous = score;
    if (!isLocked) {
      ids.push(id);
      score = bossScore(ids, options);
    }
    const remaining = Math.max(0, need - score.points);
    rows.push({
      id, boss, difficulty, done: isDone,
      ...(isLocked && { locked: true, entryLevel: entryLevel(mission) }),
      points: score.points - previous.points, coins: score.coins - previous.coins,
      cumulative: score.points, remaining, assumptionMatters: score.assumptionMatters,
      ...(remaining === 0 && { reaches: true }),
    });
    if (remaining === 0) break;
  }
  const hildeMet = !tier.hilde || score.completedIds.includes(`hilde.${tier.hilde}`);
  const needsLevel = score.points < need && gate
    ? { id: gate.id, boss: gate.boss, difficulty: gate.difficulty, entryLevel: entryLevel(gate) }
    : undefined;
  return { rows, hildeMet, needsLevel, ...(score.points < need && { shortBy: need - score.points }) };
}

export function levelTargets() {
  return TIERS.map(({ id, points, hilde }) => {
    let earned = 0;
    for (const { level, exp, points: reward } of LEVEL_MISSIONS) {
      earned += reward;
      if (!hilde && earned >= points) return { id, target: { level, exp }, bossPoints: 0 };
    }
    return { id, target: null, bossPoints: Math.max(0, points - earned) };
  });
}

export function omissions(input) {
  const ids = checkedIds(input.bossClears ?? [], input.character.level);
  const tier = tierFor(input.goal);
  const withoutBosses = scoreGoal({ ...input, bossClears: [] });
  const checks = ids.map(id => {
    const other = ids.filter(otherId => otherId !== id);
    const { total, status, hildeMet } = scoreGoal({ ...input, bossClears: other });
    return { id, total, margin: total - tier.points, hildeMet, canSkip: status === "reached" };
  });
  return {
    checks, allUnneededNow: withoutBosses.status === "reached",
    levelOnlyTarget: levelTargets().find(row => row.id === input.goal).target,
    seasonPoints: 0, weeklyPoints: 0,
  };
}

export function coinTotals({ character, bossClears, lowerDifficulty, seasonDone = [], weeklyDone = 0, passUsed = 0 }) {
  const level = levelScore(character.level, character.exp).coins;
  const boss = bossScore(bossClears, { lowerDifficulty, level: character.level });
  const season = sum(SEASON_MISSIONS.filter(row => seasonDone.includes(row.id)), "coins");
  const weekly = weeklyRewards(weeklyDone, passUsed).coins;
  return {
    level, boss: boss.coins, season, weekly,
    total: level + boss.coins + season + weekly, advCoins: boss.advCoins,
  };
}
