import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { displayedGains, parkPaths, routePatch, routes, tryPlan } from "../app/challengers/exp-model.mjs";
import { addDays } from "../lib/challengers-calendar.mjs";
import { planExp, comparePassRoutes, compareMaplePointRoutes } from "../lib/challengers-exp-plan.mjs";
import { initialInput, readInput, writeInput, toEngine, changeStart, mergeInputChanges } from "../app/challengers/exp-input.mjs";

const start = "2026-12-28", tomorrow = "2026-12-29", thu = "2026-12-31";
const base = { ...initialInput(start), level: 264, exp: 30, pass: 2, hunt: 4 };
const simulate = (dayEdits = {}, patch = {}, analysis = false) =>
  planExp(toEngine({ ...base, ...patch, dayEdits }), { analysis });
const day = (plan, date = start) => plan.ledger.find(row => row.date === date);

test("사냥 ×, 이미 한 일, 되살리기와 주간 완료는 절대 수량으로 한 번만 반영한다", () => {
  const before = simulate();
  const after = simulate({ [start]: { hunt: 0, grandis: 0, park: 0 } }, { dailyDone: true, donePark: 1 });
  assert.equal(day(after).quantities.hunt, 0);
  assert.equal(day(after).quantities.park, 0);
  assert.equal(day(after).quantities.grandis, 0);
  assert.equal(day(after, tomorrow).quantities.hunt, 4);
  assert.deepEqual(simulate({ [start]: {} }), before);
  assert.equal(day(simulate({ [start]: { park: 3 } }, { donePark: 1 })).quantities.park, 3);
  assert.equal(day(simulate({ [start]: { hunt: 0 } }, { huntDone: true })).quantities.hunt, 0);
});

test("주 1회 제외·옮기기와 주간 5판 문턱에 비용과 비교 결과가 따른다", () => {
  const removed = { [start]: { epicDungeon: 0 } };
  const gone = simulate(removed);
  assert.equal(gone.weeks[0].quantities.epicDungeon, 0);
  assert.equal(gone.weeks[0].maplePoints, 0);
  assert.equal(day(gone, thu).quantities.epicDungeon, 1);
  const edits = { ...removed, [tomorrow]: { epicDungeon: 1 } };
  const moved = simulate(edits);
  assert.equal(day(moved).cost.epicDungeon, 0);
  assert.ok(day(moved, tomorrow).cost.epicDungeon > 0);
  assert.equal(moved.weeks[0].quantities.epicDungeon, 1);
  assert.equal(simulate({ [start]: { park: 0 } }).weeks[0].quantities.extremePark, 1);
  assert.equal(simulate({ [tomorrow]: { park: 0 } }).weeks[0].quantities.extremePark, 0);
  assert.equal(simulate({ [start]: { park: 7 } }).weeks[0].maplePoints, day(simulate()).cost.epicDungeon + 3000);
  const quest = { [thu]: { park: 5, extremePark: 0 } };
  assert.equal(simulate(quest).weeks[1].quantities.extremePark, 0);
  assert.equal(day(simulate({ ...quest, "2027-01-02": { extremePark: 1 } }), "2027-01-02").quantities.extremePark, 1);
  assert.equal(simulate(edits, { epicDone: true }).weeks[0].quantities.epicDungeon, 0);
  const input = toEngine({ ...base, dayEdits: removed });
  assert.notDeepEqual(comparePassRoutes(input), comparePassRoutes(toEngine(base)));
  assert.notDeepEqual(compareMaplePointRoutes(input), compareMaplePointRoutes(toEngine(base)));
});

test("교환권·농장·사우나·쿠폰을 뺀 몫은 사라지고 이월 선택만 다음 날부터 쓴다", () => {
  const original = simulate();
  for (const key of ["adv", "blueberry", "sauna", "coupon3x", "coupon4x"]) {
    const patch = { pass: 0, attend: false, bag: { ...base.bag, [key]: 4 } };
    const drop = simulate({ [start]: { [key]: 2 } }, patch);
    const carry = simulate({ [start]: { [key]: { count: 2, carry: true } } }, patch);
    assert.equal(day(drop).used[key], 2, key);
    assert.equal(day(drop, tomorrow).used[key], 0, key);
    assert.equal(day(carry, tomorrow).used[key], 2, key);
  }
  for (const key of ["adv", "blueberry", "sauna", "booster"]) {
    const n = day(original, thu).used[key];
    const added = simulate({ [thu]: { [key]: n + 1 } });
    assert.equal(day(added, thu).used[key], n + 1, key);
    assert.equal(day(added, "2027-01-01").used[key], day(original, "2027-01-01").used[key], key);
  }
  assert.equal(day(simulate({ [start]: { piggyBank: 1 } })).quantities.piggyBank, 1);
});

