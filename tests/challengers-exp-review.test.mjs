import assert from "node:assert/strict";
import test from "node:test";
import { comparePassRoutes, planExp, seasonInput } from "../lib/challengers-exp-plan.mjs";
import { itemConversionRequiredExperience as required } from "../lib/exp-tables.ts";

const dec = "2026-12-31";
const end = "2027-03-17";
const current = (date = end, level = 278, exp = 0, time) => ({ date, level, exp, time });
const quiet = {
  pass: { enabled: false }, routine: { daily: { grandis: false }, weekly: { epicDungeon: false } },
  events: { passBoosters: false, dvaHunt: false, whiteArcus: false, snowRush: false },
};
const run = input => planExp({ ...quiet, ...input }, { analysis: false, details: true });
const expiring = (key, count = 1) => ({ key, count, expiresAt: dec + "T02:00" });

test("1 · 02시 만료 상급만 예약 전에 쓰고 늦게 시작했거나 보류한 재고는 쓰지 않는다", () => {
  const input = seasonInput({ current: current(dec, 278, 85, "01:00"), targetLevel: 280,
    ownedLots: [expiring("adv", 2000)], owned: { adv: 1 } });
  const r = planExp(input);
  const first = r.ledger[0];
  assert.equal(first.steps[0].source, "adv");
  assert.equal(first.steps[0].quantity, 2000);
  assert.equal(first.used.adv, 2001);
  assert.equal(first.timedSeconds, 4460);
  assert.equal(r.dec31.before02.used.adv, 2001);
  assert.equal(r.target.date, dec);
  assert.ok(!r.rewards.expired.some(lot => lot.key === "adv"));
  assert.equal(run({ ...input, current: current(dec, 278, 85, "02:00") }).ledger[0].used.adv, 1);
  assert.equal(run({ ...input, holdUntil: { adv: 290 } }).ledger[0].used.adv, 0);
  for (const order of [["sauna", "adv"], ["adv", "sauna"]]) {
    const d = run({ current: current(dec, 278, 0, "01:30"), ownedLots: order.map(k => expiring(k)) }).ledger[0];
    assert.deepEqual([d.used.adv, d.used.sauna, d.timedSeconds], [1, 1, 1800]);
  }
});

test("1 · 사용 시간이 있는 만료 재고는 한 번씩만 차감하고 사용 기한과 하루 예산을 지킨다", () => {
  for (const [key, seconds] of [["blueberry", 180], ["sauna", 1800], ["booster", 100],
    ["frozenCrystal", 100], ["frigidCrystal", 100], ["piggyBank", 100]]) {
    const item = time => run(seasonInput({ current: current(dec, 278, 0, time), ownedLots: [expiring(key)],
      events: { passBoosters: false, piggyBank: { perDay: 1, mode: "owned" } } })).ledger[0];
    const first = item("01:00");
    assert.equal(first.used[key], 1, key);
    assert.equal(first.timedSeconds, 3960 + seconds, key);
    assert.equal(item("01:59").used[key], 0, key);
  }
  const p = run({ current: current(dec), ownedLots: [expiring("piggyBank")],
    events: { ...quiet.events, piggyBank: { perDay: 3 } } }).ledger[0];
  assert.deepEqual([p.used.piggyBank, p.received.piggyBank, p.piggyBank.secondsUsed], [3, 2, 300]);
});

test("2 · 예약·사냥·농장이 시간을 채워도 상급은 그날 사용하며 3/18은 시즌 도달에서 뺀다", () => {
  for (const [date, time, huntHalfHours, seconds] of [[end, "23:24", 1, 2160],
    [end, "00:00", 48, 86400], ["2027-03-18", "00:00", 0, 7200]]) {
    const grace = date > end;
    const r = run(seasonInput({ current: current(date, 284, grace ? 78 : 95, time),
      owned: { adv: 2000, blueberry: grace ? 4 : 0 }, routine: { huntHalfHours } }));
    assert.equal(r.ledger[0].used.adv, 2000);
    assert.equal(r.ledger[0].timedSeconds, seconds);
    assert.equal(r.target.date, grace ? null : date);
    assert.equal(r.reachBy285.date, date);
  }
  const d = run(seasonInput({ current: current(end, 282, 93, "23:24"), owned: { adv: 2000 } })).ledger[0];
  assert.deepEqual([d.level, d.received.hyperPotion284, d.used.hyperPotion284], [285, 1, 1]);
});

test("3 · 실측 사냥은 원래 패스·월드 보너스를 기준으로 비교한다", () => {
  const input = { ...quiet, current: current(end, 284), pass: { pointsPerWeek: 0 },
    routine: { ...quiet.routine, huntHalfHours: 1, huntPctPer30: 2 } };
  const amount = (n, d) => Math.round(required(284) * 0.02 * n / d);
  const [free, paid] = comparePassRoutes(input);
  assert.equal(free.seasonEnd.exp, amount(170, 170));
  assert.equal(paid.seasonEnd.exp, amount(190, 170));
  const bought = { ...input, pass: { ...input.pass, expPass: true } };
  const delays = planExp(bought).sourceDelays;
  assert.equal(delays.expPass.seasonEnd.exp, amount(170, 190));
  assert.equal(delays.pass.seasonEnd.exp, amount(170, 190));
  assert.equal(delays.challengersBonus.seasonEnd.exp, amount(140, 190));
  assert.equal(comparePassRoutes(bought)[0].seasonEnd.exp, amount(170, 190));
  assert.equal(comparePassRoutes({ ...input, current: current("2027-03-10", 284, 89.5) })[1].daysSaved, 1);
});

