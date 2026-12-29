import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { planExp, seasonInput, compareMaplePointRoutes, comparePassRoutes, previewInventory } from "../lib/challengers-exp-plan.mjs";
import { addDays, weekOf } from "../lib/challengers-calendar.mjs";
import { recommendRewardOrder } from "../lib/challengers-exp-order.mjs";
import {
  changeLevel, changeStart, editInput, initialInput, isSunday, linkedPosition, passLevel, pigPatch, readInput, savedBefore, STORAGE_KEY, toEngine, todayInput, usualLevel, validFieldNumber, withItem, writeInput,
} from "../app/challengers/exp-input.mjs";
import { calculate, firstArrival, historySpeed, minimumHunt, parkPaths, point, routes, tryPlan } from "../app/challengers/exp-model.mjs";

const oldKey = "maple-challengers-s5-v1";
const today = { date: "2026-12-27", time: "00:00" };
// 기존 무료 일과에 대한 독립 계산과 회귀 기준은 신규 방문 기본값과 분리한다.
const screen = { ...initialInput(), stage: 0 };
// 저금통과 선데이 메이플을 뺀 조건. 엔진만 부른 계산과 나란히 견줄 때 쓴다.
const without = { pigDaily: 0, special: [], specialAuto: false };
const plain = { ...screen, ...without };
const direct = (s, options, patch = {}) => planExp(seasonInput({
  current: { level: s.level, exp: s.exp, expUnit: "percent", date: s.date, time: s.time },
  targetLevel: s.goal, routine: { daily: { grandis: true } }, ...patch,
}), options);

let vite, page, context, panels, details, settings, home, WeekPlan;
before(async () => {
  const root = new URL("../", import.meta.url);
  vite = await createServer({
    configFile: false, appType: "custom",
    cacheDir: fileURLToPath(new URL("dist/challengers-exp-ui-cache", root)),
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { "@": fileURLToPath(root) } },
    server: { middlewareMode: true, watch: null, ws: false },
    oxc: { jsx: { runtime: "automatic" } },
  });
  const load = f => vite.ssrLoadModule("/app/challengers/" + f);
  page = await load("page.tsx");
  context = (await load("exp-ui.jsx")).PlannerContext;
  panels = [(await load("exp-routine.jsx")).Routine, (await load("exp-rewards.jsx")).Rewards,
    (await load("exp-weeks.jsx")).Weeks, (await load("exp-costs.jsx")).Costs];
  details = await load("exp-details.jsx");
  settings = await load("exp-dialog.jsx");
  home = await load("exp-home.jsx");
  WeekPlan = (await load("exp-weeks.jsx")).WeekPlan;
});
after(async () => { await vite?.close(); });

const orderSample = () => ({ ...initialInput("2026-12-30"), followToday: false, level: 276, expSet: true,
  exp: 0, autoGoal: false, goal: 285, pass: 2 });
async function orderView(s, patch = {}) {
  const { OrderResult, orderHold } = await vite.ssrLoadModule("/app/challengers/exp-order.jsx");
  const value = calculate(s);
  const result = { ...recommendRewardOrder(value.input), ...patch };
  const html = render(value, OrderResult, { ...value, result, pending: false });
  assert.doesNotMatch(html, forbidden);
  return { html, result, hold: orderHold(result.holdUntil ?? {}) };
}

test("추천 순서와 첫 사용 단가, 적용 때 옛 보관 해제와 재계산 결과", async () => {
  const s = orderSample();
  s.hold.potion269 = 284;
  const { html, result, hold } = await orderView(s);
  assert.deepEqual([...html.matchAll(/data-order-key="(.*?)"/g)].map(m => m[1]), result.firstUses.map(u => u.key));
  assert.match(html, /지금 1,000장 6,614.1억 → 그때 9,141.7억.*1.38배/);
  assert.match(html, /284부터 씁니다/);
  assert.match(html, /이 순서로 적용/);
  assert.deepEqual(hold, { ...initialInput().hold, adv: 284, dvaBomb: 280 });
  const next = editInput(s, { hold });
  const plan = planExp(toEngine(next));
  assert.equal(plan.target.date, "2027-01-21");
  assert.match(html, /Lv.285 도달 1\/21/);
  assert.equal(point(plan.seasonEnd), point(result.recommendation.seasonEnd));
  const applied = await orderView(next);
  assert.match(applied.html, /지금 이 순서로 계산하고 있습니다/);
  assert.doesNotMatch(applied.html, /orderApply/);
});

test("추천 없음은 놓치는 에픽과 바로 쓸 때의 비용을 알리고 모두 바로 쓰기만 연다", async () => {
  const s = { ...orderSample(), level: 270 };
  s.hold.epicDungeon = 284;
  const { html, result, hold } = await orderView(s);
  assert.equal(result.status, "noSafeChoice");
  assert.match(html, /에픽 던전 8회를 놓칩니다/);
  assert.match(html, /28일 빠르지만 시즌 전체에 92,500 메포가 더 듭니다/);
  assert.match(html, /모두 바로 쓰기/);
  assert.doesNotMatch(html, /이 순서로 적용/);
  assert.deepEqual(toEngine(editInput(s, { hold })).holdUntil, {});
});

test("보상 즉시 사용, 미달 마감과 상급권 미입력, 현재가 빠른 경우와 작은 차이", async () => {
  const s = { ...orderSample(), level: 291, goal: 300 };
  s.bag.adv = 2000;
  const immediate = await orderView(s);
  assert.match(immediate.html, /받는 대로 쓰면 됩니다/);
  assert.ok(immediate.html.includes("마감 " + point(tryPlan(s).seasonEnd)));
  assert.match(immediate.html, /291레벨의 상급 EXP 교환권 1장당 경험치/);
  assert.doesNotMatch(immediate.html, /orderApply|data-order-key="adv"/);
  const later = await orderView({ ...s, exp: 80, advRates: { ...s.advRates, 292: 1100000000 } });
  const adv = later.html.match(/data-order-key="adv".*?<\/li>/s)?.[0] ?? "";
  assert.match(adv, /292부터 씁니다.*1\/6 Lv.292.*1,000장 1.1조/);
  assert.doesNotMatch(adv, /바로|지금/);
  assert.match(later.html, /291레벨의 상급 EXP 교환권 1장당 경험치/);
  const sample = orderSample();
  const { html, result } = await orderView(sample);
  assert.match(html, /도달일은 같고 마감 \+0\.63%p/);
  assert.match(html, /더 기다려도 양이 같습니다/);
  // 검색 결과의 드문 조합은 비교 값만 바꿔 문구와 부호를 검사한다.
  const view = async fields => (await orderView(sample, { vsCurrent: { ...result.vsCurrent, ...fields } })).html;
  assert.doesNotMatch(await view({ gaugeGainPp: .099 }), /마감 \+/);
  assert.match(await view({ reach: "gained", daysSaved: null }), /이렇게 쓰면 목표에 닿습니다/);
  const slower = await view({ daysSaved: -1, maplePointsChange: -2500 });
  assert.match(slower, /지금 방식이 1일 빠릅니다/);
  assert.match(slower, /지금 방식은 시즌 전체 2,500 메포 더 듭니다/);
});

const render = (value, Component, props = {}) => renderToStaticMarkup(
  createElement(context.Provider, { value }, createElement(Component, props)));
const forbidden = /익몬|익스트림 몬스터파크|목표 티어|티어 보기|출처|가정 목록|확인 날짜|주간 보스 경험치|undefined|NaN|Infinity|invalidExp|status\./;

const weeklyView = value => render(value, WeekPlan, { december: createElement(home.December) });

