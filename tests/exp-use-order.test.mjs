import assert from "node:assert/strict";
import test from "node:test";
import { bestUseOrder } from "../lib/exp-use-order.mjs";
import { initialInput, toEngine } from "../app/challengers/exp-input.mjs";
import { unitValues } from "../app/challengers/exp-model.mjs";
import { todayKeys, todayDefaults, todayOrder } from "../app/challengers/exp-today-input.mjs";
import { planExp } from "../lib/challengers-exp-plan.mjs";
import {
  itemConversionRawExperience as itemRaw, itemConversionRequiredExperience as required,
  itemConversionOrder, simulateItemInventoryConversion as convert,
} from "../lib/exp-tables.ts";

// 독립 기준: 가지를 합치지 않고 한 개씩 쓰며, 한 종류의 모든 앞 조각도 시도한다.
function brute({ level, exp, burning, hyperPotion, items, required }, allowSplit) {
  let high = -Infinity, split = -Infinity, kept = "";
  const lows = {};
  const remaining = items.map(a => a.count);
  function visit(lv, raw, taken, divided) {
    let stuck = true;
    for (let i = 0; lv < 300 && i < items.length; i++) {
      const item = items[i], count = remaining[i];
      if (!count || lv < item.minLevel) continue;
      if (item.after && remaining[items.findIndex(a => a.key === item.after)]) continue;
      stuck = false;
      let l = lv, x = raw, t = taken;
      for (let j = 1; j <= count; j++) {
        x += item.unit(l);
        while (l < 300 && x >= required(l)) {
          x -= required(l);
          t++;
          l += burning && l < 284 ? 2 : 1;
          if (hyperPotion && l === 284) { l++; t++; }
        }
        if (j === count || l === 300 || (allowSplit && !divided)) {
          remaining[i] = count - j;
          visit(l, x, t, divided || (j !== count && l < 300));
          remaining[i] = count;
        }
        if (l === 300) break;
      }
    }
    if (stuck) {
      const score = taken * 100 + (lv === 300 ? 0 : 100 * raw / required(lv));
      if (divided) split = Math.max(score, split);
      else {
        // 최저는 최고와 같은 보상을 다 쓴 순서끼리만 견준다. 300에 닿으면 남는 것을 따지지 않는다.
        const left = remaining.join();
        if (score > high) { high = score; kept = lv === 300 ? "" : left; }
        lows[left] = Math.min(score, lows[left] ?? Infinity);
        lows[""] = Math.min(score, lows[""] ?? Infinity);
      }
    }
  }
  const auto = level === 284 && hyperPotion;
  visit(auto ? 285 : level, Math.floor(required(level) * exp / 100), Number(auto), false);
  return { high, low: lows[kept], split };
}

function score(input, end) {
  let lv = input.level, steps = 0;
  while (lv < end.level) { steps++; lv += input.burning && lv < 284 ? 2 : 1; }
  assert.equal(lv, end.level);
  return steps * 100 + end.percent;
}
const near = (a, b, label = "") => assert.ok(Math.abs(a - b) < 1e-7, label + " " + a + " vs " + b);

function draws(seed) {
  function rand(n) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) % n;
  }
  return (n, limit) => {
    const level = 275 + rand(18);
    const items = Array.from({ length: n }, (_, i) => {
      const base = 1 + rand(270), slope = rand(50);
      return { key: "k" + i, count: 1 + rand(limit), unit: lv => base + slope * (lv - level),
        minLevel: i && !rand(4) ? level + 1 + rand(3) : level,
        after: i && !rand(4) ? "k" + rand(i) : undefined };
    });
    return { level, exp: rand(100), burning: !!rand(2), hyperPotion: !!rand(2),
      items, required: lv => 500 + (lv - level) * 50 };
  };
}

test("2,100 inventories: every legal whole permutation, one reward at a time", () => {
  const draw = draws(38363);
  for (let k = 0; k < 2100; k++) {
    const input = draw(2 + k % 5, 1);
    const { high, low } = brute(input, false);
    const answer = bestUseOrder(input);
    near(score(input, answer.end), high, k);
    near(score(input, answer.worst.end), low, k);
    near(answer.gainPp, high - low, k);
  }
});

test("every cut, both sides of each threshold, unlocks and dependencies", () => {
  const draw = draws(51730);
  for (let k = 0; k < 2100; k++) {
    const input = draw(2 + k % 5, 4);
    const { high, low, split } = brute(input, true);
    const answer = bestUseOrder(input);
    const top = split >= high + .1 - 1e-10 ? split : high;
    near(score(input, answer.end), top, k);
    near(score(input, answer.worst.end), low, k);
    near(answer.gainPp, top - low, k);
    const keys = answer.steps.map(a => a.key);
    assert.equal(keys.length - new Set(keys).size, Number(top > high));
  }
});