test("일일 제한·285·사냥 시간·기한을 넘기지 않고 새벽과 밤을 모두 재계산한다", () => {
  const edits = { [start]: { blueberry: 10, hunt: 1, coupon3x: 1, coupon4x: 1 } };
  const limited = day(simulate(edits, { limitFarm: true, farmLimit: 2 }));
  assert.equal(limited.used.blueberry, 2);
  assert.equal(limited.used.coupon3x + limited.used.coupon4x, 1);
  assert.equal(day(simulate(edits, { level: 285, after285: false })).used.blueberry, 0);
  const expired = simulate({ [start]: { blueberry: { count: 1, carry: true } } },
    { pass: 0, attend: false, bag: { ...base.bag, blueberry: 3 }, expiry: { ...base.expiry, blueberry: start + "T23:00" } });
  assert.equal(day(expired, tomorrow).used.blueberry, 0);
  const before = simulate({}, {}, true), after = simulate({ [thu]: { adv: 500 } }, {}, true);
  for (const k of ["before02", "byMidnight"]) {
    assert.equal(after.dec31[k].used.adv, 500);
    assert.notEqual(before.dec31[k].exp, after.dec31[k].exp);
  }
  assert.equal(after.dec31.byMidnight.exp, day(after, thu).exp);
  assert.notEqual(before.seasonEnd.exp, after.seasonEnd.exp);
});

test("빈 표와 옛 저장, 잘못된 키·날짜·수량, 시작일 이동과 두 탭 편집", () => {
  const map = new Map();
  const storage = { getItem: key => map.get(key) ?? null, setItem: (k, v) => map.set(k, v) };
  const read = () => readInput(storage, { date: start, time: "00:00" });
  assert.deepEqual(read().dayEdits, {});
  writeInput(storage, { ...base, dayEdits: undefined });
  assert.deepEqual(read().dayEdits, {});
  const valid = { [start]: { hunt: 0 }, [thu]: { adv: 500, blueberry: { count: 1, carry: true } } };
  writeInput(storage, { ...base, dayEdits: { ...valid, [tomorrow]: { unknown: 1, park: 8, adv: -1, hunt: 0.1,
    epicDungeon: "1", coupon3x: null, piggyBank: 4, sauna: { count: -1, carry: true } },
    "2026-12-27": { park: 1 }, "2027-02-30": { adv: 1 }, "2027-03-18": { hunt: 2 }, bad: [] } });
  assert.deepEqual(read().dayEdits, valid);
  assert.deepEqual(changeStart(read(), tomorrow, "00:00").dayEdits, { [thu]: valid[thu] });
  assert.deepEqual(mergeInputChanges(base, { ...base, dayEdits: { [start]: valid[start] } },
    { ...base, dayEdits: { [thu]: valid[thu] } }, { date: start, time: "00:00" }).dayEdits, valid);
});