test("실제 경로의 첫 화면은 네 탭과 274 40%, 에픽 1단계 1/13·18일, 12/31 두 시각을 표시한다", () => {
  const html = renderToStaticMarkup(createElement(page.default));
  assert.deepEqual([...html.matchAll(/role="tab"[^>]*>(.*?)<\/button>/gs)].map(m => m[1].replace(/<[^>]+>/g, "")),
    ["내 일과", "보상 쓰는 때", "주차별 레벨", "비용 비교"]);
  for (const label of ["챌린저스 월드", "경험치 계산기", "1월 13일", "18일째", "Lv.285 34.38%",
    "에픽 던전 1단계", "날짜별 계획", "새벽 2시 전 · 크림슨", "밤 · 검은 마법사", "280까지 레벨업 2번", "선데이 메이플 몬파 4배",
    "골드리치의 저금통", "출석 보상", "그란디스 일퀘", "몬스터파크 주간 퀘스트"]) assert.ok(html.includes(label), label);
  assert.match(html, /id="level".*id="hero".*id="december".*id="planTitle".*<details class="planSettings">.*role="tablist"/s);
  assert.doesNotMatch(html, /기본 일과 기준/);
  for (const key of ["arrival", "season", "cost", "early", "night"]) assert.ok(html.includes('data-result="' + key + '"'));
  for (const [id, value] of [["level", 274], ["exp", 40], ["goal", 280], ["bag\\.blueberry", 0], ["bag\\.adv", 0]]) {
    assert.match(html, new RegExp('id="' + id + '"[^>]*value="' + value + '"'));
  }
  assert.equal(html.match(/Lv\.276 69\.79%/g)?.length, 2);
  const free = calculate(screen);
  assert.equal(free.plan.target.date, "2027-01-19");
  assert.equal(free.plan.target.days, 24);
  assert.equal(point(free.plan.seasonEnd), "Lv.282 48.58%");
  assert.equal(weeklyView(free).match(/Lv\.276 26\.97%/g)?.length, 2);
  assert.match(html, /aria-pressed="true"[^>]*>3개</);
  assert.doesNotMatch(html, forbidden);
  assert.doesNotMatch(html, /주간 퀘스트 제외 시|하루 필요한 사냥 시간/);
});

test("입력은 항상 percent이고 예시와 독립 호출의 시즌 위치, 비용, 평균, 각 목표와 문턱이 일치한다", () => {
  const { input, plan, days, totals } = calculate(plain);
  assert.equal(input.current.expUnit, "percent");
  assert.equal(input.routine.daily.grandis, true);
  assert.equal(input.events.whiteArcus.enabled, true);
  assert.equal(input.events.piggyBank.perDay, 0);
  assert.equal(input.events.snowRush.enabled, false);
  assert.equal(input.routine.weekly.bosses, undefined);
  const base = direct(plain);
  for (const k of ["target", "seasonEnd", "reachBy280", "averageDailyPercent", "maplePoints", "shortfall"]) assert.deepEqual(plan[k], base[k]);
  assert.equal(days.length, 81);
  assert.equal(days.at(-1).date, "2027-03-17");
  assert.equal(plan.dec31.before02.minimumStart278, 90.907);
  assert.equal(plan.dec31.byMidnight.minimumStart278, base.dec31.byMidnight.minimumStart278);
  assert.equal(totals.extremePark, days.reduce((n, d) => n + d.sources.extremePark, 0));
  const full = calculate(screen).plan, checked = direct(screen, undefined, {
    routine: { daily: { grandis: true }, sundayBonusPctByDate: Object.fromEntries(screen.special.map(day => [day, 300])) },
    events: { piggyBank: { perDay: 3, asOf: screen.date } },
  });
  for (const k of ["target", "seasonEnd", "reachBy280", "maplePoints"]) assert.deepEqual(full[k], checked[k], k);
  assert.ok(full.target.days < plan.target.days);
  assert.throws(() => planExp(toEngine({ ...screen, exp: 100 })), /invalidExp/);
});

test("280을 넘으면 285로 올리고 자유 목표를 정하면 유지한다", () => {
  let s = changeLevel(screen, 279);
  assert.equal(s.goal, 280);
  s = changeLevel(s, 280);
  assert.equal(s.goal, 285);
  assert.equal(changeLevel(s, 274).goal, 280);
  assert.equal(changeLevel({ ...s, goal: 300, autoGoal: false }, 284).goal, 300);
  for (const [level, exp] of [[260, 0], [270, 0], [279, 99], [280, 0], [284, 95], [299, 99.999]]) {
    const input = { ...changeLevel(plain, level), exp };
    const r = tryPlan(input);
    const base = direct(input, { analysis: false });
    assert.deepEqual(r.target, base.target);
    assert.deepEqual(r.seasonEnd, base.seasonEnd);
  }
});

test("레벨 목록은 두 레벨씩이고, 빌드 계산기가 넘긴 레벨과 경험치만 받는다", () => {
  assert.deepEqual(Array.from({ length: 29 }, (_, i) => 260 + i).filter(usualLevel),
    [260, 262, 264, 266, 268, 270, 272, 274, 276, 278, 280, 282, 285, 286, 287, 288]);
  assert.deepEqual(linkedPosition("#level=273&exp=12.5"), { level: 273, exp: 12.5, expSet: true });
  assert.deepEqual(linkedPosition("#level=280"), { level: 280, exp: 0, expSet: false });
  assert.deepEqual(linkedPosition("#level=274", { level: 274, exp: 40 }), { level: 274, exp: 40, expSet: false });
  assert.deepEqual(linkedPosition("#level=274&exp=0", { level: 274, exp: 40 }), { level: 274, exp: 0, expSet: true });
  assert.deepEqual(linkedPosition("#level=276", { level: 274, exp: 40 }), { level: 276, exp: 0, expSet: false });
  assert.deepEqual(linkedPosition("#level=280&exp=12.3456789"), { level: 280, exp: 12.345, expSet: true });
  assert.deepEqual(linkedPosition("#level=280&exp=99.9999"), { level: 280, exp: 99.999, expSet: true });
  assert.deepEqual(linkedPosition("#level=271&exp=120"), { level: 271, exp: 0, expSet: false });
  for (const hash of ["", "#", "#level=", "#level=259", "#level=300", "#level=270.5", "#level=abc&exp=3", "#december"]) {
    assert.equal(linkedPosition(hash), null, hash);
  }
});

test("몬파 세 길은 지금 일과에서 판수만 바꾸고, 켜 둔 길을 표시한다", () => {
  const rows = parkPaths(screen);
  assert.deepEqual(rows.map(r => r.current), [true, false, false]);
  assert.deepEqual(rows[0].target, calculate(screen).plan.target);
  for (const r of rows) {
    const plan = tryPlan({ ...screen, ...r.patch });
    assert.deepEqual(r.target, plan.target);
    assert.equal(r.cost, plan.maplePoints.toTarget);
    assert.equal(r.days.at(-1).date, "2027-03-17");
  }
  assert.ok(rows[2].target.days < rows[1].target.days && rows[1].target.days <= rows[0].target.days);
  assert.ok(rows[0].cost === 0 && rows[1].cost > 0 && rows[2].cost > rows[1].cost);
});

test("한국 시각의 자정과 새벽 2시, 직접 고른 시작일을 구별한다", () => {
  assert.deepEqual(todayInput(Date.parse("2026-12-30T16:00:00Z")), { date: "2026-12-31", time: "01:00" });
  assert.deepEqual(todayInput(Date.parse("2026-12-31T15:00:00Z")), { date: "2027-01-01", time: "00:00" });
  for (const [date, time] of [["2026-12-30", "00:00"], ["2026-12-31", "01:00"], ["2026-12-31", "02:00"],
    ["2026-12-31", "03:00"], ["2027-01-05", "00:00"], ["2027-03-17", "00:00"]]) {
    const s = changeStart(plain, date, time), value = calculate(s);
    const html = weeklyView(value);
    const expected = direct(s);
    assert.deepEqual(value.plan.target, expected.target);
    assert.deepEqual(value.plan.seasonEnd, expected.seasonEnd);
    assert.deepEqual(value.plan.dec31?.byMidnight, expected.dec31?.byMidnight);
    assert.deepEqual(value.plan.dec31?.before02, expected.dec31?.before02);
    if (date > "2026-12-31") {
      assert.doesNotMatch(html, /크림슨|검은 마법사|12\/31/);
      assert.equal(value.plan.dec31, null);
    } else {
      assert.match(html, /크림슨.*검은 마법사/s);
      assert.equal(html.includes("마감 지남"), date === "2026-12-31" && time >= "02:00");
    }
  }
});

