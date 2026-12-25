import { BOSS_MISSIONS, HILDE_ENTRY } from "./challengers-s5-data.mjs";

// 넥슨 게임정보 「보스별 주요 보상」의 입장 레벨. 여기 없는 보스는 260레벨이면 모두 들어간다.
export const BOSS_ENTRY = Object.freeze({ kalos: 265, adversary: 270, kaling: 275, bellona: 280, brilliantOmen: 280 });

export function entryLevel(id) {
  const [boss, difficulty] = id.split(".");
  return boss === "hilde" ? HILDE_ENTRY[difficulty] : BOSS_ENTRY[boss] ?? 0;
}

export const canEnter = (id, level) => level >= entryLevel(id);

// 점수 계산식은 힐데의 입장 레벨만 안다. 다른 보스는 들어갈 수 없는 레벨이면 체크를 세지 않고 추천에서도 뺀다.
export function openAt(input) {
  const shut = BOSS_MISSIONS.filter(row => row.boss !== "hilde" && !canEnter(row.id, input.character.level)).map(row => row.id);
  if (!shut.length) return input;
  return { ...input, bossClears: input.bossClears.filter(id => !shut.includes(id)),
    bossSkips: [...new Set([...input.bossSkips, ...shut])] };
}