// 공개본을 디스크에 복제하지 않는다. 고정 커밋의 상대 import만 같은 lib 경로로 바꾼다.
if (process.env.EXP_BASELINE_REPO) test("e226624와 빈 수정표 전 결과·매일 원 경험치 일치", async t => {
  const root = process.env.EXP_BASELINE_REPO;
  const source = execFileSync("git", ["-c", "safe.directory=" + root, "-C", root, "show",
    "e226624:lib/challengers-exp-plan.mjs"], { encoding: "utf8" });
  const absolute = source.replace(/from "(\.\/[^"]+)"/g, (_, path) => 'from "' + new URL("../lib/" + path, import.meta.url).href + '"');
  const reference = await import("data:text/javascript;base64," + Buffer.from(absolute).toString("base64"));
  let rows = 0;
  for (let i = 0; i < 2048; i++) {
    const date = addDays("2026-12-17", i % 91);
    const input = toEngine({ ...initialInput(date), level: 260 + i % 31, exp: (i * 379 % 100000) / 1000,
      pass: i % 4, hunt: i % 9, stage: Math.floor(i / 4) % 3, burning: !!(i & 16), epic: !!(i & 32),
      daily: !!(i & 64), park: i % 8, sunday: (i * 3) % 8, sauna: i % 5, supply: (i % 3) * 600,
      pigDaily: i % 4, dva: !!(i & 128), attend: !!(i & 256), after285: !!(i & 512) });
    const options = { analysis: i % 97 === 0, details: i % 37 === 0 };
    const expected = reference.planExp(input, options);
    const actual = planExp({ ...input, dayEdits: {} }, options);
    assert.deepEqual(actual, expected, "case " + i);
    rows += actual.ledger.length;
  }
  t.diagnostic("git show e226624:lib/challengers-exp-plan.mjs / 2048 cases / " + rows + " days / 0 differences");
});

test("날짜별 표시 경험치 합은 반올림 이후에도 일계와 정확히 일치하고 쿠폰을 중복하지 않는다", () => {
  for (const pass of [0, 1, 2, 3]) for (const row of simulate({ [thu]: { adv: 500 } }, { pass }).ledger) {
    const shares = displayedGains(row);
    const total = Object.values(shares).reduce((n, rate) => n + Math.round(rate * 100), 0);
    assert.equal((total / 100).toFixed(2), row.percentGained.toFixed(2));
    assert.equal(shares.coupon3x ?? shares.coupon4x, undefined);
    for (const [k, pct] of Object.entries(shares)) assert.ok(Math.abs(row.percentages[k] - pct) <= 0.01);
  }
});

test("시작일 몬파는 완료분과 남은 판을 한 번씩만 합쳐 주간 5판과 실제 진행도 패스 7판에 쓴다", () => {
  for (const donePark of [0, 1, 2]) for (const n of [0, 1]) {
    const options = { park: 3, donePark, weekPark: 4 + donePark, late: true,
      // 첫 접속 미션은 이미 받은 상태로 두어 다음 날 2번째 접속과 몬파 7판을 분리한다.
      passLevel: 5, claimFree: 5, opened: 1, logins: 1, epic: false, hunt: 0, loginDone: true };
    const row = day(simulate({ [start]: { park: n } }, options));
    assert.equal(row.quantities.park, n);
    assert.equal(row.weekProgress.parkRuns, 7);
    assert.equal(row.passLevel, 6);
    assert.equal(row.quantities.extremePark, 1);
    assert.equal(day(simulate({ [start]: { park: n, extremePark: 0 } }, options)).quantities.extremePark, 0);
    const future = day(simulate({ [tomorrow]: { park: 0 } }, { ...options, weekPark: 2 + donePark }), tomorrow);
    assert.equal(future.weekProgress.parkRuns, 5);
    assert.equal(future.weekProgress.logins, 2);
    assert.equal(future.passLevel, 5);
    const played = day(simulate({}, { ...options, weekPark: 2 + donePark }), tomorrow);
    assert.equal(played.weekProgress.parkRuns, 8);
    assert.equal(played.passLevel, 6);
  }
  const five = day(simulate({ [start]: { park: 0 } }, { weekPark: 3 }));
  assert.equal(five.weekProgress.parkRuns, 5);
  assert.equal(five.quantities.extremePark, 1);
  assert.equal(five.cost.park, 0);
});

test("사냥을 줄여도 메카와 자폭 충전은 다음 날에 덧붙지 않는다", () => {
  for (const patch of [initialInput(start), { hunt: 4, mechs: 40, bombs: 4, carryKills: true }, { hunt: 4, counted: 920 }]) {
    const original = simulate({}, patch);
    for (const hunt of [0, patch.hunt - 1]) {
      const result = simulate({ [start]: { hunt } }, patch);
      assert.deepEqual(day(result).dva, day(original).dva);
      for (const key of ["dvaMech", "dvaBomb"]) assert.equal(day(result, tomorrow).quantities[key], day(original, tomorrow).quantities[key]);
    }
  }
});

