export const DRONE_BURNING = Object.freeze({
  none: { label: "없음", cap: 0, extra: 0 },
  burning: { label: "버닝", cap: 100, extra: 2 },
  mega: { label: "메가 버닝", cap: 130, extra: 2 },
  tera: { label: "테라 버닝", cap: 200, extra: 2 },
  hyper: { label: "하이퍼 버닝", cap: 260, extra: 4 },
});

/** @returns {keyof typeof DRONE_BURNING} */
export function normalizeDroneBurning(burning) {
  if (burning === "to130") return "mega";
  return Object.hasOwn(DRONE_BURNING, burning) ? burning : "none";
}

export function nextDroneLevel(level, burning) {
  const rule = DRONE_BURNING[normalizeDroneBurning(burning)];
  return level >= rule.cap ? level + 1 : Math.min(rule.cap, level + 1 + rule.extra);
}