test("패스 제외를 포함한 주차 × 5, 목요일 새 지급과 이미 받은 15단계를 구별한다", () => {
  for (let i = 0; i < 91; i += 7) {
    const date = addDays("2026-12-17", i);
    const s = { ...initialInput(date), ...without, stage: 0 };
    const { plan, days } = calculate(s);
    assert.equal(passLevel(date), Math.min(30, weekOf(date) * 5));
    assert.equal(days[0].passLevel, passLevel(date));
    assert.deepEqual(plan.seasonEnd, direct(s, { analysis: false }).seasonEnd);
  }
  const s = { ...initialInput("2026-12-31"), pass: 2, claimExp: 10 };
  const first = calculate(s);
  assert.deepEqual([first.days[0].passLevel, first.days[0].received.blueberry,
    first.days[0].received.sauna, first.days[0].received.adv], [15, 3, 2, 1000]);
  assert.equal(first.plan.dec31.before02WithoutNewPassLevels.passLevel, 10);
  const claimed = calculate({ ...s, claimFree: 15, claimExp: 15 });
  assert.equal(claimed.days[0].received.blueberry, 0);
  assert.equal(claimed.days[7].passLevel, 20);
  const delayed = calculate({ ...screen, pass: 2, paidOn: "2026-12-31" });
  assert.equal(delayed.days[0].received.blueberry, 0);
  assert.equal(delayed.days[4].received.blueberry, 9);
});

test("새 저장값만 쓰고 옛 키는 읽기만 하며 다시 열 때 선택한 시각과 보상 기한을 보존한다", () => {
  const legacy = JSON.stringify({ character: { level: 281, exp: 4.5 }, routine: { parkRuns: 7, huntHalfHours: 2 },
    goal: "master", expPlan: { daily: { grandis: false }, owned: { adv: 2000 }, expPass: true } });
  const map = new Map([[oldKey, legacy]]);
  const writes = [];
  const storage = { getItem: k => map.get(k), setItem: (k, v) => { writes.push(k); map.set(k, v); } };
  let s = readInput(storage, today);
  assert.deepEqual([s.level, s.exp, s.goal, s.park, s.sunday, s.hunt, s.daily, s.bag.adv, s.pass], [281, 4.5, 285, 7, 7, 2, false, 2000, 2]);
  assert.deepEqual(writes, []);
  s = changeStart(s, "2026-12-31", "01:00");
  s.expiry.adv = "2026-12-31T02:00";
  writeInput(storage, s);
  assert.deepEqual(writes, ["maple-challengers-s5-exp-v2"]);
  assert.equal(map.get(oldKey), legacy);
  assert.deepEqual(readInput(storage, { date: "2027-01-05", time: "00:00" }), s);
  // 12/31에는 복원한 2,000장 외에 EXP 줄의 14단계 1,000장도 열린다.
  const { days: [day], plan } = calculate(s);
  assert.deepEqual(day.steps.filter(t => t.source === "adv").map(t => t.quantity), [2000, 1000]);
  assert.deepEqual(day.grants.filter(g => g.key === "adv").map(g => [g.origin, g.count]), [["exp", 1000]]);
  assert.equal(day.used.adv, 3000);
  assert.equal(plan.dec31.before02.used.adv, 3000);
  assert.equal(calculate({ ...s, pass: 1 }).days[0].used.adv, 2000);
});

test("망가진 저장값, 숫자 범위, 달력, 미등록 항목은 안전하게 복구된다", () => {
  for (const text of ["{", "null", "true", "[]", "987", "{}", '{"__proto__":{"polluted":true}}',
    JSON.stringify({ date: "2027-02-30", level: 301, exp: 100, time: "42:99", daily: null, goal: "gold",
      pass: -1, warm: ["<img>", "created", "created"], hold: { adv: 1 }, claimFree: 30, bag: { adv: -12, booster: {} },
      use: { adv: "no" }, attendedWeek: 4, snow: true, expiry: { sauna: "bad" }, monster: 7, counted: 49000, special: ["x"] })]) {
    const value = readInput({ getItem: key => key === STORAGE_KEY ? text : null }, today);
    assert.equal(value.level, 274);
    assert.equal(value.exp, 40);
    assert.equal(value.goal, 280);
    assert.equal(value.date, today.date);
    assert.equal(value.bag.adv, 0);
    assert.equal(value.snow, false);
    assert.doesNotThrow(() => calculate(value));
    assert.equal({}.polluted, undefined);
  }
});

test("화면에서 정수에 가까운 소수도 거르고 개수·경험치·금액의 입력 단위를 지킨다", () => {
  for (const key of ["park", "prevLevel", "bag.adv", "ticketPrice", "advRates.291"]) {
    const n = key === "prevLevel" ? 274 : 2;
    assert.equal(validFieldNumber(key, n), true);
    assert.equal(validFieldNumber(key, n + 0.000000001), false);
    assert.equal(validFieldNumber(key, NaN), false);
  }
  assert.equal(validFieldNumber("prevExp", 99.999), true);
  assert.equal(validFieldNumber("prevExp", 99.9991), false);
  assert.equal(validFieldNumber("supply", 7199), false);
  assert.equal(validFieldNumber("supply", 7200), true);
  assert.equal(validFieldNumber("advRates.291", 1e12), true);
  assert.equal(validFieldNumber("bag.adv", 1e6), false);
});

test("정수와 아주 가까운 손상값도 엔진으로 넘기지 않고 소수 세 자리와 6장 단위는 보존한다", () => {
  const bad = { level: 274.000000001, goal: 285.000000001, autoGoal: false, claimPremium: 5.000000001, pass: 3,
    park: 2.000000002, bag: { adv: 1.000000002 }, exp: 1.001, supply: 7194, sauna: 0.5 };
  const value = readInput({ getItem: key => key === STORAGE_KEY ? JSON.stringify(bad) : null }, today);
  assert.deepEqual([value.level, value.goal, value.claimPremium, value.park, value.bag.adv], [274, 280, 0, 2, 0]);
  assert.deepEqual([value.exp, value.supply, value.sauna], [1.001, 7194, 0.5]);
  assert.doesNotThrow(() => calculate(value));
});

test("오늘 사용량, 사냥 실측, 5판 주간 보상, 구매 비용과 저금통은 각각 한 번만 적용한다", () => {
  const s = { ...screen, date: "2026-12-27", weekPark: 4, donePark: 1, freeLeft: 0, freeOnly: false, measured: 1,
    pigDaily: 3, pigUsed: 1, ticketPrice: 12345, dailyDone: true };
  const day = calculate(s).days[0];
  assert.deepEqual([day.quantities.park, day.cost.park, day.quantities.extremePark, day.quantities.grandis, day.quantities.piggyBank],
    [1, 600, 1, 0, 2]);
  assert.equal(day.used.coupon3x, 0);
  assert.equal(day.piggyBank.secondsUsed, 200);
  assert.equal(calculate({ ...s, questDone: true }).days[0].quantities.extremePark, 0);
  assert.equal(calculate({ ...s, freeOnly: true }).days[0].cost.park, 0);
});

test("예시에서 레벨을 바꾸면 예시 경험치 40%를 남기지 않고 직접 적은 값은 지킨다", () => {
  assert.equal(changeLevel(screen, 271).exp, 0);
  assert.equal(changeLevel(screen, 274).exp, 40);
  assert.equal(changeLevel({ ...screen, exp: 12.5 }, 271).exp, 12.5);
  assert.equal(changeLevel({ ...screen, level: 271 }, 272).exp, 40);
  assert.equal(changeLevel({ ...screen, expSet: true }, 276).exp, 40);
  const load = data => readInput({ getItem: key => key === STORAGE_KEY ? JSON.stringify(data) : null }, today);
  assert.equal(load({ level: 274, exp: 40 }).expSet, true);
  assert.equal(load({ level: 274, exp: 40, expSet: false }).expSet, false);
  assert.equal(linkedPosition("#level=274&exp=40", screen).expSet, true);
  assert.equal(linkedPosition("#level=274", screen).expSet, false);
});