test("하루 한 항목을 빼도 다른 날의 자동 사용량이 늘지 않는다", t => {
  const sample = initialInput(start);
  const cases = [
    sample, base,
    { ...sample, level: 278, pass: 3, hunt: 2, sauna: 4,
      bag: { ...sample.bag, booster: 5, coupon4x: 4, sauna: 2, piggyBank: 5 }, snow: true, frozen: 3, frigid: 1 },
    { ...sample, pass: 2, late: true, passLevel: 5, claimFree: 5, weekPark: 2 },
    { ...sample, pass: 3, late: true, passLevel: 7, claimFree: 7, opened: 2, hunt: 2 },
    { ...initialInput(thu), pass: 3, hunt: 4, snow: true, frozen: 7, frigid: 1 },
    { ...initialInput(thu), late: true, pass: 2, passLevel: 10, claimFree: 10 },
    { ...sample, hunt: 6, mechs: 36, bombs: 4, pigDaily: 1, park: 5, sauna: 4, saunaEven: true },
    { ...sample, park: 3, late: true, pass: 2, passLevel: 8, claimFree: 8, opened: 3 },
  ];
  const amounts = d => ({ ...d.quantities, ...d.used });
  let checks = 0, pairs = 0, levelChanges = 0;
  const covered = new Set();
  for (const s of cases) {
    const before = simulate({}, s).ledger;
    for (const i of [0, 1, 2, 3, 4, 5, 7, 8]) {
      const date = before[i].date;
      for (const [key, n] of Object.entries(amounts(before[i]))) {
        if (!n) continue;
        const after = simulate({ [date]: { [key]: 0 } }, s).ledger;
        assert.equal(amounts(after[i])[key], 0, key + " ×");
        covered.add(key);
        checks++;
        for (let j = 0; j < Math.min(before.length, after.length); j++) {
          if (j === i) continue;
          const prev = amounts(before[j]);
          for (const [other, count] of Object.entries(amounts(after[j]))) {
            pairs++;
            if (count <= (prev[other] ?? 0) + 1e-8) continue;
            // 284를 통과하는 날짜가 늦어져 1회성 비약의 수령일·사용일도 함께 바뀌는 경우만 구분한다.
            assert.ok(["hyperPotion", "hyperPotion284"].includes(other), [date, key, after[j].date, other, prev[other], count].join(" / "));
            assert.ok(after[j].before.level < 284 && after[j].level >= 284 && before[j].before.level >= 284);
            assert.equal(after.filter(d => d.used.hyperPotion284 > 0).length, 1);
            if (other === "hyperPotion284") levelChanges++;
          }
        }
      }
    }
  }
  for (const k of ["dvaMech", "dvaBomb", "coupon3x", "coupon4x", "booster", "piggyBank", "sauna", "saunaBought",
    "frozenCrystal", "frigidCrystal", "extremePark"]) assert.ok(covered.has(k), k);
  t.diagnostic("삭제 " + checks + "건, 다른 날 수량 " + pairs + "건, 284 비약 날짜 이동 " + levelChanges + "건, 그 외 증가 0건");
});

test("이월한 날의 재편집은 받은 몫을 중복하거나 다시 넘기지 않는다", () => {
  const jan = "2027-01-01";
  const edits = { [thu]: { adv: 500, blueberry: { count: 2, carry: true } } };
  const original = simulate(edits);
  const set = blueberry => simulate({ ...edits, [jan]: { blueberry } });
  const total = p => p.ledger.reduce((a, d) => a + d.used.blueberry, 0);
  assert.equal(day(original, jan).used.blueberry, 1);
  assert.equal(total(set(1)), total(original));
  assert.deepEqual(set(1).target, original.target);
  assert.equal(total(set(2)), total(original) + 1);
  assert.equal(total(set(0)), total(original) - 1);
  assert.equal(day(set(0), "2027-01-02").used.blueberry, 0);
  const chain = { ...edits, [jan]: { blueberry: { count: 0, carry: true } }, "2027-01-02": { blueberry: 0 } };
  assert.equal(total(simulate(chain)), total(original) - 1);
});

