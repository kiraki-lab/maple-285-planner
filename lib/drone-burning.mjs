export const DRONE_BURNING = Object.freeze({
  none: { label: "없음", cap: 0, extra: 0 },
  to130: { label: "Lv.130까지 레벨업마다 +2", cap: 130, extra: 2 },
  tera: { label: "테라 버닝", cap: 200, extra: 2 },
  hyper: { label: "하이퍼 버닝 부스터", cap: 260, extra: 4 },
});

export function nextDroneLevel(level, burning) {
  const rule = Object.hasOwn(DRONE_BURNING, burning) ? DRONE_BURNING[burning] : DRONE_BURNING.none;
  return level >= rule.cap ? level + 1 : Math.min(rule.cap, level + 1 + rule.extra);
}