test("다른 날 저장한 입력을 불러올 때만 다시 맞추라고 안내한다", () => {
  const stored = data => ({ getItem: key => key === STORAGE_KEY && data ? JSON.stringify(data) : null });
  assert.equal(savedBefore(stored({ date: "2026-12-27", followToday: true }), "2026-12-31"), true);
  assert.equal(savedBefore(stored({ date: "2026-12-31", followToday: true }), "2026-12-31"), false);
  assert.equal(savedBefore(stored({ date: "2026-12-27", followToday: false }), "2026-12-31"), false);
  assert.equal(savedBefore(stored(null), "2026-12-31"), false);
});

test("주소에 경험치가 비어 있으면 같은 레벨의 저장값을 보존하고, 0은 그대로 반영한다", () => {
  const saved = { level: 276, exp: 83.425, expSet: true };
  for (const hash of ["#level=276&exp=", "#level=276&exp=%20", "#level=276&exp"]) {
    assert.deepEqual(linkedPosition(hash, saved), saved);
  }
  assert.deepEqual(linkedPosition("#level=276&exp=0", saved), { level: 276, exp: 0, expSet: true });
  assert.deepEqual(linkedPosition("#level=277&exp=", saved), { level: 277, exp: 0, expSet: false });
});

test("손상된 경험치를 복구한 예시 40%는 직접 적은 값으로 저장하지 않는다", () => {
  const load = data => readInput({ getItem: k => k === STORAGE_KEY ? JSON.stringify(data) : null }, today);
  for (const data of [{ exp: -1 }, { exp: "숫자 아님", expSet: true }, { exp: 100, expSet: true }, { expSet: true }]) {
    const restored = load(data);
    assert.deepEqual([restored.level, restored.exp, restored.expSet], [274, 40, false]);
    assert.equal(changeLevel(restored, 276).exp, 0);
  }
  assert.equal(changeLevel(load({ exp: 40 }), 276).exp, 40);
});

test("같은 저장값을 연 두 탭의 다른 칸은 합치고 같은 칸은 나중에 저장한 값을 쓴다", async () => {
  const { mergeInputChanges } = await import("../app/challengers/exp-input.mjs");
  const old = initialInput(today.date);
  const first = withItem({ ...old, exp: 11, expSet: true }, "adv", 1000);
  const last = withItem({ ...old, exp: 12, expSet: true }, "blueberry", 3);
  const merged = mergeInputChanges(old, first, last, today);
  assert.deepEqual([merged.exp, merged.bag.adv, merged.bag.blueberry], [12, 1000, 3]);
  assert.deepEqual([old.exp, old.bag.adv, old.bag.blueberry], [40, 0, 0]);
  const resetExample = changeLevel(old, 276);
  const written = { ...old, expSet: true, exp: 11 };
  for (const [a, b] of [[resetExample, written], [written, resetExample]]) {
    const both = mergeInputChanges(old, a, b, today);
    assert.deepEqual([both.level, both.exp, both.expSet], [276, 11, true]);
  }
});

test("몬파 판수, 패스 단계, 버닝 상태를 누르는 자리에 그대로 적는다", () => {
  const view = (patch, part) => render(calculate({ ...screen, ...patch }), part);
  assert.match(view({ park: 2, sunday: 7 }, home.Habits), /aria-pressed="true"[^>]*>월~토 2·일 7</);
  assert.match(view({ park: 0, sunday: 7 }, home.Habits), /aria-pressed="true"[^>]*>0 · 일 7판</);
  assert.match(view({ pass: 2 }, home.Habits), /지금 10단계까지 열린 것으로 계산합니다/);
  assert.doesNotMatch(view({ pass: 0 }, home.Habits), /열린 것으로 계산/);
  assert.match(view({ burning: false }, home.Outcome), /버닝 없이/);
  assert.match(view({ park: 0, sunday: 7 }, panels[3]), /지금 일과.*월~토 0판 · 일 7판/s);
});

test("284 미수령은 직접 지정할 때만 지급하고 보유분은 중복으로 받지 않는다", () => {
  const s = { ...initialInput("2027-03-17"), level: 284, exp: 0, goal: 285 };
  assert.equal(calculate(s).plan.target.days, null);
  assert.equal(calculate({ ...s, hyper: "unclaimed" }).plan.target.days, 1);
  const held = withItem(s, "hyperPotion284", 1);
  assert.equal(calculate(held).days[0].received.hyperPotion284, 0);
  assert.equal(previewInventory(toEngine(held)).end.level, 285);
});

test("최소 사냥 시간은 첫 달성 구간을 반환하고 마지막 날 목표 미달을 숨기지 않는다", () => {
  const s = { ...initialInput("2027-03-17"), level: 284, exp: 95, goal: 285, measured: 1, daily: false,
    parkOn: false, epic: false, pass: 0 };
  assert.equal(minimumHunt(s).hunt, 5);
  assert.equal(minimumHunt({ ...s, goal: 300 }), null);
  assert.equal(firstArrival(calculate(s), 285).date, null);
  assert.ok(historySpeed({ ...screen, prevDate: screen.date }).error);
  assert.equal(historySpeed(screen).days, 14);
});

test("비용 후보를 적용하면 도달일과 실제 비용이 같다", () => {
  const s = { ...screen, park: 7, sunday: 7, stage: 2, donePark: 1, freeLeft: 1 };
  const input = toEngine(s), list = routes(s, input);
  assert.equal(list.length, compareMaplePointRoutes(input).rows.length);
  for (const row of list) {
    const actual = tryPlan({ ...s, ...row.patch });
    assert.equal(actual.maplePoints.toTarget, row.maplePoints);
    assert.deepEqual(actual.target, row.target);
  }
});

test("실측 사냥으로 등급을 비교한 뒤 적용하고 저장해도 원래 측정값과 비교표의 잔여 경험치가 유지된다", () => {
  const s = { ...initialInput("2027-03-10"), followToday: false, level: 284, goal: 285, exp: 89.5, measured: 2,
    parkOn: false, epic: false, daily: false, claimExp: 30 };
  for (const pass of [1, 2, 3]) {
    const current = { ...s, pass };
    const rows = comparePassRoutes(toEngine(current));
    if (pass === 1) assert.deepEqual(rows.map(r => r.target.date), ["2027-03-15", "2027-03-14", "2027-03-14"]);
    for (const [i, row] of rows.entries()) {
      const chosen = editInput(current, { pass: i + 1 });
      const saved = readInput({ getItem: k => k === STORAGE_KEY ? JSON.stringify(chosen) : null }, today);
      assert.equal(saved.measured, 2);
      assert.equal(toEngine(editInput(saved, { pass })).routine.huntPctPer30, 2);
      const result = tryPlan(saved);
      assert.deepEqual(result.target, row.target);
      assert.deepEqual(result.seasonEnd, row.seasonEnd);
    }
  }
});

test("자동으로 내일이 되면 당일만 비우고 목요일에 주간 진행도를 비운다", () => {
  const s = { ...screen, weekPark: 5, donePark: 2, questDone: true, epicDone: true, dailyDone: true,
    attended: 7, attendedWeek: 2, attendedToday: true, pigUsed: 3, mechs: 4 };
  const next = changeStart(s, "2026-12-28", "00:00", true);
  assert.deepEqual([next.weekPark, next.questDone, next.epicDone, next.attendedWeek], [5, true, true, 2]);
  assert.deepEqual([next.donePark, next.dailyDone, next.attendedToday, next.pigUsed, next.mechs], [0, false, false, 0, 10]);
  const thu = changeStart(next, "2026-12-31", "01:00", true);
  assert.deepEqual([thu.weekPark, thu.questDone, thu.epicDone, thu.attendedWeek, thu.attended], [0, false, false, 0, 7]);
  assert.equal(thu.passLevel, 15);
  assert.equal(calculate(thu).days[0].passLevel, 15);
});

test("레벨 직전은 100%로 올려 보이지 않고 300레벨에서는 %를 표시하지 않는다", () => {
  assert.equal(point({ level: 299, percent: 99.999 }), "Lv.299 99.999%");
  assert.equal(point({ level: 284, percent: 99.9998 }), "Lv.284 99.999% 이상");
  assert.equal(point({ level: 300, percent: null }), "Lv.300");
  const value = calculate({ ...screen, level: 299, exp: 99.999, goal: 300 });
  assert.equal(value.plan.seasonEnd.level, 300);
  for (const component of panels) assert.doesNotMatch(render(value, component), forbidden);
});