test("284 비약을 받은 날 빼면 다음 날에도 사용하지 않는다", () => {
  const s = initialInput(start);
  const date = dayWithPotion(simulate({}, s))?.date;
  function dayWithPotion(p) { return p.ledger.find(d => d.used.hyperPotion284); }
  assert.ok(date);
  const removed = simulate({ [date]: { hyperPotion: 0 } }, s);
  assert.equal(day(removed, date).received.hyperPotion284, 1);
  assert.equal(dayWithPotion(removed), undefined);
});

test("무료 경로를 적용할 때만 날짜별 유료 판을 빼고 보유 티켓은 유지한다", () => {
  const s = { ...initialInput(start), stage: 0, tickets: 1, dayEdits: { [start]: { park: 7 }, [tomorrow]: { park: 4 } } };
  const free = routes(s, toEngine(s)).find(r => r.freeOnly);
  const applied = tryPlan({ ...s, ...free.patch });
  assert.equal(free.seasonCost, 0);
  assert.equal(applied.maplePoints.total, 0);
  assert.equal(day(applied).quantities.park, 3);
  assert.equal(day(applied, tomorrow).quantities.park, 2);
  assert.equal(tryPlan(s).maplePoints.total, 3600);
});

test("보유 저금통을 오늘 더 써도 내일 몫은 남는다", () => {
  const s = { pigMode: "owned", pigDaily: 1, bag: { ...base.bag, piggyBank: 2 } };
  assert.deepEqual(simulate({ [start]: { piggyBank: 2 } }, s).ledger.slice(0, 3).map(d => d.used.piggyBank), [2, 1, 0]);
});

test("시작일에 완료한 몬파 판에 쓴 티켓은 뒤에 다시 쓰지 않는다", () => {
  const s = { ...initialInput(start), park: 3, tickets: 1 };
  for (const park of [0, 1, 2, 3]) {
    const p = simulate({ [start]: { park } }, s);
    assert.equal(day(p).weekProgress.parkRuns, 3);
    assert.equal(day(p, tomorrow).cost.park, 600);
    assert.equal(day(p, tomorrow).park.tickets, 0);
  }
});

test("사냥 재편집은 이월한 3배·4배 쿠폰의 해당 날짜 배정을 기준으로 한다", () => {
  for (const key of ["coupon3x", "coupon4x"]) {
    const patch = { pass: 0, attend: false, hunt: 4, bag: { ...base.bag, [key]: 4 } };
    const edits = { [start]: { [key]: { count: 2, carry: true } } };
    const auto = simulate(edits, patch);
    for (const hunt of [0, 1, 4]) {
      const p = simulate({ ...edits, [tomorrow]: { hunt } }, patch);
      assert.deepEqual(p.ledger.slice(0, 3).map(d => d.used[key]), [2, Math.min(hunt, 2), 0]);
      if (hunt === 4) assert.equal(day(p, tomorrow).exp, day(auto, tomorrow).exp);
    }
  }
});

test("비용 후보를 적용·저장해도 이미 돈 판수와 사용한 티켓은 변하지 않는다", () => {
  for (const park of [2, 3]) {
    const s = { ...initialInput(start), park, tickets: park - 2, late: true, passLevel: 5, logins: 1, loginDone: true,
      opened: 1, claimFree: 5, epic: false, hunt: 0, dayEdits: { [start]: { park: 0 }, [tomorrow]: { park: 3 } } };
    const rows = routes(s, toEngine(s));
    for (const row of [rows[0], rows.find(r => r.parkRuns === 7), ...parkPaths(s)]) {
      const applied = { ...s, ...row.patch };
      let saved;
      const storage = { getItem: () => saved, setItem: (_, v) => { saved = v; } };
      writeInput(storage, applied);
      const restored = readInput(storage, { date: start, time: "00:00" });
      for (const value of [applied, restored]) {
        const [a, b] = tryPlan(value).ledger;
        assert.equal(a.weekProgress.parkRuns, park);
        assert.equal(a.quantities.extremePark, 0);
        assert.equal(a.passLevel, 5);
        assert.equal(b.park.tickets, 0);
        assert.equal(b.cost.park, row.freeOnly ? 0 : 600);
      }
    }
  }
});

