import assert from "node:assert/strict";
import test from "node:test";
import { SAVED_INPUT_KEY, merge, parse, repairSaved, serialize } from "../lib/challengers-saved.mjs";
import { scoreGoal } from "../lib/challengers-score.mjs";

test("bossSkips keeps distinct known ids across merge, save and restore, including old saves", () => {
  const old = '{"bossClears":["lotus.hard"]}';
  assert.deepEqual(parse(old).bossSkips, []);
  assert.deepEqual(merge({ bossSkips: "lotus.normal" }).bossSkips, []);
  const input = { ...parse(old), bossSkips: ["unknown", "hilde.extreme", "lotus.normal", null, "lotus.normal"] };
  const expected = ["hilde.extreme", "lotus.normal"];
  assert.deepEqual(parse(JSON.stringify(input)).bossSkips, expected);
  const text = serialize(input);
  assert.deepEqual(JSON.parse(text).bossSkips, expected);
  assert.deepEqual(parse(text), { ...input, bossSkips: expected });
  assert.deepEqual(merge({ bossClears: ["lotus.hard"], bossSkips: ["lotus.hard"] }).bossClears, []);
});

test("invalid or unavailable storage gives fresh defaults without exceptions", () => {
  assert.equal(SAVED_INPUT_KEY, "maple-challengers-s5-v1");
  for (const text of [undefined, null, "", "  ", "null", "12", "[]", "{", "false", "{}"]) {
    assert.deepEqual(parse(text), merge());
  }
  const first = parse("");
  first.bossClears.push("lotus.normal");
  assert.deepEqual(parse("").bossClears, []);
});

test("restore only known fields and valid ranges", () => {
  const bad = {
    character: { level: 351, exp: 100, total: 1 },
    goal: "unknown", speed: { prevLevel: 259, prevExp: -1, prevDate: "2027-02-29", daysAgo: 0 },
    routine: { mode: "other", parkRuns: 8, huntHalfHours: 49 },
    weeks: { 0: { weeklyDone: true }, 14: { passUsed: true }, 1: { passUsed: 1 }, 13: { passUsed: true } },
    bossClears: ["invalid"], seasonDone: { id: "genesis1" }, unreachableBy: "2027-03-01",
  };
  assert.deepEqual(parse(JSON.stringify(bad)), merge());
  assert.deepEqual(parse('{"__proto__":{"goal":"ranking"},"weeks":null}'), merge());
});

test("old rules keep valid direct checks once and refresh the version", () => {
  const result = parse(JSON.stringify({
    rulesVersion: "older", bossClears: ["lotus.hard", "lotus.hard", "removed"],
    seasonDone: ["genesis1", "genesis1", null], total: 1,
  }));
  assert.equal(result.rulesVersion, "tw-1.2.209");
  assert.deepEqual(result.bossClears, ["lotus.hard"]);
  assert.deepEqual(result.seasonDone, ["genesis1"]);
  assert.equal(scoreGoal(result).total, 4900);
});

test("round trip stores inputs only and preserves a fixed previous date", () => {
  const input = {
    character: { level: 278, exp: 49.999 }, goal: "gold", lowerDifficulty: "include",
    speed: { prevLevel: 277, prevExp: 91.123, prevDate: "2026-12-24" },
    routine: { mode: "routine", parkRuns: 7, huntHalfHours: 2 },
    weeks: { 1: { weeklyDone: false, passUsed: true }, 2: { weeklyDone: true, passUsed: false } },
    bossClears: ["lotus.hard"], bossSkips: [], seasonDone: ["hexa1"], rulesVersion: "tw-1.2.209",
  };
  const serialized = serialize({ ...input, total: 15100, date: "2027-02-01", character: { ...input.character, result: {} } }, "2026-12-25");
  assert.deepEqual(JSON.parse(serialized), input);
  assert.deepEqual(parse(serialized, "2026-12-25"), input);
});