test("284 비약은 284부터 비교하고 미리 써서 얻는 양을 안내하지 않는다", () => {
  const html = render(calculate(screen), panels[1]);
  const hyper = html.slice(html.indexOf('data-timing="hyperPotion"'));
  assert.match(hyper, /Lv\.284부터/);
  assert.doesNotMatch(hyper, /874\.67|Lv\.275까지/);
  assert.doesNotMatch(html, /미루면 0회/);
});

test("목요일에 받을 무료 줄과 유료 줄의 기수령 단계를 바꿔도 중복 지급이나 제외 오류가 없다", () => {
  const base = { ...initialInput("2026-12-31"), claimFree: 15, claimExp: 15, claimPremium: 15 };
  for (const pass of [0, 1, 2, 3]) {
    const value = calculate({ ...base, pass });
    assert.equal(value.days[0].grants.some(g => ["free", "exp", "premium"].includes(g.origin)), false);
    assert.ok(value.plan.dec31.before02);
  }
});

test("네 탭의 계산 결과와 설정 창에는 화면용 이름만 표시된다", () => {
  const value = calculate(screen);
  const html = panels.map(component => render(value, component));
  assert.match(html[0], /하나씩 빼면.*끄면.*4일 늦음/s);
  assert.match(html[1], /보유분만 전부 쓰면.*패스 30단계 보상표.*출석 보상 40회/s);
  assert.match(html[2], /날짜별 경험치.*골드리치의 저금통 · 23:59 획득 마감.*02시 전 사용/s);
  assert.match(html[3], /1주 당기기.*월~토 2판 · 일 7판.*에픽 2단계 \(9배\).*상품별 효율.*도핑 가격 비교/s);
  for (const view of html) assert.doesNotMatch(view, forbidden);
  for (const id of ["start", "today", "hunt", "park", "pass", "item:piggyBank", "winter", "item:adv", "speed"]) {
    assert.doesNotMatch(render(value, settings.Settings, { id }), forbidden);
  }
  for (const id of ["result", "average", "dec", "day:2026-12-31", "source:park", "inventory", "sum", "spend"]) {
    assert.doesNotMatch(render(value, details.Details, { id }), forbidden);
  }
});

test("저금통과 선데이 메이플은 처음부터 들어 있고, 예전 기본값은 한 번만 바꾸며 직접 끈 값은 지킨다", () => {
  assert.equal(screen.pigDaily, 3);
  assert.deepEqual(screen.special, ["2026-12-27", "2027-01-17", "2027-02-07", "2027-02-28"]);
  assert.ok(screen.special.every(isSunday));
  const load = data => readInput({ getItem: key => key === STORAGE_KEY ? JSON.stringify(data) : null }, today);
  const { revision, specialAuto, ...earlier } = { ...screen, pigDaily: 0, special: [] };
  assert.deepEqual([revision, specialAuto], [2, true]);
  assert.deepEqual([load(earlier).pigDaily, load(earlier).special], [3, screen.special]);
  assert.equal(load({ ...earlier, use: { ...screen.use, piggyBank: false } }).pigDaily, 0);
  assert.deepEqual(load({ ...earlier, special: ["2027-01-10"] }).special, ["2027-01-10"]);
  const off = load({ ...screen, pigDaily: 0, special: [], specialAuto: false });
  assert.deepEqual([off.pigDaily, off.special], [0, []]);
  assert.deepEqual(changeStart(screen, "2027-01-18", "00:00").special, ["2027-02-07", "2027-02-28"]);
  assert.deepEqual(changeStart({ ...screen, special: ["2027-01-24"], specialAuto: false }, "2027-01-18", "00:00").special, ["2027-01-24"]);
});

test("선데이 메이플 날은 몬스터파크만 4배이고 주간 퀘스트는 그대로다", () => {
  const s = { ...screen, date: "2026-12-27", weekPark: 4 };
  const [special, normal] = [s, { ...s, special: [], specialAuto: false }].map(x => calculate(x).days[0]);
  assert.ok(Math.abs(special.sources.park / normal.sources.park - 4 / 1.5) < 1e-6);
  assert.equal(special.sources.extremePark, normal.sources.extremePark);
});

test("고른 일과가 그대로 첫 화면에 보이고 이미 이룬 목표와 못 닿는 목표를 구별한다", () => {
  const view = patch => { const value = calculate({ ...screen, ...patch }); return { value, html: render(value, home.Outcome), habits: render(value, home.Habits) }; };
  const exp = view({ pass: 2 });
  assert.match(exp.habits, /EXP 보상.*아직 안 받음.*10단계까지 받음/s);
  assert.doesNotMatch(view({}).habits, /EXP 보상|프리미엄 보상/);
  assert.doesNotMatch(exp.html, /기본 일과 기준/);
  assert.match(view({ parkOn: false }).habits, /aria-pressed="true"[^>]*>없음/);
  assert.doesNotMatch(view({ parkOn: false }).habits, /선데이 메이플/);
  assert.match(view({ level: 281 }).html, /이미 달성/);
  assert.match(view({ goal: 295, autoGoal: false }).html, /295 도달.*시즌 내 미달.*3\/17 마감/s);
  assert.doesNotMatch(render(calculate(changeStart(screen, "2027-01-22", "00:00")), home.Habits), /저금통/);
  // 버닝이 있으면 276에서 두 번, 없으면 네 번 올려야 한다.
  assert.match(weeklyView(view({ level: 276, exp: 0, hunt: 0, parkOn: false, daily: false, epic: false, attend: false, pass: 0, pigDaily: 0, dva: false }).value), /280까지 레벨업 2번/);
});

test("더 빨리 찍는 방법에는 실제로 당겨지는 것만 나오고 적용하면 적힌 날짜와 같다", () => {
  for (const s of [screen, { ...screen, park: 7, sunday: 7 }, { ...screen, goal: 285, autoGoal: false }]) {
    const value = calculate(s), html = render(value, home.Faster);
    for (const path of parkPaths(s)) {
      const sooner = path.target.date && (!value.plan.target.date || path.target.date < value.plan.target.date);
      if (path.target.date) assert.equal(html.includes("몬파 " + path.label + " 적용"), Boolean(sooner && !path.current && path.label !== "매일 2판"));
      assert.deepEqual(tryPlan({ ...s, ...path.patch }).target, path.target);
    }
  }
});

for (const [start, exp, label, patch, beforeMP, afterMP, result] of [
  ["2027-01-07", 88, "그란디스 일퀘 추가", { daily: true }, 35000, 37500, "1/28 (목)"],
  ["2027-03-01", 10, "하루 사냥 2시간", { hunt: 4 }, 22500, 25000, "Lv.270 97.23%"],
]) {
  test("더 빨리 찍으려면 · " + label + "에 적용 전후의 메포 차액을 표시한다", () => {
    const s = { ...initialInput(start), level: 264, exp, stage: 1, goal: 275, autoGoal: false, hunt: 0, daily: false };
    const value = calculate(s), applied = tryPlan(editInput(s, patch));
    const points = plan => plan.target.date ? plan.maplePoints.toTarget : plan.maplePoints.total;
    assert.deepEqual([points(value.plan), points(applied)], [beforeMP, afterMP]);
    const row = render(value, home.Faster).split('class="fasterRow"').find(r => r.includes(label + " 적용"));
    assert.ok(row?.includes(result), label + "의 추천 결과가 유지되어야 합니다.");
    assert.ok(row.includes("<small>+2,500 메포</small>"), row);
  });
}

test("바꾸기 전과 뒤의 날짜를 견주고, 목표나 시작일이 바뀌면 견주지 않는다", () => {
  const at = (date, days, more = {}) => ({ date, days, goal: 280, start: "2026-12-27", end: "Lv.282", ...more });
  assert.equal(home.changeText(at("2027-01-02", 7), at("2027-01-19", 24)), "1/19 → 1/2 · 17일 빨라짐");
  assert.equal(home.changeText(at("2027-01-19", 24), at("2027-01-02", 7)), "1/2 → 1/19 · 17일 늦어짐");
  assert.equal(home.changeText(at("2027-01-02", 7), at("2027-01-02", 7)), "1/2 그대로");
  assert.equal(home.changeText(at(null, null), at("2027-01-02", 7)), "1/2 → 시즌 내 미달");
  assert.equal(home.changeText(at("2027-01-02", 7), at("2027-01-02", 7, { goal: 285 })), "");
  assert.equal(home.changeText(at("2027-01-02", 7), at("2027-01-02", 7, { start: "2026-12-26" })), "");
  assert.equal(home.changeText(at("2027-01-02", 7), null), "");
});