test("두 배수의 쿠폰이 섞여도 이월 뒤 같은 수를 적으면 다음 날 재고가 같다", () => {
  const patch = { pass: 0, attend: false, hunt: 4, bag: { ...base.bag, coupon3x: 4, coupon4x: 4 } };
  const edits = { [start]: { coupon4x: { count: 2, carry: true } } };
  const auto = simulate(edits, patch);
  for (const change of [{ hunt: 4 }, { coupon3x: 2 }, { coupon4x: 2 }, { hunt: 0 }]) {
    const p = simulate({ ...edits, [tomorrow]: change }, patch);
    assert.equal(p.ledger[2].used.coupon3x, 2);
    assert.equal(p.ledger[2].used.coupon4x, 0);
    if (change.hunt !== 0) assert.deepEqual(p.ledger.map(d => d.exp), auto.ledger.map(d => d.exp));
  }
});

test("완료한 몬파부터 무료·티켓을 쓰고 무료 비교에서 취소한 판은 미션에서 빠진다", () => {
  const sample = { ...initialInput(start), epic: false, stage: 0, hunt: 0,
    late: true, passLevel: 5, logins: 1, loginDone: true, opened: 1, claimFree: 5 };
  for (const park of [3, 7]) for (const donePark of [0, 1]) for (const tickets of [0, 1]) {
    for (let count = 0; count <= park - donePark; count++) {
      const s = { ...sample, park, donePark, weekPark: donePark, freeLeft: 2 - donePark, tickets,
        dayEdits: { [start]: { park: { count, planned: park } } } };
      const finished = park - count;
      const paid = Math.min(count, Math.max(0, park - 2 - tickets));
      const explicit = { ...s, donePark: finished, weekPark: finished, freeLeft: Math.max(0, 2 - finished),
        tickets: Math.max(0, tickets - Math.max(0, finished - 2)), dayEdits: {} };
      const plan = tryPlan(s);
      assert.equal(day(plan).cost.park, paid * 600);
      assert.equal(day(plan).weekProgress.parkRuns, park);
      assert.equal(plan.maplePoints.total, tryPlan(explicit).maplePoints.total);
      const applied = tryPlan({ ...s, ...routePatch(s, { freeOnly: true }) });
      const first = day(applied);
      assert.equal(first.quantities.park, count - paid);
      assert.equal(first.weekProgress.parkRuns, park - paid);
      assert.equal(first.quantities.extremePark, Number(park - paid >= 5));
      assert.equal(first.passLevel, 5 + Number(park - paid >= 7));
      assert.equal(applied.maplePoints.total, 0);
    }
  }
});

test("숫자형 시작일 수정과 원래 판수를 함께 저장한 수정의 무료 기준이 같다", () => {
  const s = { ...initialInput(start), park: 7, level: 274, exp: 90, goal: 276, epic: false, stage: 0, hunt: 0,
    late: true, passLevel: 5, logins: 1, loginDone: true, opened: 1, claimFree: 5 };
  for (const park of [1, { count: 1, planned: 7 }]) {
    const value = { ...s, dayEdits: { [start]: { park } } };
    const result = planExp(toEngine(value));
    const free = tryPlan({ ...value, ...routePatch(value, { freeOnly: true }) });
    assert.deepEqual(result.maplePoints.freeTarget, free.target);
    assert.equal(free.target.date, start);
    assert.equal(result.maplePoints.daysSaved, 0);
    assert.equal(day(free).weekProgress.parkRuns, 6);
  }
});

test("무료 경로의 보유 티켓은 일과 그대로와 같은 수 재입력 양쪽에서 같은 날에 쓴다", () => {
  const s = { ...initialInput(start), park: 7, tickets: 3, epic: false, stage: 0, hunt: 0,
    late: true, passLevel: 5, logins: 1, loginDone: true, opened: 1, claimFree: 5 };
  for (const dayEdits of [{}, { [start]: { park: { count: 7, planned: 7 } } }]) {
    const value = { ...s, dayEdits };
    const free = routes(value, toEngine(value))[0];
    const applied = tryPlan({ ...value, ...free.patch });
    assert.equal(day(applied).quantities.park, 5);
    assert.equal(day(applied).park.tickets, 3);
    assert.equal(day(applied).quantities.extremePark, 1);
    assert.equal(applied.maplePoints.total, 0);
    assert.deepEqual(free.target, free.freeTarget);
    assert.deepEqual(free.target, applied.target);
    assert.equal(free.target.date, "2027-02-04");
  }
});