test("relative observation dates and direct completion take priority over invalid alternatives", () => {
  const input = merge({
    character: { level: 1, exp: "49.99999999999999999" },
    speed: { daysAgo: 7, prevDate: "invalid" },
    weeks: { 4: { weeklyDone: true, passUsed: true } },
  }, "2027-01-07");
  assert.deepEqual(input.character, { level: 1, exp: 49.999 });
  assert.equal(input.speed.prevDate, "2026-12-31");
  assert.deepEqual(input.weeks[4], { weeklyDone: true, passUsed: false });
  assert.deepEqual(parse(serialize(input, "2027-01-07"), "2027-01-08"), input);
});

test("storage access failure cannot affect calculation from input strings", () => {
  const storage = { getItem() { throw new Error("blocked"); } };
  let text;
  try { text = storage.getItem(SAVED_INPUT_KEY); } catch { text = null; }
  assert.equal(scoreGoal(parse(text)).total, 3000);
  assert.equal(scoreGoal(parse(serialize({ character: { level: 280 }, goal: "gold" }))).status, "reached");
});

test("only chip intervals migrate, fixed dates survive a new day and invalid intervals stay blank", () => {
  const day = "2026-12-30";
  for (const [daysAgo, expected] of [[1, "2026-12-29"], [3, "2026-12-27"], [7, "2026-12-23"], [2, null], [0, null], ["1", null]]) {
    const input = { speed: { daysAgo, prevLevel: 261, prevExp: 55 } };
    const saved = serialize(input, day);
    assert.equal(Object.hasOwn(JSON.parse(saved).speed, "daysAgo"), false);
    const restored = parse(saved, "2026-12-31");
    assert.deepEqual(restored.speed, { prevDate: expected, prevLevel: 261, prevExp: 55 });
    const raw = JSON.stringify(input);
    const repaired = repairSaved(raw, parse(raw, day));
    assert.deepEqual(parse(repaired, "2026-12-31").speed, restored.speed);
    assert.equal(repairSaved(repaired, restored), null);
  }
  const speed = { prevDate: "2026-12-28", daysAgo: 1 };
  assert.equal(parse(serialize({ speed }, day), day).speed.prevDate, speed.prevDate);
});

test("future and current passes and future direct checks cannot revive on reload", () => {
  const raw = JSON.stringify({ weeks: {
    1: { passUsed: true }, 2: { weeklyDone: true }, 3: { passUsed: true }, 4: { weeklyDone: true },
  }, other: "keep" });
  for (const day of ["2026-12-16", "2026-12-17"]) {
    const restored = parse(raw, day);
    assert.deepEqual(restored.weeks, {});
    const cleaned = repairSaved(raw, restored);
    assert.equal(JSON.parse(cleaned).other, "keep");
    assert.deepEqual(parse(cleaned, "2027-01-14").weeks, {});
    assert.deepEqual(parse(serialize(restored, day), "2026-12-24").weeks, {});
  }
  const valid = { 1: { weeklyDone: false, passUsed: true }, 2: { weeklyDone: true, passUsed: false } };
  assert.deepEqual(parse(raw, "2026-12-24").weeks, valid);
  assert.deepEqual(parse(raw, "2026-12-31").weeks, valid);
  assert.deepEqual(parse(raw, "2027-03-18").weeks[3], { weeklyDone: false, passUsed: true });
  assert.equal(repairSaved("{", parse("{")), null);
});

test("saved Hilde checks revive at entry and 300 and 350 retain both level fields", () => {
  const plan = parse(serialize({ character: { level: 284 }, bossClears: ["hilde.extreme"] }));
  assert.deepEqual(plan.bossClears, ["hilde.extreme"]);
  assert.equal(scoreGoal(plan).boss.points, 0);
  const eligible = { ...plan, character: { level: 285 } };
  assert.equal(scoreGoal(eligible).boss.points, 27000);
  for (const level of [300, 350]) {
    const restored = parse(serialize({ character: { level, exp: 10 }, speed: { prevLevel: level } }));
    assert.deepEqual(restored.character, { level, exp: 10 });
    assert.equal(restored.speed.prevLevel, level);
    assert.equal(scoreGoal(restored).total, 51900);
  }
});

