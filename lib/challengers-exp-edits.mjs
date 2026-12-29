import { dayNumber, weekOf } from "./challengers-calendar.mjs";
import { MISSION_END, MISSION_START } from "./challengers-s5-data.mjs";
import { PARK, PIGGY_BANK } from "./challengers-exp-sources.mjs";

// 사냥 1은 30분이다. 나머지 수량은 실제로 사용하거나 완료하는 개수다.
export const dailyLimits = Object.freeze({
  hunt: 48, park: PARK.dailyMax, piggyBank: PIGGY_BANK.dailyMax, adv: 999999, blueberry: 500,
  sauna: 48, coupon3x: 48, coupon4x: 48, booster: 864, epicDungeon: 1, extremePark: 1,
  grandis: 0, dvaMech: 0, dvaBomb: 0, frozenCrystal: 0, frigidCrystal: 0, hyperPotion: 0,
  potion269: 0, potion279: 0, saunaBought: 0, desertSnow: 0,
});
export const carryItems = ["adv", "blueberry", "sauna", "coupon3x", "coupon4x"];
export const weeklyItems = ["epicDungeon", "extremePark"];
export const editCount = value => value?.count ?? value;
const record = x => !!x && typeof x === "object" && !Array.isArray(x);

export function cleanDayEdits(data, start) {
  const result = {};
  if (!record(data)) return result;
  const placed = new Set();
  for (const date of Object.keys(data).sort()) {
    if (date < start || date < MISSION_START || date > MISSION_END || dayNumber(date) === null || !record(data[date])) continue;
    const row = {};
    for (const [key, value] of Object.entries(data[date])) {
      if (!Object.hasOwn(dailyLimits, key)) continue;
      const n = editCount(value);
      if (!Number.isInteger(n) || n < 0 || n > dailyLimits[key]) continue;
      if (record(value) && key === "park") {
        if (Number.isInteger(value.planned) && value.planned >= 0 && value.planned <= PARK.dailyMax) {
          row.park = { count: n, planned: value.planned };
        }
        continue;
      }
      if (record(value) && (!carryItems.includes(key) || value.carry !== true)) continue;
      if (key === "piggyBank" && date > PIGGY_BANK.expiresAt.slice(0, 10)) continue;
      if (n && weeklyItems.includes(key)) {
        const token = key + weekOf(date);
        if (placed.has(token)) continue;
        placed.add(token);
      }
      row[key] = record(value) ? { count: n, carry: true } : n;
    }
    if (Object.keys(row).length) result[date] = row;
  }
  return result;
}

export function setDayEdit(edits, date, key, value) {
  const next = { ...edits };
  // 주간 항목을 다른 날에 다시 지정하면 이전 지정일은 사라진다.
  function update(day, n) {
    const row = { ...next[day] };
    if (n === undefined) delete row[key];
    else row[key] = n;
    if (Object.keys(row).length) next[day] = row;
    else delete next[day];
  }
  if (weeklyItems.includes(key) && value !== undefined) {
    for (const day of Object.keys(next)) {
      if (weekOf(date) === weekOf(day) && next[day][key] === 1) update(day, undefined);
    }
  }
  update(date, value);
  return next;
}

// 0은 그 주 자동 배치를 막는다. 같은 주의 명시적인 지정일이 있으면 그날에만 실행한다.
export function weekSchedule(edits) {
  const schedule = {};
  for (const [date, row] of Object.entries(edits)) {
    for (const key of weeklyItems) {
      if (row[key] === undefined) continue;
      const week = schedule[weekOf(date)] ??= {};
      if (row[key]) week[key] = date;
      else week[key] ??= null;
    }
  }
  return schedule;
}

export function discardStock(bag, key, amount, time) {
  let owned = 0;
  for (const lot of bag.lots) {
    if (amount <= 0) break;
    if (lot.key !== key || lot.due <= time || !lot.amount) continue;
    const n = Math.min(amount, lot.amount);
    if (lot.origin === "owned") owned += n;
    lot.amount -= n;
    bag.stock[key] -= n;
    amount -= n;
  }
  return owned;
}

export function advanceEdits(edits, date) {
  const next = cleanDayEdits(edits, date);
  const week = weekOf(date);
  const placed = weekSchedule(next)[week];
  for (const [day, row] of Object.entries(edits)) {
    if (day >= date || weekOf(day) !== week) continue;
    for (const key of weeklyItems) {
      if (row[key] === 0 && !placed?.[key]) (next[date] ??= {})[key] = 0;
    }
  }
  return next;
}
