import { clampDroneCount, clampDroneLevel, clampDroneTarget, simulateDroneCharacter } from "./drone-planner.mjs";

/** @param {{alts: {level: string | number, target: string | number, burning?: string}[], drones: number, mainInput: import("./drone-planner.mjs").DroneSimulationInput}} input */
export function planDroneAlts({ alts, drones, mainInput }) {
  const budget = clampDroneCount(drones);
  let total = 0;
  let firstShort = null;
  const rows = alts.map(({ level, target, burning }, index) => {
    const start = clampDroneLevel(level);
    const goal = clampDroneTarget(target, start);
    const result = simulateDroneCharacter({ level: start, targetLevel: goal, burning, tables: mainInput.tables });
    const needed = result.reachedTarget ? result.used : Infinity;
    total += needed;
    if (firstShort === null && total > budget) firstShort = index + 1;
    return { start, goal, needed, approximate: result.rows.some(row => row.approximate) };
  });
  const remaining = Math.max(0, budget - total);
  const main = simulateDroneCharacter({ ...mainInput, drones: remaining, targetLevel: undefined });
  return { rows, total, remaining, firstShort, main };
}