test("낮은 난이도 점수는 저장값과 상관없이 늘 함께 센다", () => {
  for (const value of [undefined, null, "", "bad", "highestOnly", "include"]) {
    const input = parse(serialize({ lowerDifficulty: value }));
    assert.equal(input.lowerDifficulty, "include");
  }
  assert.equal(parse(null).lowerDifficulty, "include");
  assert.equal(scoreGoal({ character: { level: 260 }, bossClears: ["lotus.hard"], goal: "gold" }).total, 4900);
});

test("빈 과거 기록과 한 칸만 입력한 기록은 저장 후에도 0%와 구별한다", () => {
  const date = "2026-12-24";
  assert.deepEqual(parse(null).speed, { prevLevel: null, prevExp: null, prevDate: null });
  for (const prevLevel of [null, "", 265]) {
    for (const prevExp of [null, "", 0, 98.9]) {
      const speed = { prevLevel, prevExp, prevDate: date };
      const saved = serialize({ speed });
      assert.deepEqual(parse(saved).speed, {
        prevLevel: prevLevel === "" ? null : prevLevel,
        prevExp: prevExp === "" ? null : prevExp,
        prevDate: date,
      });
    }
  }
});

const defaultExpPlan = {
  huntPctPer30: null, extraExpPct: 0, saunaHoursPerWeek: 0, burning: true, expPass: false, challengersBonus: true,
  pointsPerWeek: 500, passLevel: 0, useBlueberryAfter285: false,
  owned: { blueberry: 0, adv: 0, sauna: 0, coupon4x: 0, potion269: 0, potion279: 0, hyperPotion284: 0 },
};

test("옛 저장과 빈 저장에는 285 계획의 독립적인 기본값을 채운다", () => {
  const old = parse('{"character":{"level":273,"exp":19.3},"routine":{"huntHalfHours":3,"parkRuns":6}}');
  assert.deepEqual(old.expPlan, defaultExpPlan);
  assert.deepEqual(old.character, { level: 273, exp: 19.3 });
  assert.deepEqual(old.routine, { mode: "speed", huntHalfHours: 3, parkRuns: 6 });
  old.expPlan.owned.blueberry = 9;
  assert.deepEqual(merge().expPlan, defaultExpPlan);
  assert.equal(parse(serialize(old)).expPlan.owned.blueberry, 9);
});

test("285 입력의 양끝과 소수, 일곱 아이템은 저장하고 계산 결과는 버린다", () => {
  const expPlan = {
    huntPctPer30: 0.125, extraExpPct: 1000, saunaHoursPerWeek: 48, burning: false, expPass: true, challengersBonus: false,
    pointsPerWeek: 0, passLevel: 30, useBlueberryAfter285: true,
    owned: { blueberry: 3, adv: 2000, sauna: 7, coupon4x: 2, potion269: 3, potion279: 4, hyperPotion284: 1 },
  };
  const saved = serialize({ ledger: [], expPlan: { ...expPlan, totals: {}, owned: { ...expPlan.owned, result: 2 } } });
  assert.deepEqual(JSON.parse(saved).expPlan, expPlan);
  assert.deepEqual(parse(saved).expPlan, expPlan);
  assert.doesNotMatch(saved, /ledger|totals|result/);
  assert.equal(parse(serialize({ expPlan: { saunaHoursPerWeek: 3.5 } })).expPlan.saunaHoursPerWeek, 3.5);
});

test("285 입력의 범위 밖 수치와 잘못된 자료형은 기본값으로 되돌린다", () => {
  const unsafe = Number.MAX_SAFE_INTEGER;
  const restored = merge({ expPlan: { owned: { blueberry: unsafe, adv: unsafe, sauna: unsafe } } });
  assert.deepEqual(restored.expPlan.owned, defaultExpPlan.owned);
  for (const expPlan of [null, [], {
    huntPctPer30: 0, extraExpPct: 1001, saunaHoursPerWeek: 49, pointsPerWeek: 501, passLevel: 31,
    burning: 0, challengersBonus: "false", expPass: "true", useBlueberryAfter285: 1,
    owned: { blueberry: -1, adv: 0.2, sauna: "7", coupon4x: true, potion269: Infinity,
      potion279: Number.MAX_SAFE_INTEGER + 1, hyperPotion284: 2 },
  }, { huntPctPer30: NaN, extraExpPct: -1, saunaHoursPerWeek: -1, pointsPerWeek: -1, passLevel: -1 },
  { huntPctPer30: -1, extraExpPct: Infinity, saunaHoursPerWeek: "48", pointsPerWeek: 1.1, passLevel: 0.5 }]) {
    assert.deepEqual(merge({ expPlan }).expPlan, defaultExpPlan);
    assert.deepEqual(parse(serialize({ expPlan })).expPlan, defaultExpPlan);
  }
});