test("사우나 이용권 한 장은 360장이 아니라 30분으로 적는다", () => {
  const value = calculate({ ...screen, bag: { ...screen.bag, sauna: 1 } });
  const html = render(value, details.Details, { id: "day:" + value.days.find(d => d.sources.sauna).date });
  assert.match(html, /사우나 이용권 · 30분/);
  assert.doesNotMatch(html, /360장/);
});

test("덜 받은 패스 단계와 저금통 끔, 옛 선데이 배율은 날이 바뀌거나 다시 열어도 그대로 지킨다", () => {
  const s = { ...initialInput("2026-12-27"), pass: 3, claimExp: 5, claimPremium: 0 };
  const next = changeStart(s, "2026-12-28", "00:00", true);
  assert.deepEqual([next.claimFree, next.claimExp, next.claimPremium], [10, 5, 0]);
  assert.equal(changeStart({ ...s, claimExp: 10 }, "2027-01-01", "00:00", true).claimExp, 15);
  const load = data => readInput({ getItem: key => key === STORAGE_KEY ? JSON.stringify(data) : null }, today);
  const off = load({ ...screen, use: { ...screen.use, piggyBank: false } });
  assert.deepEqual([off.pigDaily, off.use.piggyBank], [0, true]);
  const { revision, specialAuto, ...earlier } = { ...screen, special: [], specialPct: 100 };
  assert.ok(revision && specialAuto);
  assert.equal(load(earlier).specialPct, 300);
  assert.equal(load({ ...earlier, special: ["2027-01-10"] }).specialPct, 100);
});

test("목표가 285면 280 도달일을 함께 보이고, 유료 줄은 줄마다 받은 단계를 보인다", () => {
  const s = { ...screen, goal: 285, autoGoal: false };
  const value = calculate(s);
  assert.equal(value.plan.target.date, null);
  assert.match(render({ ...value, why: true }, home.Outcome), /280 도달일.*1\/19/s);
  assert.doesNotMatch(render(value, home.Faster), /몬파 월~토 2판 · 일 7판/);
  const habits = render(calculate({ ...screen, pass: 3, claimExp: 10 }), home.Habits);
  assert.match(habits, /EXP 보상.*aria-pressed="true"[^>]*>10단계까지 받음.*프리미엄 보상.*aria-pressed="true"[^>]*>아직 안 받음/s);
});

test("저금통을 껐다 켜면 고른 개수로 돌아오고, 목요일에 일부만 받은 패스는 다음 날에도 그 단계다", () => {
  const two = { ...screen, ...pigPatch(screen, 2) };
  const off = { ...two, ...pigPatch(two, 0) }, again = { ...off, ...pigPatch(off, 0) };
  assert.deepEqual([off.pigDaily, off.pigBefore, again.pigBefore], [0, 2, 2]);
  const thursday = { ...initialInput("2026-12-31"), pass: 3, claimExp: 11, claimPremium: 12 };
  const friday = changeStart(thursday, "2027-01-01", "00:00", true);
  assert.deepEqual([friday.claimFree, friday.claimExp, friday.claimPremium], [15, 11, 12]);
  assert.equal(changeStart({ ...thursday, claimExp: 15 }, "2027-01-01", "00:00", true).claimExp, 15);
});

test("기본 일과 기준 문구는 기본값과 직접 고른 일과 모두에서 제외한다", () => {
  const fresh = { ...initialInput("2027-01-07"), level: 276, exp: 10, expSet: true, goal: 285, autoGoal: false };
  const view = patch => render(calculate({ ...fresh, ...patch }), home.Outcome);
  assert.doesNotMatch(view({}), /기본 일과 기준/);
  for (const patch of [{ stage: 0 }, { stage: 1 }, { dva: false }, { sauna: 1 }, { special: [], specialAuto: false }]) {
    assert.doesNotMatch(view(patch), /기본 일과 기준/);
  }
});

test("저금통 획득 마감 뒤에는 2시 전까지 보유분만 안내하고, 2시부터는 숨긴다", () => {
  const before = initialInput("2027-01-20");
  assert.match(render(calculate(before), home.Habits), /교환권 하루 2장/);
  const last = changeStart(before, "2027-01-21", "01:30");
  for (const count of [0, 4]) {
    const value = calculate(withItem(last, "piggyBank", count));
    const html = render(value, home.Habits);
    assert.equal(value.days[0].quantities.piggyBank, Math.min(3, count));
    assert.ok(html.includes("새벽 2시 전") && html.includes("보유분만") && !html.includes("교환권 하루"));
  }
  assert.doesNotMatch(render(calculate({ ...last, time: "02:00" }), home.Habits), /저금통/);
});

test("저금통을 보충하는 방법과 다른 교환권 개수를 안내하지 않는다", () => {
  const view = pigMode => render(calculate({ ...screen, pigMode }), home.Habits);
  for (const mode of ["entry", "owned"]) assert.ok(!view(mode).includes("교환권 하루"));
  assert.ok(view("owned").includes("보유분만"));
  assert.ok(view("exchange").includes("교환권 하루 3장"));
});

test("첫 방문만 에픽 1단계이고 기존 단계와 끄기, 구판, 손상된 단계는 임의로 유료로 바꾸지 않는다", () => {
  const load = (current, legacy) => readInput({
    getItem: key => (key === STORAGE_KEY ? current : legacy) ?? null,
  }, today);
  assert.equal(initialInput().stage, 1);
  assert.deepEqual(load(), initialInput(today.date));
  for (const stage of [0, 1, 2]) {
    for (const epic of [true, false]) {
      const s = load(JSON.stringify({ stage, epic, epicDone: true }));
      assert.deepEqual([s.stage, s.epic, s.epicDone], [stage, epic, true]);
      assert.equal(changeStart(s, "2026-12-31", "00:00", true).stage, stage);
    }
  }
  for (const data of ['{"level":278}', '{"stage":4}', '{"stage":"1"}', '{}', '{']) assert.equal(load(data).stage, 0);
  const legacy = load(null, JSON.stringify({ character: { level: 276 }, expPlan: { weekly: { epicDungeon: true } } }));
  assert.deepEqual([legacy.level, legacy.epic, legacy.stage], [276, true, 0]);
});

