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

const noticeOrder = (a, b) => BOSS_MISSIONS.indexOf(a) - BOSS_MISSIONS.indexOf(b);
const byPoints = (a, b) => a.points - b.points || noticeOrder(a, b);

// Gains are independent across bosses. A higher clear already covers its lower missions.
function selectClears(open, current, required, options, order) {
  const gains = new Map(open.map(row => [
    row, bossScore([...current.boss.completedIds, row.id], options).points - current.boss.points,
  ]));
  const byGain = (a, b) => gains.get(b) - gains.get(a) || byPoints(a, b);
  const best = new Map();
  const sorted = open.filter(row => gains.get(row) > 0).sort(byPoints);
  let totalGain = 0;
  for (const [index, row] of sorted.entries()) {
    const previous = best.get(row.boss);
    if (!previous || byGain(row, previous) < 0) {
      best.set(row.boss, row);
      totalGain += gains.get(row) - (gains.get(previous) ?? 0);
    }
    // Finish all ties before testing the ceiling.
    if (order !== "fewest" && row.points !== sorted[index + 1]?.points &&
        totalGain >= current.remaining && (!required || required(best.get("hilde")))) break;
  }

  const picks = [];
  let remaining = current.remaining;
  const hilde = best.get("hilde");
  if (required && required(hilde)) {
    picks.push(hilde);
    remaining -= gains.get(hilde);
    best.delete("hilde");
  }
  for (const row of [...best.values()].sort(byGain)) {
    if (remaining <= 0) break;
    picks.push(row);
    remaining -= gains.get(row);
  }
  return picks.sort(order === "fewest" ? byGain : byPoints);
}

// difficultyCap is a mission id. Its published points limit new clears only,
// and do not represent a ranking of actual combat difficulty.
export function bossRoute({
  character, goal, bossClears, bossSkips, lowerDifficulty = "highestOnly", order = "easy", difficultyCap = null,
}) {
  const cap = difficultyCap === null ? Infinity : bossById.get(difficultyCap)?.points;
  if (cap === undefined) throw new RangeError("invalidDifficultyCap");
  const skips = new Set(bossSkips);
  const checked = checkedIds(bossClears ?? [], character.level).filter(id => !skips.has(id));
  const input = { character, goal, lowerDifficulty };
  const current = scoreGoal({ ...input, bossClears: checked });
  const tier = tierFor(goal);
  const need = tier.points - current.level.points;
  if (current.status === "reached") {
    return { rows: [], status: "reached", reason: need <= 0 ? "levelEnough" : "reached",
      hildeMet: true, current, projected: current };
  }

  const direct = checked.map(id => bossById.get(id));
  const single = lowerDifficulty === "highestOnly";
  const done = single ? [...highestPerBoss(direct).values()] : direct;
  const requiredRank = tier.hilde && bossById.get(`hilde.${tier.hilde}`).rank;
  const required = current.hildeMet ? null : row => row?.boss === "hilde" && row.rank >= requiredRank;
  // completedIds covers every rank up to the checked maximum under both payout rules.
  const available = BOSS_MISSIONS.filter(row => !skips.has(row.id) && !current.boss.completedIds.includes(row.id));
  const allowed = available.filter(row => row.points <= cap);
  const eligible = row => canEnterBoss(row.id, character.level);
  const open = allowed.filter(eligible);
  const options = { lowerDifficulty, level: character.level };
  const picks = selectClears(open, current, required, options, order);
  const projected = scoreGoal({ ...input, bossClears: [...checked, ...picks.map(row => row.id)] });

  // Replay future entry gates at today's level score. A required gate matters
  // even when the score is already sufficient or still short after unlocking.
  const locked = allowed.filter(row => !eligible(row));
  const gate = !projected.hildeMet ? locked.find(required) : projected.remaining > 0 && locked.find(row => {
    const ids = [...checked, ...open.map(item => item.id), row.id];
    return bossScore(ids, { lowerDifficulty, level: HILDE_ENTRY[row.difficulty] }).points >= need;
  });
  const needsLevel = gate ? { id: gate.id, boss: gate.boss, difficulty: gate.difficulty,
    entryLevel: HILDE_ENTRY[gate.difficulty] } : undefined;
  let status = projected.remaining ? "shortBy" : projected.status;
  if (gate) status = "needsLevel";
  else if (!projected.hildeMet) {
    status = available.some(required) ? "difficultyCapBlocked" : "requiredBossExcluded";
  } else if (projected.remaining && difficultyCap !== null) {
    const uncapped = available.filter(eligible).map(row => row.id);
    if (bossScore([...checked, ...uncapped], options).points >= need) status = "difficultyCapBlocked";
  }

  // Locked rows are informational only. Never replace an available payout with one.
  if (gate && !picks.some(row => row.boss === "hilde") && !done.some(row => row.boss === "hilde")) {
    picks.push(...(single ? [gate] : locked));
    if (order !== "fewest") picks.sort(byPoints);
  }
  const rows = [];
  const ids = [];
  let score = bossScore([], options);
  for (const { id, boss, difficulty } of [...done, ...picks]) {
    const isLocked = !canEnterBoss(id, character.level);
    const previous = score;
    if (!isLocked) {
      ids.push(id);
      score = bossScore(ids, options);
    }
    const remaining = Math.max(0, need - score.points);
    const hildeMet = !tier.hilde || score.completedIds.includes(`hilde.${tier.hilde}`);
    rows.push({
      id, boss, difficulty, done: checked.includes(id),
      ...(isLocked && { locked: true, entryLevel: HILDE_ENTRY[difficulty] }),
      points: score.points - previous.points, coins: score.coins - previous.coins,
      cumulative: score.points, remaining, assumptionMatters: score.assumptionMatters,
      scoreReached: remaining === 0, hildeMet, reaches: remaining === 0 && hildeMet,
    });
  }
  return { rows, status, reason: status, current, projected, hildeMet: projected.hildeMet, needsLevel,
    ...(projected.remaining && { shortBy: projected.remaining }) };
}

export function bossBurdenTable({
  goal, positions = LEVEL_MISSIONS, bossClears = [], bossSkips = [],
  lowerDifficulty = "highestOnly", order = "easy", difficultyCap = null,
}) {
  const tier = tierFor(goal);
  return positions.map(({ level, exp = 0 }) => {
    const route = bossRoute({ character: { level, exp }, goal, bossClears, bossSkips, lowerDifficulty, order, difficultyCap });
    const { current, projected } = route;
    const recommendedBossIds = route.rows.filter(row => !row.done && !row.locked).map(row => row.id);
    const hardest = recommendedBossIds.map(id => bossById.get(id)).sort(byPoints).at(-1);
    const feasible = route.status === "reached";
    return {
      level, exp, levelPoints: current.level.points, requiredBossPoints: Math.max(0, tier.points - current.level.points),
      clearedBossPoints: current.boss.points, remainingBossPoints: current.remaining,
      bossCount: recommendedBossIds.length, hardestBossId: hardest?.id ?? null, recommendedBossIds,
      projectedTotal: projected.total, margin: projected.total - tier.points,
      hildeRequired: tier.hilde, hildeMet: projected.hildeMet, feasible, shortBy: projected.remaining,
      needsLevel: route.needsLevel?.entryLevel ?? null, blockedReason: feasible ? null : route.status,
    };
  });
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