test("새 편집기는 출석을 켜고 옛 285 저장은 선택값을 유지하며 하루 7판에서 주간 퀘스트를 계산한다", async () => {
  const { editorExpPlan } = await import("../lib/challengers-saved.mjs");
  const { planExp } = await import("../lib/challengers-exp-plan.mjs");
  const today = "2026-12-17";
  const fresh = editorExpPlan(parse(null, today), today);
  assert.equal(fresh.daily.grandis, true);
  assert.equal(fresh.weekly.epicDungeon, true);
  assert.equal(fresh.weekly.extremePark, false);
  assert.deepEqual(fresh.weekly.bosses, []);
  assert.equal(fresh.events.snowRush.enabled, true);
  assert.equal(fresh.events.snowRush.manual, false);
  assert.equal(fresh.events.passBoosters, true);
  assert.deepEqual(fresh.events.dvaHunt, { enabled: true, mechs: 10, bombs: 1 });
  assert.equal(fresh.events.whiteArcus.enabled, true);
  for (const k of ["frozenCrystal", "frigidCrystal", "booster"]) assert.equal(fresh.owned[k], 0);
  const saved = parse(JSON.stringify({ expPlan: { ...defaultExpPlan, expPass: true, huntPctPer30: 2 } }), today);
  const old = editorExpPlan(saved, today);
  assert.equal(old.daily.grandis, false);
  assert.equal(old.weekly.epicDungeon, false);
  assert.equal(old.events.snowRush.enabled, false);
  assert.equal(old.events.passBoosters, false);
  assert.deepEqual(old.events.dvaHunt, { enabled: false, mechs: 10, bombs: 1 });
  const restored = parse(serialize({ ...saved, expPlan: old }, today), today).expPlan;
  assert.deepEqual(restored, old);
  const r = planExp({ current: { level: 262, date: today }, owned: old.owned, events: old.events,
    pass: { expPass: old.expPass, level: old.passLevel, pointsPerWeek: old.pointsPerWeek },
    routine: { daily: old.daily, weekly: old.weekly,
      huntPctPer30: old.huntPctPer30, huntHalfHours: 4, parkRuns: 7 } });
  assert.equal(old.events.whiteArcus.enabled, false);
  assert.equal(r.ledger[0].sources.extremePark, 267_239_351_610);
  assert.equal(r.ledger[1].sources.extremePark, 0);
  // 독립.mjs 단계 8. 농장을 당일 쓸 수 있는 만큼 먼저 쓰면 뒤에 쓸 때의 단가와 달라진다.
  assert.deepEqual(r.reachBy285, { date: "2027-02-19", days: 65 });
  assert.equal(r.ledger[0].used.blueberry, 4);
  fresh.weekly.bosses.push("damien-hard");
  assert.deepEqual(editorExpPlan(merge(), today).weekly.bosses, []);
});

