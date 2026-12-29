// 12/17 업데이트 818 이전의 경험치 표. 9~11월에 끝난 이벤트 계산을 당시 값으로 되짚는 시험에만 쓴다.
import { createMainContext as current } from "../lib/exp-tables.ts";

const REQUIRED = { 297: 1_053_187_790_325_840, 298: 1_158_506_569_358_420, 299: 1_737_759_854_037_630 };
export const createMainContext = () => {
  const now = current();
  return { ...now, reqRaw: level => REQUIRED[level] ?? now.reqRaw(level),
    itemRaw: (type, level) => type === "adv" && level >= 291 && level <= 299 ? 1_078_497_000 : now.itemRaw(type, level) };
};
