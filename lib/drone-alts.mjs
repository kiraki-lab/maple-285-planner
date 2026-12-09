import { clampDroneCount, clampDroneLevel, clampDroneTarget, simulateDroneCharacter } from "./drone-planner.mjs";

export const DRONE_ALT_MAX_MEMBERS = 20;
export const clampDroneAltMembers = value => Math.max(1, Math.min(DRONE_ALT_MAX_MEMBERS, clampDroneCount(value)));

/** @param {{alts: {level: string | number, target: string | number, burning?: string, members?: string | number}[], drones: number, mainInput: import("./drone-planner.mjs").DroneSimulationInput}} input */
export function planDroneAlts({ alts, drones, mainInput }) {
  const budget = clampDroneCount(drones);
  let total = 0;
  let firstShort = null;
  let preceding = 0;
  const rows = alts.map(({ level, target, burning, members }) => {
    const start = clampDroneLevel(level);
    const goal = clampDroneTarget(target, start);
    const result = simulateDroneCharacter({ level: start, targetLevel: goal, burning, tables: mainInput.tables });
    const count = clampDroneAltMembers(members);
    const perCharacter = result.reachedTarget ? result.used : Infinity;
    const needed = perCharacter * count;
    if (firstShort === null && total + needed > budget) {
      firstShort = preceding + Math.floor((budget - total) / perCharacter) + 1;
    }
    total += needed;
    preceding += count;
    return { start, goal, count, needed, approximate: result.rows.some(row => row.approximate) };
  });
  const remaining = Math.max(0, budget - total);
  const main = simulateDroneCharacter({ ...mainInput, drones: remaining, targetLevel: undefined });
  return { rows, total, remaining, firstShort, main };
}