test("일퀘·주간·이벤트와 추가 보유 수량은 저장하고 가정·원장·결과는 버린다", async () => {
  const { editorExpPlan } = await import("../lib/challengers-saved.mjs");
  const today = "2026-12-23";
  const expPlan = editorExpPlan(parse(null, today), today);
  expPlan.daily.desertSnowHours = 1.25;
  expPlan.weekly = { epicDungeon: false, extremePark: true, bosses: ["lotus-hard", "damien-hard"], skipWeek: 1 };
  expPlan.events = {
    passBoosters: false, steamEngine: true, dvaHunt: { enabled: false, mechs: 4, bombs: 0 },
    snowRush: { enabled: true, manual: true, weeklyFrozen: 5, weeklyFrigid: 1, skipWeek: 1 },
    whiteArcus: { enabled: true, completed: 5, thisWeek: 5, week: 1, useCoupons: true },
    warmup: { newCharacter: true, missions: ["fifth", "level250", "lucid"] },
  };
  Object.assign(expPlan.owned, { booster: 4, frozenCrystal: 10, frigidCrystal: 1 });
  const text = serialize({ expPlan: { ...expPlan, assumptions: ["bogus"], ledger: [], reachBy285: {},
    events: { ...expPlan.events, rewards: {} } } }, today);
  assert.doesNotMatch(text, /assumptions|bogus|ledger|reachBy285|rewards/);
  assert.deepEqual(parse(text, today).expPlan, expPlan);
  assert.deepEqual(editorExpPlan(parse(text, today), today), expPlan);
  const next = parse(text, "2026-12-24").expPlan;
  assert.equal(next.weekly.skipWeek, 0);
  assert.equal(next.events.snowRush.skipWeek, 0);
  assert.equal(next.events.whiteArcus.completed, 5);
  assert.equal(next.events.whiteArcus.thisWeek, 0);
  assert.equal(next.events.whiteArcus.week, 0);
  assert.deepEqual(next.weekly.bosses, expPlan.weekly.bosses);
  assert.deepEqual(next.owned, expPlan.owned);
});

test("D.Va · 설정 없는 기존 이벤트에는 기본값을 더하고 잘못된 항목만 복구한다", () => {
  const today = "2026-12-23";
  for (const [dvaHunt, enabled, mechs, bombs] of [
    [undefined, true, 10, 1], [false, false, 10, 1], [true, true, 10, 1],
    [{ mechs: 0, bombs: 0 }, true, 0, 0], [{ enabled: "false", mechs: 5, bombs: 0 }, true, 5, 0],
    [{ enabled: false, mechs: 11, bombs: 0 }, false, 10, 0], [{ mechs: 4, bombs: 0.5 }, true, 4, 1],
  ]) {
    const expPlan = { events: { passBoosters: false, steamEngine: true, dvaHunt }, owned: { booster: 7 } };
    const saved = parse(JSON.stringify({ expPlan }), today);
    assert.deepEqual(saved.expPlan.events.dvaHunt, { enabled, mechs, bombs });
    assert.equal(saved.expPlan.events.passBoosters, false);
    assert.equal(saved.expPlan.events.steamEngine, true);
    assert.equal(saved.expPlan.owned.booster, 7);
    assert.deepEqual(parse(serialize(saved, today), today), saved);
  }
});

test("미래 일과·지도·관측 주차를 저장소에서도 정리해 다음 목요일에 되살리지 않는다", () => {
  const bad = { keep: "ok", expPlan: { weekly: { skipWeek: 2, bosses: ["lotus-hard"] },
    events: { snowRush: { skipWeek: 2, manual: false },
      whiteArcus: { enabled: true, completed: 5, thisWeek: 5, week: 2, other: 7 } } } };
  const raw = JSON.stringify(bad);
  const repaired = repairSaved(raw, parse(raw, "2026-12-23"));
  assert.ok(repaired);
  bad.expPlan.weekly.skipWeek = bad.expPlan.events.snowRush.skipWeek = 0;
  bad.expPlan.events.whiteArcus.week = bad.expPlan.events.whiteArcus.thisWeek = 0;
  assert.deepEqual(JSON.parse(repaired), bad);
  const next = parse(repaired, "2026-12-24");
  assert.equal(next.expPlan.weekly.skipWeek, 0);
  assert.equal(next.expPlan.events.snowRush.skipWeek, 0);
  assert.equal(next.expPlan.events.whiteArcus.thisWeek, 0);
  assert.equal(next.expPlan.events.whiteArcus.completed, 5);
  assert.equal(repairSaved(repaired, next), null);
});

test("관측 횟수만 있으면 저장 시 주차를 붙이고 기존 계획과 정상 완료값은 건드리지 않는다", () => {
  const day = "2026-12-23";
  const raw = JSON.stringify({ expPlan: { events: { whiteArcus: { completed: 5, thisWeek: 3 } } } });
  const repaired = repairSaved(raw, parse(raw, day));
  assert.equal(JSON.parse(repaired).expPlan.events.whiteArcus.week, 1);
  assert.equal(parse(repaired, "2026-12-24").expPlan.events.whiteArcus.thisWeek, 0);
  for (const valid of [repaired, '{"expPlan":{"owned":{"blueberry":2}}}', '{"expPlan":{"weekly":{"skipWeek":1}}}']) {
    assert.equal(repairSaved(valid, parse(valid, day)), null);
  }
});