test("4 · 기존 새벽·밤 문턱을 유지하고 새 주 단계만 제외한 새벽 문턱을 다시 계산한다", () => {
  const input = { current: current(dec), pass: { expPass: true }, routine: { parkRuns: 7, huntHalfHours: 2 } };
  const { before02, byMidnight, before02WithoutNewPassLevels: alt } = planExp(input).dec31;
  assert.deepEqual([before02.passLevel, before02.minimumStart278, byMidnight.minimumStart278], [15, 43.913, 32.117]);
  assert.deepEqual([alt.passLevel, alt.received.blueberry, alt.received.adv, alt.received.sauna], [10, 0, 0, 0]);
  assert.ok(alt.timedSeconds <= alt.availableSeconds);
  const at = exp => planExp({ ...input, current: current(dec, 278, exp) }).dec31.before02WithoutNewPassLevels;
  assert.equal(at(alt.minimumStart278).reached, true);
  assert.equal(at(+(alt.minimumStart278 - 0.001).toFixed(3)).reached, false);
  const late = planExp({ ...input, current: current("2026-12-30"), pass: { expOn: dec } }).dec31;
  assert.equal(late.before02WithoutNewPassLevels.received.adv, 2000);
  assert.equal(late.before02.received.adv, 3000);
  assert.equal(planExp({ ...input, current: current(dec, 278, 0, "02:00") }).dec31.before02WithoutNewPassLevels, null);
});

test("5 · 주중에 미입력한 이전 단계는 수령으로 가정하고 표시한다", () => {
  const r = run({ current: current("2026-12-18"), pass: { expPass: true } });
  assert.ok(r.assumptions.includes("priorPassLevelsClaimed"));
  assert.equal(r.ledger[0].passLevel, 5);
  assert.equal(r.ledger[0].grants.length, 0);
});

test("6 · 2주차 9단계만 입력해도 400점 사용으로 계산하며 목요일에 초기화한다", () => {
  const rows = pass => run({ current: current("2026-12-29"), pass,
    routine: { ...quiet.routine, huntHalfHours: 1, killsPer30: 10000 } }).ledger.slice(0, 3)
    .map(d => [d.passPoints, d.weekProgress.passPoints]);
  for (const pass of [{ level: 9 }, { points: 900 }, { level: 9, pointsThisWeek: 400 }]) {
    assert.deepEqual(rows(pass), [[1000, 500], [1000, 500], [1200, 200]]);
  }
  assert.deepEqual(rows({ points: 950 })[0], [1000, 500]);
  assert.deepEqual(rows({ level: 9, pointsThisWeek: 500 })[0], [900, 500]);
});

test("7 · 284 버닝 미수령을 명시한 경우에만 첫날 한 병을 지급하고 중복하지 않는다", () => {
  const start = options => run({ current: current(end, 284), ...options }).ledger[0];
  const unclaimed = { hyperPotionClaimed: false };
  const first = start(unclaimed);
  assert.deepEqual([first.received.hyperPotion284, first.used.hyperPotion284, first.level], [1, 1, 285]);
  for (const opt of [{}, { hyperPotionClaimed: true }, { ...unclaimed, burning: false },
    { ...unclaimed, current: current("2027-03-18", 284) }]) {
    assert.equal(start(opt).used.hyperPotion284 ?? 0, 0);
  }
  const owned = start({ ...unclaimed, owned: { hyperPotion284: 1 } });
  assert.deepEqual([owned.received.hyperPotion284, owned.used.hyperPotion284], [0, 1]);
});

test("8 · 마감에 유효하고 284에서 사용 가능한 비약만 부족분에서 뺀다", () => {
  const missing = options => run({ current: current(end, 270), ...options }).shortfall;
  const owned = { hyperPotion284: 1 };
  const full = missing({ hyperPotionClaimed: true });
  const reduced = missing({ owned });
  assert.deepEqual(reduced, missing({}));
  assert.equal(full.missingExp - reduced.missingExp, required(284));
  assert.equal(reduced.advCount, 165373);
  assert.deepEqual(missing({ owned, toggles: { hyperPotion: false } }), full);
  assert.deepEqual(missing({ owned, holdUntil: { hyperPotion: 285 } }), full);
  assert.deepEqual(missing({ ownedLots: [{ key: "hyperPotion284", count: 1, expiresAt: end + "T12:00" }] }), full);
});

test("9 · undefined는 기본값을 가리지 않고 명시한 0과 false는 유지한다", () => {
  const input = seasonInput({ current: current(), useBlueberryAfter285: undefined,
    routine: { huntHalfHours: undefined, parkRuns: undefined, blueberrySeconds: undefined, daily: { grandis: undefined } },
    events: { snowRush: undefined, whiteArcus: { useCoupons: undefined } } });
  assert.deepEqual(input, seasonInput({ current: current() }));
  const explicit = seasonInput({ routine: { huntHalfHours: 0, parkRuns: 0 }, events: { whiteArcus: false } });
  assert.deepEqual([explicit.routine.huntHalfHours, explicit.routine.parkRuns, explicit.events.whiteArcus], [0, 0, false]);
});

test("10 · 명시한 원시 경험치와 백분율을 구별하고 무료 판수 미입력 가정을 알린다", () => {
  const raw = { ...current(end, 260, 100), expUnit: "raw" };
  assert.equal(run({ current: raw }).ledger[0].before.exp, 100);
  assert.throws(() => run({ current: { ...raw, expUnit: "percent" } }), /invalidExp/);
  const park = freeRunsLeft => run({ current: current(), routine: { ...quiet.routine,
    daily: { grandis: false, parkRunsToday: 1, allowPaidPark: true, freeRunsLeft } } });
  assert.equal(park().status.freeRunsLeft.state, "policy");
  assert.equal(park().maplePoints.total, 0);
  assert.equal(park(0).status.freeRunsLeft, undefined);
  assert.equal(park(0).maplePoints.total, 600);
});