test("standard unit tables never fall across levels 260 to 299", () => {
  const s = initialInput("2027-01-05");
  for (let level = 261; level <= 299; level++) {
    const a = unitValues(s, level - 1).amounts, b = unitValues(s, level).amounts;
    for (const key of todayKeys) assert.ok(b[key] >= a[key] && b[key] > 0, key + level);
    for (const key of itemConversionOrder) assert.ok(itemRaw(key, level) >= itemRaw(key, level - 1), key + level);
  }
});

test("278: card defaults, four stops and whole-order difference", () => {
  const s = initialInput("2027-01-05");
  Object.assign(s, { level: 278, exp: 38.866, extra: 725, parkDrink: 5, park: 7,
    freeOnly: false, questDone: true, epicDone: true });
  Object.assign(s.bag, { adv: 10000, booster: 10, blueberry: 4 });
  assert.equal(unitValues(s).field, 795);
  assert.equal(unitValues(s).rates.park, 40);
  const r = todayOrder(s);
  assert.deepEqual(r.steps.map(a => [a.key, a.count, a.after.level, a.after.percent.toFixed(2)]), [
    ["blueberry", 4, 278, "95.69"], ["booster", 10, 278, "99.08"],
    ["adv", 10000, 280, "22.50"], ["park", 7, 280, "25.63"],
  ]);
  assert.equal(r.gainPp.toFixed(4), "0.9713");
  near(r.worst.end.percent, 24.65584140031412);
  assert.deepEqual(todayOrder(s, { park: 7, adv: 10000, blueberry: 4, booster: 10 }), r);
});

test("284: extra 0.0842pp is not worth a split, even with inventory keys reversed", () => {
  const r = convert({ level: 284, exp: 50, inventory: { mech: 10, adv: 10000 } });
  assert.deepEqual(r.steps.map(a => [a.key, a.count]), [["adv", 10000], ["mech", 10]]);
  assert.deepEqual([r.level, r.exp.toFixed(2), r.gainPp.toFixed(2)], [285, "26.55", "4.15"]);
  assert.deepEqual(convert({ level: 284, exp: 50, inventory: { adv: 10000, mech: 10 } }), r);
});

test("integer carry at 279, 284, 289 and real level 300 leftovers", () => {
  for (const [level, adv, carry] of [[279, 1, 521864714], [284, 1, 320578462], [289, 2, 462514223]]) {
    const r = convert({ level, exp: 99.999, inventory: { adv } });
    assert.equal(r.level, level + 1);
    assert.equal(r.steps[0].after.exp, carry);
    const next = convert({ level, exp: 99.999, inventory: { adv: adv + 1 } });
    assert.equal(next.steps[0].after.exp, carry + itemRaw("adv", level + 1));
  }
  const one = convert({ level: 289, exp: 99.999, inventory: { adv: 1 } });
  assert.ok(one.level === 289 && one.exp > 99.9995 && one.exp < 100);
  const r = convert({ level: 299, exp: 99.999, inventory: { adv: 1000, mech: 0 } });
  assert.deepEqual([r.level, r.used.adv, r.remaining.adv], [300, 10, 990]);
  const sauna = convert({ level: 299, exp: 99.999, inventory: { sauna: 1.25 } });
  assert.ok(sauna.used.sauna > 0 && sauna.used.sauna < .02);
  near(sauna.used.sauna + sauna.remaining.sauna, 1.25);
  assert.equal(sauna.level, 300);
  const partial = convert({ level: 284, exp: 99.999, inventory: { sauna: .75 } });
  const gap = required(284) - partial.steps[0].before.exp;
  near(partial.exp, (.75 - gap / itemRaw("sauna", 284)) * itemRaw("sauna", 285) * 100 / required(285));
});

test("burning and automatic potion only on landing at 284", () => {
  for (const [level, hyperPotion, dest] of [[278, true, 280], [282, true, 285], [282, false, 284], [283, true, 285]]) {
    const r = bestUseOrder({ level, exp: 99.999, required, burning: true, hyperPotion,
      items: [{ key: "adv", count: 1, unit: lv => itemRaw("adv", lv) }] });
    assert.equal(r.end.level, dest);
    assert.equal(!!r.steps[0].hyperPotion, level === 282 && hyperPotion);
    assert.equal(r.end.exp, r.start.exp + itemRaw("adv", level) - required(level));
  }
  const s = { ...initialInput(), level: 282, exp: 99.999, parkOn: false, epic: false };
  s.bag.adv = 1;
  assert.equal(todayOrder(s).end.level, 285);
  assert.equal(todayOrder({ ...s, hyper: "received" }).end.level, 284);
  assert.equal(todayOrder({ ...s, use: { ...s.use, hyperPotion: false } }).end.level, 284);
  assert.equal(todayOrder({ ...s, level: 284, hyper: "unclaimed" }).steps[0].key, "hyperPotion");
});

test("locked and dependent rewards cannot lead either route", () => {
  const r = bestUseOrder({ level: 279, exp: 0, required,
    items: [{ key: "mech", count: 10, unit: lv => itemRaw("mech", lv), minLevel: 280 }] });
  assert.deepEqual(r.blocked, ["mech"]);
  assert.equal(r.left.mech, 10);
  const unlocked = convert({ level: 279, exp: 0, inventory: { mech: 2, crimson: 1, potion279: 1 } });
  for (const route of [unlocked, unlocked.worst]) {
    assert.equal(route.steps[0].key, "potion279");
    assert.ok(route.steps.slice(1).every(a => a.before.level >= 280));
  }
});