test("무료로 단추의 한 번 변경을 저장하고 다시 열어도 무료 에픽과 이번 주 완료 상태를 지킨다", () => {
  const map = new Map();
  const storage = { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
  const before = { ...readInput(storage, today), epicDone: true };
  assert.match(render(calculate(before), home.Character), /에픽 던전 1단계 · 주 10,000 메포.*>무료로<\/button>/s);
  writeInput(storage, editInput(before, { epic: true, stage: 0 }));
  const next = readInput(storage, today);
  assert.deepEqual([next.epic, next.stage, next.epicDone], [true, 0, true]);
  assert.equal(tryPlan(next).maplePoints.bySource.epicDungeon, 0);
  assert.doesNotMatch(render(calculate(next), home.Character), />무료로<\/button>/);
});

test("시즌 주차와 소요 주수가 달라도 목표 달성일은 날짜가 속한 한 줄에만 표시한다", () => {
  const s = initialInput("2026-12-28");
  const value = calculate(s);
  assert.equal(value.plan.target.weeks, 3);
  assert.equal(value.plan.target.date, "2027-01-14");
  const html = weeklyView(value);
  const rows = [...html.matchAll(/<tbody data-week="(\d+)"[^>]*>(.*?)<\/tbody>/gs)];
  assert.equal(rows.length, 12);
  assert.match(rows[0][2], /aria-expanded="true".*data-date="2026-12-28".*12\/28 사냥 빼기.*사냥에 포함/s);
  assert.ok(rows.slice(1).every(m => m[2].includes('aria-expanded="false"') && !m[2].includes("dailyRow")));
  assert.deepEqual(rows.filter(m => m[2].includes("1/14 280 달성")).map(m => m[1]), ["5"]);
  assert.match(rows[0][2], /1회<small>1단계<\/small>/);
  assert.match(rows[0][2], /1시간 30분/);
  assert.match(rows[2][2], /상급 EXP 교환권 2,000장/);
  assert.deepEqual(rows.filter(m => m[2].includes("종료")).map(m => m[1]), ["6"]);
  assert.equal(value.plan.maplePoints.toTarget, 30000);
  assert.equal(value.plan.weeks.reduce((n, w) => n + w.maplePoints, 0), 142500);
  const done = weeklyView(calculate({ ...s, epicDone: true, questDone: true })).split("</tbody>")[0];
  assert.equal(done.match(/>완료</g)?.length, 2);
});

test("12월 31일 띠는 전날과 당일 모두 날짜별 계획 위에 표시하고 1월 1일에 숨긴다", () => {
  const view = date => weeklyView(calculate(initialInput(date)));
  const before = view("2026-12-30"), day = view("2026-12-31");
  for (const html of [before, day]) {
    assert.equal(html.match(/id="december"/g)?.length, 1);
    assert.match(html, /12월 31일 \(목\).*3주차 시작.*data-result="early".*data-result="night"/s);
  }
  assert.match(before, /id="december".*data-week="2".*data-week="3"/s);
  assert.match(day, /id="december" class="inWeek".*data-week="3"/s);
  assert.doesNotMatch(view("2027-01-01"), /id="december"|data-result="early"|data-result="night"/);
});

test("서플라이 적립분과 주간분, 꺼진 상태에 따라 단추와 12월 31일 두 시각이 같이 바뀐다", () => {
  const s = initialInput("2026-12-28");
  const view = patch => {
    const value = calculate({ ...s, ...patch });
    const html = render(value, home.December);
    const levels = ["before02", "byMidnight"].map(key => point(value.plan.dec31[key]));
    for (const [i, k] of ["early", "night"].entries()) assert.ok(html.includes('data-result="' + k + '">' + levels[i] + '</b>'));
    return { html, levels };
  };
  const base = view({});
  assert.match(base.html, /서플라이 보상 넣기 ›/);
  for (const [firstSupply, supply, label] of [[300, 0, "쌓인 300장"], [0, 1800, "주 1,800장"], [300, 1800, "300장 + 주 1,800장"]]) {
    const next = view({ firstSupply, supply });
    assert.ok(next.html.includes("서플라이 " + label + " ›"));
    next.levels.forEach((lv, i) => assert.notEqual(lv, base.levels[i]));
  }
  const off = view({ firstSupply: 300, supply: 1800, use: { ...s.use, supply: false } });
  assert.match(off.html, /서플라이 보상 넣기 ›/);
  assert.deepEqual(off.levels, base.levels);
});

test("12/31 밤의 유료 패스 단계와 주간 미션 안내는 실제 진행도와 시작일을 반영한다", () => {
  for (const date of ["2026-12-30", "2026-12-31"]) for (const pass of [0, 1, 2, 3]) for (const late of [false, true]) {
    const value = calculate({ ...initialInput(date), time: "00:30", pass, late,
      ...(late && { passLevel: 5, claimFree: 5, opened: 0 }) });
    const strip = render(value, home.December);
    const html = render(value, details.Details, { id: "dec" });
    const level = value.plan.dec31.byMidnight.passLevel;
    assert.equal(strip.includes("단계 기준"), pass >= 2);
    if (pass >= 2) {
      assert.ok(strip.split('data-result="night"')[1].includes("패스 " + level + "단계 기준"));
      assert.doesNotMatch(strip.split('data-result="night"')[0], /단계 기준/);
    }
    assert.equal(html.includes("12/31에 주간 미션 5개를 모두 마친 것으로 계산합니다."), pass >= 2 && !late);
    assert.equal(html.includes("실제 진행도 입력"), pass >= 2 && !late);
    const label = date === "2026-12-31" ? "12/31 00:30에 278이라면 필요한 비율" : "12/30 밤 278에서 필요한 비율";
    const count = pass && value.plan.dec31.before02WithoutNewPassLevels ? 3 : 2;
    assert.equal(html.split(label).length - 1, count);
    assert.equal(html.split("필요한 비율").length - 1, count);
  }
  const value = calculate({ ...initialInput("2026-12-30"), pass: 2 });
  const expanded = /<details[^>]* open[^>]*><summary>늦게 시작했어요/;
  assert.match(render(value, settings.Settings, { id: "passProgress" }), expanded);
  assert.doesNotMatch(render(value, settings.Settings, { id: "pass" }), expanded);
});

test("12/31 새벽 반영분은 전주 에픽 완료와 당일 완료, 끈 일과를 구분해 0회도 표시한다", () => {
  const view = (date, patch) => render(calculate({ ...initialInput(date), time: "00:00", ...patch }), details.Details, { id: "dec" });
  const off = view("2026-12-30", { daily: false, epic: false });
  assert.match(off, /몬스터파크 \d+판 · 사냥 .*일일 퀘스트 0회 · 에픽 던전 0회.*에픽 던전은 꺼 두었습니다/s);
  assert.match(view("2026-12-31", { epicDone: true }), /에픽 던전 0회.*이번 주 에픽 던전은 이미 완료했습니다/s);
  const reset = view("2026-12-30", { epicDone: true });
  assert.match(reset, /일일 퀘스트 1회 · 에픽 던전 1회/);
  assert.doesNotMatch(reset, /이번 주 에픽 던전은 이미 완료했습니다/);
});

test("서플라이는 시작일 잔량과 다음 목요일 주간분을 각각 한 번만 지급한다", t => {
  for (const [date, label] of [["2026-12-23", "다음 목요일"], ["2026-12-24", "12/31"], ["2026-12-30", "12/31"],
    ["2026-12-31", "1/7"], ["2027-01-01", "다음 목요일"]]) {
    assert.ok(render(calculate(initialInput(date)), settings.Settings, { id: "supply" }).includes(label + "부터 매주 받을 장수"));
  }
  for (const date of ["2026-12-30", "2026-12-31"]) for (const [firstSupply, supply] of [[1800, 0], [0, 1800], [1800, 1800]]) {
    const value = calculate({ ...initialInput(date), firstSupply, supply });
    const actual = value.days.filter(d => d.date <= "2027-01-07").flatMap(d => d.grants
      .filter(g => g.origin === "supply" && g.key === "adv").map(g => [d.date, g.count]));
    const expected = [];
    if (firstSupply) expected.push([date, firstSupply]);
    if (supply && date === "2026-12-30") expected.push(["2026-12-31", supply]);
    if (supply) expected.push(["2027-01-07", supply]);
    t.diagnostic([date, firstSupply, supply, JSON.stringify(actual)].join(" / "));
    assert.deepEqual(actual, expected);
  }
});

test("에픽 던전의 보상 선택은 단계와 배율을, 내 일과의 선택값은 단계만 표시한다", () => {
  for (const [stage, label] of ["무료", "1단계", "2단계"].entries()) {
    const value = calculate({ ...initialInput("2026-12-28"), stage });
    const dialog = render(value, settings.Settings, { id: "epicDungeon" });
    assert.match(dialog, /기본 · 무료.*1단계 \(5배\).*2단계 \(9배\)/s);
    const routine = render(value, panels[0]);
    assert.ok(routine.includes(label));
    assert.doesNotMatch(routine + dialog + render(value, panels[3]), /총 [59]배/);
  }
});

// 정적 렌더에는 클릭·초점·재로드가 없다. 로컬 캡처 환경에서는 같은 Chrome과
// pages 빌드를 연결해 실제 저장 경로까지 확인한다. 일반 CI에는 브라우저가 필요 없다.
const { EXP_CHROME_HELPER, EXP_PREVIEW_PORT } = process.env;
// 로컬 Pages 사본에서 실제 클릭과 한 단계 되돌리기를 검사한다.
const { EXP_ORDER_CHROME, EXP_ORDER_PORT } = process.env;
if (EXP_ORDER_CHROME || EXP_ORDER_PORT) test("보상 탭에서만 계산하고 레벨 변경 뒤 적용·되돌리기로 이전 보관 전체를 복원한다", async t => {
  assert.match(EXP_ORDER_PORT, /^\d+$/);
  const { openChrome } = await import(pathToFileURL(EXP_ORDER_CHROME).href);
  const browser = await openChrome();
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    locale: "ko-KR", timezoneId: "Asia/Seoul" });
  p.setDefaultTimeout(10000);
  const base = "http://127.0.0.1:" + EXP_ORDER_PORT + "/maple-285-planner/";
  // layout의 공개 아이콘 절대 주소도 오프라인에서 같은 빌드로 받는다.
  await p.context().route("https://kiraki-lab.github.io/maple-285-planner/site-icon/*", async route => {
    const file = new URL(route.request().url()).pathname.split("/").at(-1);
    await route.fulfill({ response: await p.request.get(base + "site-icon/" + file) });
  });
  const errors = [], workers = [];
  p.on("pageerror", e => errors.push(e.message));
  p.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  p.on("worker", worker => workers.push(worker.url()));
  const initial = initialInput("2027-02-07");
  const s = { ...initial, level: 268, exp: 49.046, expSet: true, followToday: false, autoGoal: false, pass: 0, hunt: 8,
    bag: { ...initial.bag, blueberry: 2, adv: 6000, potion269: 1, potion279: 1, booster: 5 },
    hold: { ...initial.hold, adv: 290 } };
  await p.addInitScript(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [STORAGE_KEY, s]);
  const ready = () => p.locator('.rewardOrder[aria-busy="false"] .orderOutcome').waitFor();
  const saved = () => p.evaluate(key => JSON.parse(localStorage.getItem(key)).hold, STORAGE_KEY);
  const first = () => p.locator(".orderName").first().innerText();
  const arrival = () => p.locator('[data-result="arrival"]').first().innerText();
  await p.goto(base + "challengers/");
  await p.locator('.exp-screen[data-ready="true"]').waitFor();
  assert.equal(workers.length, 0);
  await p.locator("#tab1").click();
  await ready();
  assert.ok(workers.some(url => url.startsWith(base + "assets/exp-order.worker-")));
  assert.equal(await first(), "에픽 던전");
  await p.locator(".character .entryDrop").first().click();
  await p.locator(".character .entryList button").filter({ hasText: /^266$/ }).click();
  await ready();
  assert.equal(await first(), "성장 비약 269");
  assert.match(await arrival(), /3\/4/);
  assert.match(await p.locator(".orderOutcome").innerText(), /2\/28/);
  await p.locator(".orderApply").click();
  await ready();
  assert.match(await arrival(), /2\/28/);
  assert.deepEqual(await saved(), { ...initial.hold, potion279: 270 });
  assert.equal(await p.locator(".orderApply").count(), 0);
  await p.locator(".topButtons button").first().click();
  await ready();
  assert.deepEqual(await saved(), s.hold);
  assert.match(await arrival(), /3\/4/);
  assert.deepEqual(errors, []);
});