test("마지막 스노우 러시 지도 완료 표시는 2월 11일에도 보존하고 일반 주간만 초기화한다", () => {
  const before = "2027-02-10";
  const text = serialize({ expPlan: { weekly: { skipWeek: 8 }, events: { snowRush: { skipWeek: 8 } } } }, before);
  const next = parse(text, "2027-02-11").expPlan;
  assert.equal(next.weekly.skipWeek, 0);
  assert.equal(next.events.snowRush.skipWeek, 8);
  assert.equal(parse(text, "2027-02-18").expPlan.events.snowRush.skipWeek, 0);
});

test("낡거나 잘못된 새 입력은 항목마다 정리한다. 보스별 한 난이도와 열두 마리까지만 남긴다", async () => {
  const { PERSONAL_BOSS_TABLE, WEEKLY_BOSS_LIMIT } = await import("../lib/personal-data.mjs");
  const bad = { daily: { grandis: "false", desertSnowHours: 25 },
    weekly: { epicDungeon: null, extremePark: 1, skipWeek: 14, bosses: ["unknown", "lotus-hard", "lotus-extreme",
      "lotus-hard", "constructor", null, ...PERSONAL_BOSS_TABLE.map(row => row.id)] },
    events: { snowRush: { weeklyFrozen: 11, weeklyFrigid: 2, skipWeek: -1 }, steamEngine: "true",
      whiteArcus: { completed: 41, thisWeek: 6, useCoupons: 1 }, warmup: { newCharacter: false,
        missions: ["vellum", "vellum", "__proto__", "missing"] } },
    owned: { booster: -1, frozenCrystal: "3", frigidCrystal: 0.5, adv: 2026 } };
  const r = merge({ expPlan: bad }, "2026-12-17").expPlan;
  assert.deepEqual(r.daily, { grandis: true, desertSnowHours: 0 });
  assert.equal(r.weekly.epicDungeon, true);
  assert.equal(r.weekly.extremePark, false);
  assert.equal(r.weekly.bosses.length, WEEKLY_BOSS_LIMIT);
  assert.equal(r.weekly.bosses[0], "lotus-hard");
  assert.equal(new Set(r.weekly.bosses.map(id => PERSONAL_BOSS_TABLE.find(b => b.id === id).boss)).size, WEEKLY_BOSS_LIMIT);
  assert.equal(r.events.snowRush.weeklyFrozen + r.events.snowRush.weeklyFrigid, 0);
  assert.equal(r.events.steamEngine, false);
  assert.deepEqual(r.events.warmup.missions, ["vellum"]);
  assert.equal(r.events.whiteArcus.completed + r.events.whiteArcus.thisWeek, 0);
  assert.equal(r.events.whiteArcus.useCoupons, false);
  assert.equal(r.owned.booster + r.owned.frozenCrystal + r.owned.frigidCrystal, 0);
  assert.equal(r.owned.adv, 2026);
});

test("새 자동 지급분까지 더할 수 있는 정수 상한과 한국 시각을 지킨다", async () => {
  const { kstTime, maxOwned } = await import("../lib/challengers-saved.mjs");
  const max = Number.MAX_SAFE_INTEGER;
  for (const [key, room] of Object.entries({ frozenCrystal: 80, frigidCrystal: 8, booster: 110,
    adv: 14200, sauna: 26, potion269: 1, potion279: 1, coupon4x: 8 })) {
    const restore = n => merge({ expPlan: { events: {}, owned: { [key]: n } } }).expPlan.owned[key];
    assert.equal(maxOwned(key), max - room);
    assert.equal(restore(max - room), max - room);
    assert.equal(restore(max - room + 1), 0);
  }
  assert.equal(kstTime(Date.parse("2027-02-17T16:59:59Z")), "01:59:59");
  assert.equal(kstTime(Date.parse("2027-02-17T17:00:00Z")), "02:00:00");
});