test("today: cap, week, deadlines, switches, a charged ticket and local overrides", () => {
  const s = initialInput("2027-01-05");
  Object.assign(s, { donePark: 2, weekPark: 3, park: 4, freeOnly: false, epicDone: true,
    limitFarm: true, farmLimit: 2, observed: "02:00:00", saunaTicks: 12, chargedOwned: true });
  Object.assign(s.bag, { blueberry: 6, adv: 8888, booster: 3, sauna: 2, potion269: 1 });
  s.expiry.adv = s.date + "T02:00";
  s.expiry.potion269 = s.date + "T02:01";
  s.use.booster = false;
  const old = structuredClone(s), saved = toEngine(s);
  const r = todayOrder(s);
  assert.deepEqual(r.counts, { blueberry: 2, adv: 0, booster: 0, sauna: 1, potion269: 1,
    potion279: 0, park: 2, extremePark: 1, epicDungeon: 0 });
  for (const route of [r, r.worst]) {
    const keys = route.steps.map(step => step.key);
    assert.ok(keys.indexOf("extremePark") > keys.lastIndexOf("park"));
  }
  assert.equal(todayOrder(s, { park: 1, extremePark: 1 }).counts.extremePark, 0);
  assert.equal(todayOrder(s, { park: 99 }).counts.park, 5);
  assert.equal(todayOrder(s, { park: 0, adv: 500, booster: 2 }).counts.booster, 2);
  assert.equal(todayOrder({ ...s, weekPark: 5 }, { park: 0 }).counts.extremePark, 1);
  assert.equal(todayOrder({ ...s, questDone: true }, { extremePark: 1 }).counts.extremePark, 0);
  assert.equal(todayDefaults({ ...s, dayEdits: { [s.date]: { park: { count: 1, planned: 4 } } } }).counts.park, 1);
  assert.deepEqual(s, old);
  assert.deepEqual(toEngine(s), saved);
  assert.deepEqual(todayOrder(s), r);
});

test("measured weekly EXP follows the engine across a level", () => {
  const s = { ...initialInput("2027-01-05"), level: 278, exp: 99.999, weekPark: 5, park: 0,
    weeklyPct: 3.5, epic: false, hunt: 0, daily: false, pigDaily: 0, dva: false, attend: false, pass: 0 };
  s.bag.potion269 = 1; // 양이 고정되어 주간 보상을 뒤에 쓰는 쪽이 높다.
  const planned = planExp(toEngine(s), { analysis: false }).ledger[0];
  const result = todayOrder(s);
  const step = result.steps.find(a => a.key === "extremePark");
  assert.equal(step.before.level, 280);
  assert.equal(step.raw, planned.sources.extremePark);
});

test("0.1pp is inclusive, two equally good splits prefer the first listed kind", () => {
  const run = base => bestUseOrder({ level: 285, exp: 0, required: () => base, items: [
    { key: "a", count: 2, unit: lv => base * .4 + Number(lv > 285) },
    { key: "b", count: 2, unit: lv => base * .6 + 2 * Number(lv > 285) },
  ] });
  const split = run(1000);
  assert.deepEqual(split.steps.map(a => [a.key, a.count]), [["a", 1], ["b", 2], ["a", 1]]);
  near(split.gainPp, .1);
  assert.equal(run(1100).steps.length, 2);
});

test("disabled post-285 farm stops on the entering ticket on both routes", () => {
  const s = { ...initialInput(), level: 284, exp: 99, after285: false };
  s.bag.blueberry = 4;
  const answer = todayOrder(s);
  for (const route of [answer, answer.worst]) {
    assert.deepEqual([route.steps[0].key, route.steps[0].count], ["blueberry", 1]);
    assert.equal(route.steps[0].after.level, 285);
  }
  assert.equal(todayOrder({ ...s, level: 285 }).counts.blueberry, 0);
  assert.equal(todayOrder({ ...s, after285: true }).counts.blueberry, 4);
});

test("the worst order uses the same rewards as the recommended one", () => {
  const result = bestUseOrder({ level: 276, exp: 73.42, burning: true, required, items: [
    { key: "potion279", count: 1, unit: lv => itemRaw("potion279", lv) },
    { key: "potion269", count: 1, unit: lv => itemRaw("potion269", lv) },
    { key: "blue", count: 2, unit: lv => itemRaw("blue", lv) },
    { key: "mech", count: 3, minLevel: 280, unit: lv => itemRaw("mech", lv) },
    { key: "sauna", count: 5, unit: lv => itemRaw("sauna", lv) },
  ] });
  const keys = steps => [...new Set(steps.map(step => step.key))].sort();
  assert.deepEqual(keys(result.worst.steps), keys(result.steps));
  assert.ok(keys(result.steps).includes("mech"));
});