if (EXP_CHROME_HELPER || EXP_PREVIEW_PORT) test("390 브라우저에서 무료로 한 번 저장·재로드, 진행도와 서플라이 초점", async t => {
  assert.ok(EXP_CHROME_HELPER);
  assert.match(EXP_PREVIEW_PORT, /^\d+$/);
  const { openChrome } = await import(pathToFileURL(EXP_CHROME_HELPER).href);
  const browser = await openChrome();
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true,
    hasTouch: true, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  p.setDefaultTimeout(10000);
  await p.clock.setFixedTime(new Date("2026-12-28T12:00:00+09:00"));
  await p.goto("http://127.0.0.1:" + EXP_PREVIEW_PORT + "/maple-285-planner/challengers/");
  const ready = () => p.locator('.exp-screen[data-ready="true"]').waitFor();
  const click = name => p.getByRole("button", { name, exact: true }).click();
  const active = () => p.evaluate(() => document.activeElement.name);
  const bounds = async label => {
    await p.evaluate(() => document.fonts.ready.then(() => true));
    const bottom = await p.locator("#december").evaluate(el => el.getBoundingClientRect().bottom + scrollY);
    t.diagnostic(label + " #december " + bottom);
    assert.ok(bottom > 0 && bottom <= 844);
  };
  await ready();
  await bounds("무료");
  await click("패스 무료");
  await click("EXP");
  await p.getByText("패스 15단계 기준", { exact: true }).waitFor();
  await bounds("EXP");
  await p.locator("#december .decTime").last().click();
  await p.locator(".passProgress").click();
  await p.locator('[name="late"]').waitFor();
  assert.equal(await active(), "late");
  assert.equal(await p.locator('[name="late"]').isChecked(), false);
  await click("닫기");

  const row = date => p.locator('[data-date="' + date + '"]');
  const tomorrow = row("2026-12-29"), first = row("2026-12-28");
  await click("패스 EXP");
  await click("무료");
  await click("12/28 사냥 빼기");
  assert.equal(await tomorrow.locator('[data-source="dvaMech"] b').innerText(), "10회");
  assert.equal(await tomorrow.locator('[data-source="dvaBomb"] b').innerText(), "1회");
  assert.equal(await tomorrow.locator(".dayResult span").innerText(), "+9.71%");
  await click("12/28 사냥 되살리기");
  await click("12/28 사냥 수량 고치기");
  await first.locator(".amountEditor input").fill("60");
  await click("적용");
  assert.equal(await first.locator('[data-source="hunt"] b').innerText(), "1시간");
  await p.locator(".clearDays").click();
  await click("패스 무료");
  await click("EXP");
  await click("3주차 12/31부터 1/6까지 날짜별 경험치");
  const thursday = row("2026-12-31");
  await click("12/31 상급 EXP 교환권 수량 고치기");
  const box = await thursday.locator(".amountEditor").boundingBox();
  const chip = await thursday.locator('[data-source="adv"]').boundingBox();
  assert.ok(box.y - chip.y - chip.height >= 0 && box.y - chip.y - chip.height <= 10);
  await thursday.locator(".amountEditor input").fill("500");
  await click("적용");
  await click("12/31 블루베리 농장 수량 고치기");
  await click("1장 줄이기");
  await click("다음 날부터 쓰기");
  await click("적용");
  await p.reload();
  await ready();
  await click("3주차 12/31부터 1/6까지 날짜별 경험치");
  assert.equal(await thursday.locator('[data-source="adv"] b').innerText(), "500장");
  assert.equal(await thursday.locator('[data-source="blueberry"] b').innerText(), "2장");
  assert.equal(await row("2027-01-01").locator('[data-source="blueberry"] b').innerText(), "1장");
  await p.locator(".clearDays").click();
  assert.equal(await thursday.locator('[data-source="adv"] b').innerText(), "1,000장");
  assert.equal(await thursday.locator('[data-source="blueberry"] b').innerText(), "3장");
  t.diagnostic("12/29 D.Va 10회·자폭 1회·+9.71%, 수량 편집 위치·이월·새로고침·모두 되돌리기 통과");

  await click("무료로");
  const raw = await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
  assert.equal(JSON.parse(raw).stage, 0);
  assert.equal(readInput({ getItem: key => key === STORAGE_KEY ? raw : null }, { date: "2026-12-28", time: "00:00" }).stage, 0);
  await p.reload();
  await ready();
  assert.equal(await p.locator('[id="quick-에픽 던전"]').innerText(), "무료");
  t.diagnostic("무료로 1회 → localStorage.stage 0 → readInput 0 → 새로고침 무료");
  for (const [date, field] of [["2026-12-30", "supply"], ["2026-12-31", "firstSupply"]]) {
    await p.locator('[data-id="start"]').click();
    await p.locator('[name="date"]').fill(date);
    await p.locator('[name="time"]').fill("00:30");
    await click("적용하기");
    await p.locator(".supplyLink").click();
    await p.locator('[name="supply"]').waitFor();
    assert.equal(await active(), field);
    t.diagnostic(date + " 최초 초점 " + field);
    await click("닫기");
  }
});
