import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PASS_REWARDS, planExp as planWithSources } from "../lib/challengers-exp-plan.mjs";
import {
  DVA_HUNT, DVA_UNITS_PER_STAGE, DVA_UNITS_PER_MECH, DVA_FULL_GAUGE, DVA_GAUGE_PER_MECH,
  dvaStageUnit, fieldRaw, sourceSettings, PASS_BOOSTERS, WARMUP_REWARDS, desertSnowHourly, epicDungeon, grandisRegion, observationRewards,
  snowWeekOf, steamBonuses,
} from "../lib/challengers-exp-sources.mjs";
import {
  blueberryRawForLevel, itemConversionRequiredExperience as required, itemConversionRawExperience,
  epicDungeonBaseRaw, monsterParkRawForLevel,
} from "../lib/exp-tables.ts";
import { MOB_BASE_EXP } from "../lib/personal-data.mjs";

const start = "2026-12-17";
const at = (level, exp = 0, date = start) => ({ level, exp, date });
const noPass = { pointsPerWeek: 0 };
const hunt = { huntHalfHours: 4 };
const routine = { ...hunt, parkRuns: 7 };

// 주문 11~14의 독립 시험 40개는 당시의 원천만 켜고 기대값을 유지한다.
const noNewEvents = { snowRush: false, passBoosters: false, dvaHunt: false, whiteArcus: false };
const noNewRoutine = { daily: { grandis: false }, weekly: { epicDungeon: false } };
const planExp = input => planWithSources({
  ...input, routine: { blueberryPerDay: 2, ...input.routine, ...noNewRoutine }, events: noNewEvents,
  // 이 묶음은 옛 손계산의 고정 주간 점수·일반 판만 검산한다. 새 기본 일정은 별도 시험한다.
  pass: input.pass?.pointsPerWeek === 0 ? input.pass : { mode: "weekly", ...input.pass },
  toggles: { ...input.toggles, weeklyQuest: false },
});

// 날짜는 보고서의 손계산에서 고정. 레벨 점프가 목표를 뛰어넘어도 도달로 센다.
const cases = [
  ["사냥만", at(260), { routine: hunt }, 262, "2026-12-29", 13],
  ["몬파만", at(260), { routine: { parkRuns: 7 } }, 262, "2026-12-23", 7],
  ["EXP 패스", at(260), { pass: { expPass: true } }, 262, start, 1],
  ["무료 패스", at(260), { pass: { expPass: false } }, 262, "2027-01-21", 36],
  ["블루베리 24장", at(284), { owned: { blueberry: 24 } }, 285, "2026-12-26", 10],
  ["월드 보너스 끔", at(260), { routine: hunt, toggles: { challengersBonus: false } }, 262, "2027-01-04", 19],
  ["시즌 종료", at(284, 0, "2027-03-17"), { routine: { parkRuns: 1 } }, 285, null, null],
  ["284에서 한 단계", at(284, 95), { owned: { blueberry: 1 } }, 285, start, 1],
  ["하루 두 판", at(264), { owned: { blueberry: 4 } }, 268, "2026-12-18", 2],
  ["사우나 30분", at(260, 90), { owned: { sauna: 1 } }, 262, start, 1],
];
for (const [name, current, options, level, date, days] of cases) {
  test("손계산 · " + name, () => {
    const [actual] = planExp({ current, pass: noPass, ...options, milestones: [level] }).milestones;
    assert.deepEqual(actual, { level, date, days, weeks: days === null ? null : Math.ceil(days / 7),
      ...(date === null ? { reason: "시즌 안에 못 닿음" } : {}) });
  });
}

// 공지 819의 8761~9179행에서 대상 물품 이외의 칸만 '-'로 치환한 재현용 사본.
const snapshot = `
1|-|블루베리 농장 입장권 1개|경험치 4배 쿠폰 (30분) 2개
2|-|VIP 사우나 이용권 2개|-
3|-|블루베리 농장 입장권 1개|-
4|-|상급 EXP 교환권 1,000개|-
5|블루베리 농장 입장권 1개|블루베리 농장 입장권 1개|-
6|-|블루베리 농장 입장권 1개|경험치 4배 쿠폰 (30분) 2개
7|-|VIP 사우나 이용권 2개|-
8|-|블루베리 농장 입장권 1개|-
9|-|상급 EXP 교환권 1,000개|-
10|VIP 사우나 이용권 1개|블루베리 농장 입장권 1개|-
11|-|블루베리 농장 입장권 1개|경험치 4배 쿠폰 (30분) 2개
12|-|VIP 사우나 이용권 2개|-
13|-|블루베리 농장 입장권 1개|-
14|-|상급 EXP 교환권 1,000개|-
15|-|블루베리 농장 입장권 1개|-
16|-|블루베리 농장 입장권 1개|경험치 4배 쿠폰 (30분) 2개
17|-|VIP 사우나 이용권 2개|-
18|-|블루베리 농장 입장권 1개|-
19|-|상급 EXP 교환권 1,000개|-
20|VIP 사우나 이용권 1개|블루베리 농장 입장권 1개|-
21|-|블루베리 농장 입장권 1개|경험치 4배 쿠폰 (30분) 2개
22|상급 EXP 교환권 100개|VIP 사우나 이용권 2개|-
23|-|블루베리 농장 입장권 1개|-
24|-|상급 EXP 교환권 1,000개|-
25|-|블루베리 농장 입장권 1개|-
26|-|블루베리 농장 입장권 2개|경험치 4배 쿠폰 (30분) 2개
27|상급 EXP 교환권 100개|VIP 사우나 이용권 2개|-
28|-|블루베리 농장 입장권 2개|-
29|-|상급 EXP 교환권 1,000개|-
30|상급 EXP 교환권 2,000개|블루베리 농장 입장권 5개|-
`.trim().split("\n").map(row => row.split("|"));

const names = {
  "블루베리 농장 입장권": "blueberry", "VIP 사우나 이용권": "sauna",
  "상급 EXP 교환권": "adv", "경험치 4배 쿠폰 (30분)": "coupon4x",
};
function noticeRows(path) {
  const lines = readFileSync(path, "utf8").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const first = lines.indexOf("프리미엄 지원 물품", lines.indexOf("■ 패스 레벨 보상")) + 1;
  const end = lines.findIndex((line, i) => i >= first && line.startsWith("- EXP 지원 물품은"));
  assert.ok(first > 0);
  assert.equal(end - first, 120);
  return Array.from({ length: 30 }, (_, i) => lines.slice(first + 4 * i, first + 4 * i + 4)
    .map((cell, j) => !j || Object.keys(names).some(name => cell.startsWith(name)) ? cell : "-"));
}

test("공지 원문 30행 × 3열의 레벨·개수와 합계가 일치한다", () => {
  const rows = process.env.NOTICE_819 ? noticeRows(process.env.NOTICE_819) : snapshot;
  assert.deepEqual(rows, snapshot);
  const parsed = { free: {}, exp: {}, premium: {} };
  const sums = { free: {}, exp: {}, premium: {} };
  rows.forEach(([level, ...cells], i) => {
    assert.equal(Number(level), i + 1);
    cells.forEach((cell, j) => {
      if (cell === "-") return;
      const [, name, amount] = cell.match(/^(.+) ([\d,]+)개$/);
      const column = ["free", "exp", "premium"][j];
      const key = names[name];
      const n = Number(amount.replaceAll(",", ""));
      parsed[column][level] = [key, n];
      sums[column][key] = (sums[column][key] ?? 0) + n;
    });
  });
  assert.deepEqual(parsed, PASS_REWARDS);
  assert.deepEqual(sums, {
    free: { blueberry: 1, adv: 2200, sauna: 2 }, exp: { blueberry: 24, adv: 6000, sauna: 12 },
    premium: { coupon4x: 12 },
  });
  for (const expPass of [false, true]) {
    const result = planExp({ current: at(260), pass: { expPass } });
    for (const key of Object.keys(result.remaining)) {
      const total = result.ledger.reduce((sum, row) => sum + row.received[key], 0);
      assert.equal(total, (sums.free[key] ?? 0) + (expPass ? sums.exp[key] ?? 0 : 0));
    }
  }
});

test("하루1소재 X·V, m 및 쿠폰 pct를 조합한 하루 사냥량과 일치한다", () => {
  // 3tf0xb6d29n8v.js: 12000~, 14300~, 15412, 39600~40250, 40577.
  const X = mobs => mobs.reduce((s, a) => s + MOB_BASE_EXP[a.level] * 1.2 * a.count, 0);
  for (const burning of [false, true]) for (const expPass of [false, true]) {
    for (const challengersBonus of [false, true]) for (const coupon4x of [0, 1, 4]) {
      const result = planExp({ current: at(262), routine: hunt, owned: { coupon4x },
        burning, pass: { ...noPass, expPass }, toggles: { challengersBonus } });
      const base = 240 * X([{ level: 262, count: 40 }]);
      const pct = (challengersBonus ? 50 : 0) + (burning ? 20 : 0) + (expPass ? 20 : 0);
      const expected = base * (4 - coupon4x) * (1 + pct / 100)
        + base * coupon4x * (1 + (pct + (4 - 1) * 100) / 100);
      assert.equal(result.ledger[0].sources.hunt, Math.round(expected));
      assert.equal(result.ledger[0].used.coupon4x, coupon4x);
      assert.equal(result.ledger[1].used.coupon4x, 0);
    }
  }
});

test("REC-MAP 26:51~29:10 · 입장 레벨 절대량과 버닝 잔여 EXP", () => {
  const plan = planExp({ current: at(260, 636_864_728_232), burning: true, owned: { blueberry: 1 }, pass: noPass });
  const row = plan.ledger[0];
  assert.equal(required(260), 1_731_919_984_062);
  assert.equal(row.sources.blueberry, 1_229_908_600_800);
  assert.equal(row.level, 262);
  assert.equal(row.exp, 134_853_344_970);
  assert.equal(row.percent.toFixed(3), "7.633");
  assert.equal(plan.evidence.blueberryCarry, "measured");
});

test("주중 시작과 목요일 경계, 과거 보상 중복 금지, 잔여 포인트 및 30 상한", () => {
  const result = planExp({ current: at(260, 0, "2026-12-23"), pass: { level: 27, expPass: true, pointsPerWeek: 150 } });
  assert.deepEqual(result.ledger.slice(0, 3).map(r => [r.passLevel, r.passPoints, r.used.blueberry, r.used.adv]),
    [[28, 2850, 2, 0], [30, 3000, 2, 3000], [30, 3000, 2, 0]]);
  assert.equal(result.ledger[3].used.blueberry, 1);
  assert.equal(result.ledger[8].passPoints, 3000);
  assert.equal(result.ledger[0].used.sauna, 0);
});

test("몬파는 일반 일요일 +50%, 아이템과 몬파에는 사냥 보너스가 없다", () => {
  const { ledger } = planExp({ current: at(284), pass: { ...noPass, expPass: true },
    routine: { parkRuns: 1 }, owned: { sauna: 1, blueberry: 1, adv: 1 } });
  assert.deepEqual(ledger[0].sources, { hunt: 0, park: monsterParkRawForLevel(284),
    sauna: itemConversionRawExperience("sauna", 284) / 2, blueberry: blueberryRawForLevel(284),
    adv: itemConversionRawExperience("adv", 284) });
  assert.equal(ledger[3].sources.park, monsterParkRawForLevel(284) * 1.5);
});

test("교환권 한 장과 사우나 5초 직후에 각각 레벨이 오르면 이후 단가를 갱신한다", () => {
  const current = at(260, required(260) - 1);
  const first = planExp({ current, pass: noPass, owned: { adv: 2 } }).ledger[0];
  assert.equal(first.exp, itemConversionRawExperience("adv", 260) + itemConversionRawExperience("adv", 262) - 1);
  const second = planExp({ current, pass: noPass, owned: { sauna: 1 } }).ledger[0];
  const ticks = itemConversionRawExperience("sauna", 260) + 359 * itemConversionRawExperience("sauna", 262);
  assert.equal(second.exp, Math.floor(ticks / 720) - 1);
  assert.equal(second.sources.sauna, second.exp + 1);
});

test("표의 끝인 300에 닿으면 쓰지 않은 아이템은 남는다", () => {
  for (const key of ["adv", "sauna", "coupon4x"]) {
    const result = planExp({ current: at(299, required(299) - 1), pass: noPass,
      // 291 이상 상급권은 업데이트 818 이후 미확인. 경계 산술용 1 EXP 입력을 명시한다.
      routine: key === "coupon4x" ? hunt : { advRawByLevel: { 299: 1 } }, owned: { [key]: 2 }, milestones: [300] });
    assert.equal(result.milestones[0].days, 1);
    assert.equal(result.remaining[key], 1);
  }
});

test("홀수 시작과 283은 하루1소재 tZ, 284부터 +1, 비버닝은 항상 +1", () => {
  for (const [from, to, burning] of [[261, 263, true], [283, 285, true], [284, 285, true], [261, 262, false]]) {
    const { ledger } = planExp({ current: at(from, 99), owned: { blueberry: 1 }, pass: noPass, burning });
    assert.equal(ledger[0].level, to);
  }
});

test("285 직후 다음 판부터 보류하며, 사용 선택 시 284 절대량으로 나머지 전부 소비", () => {
  const options = { current: at(284), pass: noPass, owned: { blueberry: 24 } };
  assert.equal(planExp(options).remaining.blueberry, 4);
  const result = planExp({ ...options, useBlueberryAfter285: true });
  assert.equal(result.totals.blueberry, 24 * blueberryRawForLevel(284));
  assert.equal(result.remaining.blueberry, 0);
  assert.deepEqual(result.ledger.slice(0, 12).map(row => row.used.blueberry), Array(12).fill(2));
  assert.equal(planExp({ ...options, current: at(284, 99) }).ledger[0].used.blueberry, 1);
});

test("3/18에는 두 시간 안에 아이템만, 버닝과 패스 적립은 3/17에 종료", () => {
  const result = planExp({ current: at(260, 0, "2027-03-18"), routine, owned: { blueberry: 3, sauna: 4 } });
  assert.equal(result.ledger.length, 1);
  const [row] = result.ledger;
  assert.deepEqual(row.used, { blueberry: 2, sauna: 2, adv: 0, coupon4x: 0 });
  assert.equal(row.level, 261);
  assert.equal(row.sources.hunt + row.sources.park + row.passPoints, 0);
  const late = planExp({ current: at(260, 0, "2027-03-19"), routine });
  assert.equal(late.ledger.length, 0);
  assert.ok(late.milestones.every(m => m.date === null));
});

test("토글을 끄면 보유분을 보존하며 이미 넘은 목표는 0일", () => {
  const owned = { coupon4x: 2, adv: 300, sauna: 2, blueberry: 5 };
  const result = planExp({ current: at(270), routine, pass: noPass, owned,
    toggles: { hunt: false, park: false, blueberry: false, adv: false, sauna: false } });
  assert.deepEqual(result.remaining, owned);
  assert.deepEqual(result.milestones[1], { level: 270, date: start, days: 0, weeks: 0 });
  assert.ok(Object.values(result.totals).every(n => n === 0));
});

test("도달일 단조성, 원천별 합과 소비한 레벨 분모의 원 단위 보존", () => {
  for (const expPass of [false, true]) {
    const input = { current: at(262), routine, pass: { expPass } };
    const result = planExp(input);
    assert.deepEqual(planExp(input), result);
    let previous = start;
    for (const goal of result.milestones) {
      assert.ok((goal.date ?? "9999") >= previous);
      previous = goal.date ?? "9999";
    }
    for (const [key, total] of Object.entries(result.totals)) {
      assert.equal(result.ledger.reduce((sum, row) => sum + row.sources[key], 0), total);
    }
    let level = 262;
    let exp = 0;
    for (const row of result.ledger) {
      exp += Object.values(row.sources).reduce((sum, n) => sum + n, 0);
      while (level < row.level) {
        exp -= required(level);
        level += level < 284 ? 2 : 1;
      }
      assert.equal(exp, row.exp);
      assert.ok(exp >= 0 && exp < required(level));
    }
  }
});

test("잘못된 날짜·레벨·보유량·주간 상한·일과는 거부한다", () => {
  for (const options of [{ current: at(259) }, { current: at(260, 0, "2027-02-29") },
    { owned: { adv: -1 } }, { pass: { pointsPerWeek: 501 } }, { routine: { parkRuns: 8 } },
    { current: { ...at(260, 100), expUnit: "percent" } }]) {
    assert.throws(() => planExp({ current: at(260), ...options }), RangeError);
  }
});

test("실측 2%씩 하루 30분이면 260에서 정확히 50일째 262에 닿는다", () => {
  const result = planExp({ current: at(260), milestones: [262], pass: { ...noPass, expPass: true },
    routine: { huntHalfHours: 1, huntPctPer30: 2, extraExpPct: 1000 } });
  assert.deepEqual(result.milestones[0], { level: 262, date: "2027-02-04", days: 50, weeks: 8 });
  assert.equal(result.ledger[0].sources.hunt, 34_638_399_681);
  assert.equal(result.ledger[48].level, 260);
  assert.equal(result.ledger[49].exp, 0);
  assert.ok(result.assumptions.includes("measuredHuntIncludesBonuses"));
});

test("실측 사냥 도중 레벨이 바뀌면 바로 다음 30분부터 동렙 몹 비율로 환산한다", () => {
  const result = planExp({ current: at(260, 99), pass: noPass,
    routine: { huntHalfHours: 2, huntPctPer30: 2 } });
  // 260의 2% + 같은 양 × 1,775,159 / 1,725,461
  assert.equal(result.ledger[0].level, 262);
  assert.equal(result.ledger[0].sources.hunt, 70_274_480_091);
  assert.ok(result.assumptions.includes("measuredHuntScalesWithMobExp"));
  assert.ok(!result.assumptions.includes("sameLevelHuntAtDayStart"));
});

test("실측 4배 쿠폰은 기존 추가율에 300%p를 한 번만 더하며 보유 장수만 쓴다", () => {
  for (const [burning, expPass, challengersBonus, measuredBonusPct, bonus] of [
    [true, true, true, undefined, 90], [false, true, false, undefined, 20],
    [true, false, true, 400, 400], [true, true, true, 0, 0],
  ]) {
    const { ledger } = planExp({ current: at(262), pass: { ...noPass, expPass }, burning,
      toggles: { challengersBonus }, owned: { coupon4x: 1 },
      routine: { huntHalfHours: 2, huntPctPer30: 2, measuredBonusPct, extraExpPct: 500 } });
    // 2% = 1/50. 첫 회에만 +300%p, 날짜별 반올림 없이 누적 분수의 끝에서 한 번 반올림.
    const multiplier = BigInt(100 + bonus);
    const denominator = 50n * multiplier;
    const cumulative = sessions => Number((BigInt(required(262)) * (sessions * multiplier + 300n)
      + denominator / 2n) / denominator);
    assert.equal(ledger[0].sources.hunt, cumulative(2n));
    assert.deepEqual(ledger.slice(0, 2).map(row => row.used.coupon4x), [1, 0]);
    assert.equal(ledger[1].exp, cumulative(4n));
    assert.equal(ledger[1].sources.hunt, cumulative(4n) - cumulative(2n));
  }
});

test("추가 경험치는 일반 사냥에만 합산한다. 몬파·농장·교환권·사우나 두 종류에는 붙지 않는다", () => {
  const first = extraExpPct => planExp({ current: at(284), pass: noPass,
    routine: { huntHalfHours: 1, parkRuns: 1, extraExpPct, saunaHoursPerWeek: 7 },
    owned: { coupon4x: 1, blueberry: 1, sauna: 1, adv: 1 } }).ledger[0].sources;
  const { hunt: normal, ...others } = first(0);
  const { hunt: boosted, ...same } = first(125.5);
  assert.equal(boosted, Math.round(240 * 40 * MOB_BASE_EXP[284] * 1.2 * (100 + 70 + 300 + 125.5) / 100));
  assert.ok(boosted > normal);
  assert.deepEqual(same, others);
  assert.ok(Object.values(others).every(exp => exp > 0));
});

test("주 48시간 구매만으로 262→285 · 번들 원표를 5초씩 독립 합산한다", () => {
  const { sauna } = JSON.parse(readFileSync(new URL("./fixtures/haru-exp-2026-12-17.json", import.meta.url), "utf8"));
  let ticks = 0;
  let exp = 0n;
  for (let level = 262; level < 284; level += 2) {
    const need = BigInt(required(level)) * 720n;
    const rate = BigInt(sauna[level]);
    while (exp < need) {
      exp += rate;
      ticks++;
    }
    exp -= need;
  }
  assert.equal(ticks, 148_182);
  assert.equal(Math.ceil(ticks * 7 / (48 * 720)), 31);
  const rest = Math.floor(31 * 48 * 720 / 7) - ticks;
  const endExp = exp + BigInt(rest) * BigInt(sauna[285]);
  // 비약이 없었던 주문 12의 비교값도 보존한다.
  while (exp < BigInt(required(284)) * 720n) {
    exp += BigInt(sauna[284]);
    ticks++;
  }
  assert.equal(ticks, 196_910);
  assert.equal(Math.ceil(ticks * 7 / (48 * 720)), 40);
  const result = planExp({ current: at(262), pass: noPass, milestones: [],
    routine: { saunaHoursPerWeek: 48 } });
  assert.deepEqual(result.reachBy285, { date: "2027-01-16", days: 31 });
  assert.equal(result.ledger[29].level, 282);
  assert.equal(result.ledger[30].level, 285);
  assert.equal(result.ledger[30].sources.hyperPotion, required(284));
  assert.equal(result.ledger[30].exp, Number(endExp / 720n));
  assert.equal(result.bottleneck, "saunaBought");
  assert.equal(result.totals.sauna, 0);
  assert.equal(result.totals.saunaBought, result.ledger.reduce((sum, row) => sum + row.sources.saunaBought, 0));
  assert.ok(result.assumptions.includes("saunaSeparateFromHunt"));
  assert.ok(result.assumptions.includes("saunaNormalSpeed"));
});

test("목요일에 48시간 충전하고 수요일까지 5초 단위로 고르게 사용한다. 패스권은 별도다", () => {
  const result = planExp({ current: at(262), pass: { expPass: true }, routine: { saunaHoursPerWeek: 48 } });
  const { ledger } = result;
  assert.deepEqual(ledger.slice(0, 8).map(row => row.received.saunaBought), [34560, 0, 0, 0, 0, 0, 0, 34560]);
  assert.deepEqual(ledger.slice(0, 8).map(row => row.used.saunaBought), [4937, 4937, 4937, 4937, 4937, 4937, 4938, 4937]);
  assert.equal(ledger[0].used.sauna, 2);
  assert.equal(ledger[7].used.sauna, 3);
  assert.equal(ledger.reduce((sum, row) => sum + row.used.saunaBought, 0), 13 * 48 * 720);
  assert.equal(ledger.at(-1).received.saunaBought, 0);
  assert.equal(ledger.at(-1).used.saunaBought, 0);
  assert.equal(result.remaining.saunaBought, 0);
});

test("주중 시작·소수 시간·사우나 끄기·300 도달 시 구매 시간 보존", () => {
  const wednesday = planExp({ current: at(262, 0, "2026-12-23"), pass: noPass,
    routine: { saunaHoursPerWeek: 13 / 720 } });
  assert.deepEqual(wednesday.ledger.slice(0, 2).map(r => [r.received.saunaBought, r.used.saunaBought]),
    [[2, 2], [13, 1]]);
  const options = { current: at(299, required(299) - 1), pass: noPass, routine: { saunaHoursPerWeek: 0.5 } };
  const result = planExp(options);
  assert.equal(result.ledger[0].used.saunaBought, 1);
  assert.equal(result.remaining.saunaBought, 359);
  assert.deepEqual(result.reachBy285, { date: start, days: 0 });
  const off = planExp({ ...options, toggles: { sauna: false } });
  assert.equal(off.bottleneck, null);
  assert.equal(off.ledger[0].level, 299);
});

test("262·몬파 7판·EXP 패스 네 조건의 284·285 요약과 최다 기여 원천", () => {
  for (const [huntHalfHours, saunaHoursPerWeek, huntPctPer30, reach, key] of [
    [4, 0, 2, { date: "2027-02-26", days: 72 }, "park"],
    [4, 48, 2, { date: "2027-01-05", days: 20 }, "saunaBought"],
    [8, 0, 2, { date: "2027-02-11", days: 57 }, "park"],
    [8, 48, undefined, { date: "2027-01-04", days: 19 }, "saunaBought"],
  ]) {
    const result = planExp({ current: at(262), pass: { pointsPerWeek: 500, expPass: true },
      routine: { huntPctPer30, huntHalfHours, parkRuns: 7, saunaHoursPerWeek } });
    assert.deepEqual(result.reachBy285, reach);
    assert.equal(result.bottleneck, key);
    assert.equal(result.totals[key], Math.max(...Object.values(result.totals)));
    assert.deepEqual(result.milestones.slice(-2), [284, 285].map(level =>
      ({ level, ...reach, weeks: Math.ceil(reach.days / 7) })));
    assert.equal(result.totals.hyperPotion, required(284));
  }
});

test("실측은 양수, 추가율은 0~1000, 구매는 0~48시간인 유한수만 받는다", () => {
  for (const routine of [{ huntPctPer30: 0 }, { huntPctPer30: -1 }, { huntPctPer30: "2" },
    { huntPctPer30: NaN }, { huntPctPer30: 2, measuredBonusPct: -1 }, { measuredBonusPct: Infinity },
    { extraExpPct: -0.1 }, { extraExpPct: 1000.1 }, { saunaHoursPerWeek: -1 },
    { saunaHoursPerWeek: 48.01 }, { saunaHoursPerWeek: "48" }]) {
    assert.throws(() => planExp({ current: at(260), routine }), RangeError);
  }
});

test("284 이상 시작은 소급 지급 없이 보유분만 사용하고 284 필요량 전체를 더한다", () => {
  for (const level of [284, 285]) {
    const input = { current: at(level), pass: noPass, burning: true };
    const empty = planExp(input);
    assert.equal(empty.ledger.at(-1).level, level);
    assert.equal(empty.totals.hyperPotion ?? 0, 0);
    assert.ok(empty.assumptions.includes("hyperPotionOnlyWhenReached284"));
    const result = planExp({ ...input, owned: { hyperPotion284: 1 } });
    const [row] = result.ledger;
    assert.equal(row.level, 285);
    assert.equal(row.exp, level === 284 ? 0 : required(284));
    assert.equal(row.received.hyperPotion284, 0);
    assert.equal(row.used.hyperPotion284, 1);
    assert.equal(row.sources.hyperPotion, required(284));
    assert.equal(result.totals.hyperPotion, required(284));
    assert.equal(result.remaining.hyperPotion284, 0);
    assert.equal(result.reachBy285.days, level === 284 ? 1 : 0);
    assert.ok(result.assumptions.includes("hyperPotionGivesFullLevel284"));
  }
});

test("282 99.9% 사냥으로 284에 닿자마자 한 번만 지급·사용하고 초과량을 이월한다", () => {
  const result = planExp({ current: at(282, 99.9), routine: { huntHalfHours: 1 },
    pass: noPass, milestones: [284, 285] });
  const [row] = result.ledger;
  assert.deepEqual(result.milestones.map(m => m.date), [start, start]);
  assert.equal(row.level, 285);
  assert.equal(row.received.hyperPotion284, 1);
  assert.equal(row.used.hyperPotion284, 1);
  assert.equal(row.sources.hyperPotion, required(284));
  assert.equal(row.exp, row.sources.hunt - Math.ceil(required(282) / 1000));
  assert.equal(result.totals.hyperPotion, required(284));
  assert.equal(result.remaining.hyperPotion284, 0);
  assert.equal(result.ledger.reduce((sum, day) => sum + day.used.hyperPotion284, 0), 1);
});

test("비버닝 283→284와 버닝 283→285 건너뛰기는 자동 지급하지 않는다", () => {
  for (const burning of [false, true]) {
    const result = planExp({ current: at(283, required(283) - 1), burning, pass: noPass, owned: { adv: 1 } });
    assert.equal(result.ledger[0].level, burning ? 285 : 284);
    assert.equal(result.ledger[0].exp, itemConversionRawExperience("adv", 283) - 1);
    assert.equal(result.totals.hyperPotion ?? 0, 0);
  }
});

test("276에서 279 비약은 일과 전에 277, 버닝이면 278로 올린다", () => {
  for (const burning of [false, true]) {
    const result = planExp({ current: at(276), burning, pass: noPass, owned: { potion279: 1 },
      routine: { parkRuns: 1 } });
    const [row] = result.ledger;
    const level = burning ? 278 : 277;
    assert.equal(row.level, level);
    assert.equal(row.exp, monsterParkRawForLevel(level));
    assert.equal(row.sources.potion279, required(276));
    assert.equal(row.used.potion279, 1);
    assert.equal(result.remaining.potion279, 0);
    assert.ok(result.assumptions.includes("potionsBeforeRoutine"));
    assert.equal(result.assumptions.includes("burningAppliesToPotionLevelUp"), burning);
  }
});

test("269부터 먼저 사용하고 각 상한을 넘은 다음 병은 고정량으로 계산한다", () => {
  for (const [key, cap] of [["potion269", 269], ["potion279", 279]]) {
    const result = planExp({ current: at(cap), pass: noPass, owned: { [key]: 2 } });
    assert.equal(result.ledger[0].level, cap + 2);
    assert.equal(result.ledger[0].exp, itemConversionRawExperience(key, cap + 2));
    assert.equal(result.totals[key], required(cap) + result.ledger[0].exp);
    assert.equal(result.remaining[key], 0);
  }
  const [row] = planExp({ current: at(268), pass: noPass, owned: { potion279: 1, potion269: 1 } }).ledger;
  assert.equal(row.sources.potion269, required(268));
  assert.equal(row.sources.potion279, required(270));
  assert.equal(row.level, 272);
  assert.equal(row.exp, 0);
});

test("일반 비약으로 284에 닿아도 즉시 사용하며 미리 보유한 하이퍼 비약은 중복 지급하지 않는다", () => {
  for (const hyperPotion284 of [0, 1]) {
    const [row] = planExp({ current: at(282, required(282) - 1), pass: noPass,
      owned: { potion279: 1, hyperPotion284, blueberry: 1 } }).ledger;
    assert.equal(row.level, 285);
    assert.equal(row.exp, itemConversionRawExperience("potion279", 282) - 1);
    assert.equal(row.received.hyperPotion284, 1 - hyperPotion284);
    assert.equal(row.used.hyperPotion284, 1);
    assert.equal(row.used.blueberry, 0);
  }
});

test("3/18 02시 전에는 보유분만 쓰며 이후에는 보존한다", () => {
  const owned = { hyperPotion284: 1 };
  const last = "2027-03-18";
  const [row] = planExp({ current: at(283, required(283) - 1, last), owned: { adv: 1 } }).ledger;
  assert.equal(row.level, 284);
  assert.equal(row.sources.hyperPotion ?? 0, 0);
  assert.equal(planExp({ current: at(284, 0, last), owned }).ledger[0].level, 285);
  assert.equal(planExp({ current: at(284, 0, "2027-03-19"), owned }).remaining.hyperPotion284, 1);
});

test("비약 수량은 음이 아닌 정수, 하이퍼 비약은 0 또는 1만 허용한다", () => {
  for (const owned of [{ potion269: -1 }, { potion279: 0.5 }, { hyperPotion284: 2 }, { hyperPotion284: "1" }]) {
    assert.throws(() => planExp({ current: at(284), owned }), RangeError);
  }
});

// 주문 15. 기본값 시험을 제외하면 대상 원천만 켜고, 기대 원량은 공지와 표에서 별도로 계산한다.
function isolated({ current = at(260), daily, weekly, routine, events, ...rest } = {}) {
  return planWithSources({
    current, pass: noPass, burning: false, toggles: { challengersBonus: false },
    routine: { ...routine, daily: { grandis: false, ...daily }, weekly: { epicDungeon: false, ...weekly } },
    events: { ...noNewEvents, ...events }, ...rest,
  });
}
const sum = (result, column, key) => result.ledger.reduce((n, day) => n + (day[column][key] ?? 0), 0);

test("새 계획은 그란디스·에픽·출석을 켜며 판수가 모자란 주간 퀘스트는 주지 않는다", () => {
  const result = planWithSources({ current: at(260), pass: noPass });
  const first = result.ledger[0];
  assert.equal(first.sources.grandis, 62_433_983_505);
  assert.equal(first.sources.epicDungeon, 260_900_000_000);
  assert.equal(first.exp, 323_333_983_505);
  assert.equal(first.sources.bosses ?? 0, 0);
  assert.equal(first.sources.extremePark ?? 0, 0);
  assert.equal(sum(result, "received", "frigidCrystal"), 0);
  assert.equal(sum(result, "received", "booster"), 4 * 10);
  assert.equal(result.ledger.filter(d => d.observation).length, 40);
  assert.equal(sum(result, "sources", "extremePark"), 0);
  assert.equal(result.maplePoints.total, 0);
  assert.equal(result.ledger.filter(row => row.sources.grandis).length, 91);
  assert.equal(result.ledger.filter(row => row.sources.epicDungeon).length, 13);
  assert.ok(result.assumptions.includes("earlyGrandisEstimate"));
});

test("그란디스는 해금한 지역의 하루 합만 지급한다. 아르테리아부터는 정수 합을 쓴다", () => {
  for (const [level, name, amount] of [
    [260, "세르니움", 62_433_983_505], [264, "세르니움", 62_435_100_106],
    [265, "아르크스", 81_805_246_136], [269, "아르크스", 81_806_246_448],
    [270, "오디움", 105_050_542_731], [274, "오디움", 105_046_783_181],
    [275, "도원경", 137_173_830_408], [279, "도원경", 137_172_277_432],
    [280, "아르테리아", 129_794_096_544], [284, "아르테리아", 129_794_096_544],
    [285, "카르시온", 175_429_319_424],
  ]) {
    const plan = isolated({ current: at(level, 0, "2027-03-17"), daily: { grandis: true } });
    assert.equal(grandisRegion(level), name);
    assert.equal(plan.ledger[0].sources.grandis, amount);
    assert.equal(plan.totals.grandis, amount);
    assert.equal(plan.bottleneck, "grandis");
    assert.equal(plan.ledger[1].sources.grandis, 0);
  }
});

test("264 마지막 날의 일퀘로 265가 되면 내일, 먼저 몬파로 넘으면 오늘 아르크스를 포함한다", () => {
  const base = { current: at(264, required(264) - 1), daily: { grandis: true } };
  const [today, tomorrow] = isolated(base).ledger;
  assert.deepEqual([today.level, today.sources.grandis, tomorrow.sources.grandis], [265, 62_435_100_106, 81_805_246_136]);
  const first = isolated({ ...base, routine: { parkRuns: 1 } }).ledger[0];
  assert.equal(first.sources.grandis, 81_805_246_136);
  assert.equal(first.exp, 37_474_604_460 - 1 + 81_805_246_136);
});

test("에픽은 해금된 최상위 한 곳을 기본 보상으로 한 번만 돈다", () => {
  for (const [level, name, raw] of [
    [260, "하이마운틴", 260_900_000_000], [269, "하이마운틴", 328_800_000_000],
    [270, "앵글러 컴퍼니", 554_700_000_000], [279, "앵글러 컴퍼니", 694_050_000_000],
    [280, "악몽선경", 1_039_200_000_000], [285, "악몽선경", 1_228_800_000_000],
    [290, "아우룸 레기스", 2_174_400_000_000],
  ]) {
    const result = isolated({ current: at(level), weekly: { epicDungeon: true } });
    assert.equal(epicDungeon(level), name);
    assert.equal(result.ledger[0].sources.epicDungeon, raw);
    assert.equal(result.ledger[1].sources.epicDungeon, 0);
    assert.equal(result.bottleneck, "epicDungeon");
  }
});

test("주간 퀘스트는 일요일 배율을 받지 않는다. 그 뒤 에픽은 갱신된 레벨로 계산한다", () => {
  const weekly = { parkRunsThisWeek: 5, epicDungeon: true };
  const sunday = isolated({ current: at(260, 0, "2026-12-20"), weekly: { ...weekly, parkRunsThisWeek: 4 },
    routine: { parkRuns: 1 } });
  assert.equal(sunday.ledger[0].sources.extremePark, 265_200_247_559);
  assert.equal(sunday.ledger[0].sources.park, 37_474_604_460 * 1.5);
  const change = isolated({ current: at(279, required(279) - 1), weekly }).ledger[0];
  assert.equal(change.sources.extremePark, 780_224_587_118);
  assert.equal(change.sources.epicDungeon, 1_039_200_000_000);
  assert.equal(change.level, 280);
  const late = isolated({ current: at(285), weekly: { parkRunsThisWeek: 5 } });
  assert.equal(late.ledger[0].sources.extremePark, 1_036_056_075_000);
  assert.equal(late.bottleneck, "extremePark");
});

test("수요일 시작은 그날과 다음 목요일, 완료한 주를 빼도 패스 적립과 다음 주는 유지한다", () => {
  const current = at(260, 0, "2026-12-23");
  const weekly = { epicDungeon: true, extremePark: true, bosses: ["damien-hard", "lotus-hard"] };
  const boss = (3_434_980 + 3_462_860) * 10_000;
  for (const skipWeek of [0, 1]) {
    const r = isolated({ current, weekly: { ...weekly, skipWeek }, routine: { parkRuns: 7 }, pass: { pointsPerWeek: 100 } });
    assert.deepEqual(r.ledger.slice(0, 3).map(d => d.sources.bosses), [skipWeek ? 0 : boss, boss, 0]);
    assert.deepEqual(r.ledger.slice(0, 3).map(d => d.passPoints), [100, 200, 200]);
    for (const name of ["epicDungeon", "extremePark", "bosses"]) {
      assert.equal(r.ledger.filter(d => d.sources[name] > 0).length, 13 - skipWeek);
      assert.equal(r.ledger.at(-1).sources[name], 0);
    }
  }
  const one = isolated({ weekly: { bosses: ["damien-hard"] }, burning: true,
    toggles: { challengersBonus: true }, routine: { extraExpPct: 500 } });
  assert.equal(one.totals.bosses, 13 * 34_349_800_000);
  assert.equal(one.bottleneck, "bosses");
});

test("무료 패스 부스터 6번은 현재 패스 다음 단계부터 지급한다. EXP 패스 구매와 무관하다", () => {
  assert.deepEqual(PASS_BOOSTERS, { 1: 5, 6: 5, 11: 5, 16: 5, 21: 5, 26: 5 });
  if (process.env.NOTICE_819) {
    const notice = readFileSync(process.env.NOTICE_819, "utf8");
    const rows = notice.slice(notice.indexOf("■ 패스 레벨 보상"), notice.indexOf("- EXP 지원 물품은"));
    const pairs = [...rows.matchAll(/(?:^|\n)\s*(\d+)\s+VIP 부스터 (\d+)개/g)].map(m => [m[1], Number(m[2])]);
    assert.deepEqual(Object.fromEntries(pairs), PASS_BOOSTERS);
  }
  for (const expPass of [false, true]) for (const level of [0, 6, 26]) {
    const r = isolated({ pass: { level, expPass }, events: { passBoosters: true } });
    const expected = level === 0 ? 30 : level === 6 ? 20 : 0;
    assert.equal(sum(r, "received", "booster"), expected);
    assert.equal(sum(r, "used", "booster"), expected);
    assert.equal(r.remaining.booster, 0);
  }
});

test("VIP와 얼어붙은 결정은 동레벨 계수 없이 추가율 합산, 혹한은 800 × 190 고정", () => {
  for (const [key, amount] of [
    ["booster", 1_725_461 * 10 * 190 * 2], ["frozenCrystal", 1_725_461 * 10 * 190 * 2],
    ["frigidCrystal", 1_725_461 * 800 * 190],
  ]) {
    const r = isolated({ owned: { [key]: 1 }, burning: true, pass: { ...noPass, expPass: true },
      toggles: { challengersBonus: true }, routine: { extraExpPct: 10 } });
    assert.equal(r.ledger[0].sources[key], amount);
    assert.equal(r.ledger[0].exp, amount);
    assert.equal(r.totals[key], amount);
    assert.equal(r.bottleneck, key);
    assert.equal(r.remaining[key], 0);
    assert.equal(sum(r, "received", key), 0);
    assert.equal(sum(r, "used", key), 1);
  }
});

test("결정·부스터는 매 사용 직전 레벨을 보고 300에서 멈춘다. 사용을 끄면 수량을 남긴다", () => {
  for (const [key, multiple] of [["frigidCrystal", 800], ["frozenCrystal", 10], ["booster", 10]]) {
    const owned = { [key]: 2 };
    const r = isolated({ current: at(260, required(260) - 1), owned });
    assert.equal(r.ledger[0].exp, (1_725_461 + 1_750_290) * multiple * 190 - 1);
    const last = isolated({ current: at(299, required(299) - 1), owned });
    assert.equal(last.ledger[0].level, 300);
    assert.equal(last.remaining[key], 1);
    assert.equal(isolated({ owned, toggles: { [key]: false } }).remaining[key], 2);
  }
});

test("스노우 러시 자동 계산은 30분 9,600마리로 3일째 상자, 4일째 금고를 연다", () => {
  const r = isolated({ routine: { huntHalfHours: 1 }, events: { snowRush: true } });
  assert.deepEqual(r.ledger.slice(0, 8).map(d => [d.received.frozenCrystal, d.received.frigidCrystal]),
    [[0, 0], [0, 0], [10, 0], [0, 1], [0, 0], [0, 0], [0, 0], [0, 0]]);
  assert.equal(sum(r, "received", "frozenCrystal"), 80);
  assert.equal(sum(r, "received", "frigidCrystal"), 8);
  for (const day of r.ledger) for (const key of ["frozenCrystal", "frigidCrystal"]) {
    assert.equal(day.received[key], day.used[key]);
  }
  assert.equal(r.ledger[2].sources.frozenCrystal, 10 * 1_725_461 * 10 * 190);
  assert.equal(r.ledger[3].sources.frigidCrystal, 1_725_461 * 800 * 190);
  const wed = isolated({ current: at(260, 0, "2026-12-23"), routine: { huntHalfHours: 2 },
    events: { snowRush: true } });
  assert.deepEqual(wed.ledger.slice(0, 3).map(d => d.used.frigidCrystal), [0, 0, 1]);
});

test("2/11에 마지막 지도는 이어지고 일반 주간은 초기화된다. 2/18에는 새 결정이 없다", () => {
  const current = at(260, 0, "2027-02-04");
  const r = isolated({ current, weekly: { epicDungeon: true }, events: { snowRush: { weeklyFrozen: 3, weeklyFrigid: 1 } } });
  for (const [i, map, amount] of [[0, 8, 3], [7, 8, 0], [14, 0, 0]]) {
    const day = r.ledger[i];
    assert.equal(snowWeekOf(day.date), map);
    assert.equal(day.received.frozenCrystal, amount);
    assert.ok(day.sources.epicDungeon > 0);
  }
  assert.equal(sum(r, "used", "frigidCrystal"), 1);
  const carry = isolated({ current: at(260, 0, "2027-02-10"), routine: { huntHalfHours: 2 },
    events: { snowRush: true } });
  assert.equal(carry.ledger[1].date, "2027-02-11");
  assert.equal(carry.ledger[1].received.frigidCrystal, 1);
  assert.equal(sum(carry, "received", "frigidCrystal"), 1);
  const skip = isolated({ current, events: { snowRush: { weeklyFrozen: 10, weeklyFrigid: 1, skipWeek: 8 } },
    owned: { frozenCrystal: 2 } });
  assert.equal(sum(skip, "used", "frozenCrystal"), 2);
  assert.equal(sum(skip, "received", "frozenCrystal"), 0);
});

test("목요일을 지나도 화면에 남은 완료 표시는 현재 주와 지도에만 적용한다", () => {
  function open(date) {
    return isolated({ current: at(260, 0, date), daily: { desertSnowHours: 1 },
      weekly: { epicDungeon: true, skipWeek: 8 }, events: { steamEngine: true,
        whiteArcus: { completed: 35, week: 8, thisWeek: 5 }, snowRush: { weeklyFrozen: 5, skipWeek: 8 } } });
  }
  const wed = open("2027-02-10");
  assert.ok(wed.assumptions.includes("weeklyAlreadyDone"));
  assert.ok(wed.assumptions.includes("snowAlreadyDone"));
  assert.equal(wed.ledger[0].sources.epicDungeon, 0);
  const thu = open("2027-02-11");
  assert.ok(!thu.assumptions.includes("weeklyAlreadyDone"));
  assert.ok(thu.assumptions.includes("snowAlreadyDone"));
  assert.ok(thu.ledger[0].sources.epicDungeon > 0);
  assert.equal(thu.ledger[0].observation, 36);
  assert.equal(sum(thu, "received", "frozenCrystal"), 0);
  const ended = open("2027-02-18");
  for (const key of ["weeklyAlreadyDone", "snowAlreadyDone", "manualSnowRush", "lastSnowMap",
    "steamTuning", "whiteArcusProgress", "desertSnowSeparate"]) assert.ok(!ended.assumptions.includes(key), key);
});

test("3/18 새벽의 VIP 부스터는 월드 효과만 남는다. 120억 부족하면 보너스 만료로 285에 못 닿는다", () => {
  const testDay = (date, time, routine) => isolated({
    current: { ...at(284, 49_263_453_722_414 - 12_000_000_000, date), time },
    burning: true, pass: { ...noPass, expPass: true }, toggles: { challengersBonus: true },
    owned: { booster: 1 }, routine,
  });
  const base = 3_614_278 * 10 * 190;
  for (const routine of [{}, { huntPctPer30: 2 }]) {
    const before = testDay("2027-03-17", "23:50", routine);
    assert.equal(before.totals.booster, base * 190 / 100);
    assert.equal(before.reachBy285.date, "2027-03-17");
    const after = testDay("2027-03-18", "01:55", routine);
    assert.equal(after.totals.booster, base * 150 / 100);
    assert.equal(after.reachBy285, null);
    const pastEnd = testDay("2027-03-18", "02:00", routine);
    assert.equal(pastEnd.totals.booster, 0);
    assert.equal(pastEnd.remaining.booster, 1);
  }
  for (const routine of [{ extraExpPct: 30 }, { huntPctPer30: 2, measuredBonusPct: 120 }]) {
    assert.equal(testDay("2027-03-18", "01:55", routine).totals.booster, base * 180 / 100);
  }
});

test("폭실리언 두 결정은 2/18 02:00 전에 100초를 마칠 수 있는 수량만 쓴다", () => {
  const owned = { frigidCrystal: 1, frozenCrystal: 80, booster: 1 };
  for (const [time, frigid, frozen] of [["00:00", 1, 71], ["01:56:40", 1, 1], ["01:58:20", 1, 0],
    ["01:58:21", 0, 0], ["01:59:59", 0, 0],
    ["02:00", 0, 0], ["02:00:01", 0, 0], ["12:00", 0, 0]]) {
    const r = isolated({ current: { ...at(260, 0, "2027-02-18"), time }, owned });
    assert.equal(sum(r, "used", "frigidCrystal"), frigid);
    assert.equal(sum(r, "used", "frozenCrystal"), frozen);
    assert.equal(r.remaining.frozenCrystal, 80 - frozen);
    assert.equal(r.remaining.frigidCrystal, 1 - frigid);
    assert.equal(r.ledger[0].used.booster, 1);
  }
  const later = isolated({ current: at(260, 0, "2027-02-19"), owned });
  assert.equal(later.totals.frigidCrystal + later.totals.frozenCrystal, 0);
  assert.equal(later.remaining.frozenCrystal, 80);
  assert.equal(later.remaining.frigidCrystal, 1);
});

test("러스티 튜닝은 몬파·주간 퀘스트, 그란디스, 에픽의 해당 단계만 더하고 일요일은 합산한다", () => {
  for (const [day, park, grandis, epic] of [
    ["2026-12-17", 30, 0, 0], ["2026-12-23", 30, 0, 0], ["2026-12-24", 30, 30, 0],
    ["2026-12-30", 30, 30, 0], ["2026-12-31", 30, 30, 130], ["2027-01-27", 30, 30, 130],
    ["2027-01-28", 40, 30, 130], ["2027-02-03", 40, 30, 130], ["2027-02-04", 40, 30, 170],
    ["2027-02-17", 40, 30, 170], ["2027-02-18", 0, 0, 0],
  ]) assert.deepEqual(steamBonuses(day, true), { park, grandis, epic });
  const r = isolated({ current: at(285, 0, "2027-02-07"), events: { steamEngine: true },
    routine: { parkRuns: 1, extraExpPct: 300 }, daily: { grandis: true },
    weekly: { parkRunsThisWeek: 4, epicDungeon: true } });
  const first = r.ledger[0].sources;
  assert.equal(first.park, 156_017_856_000 * 19 / 10);
  assert.equal(first.extremePark, 1_036_056_075_000 * 14 / 10);
  assert.equal(first.grandis, Math.round(175_429_319_424 * 13 / 10));
  assert.equal(first.epicDungeon, 1_228_800_000_000 * 27 / 10);
  assert.equal(r.ledger[11].sources.park, 156_017_856_000);
});

test("화이트 아르크스는 목요일마다 5회, 최대 40회다. 20·40회에 각 비약을 한 병만 받는다", () => {
  const r = isolated({ events: { whiteArcus: true } });
  assert.deepEqual(r.ledger.slice(0, 8).map(d => d.observation), [1, 2, 3, 4, 5, 0, 0, 6]);
  const expected = { sauna: 8, adv: 6000, booster: 40, potion269: 1, potion279: 1, coupon3x: 0 };
  for (const [key, total] of Object.entries(expected)) {
    assert.equal(sum(r, "received", key), total, key);
    assert.equal(sum(r, "used", key), total, key);
  }
  for (const [key, days] of [
    ["sauna", [2, 7, 12, 17, 22, 27, 32, 37]], ["booster", [6, 16, 26, 36]],
    ["adv", [11, 21, 31]], ["potion269", [20]], ["potion279", [40]],
  ]) assert.deepEqual(r.ledger.filter(d => d.received[key]).map(d => d.observation), days);
  assert.equal(r.ledger.find(d => d.observation === 20).date, "2027-01-11");
  assert.equal(r.ledger.find(d => d.observation === 40).date, "2027-02-08");
  assert.equal(r.ledger[1].sources.sauna, 347_507_845_400 / 2);
  assert.equal(r.ledger[7].sources.booster, 10 * 1_725_461 * 10 * 190);
  assert.equal(r.ledger[14].sources.adv, 2000 * 388_229_000);
});

test("이미 받은 관측은 건너뛰고, 마지막 날 이후에 새 보상을 지급하지 않는다", () => {
  const r = isolated({ current: at(260, 0, "2027-02-10"),
    events: { whiteArcus: { completed: 39, thisWeek: 5 } } });
  assert.deepEqual(r.ledger.slice(0, 3).map(d => d.observation), [0, 40, 0]);
  assert.equal(sum(r, "received", "potion269"), 0);
  assert.equal(sum(r, "received", "potion279"), 1);
  assert.equal(r.ledger[1].sources.potion279, 1_731_919_984_062);
  const end = isolated({ current: at(260, 0, "2027-02-17"), events: { whiteArcus: { completed: 10 } } });
  assert.equal(end.ledger[0].sources.adv, 2000 * 388_229_000);
  assert.equal(sum(end, "received", "sauna"), 0);
  assert.equal(end.ledger.filter(d => d.observation > 0).length, 1);
});

test("관측 3배 쿠폰은 선택할 때만 사냥에 쓴다. 4배와 겹치지 않고 2/18 새벽에 만료된다", () => {
  const opts = { routine: { huntHalfHours: 2 }, events: { whiteArcus: { useCoupons: true } },
    owned: { coupon4x: 1 }, current: at(260, 0, "2027-02-17") };
  const r = isolated(opts);
  const first = r.ledger[0];
  assert.deepEqual([first.received.coupon3x, first.used.coupon4x, first.used.coupon3x], [3, 1, 1]);
  const raw = 1_725_461 * 40 * 240 * 12 / 10;
  assert.equal(first.sources.hunt, raw * (4 + 3));
  assert.equal(r.ledger[1].used.coupon3x, 2);
  assert.equal(r.ledger[2].sources.hunt, raw * 2);
  const one = isolated({ ...opts, routine: { huntHalfHours: 1, huntPctPer30: 2 } });
  assert.equal(one.ledger[1].used.coupon3x, 1);
  assert.equal(one.ledger[2].used.coupon3x, 0);
  assert.equal(one.remaining.coupon3x, 2);
  assert.equal(one.ledger[1].exp, Math.round(1_731_919_984_062 * 0.02 * (4 + 3)));
});

test("워밍업은 신규 캐릭터의 선택한 미수령분만 첫날 준다. 보스 정규 격파와 중복 추론하지 않는다", () => {
  const missions = Object.keys(WARMUP_REWARDS);
  const receive = (newCharacter, selected = missions, current = at(260)) =>
    isolated({ current, events: { warmup: { newCharacter, missions: selected } } });
  const all = receive(true);
  for (const [key, count] of [["coupon4x", 8], ["booster", 40], ["sauna", 4]]) {
    assert.equal(all.ledger[0].received[key], count);
    assert.equal(sum(all, "received", key), count);
    assert.equal(sum(receive(false), "received", key), 0);
    assert.equal(sum(receive(true, missions, at(260, 0, "2027-03-18")), "received", key), 0);
  }
  assert.equal(all.remaining.coupon4x, 8);
  assert.equal(all.totals.booster, 40 * 1_725_461 * 10 * 190);
  assert.equal(all.totals.sauna, 2 * 347_507_845_400);
  const selected = receive(true, ["fifth", "fifth", "lucid"]);
  assert.equal(selected.remaining.coupon4x, 2);
  assert.equal(sum(selected, "received", "booster"), 10);
  assert.equal(sum(selected, "received", "sauna"), 2);
  assert.equal(selected.totals.bosses ?? 0, 0);
});

test("사막의 함박눈은 주 5시간 후에도 EXP를 주며 5초 사이에 레벨이 오르면 다음 단가를 읽는다", () => {
  const r = isolated({ current: at(260, 0, "2027-02-17"), daily: { desertSnowHours: 6 } });
  assert.equal(r.totals.desertSnow, 6 * 6_729_297_900);
  assert.equal(r.ledger[1].sources.desertSnow, 0);
  assert.equal(r.bottleneck, "desertSnow");
  const boundary = isolated({ current: at(260, required(260) - 1), daily: { desertSnowHours: 2 / 720 } });
  assert.equal(boundary.ledger[0].exp, Math.floor((6_729_297_900 + 6_826_131_000) / 720) - 1);
});

test("새 수량·날짜·주간 선택을 잘못 적은 경우 조용히 경험치를 더하지 않는다", () => {
  for (const data of [
    { owned: { booster: 0.5 } }, { owned: { frigidCrystal: -2 } }, { owned: { frozenCrystal: "2" } },
    { daily: { grandis: 1 } }, { daily: { desertSnowHours: 24.1 } }, { weekly: { skipWeek: 14 } },
    { weekly: { bosses: ["invalid"] } }, { weekly: { bosses: "lotus-hard" } },
    { weekly: { bosses: ["lotus-hard", "lotus-extreme"] } }, { weekly: { bosses: ["damien-hard", "damien-hard"] } },
    { events: { snowRush: { weeklyFrozen: 11 } } }, { events: { snowRush: { weeklyFrigid: 2 } } },
    { events: { whiteArcus: { completed: 41 } } }, { events: { whiteArcus: { completed: 4, thisWeek: 5 } } },
    { events: { warmup: { newCharacter: true, missions: ["constructor"] } } },
    { current: { ...at(260), time: "24:00" } }, { current: { ...at(260), time: "01:60" } },
  ]) assert.throws(() => isolated(data), RangeError);
});

test("모든 원천을 섞어도 버닝·하이퍼·사우나 소수 EXP와 재고가 매일 보존되고 입력은 그대로다", () => {
  const input = {
    current: at(262), pass: { expPass: true }, owned: { frigidCrystal: 1, frozenCrystal: 2, booster: 3, adv: 5 },
    routine: { ...routine, huntPctPer30: 2, saunaHoursPerWeek: 48,
      daily: { desertSnowHours: 0.5 }, weekly: { extremePark: true, bosses: ["lotus-hard"] } },
    events: { steamEngine: true, whiteArcus: { useCoupons: true },
      warmup: { newCharacter: true, missions: Object.keys(WARMUP_REWARDS) } },
  };
  const copy = structuredClone(input);
  const r = planWithSources(input);
  assert.deepEqual(input, copy);
  assert.deepEqual(planWithSources(input), r);
  let level = 262, exp = 0;
  const stock = { ...input.owned };
  for (const row of r.ledger) {
    for (const key in r.remaining) {
      stock[key] = (stock[key] ?? 0) + row.received[key] - row.used[key];
      assert.ok(Number.isSafeInteger(stock[key]) && stock[key] >= 0);
    }
    exp += Object.values(row.sources).reduce((sum, n) => sum + n, 0);
    while (level < row.level) {
      exp -= required(level);
      level += level < 284 && row.date <= "2027-03-17" ? 2 : 1;
    }
    assert.equal(level, row.level);
    assert.equal(exp, row.exp);
    assert.ok(exp >= 0 && exp < required(level));
  }
  assert.deepEqual(stock, r.remaining);
  for (const [key, amount] of Object.entries(r.totals)) {
    assert.ok(amount > 0, key);
    assert.equal(sum(r, "sources", key), amount);
  }
  assert.equal(r.totals[r.bottleneck], Math.max(...Object.values(r.totals)));
  assert.equal(sum(r, "used", "hyperPotion284"), 1);
  assert.equal(sum(r, "received", "booster"), 30 + 40 + 40);
});

test("262 대표 조건에서 출석과 하루 7판 중 주간 보상을 포함한 도달일을 독립 계산과 대조한다", () => {
  // 독립.mjs 단계 6 (두 판 예산·균등 사우나). 285 도달일 전날까지 비교한다.
  for (const [saunaHoursPerWeek, date, days] of [[0, "2027-01-28", 43], [48, "2027-01-03", 18]]) {
    const r = planWithSources({ current: at(262), routine: { ...routine, blueberryPerDay: 2, huntPctPer30: 2, saunaHoursPerWeek },
      pass: { mode: "missions", expPass: true, pointsPerWeek: 500 }, events: { dvaHunt: false } });
    assert.deepEqual(r.reachBy285, { date, days });
    assert.equal(r.ledger[0].observation, 1);
    assert.equal(r.ledger[0].sources.extremePark, 267_239_351_610);
    assert.equal(r.ledger[0].passPoints, 500);
    assert.ok(r.ledger[days - 2].level < 284);
    assert.equal(r.ledger[days - 1].level, 285);
    assert.equal(r.ledger[days - 1].sources.hyperPotion, 49_263_453_722_414);
  }
});

test("D.Va · 조건부 미사일을 포함한 단가와 게이지가 모두 정수다", () => {
  assert.ok(Object.isFrozen(DVA_HUNT));
  assert.deepEqual([DVA_HUNT.killsPerMech, DVA_HUNT.mechsPerDay, DVA_HUNT.bombsPerDay], [500, 10, 1]);
  assert.deepEqual([DVA_UNITS_PER_STAGE, DVA_UNITS_PER_MECH, DVA_FULL_GAUGE, DVA_GAUGE_PER_MECH], [25, 37, 1000, 148]);
  for (const mobs of Object.values(DVA_HUNT.mobs)) assert.ok(Number.isInteger(mobs / DVA_UNITS_PER_STAGE));
  for (let level = 260; level <= 299; level++) {
    assert.ok(Number.isSafeInteger(dvaStageUnit(level)));
    assert.equal(dvaStageUnit(level), MOB_BASE_EXP[level] * (level < 280 ? 120 : 168));
  }
});

test("D.Va · 테스트월드와 본서버 화면의 메카 한 단계·자폭 9건은 상대오차가 1e-7 미만이다", () => {
  for (const [level, mob, stage, bomb] of [
    [210, 248_003, 744_009_030],
    [220, 309_470, 928_410_040, 9_284_100_370],
    [266, 2_085_219, 6_255_657_250, 62_556_572_490],
    [274, 2_582_906, 7_748_718_310],
    [280, 3_436_027, 14_431_313_970],
    [297, 5_781_080, 24_280_536_960, 242_805_369_650],
  ]) {
    // 플래너 표가 시작하는 260 미만은 실측 당시의 몬스터 경험치를 직접 넣는다.
    if (level >= 260) assert.equal(MOB_BASE_EXP[level], mob);
    const raw = dvaStageUnit(level, level < 260 ? mob : undefined) * DVA_UNITS_PER_STAGE;
    assert.ok(Math.abs(raw - stage) / stage < 1e-7, level + " 메카");
    if (bomb) assert.ok(Math.abs(raw * DVA_HUNT.bombStages - bomb) / bomb < 1e-7, level + " 자폭");
  }
});

const dvaPlan = (dvaHunt, options = {}) => isolated({
  current: at(297), routine: { huntHalfHours: 1, blueberryPerDay: 2 }, events: { dvaHunt }, ...options,
});

test("D.Va · 1월 20일 사냥 30분, 메카 10회와 자폭 1회 손계산과 종료일", () => {
  const r = dvaPlan(undefined, { current: at(297, 0, "2027-01-20") });
  const [last, after] = r.ledger;
  assert.equal(last.level, 297);
  assert.equal(last.sources.hunt, 66_598_041_600);
  assert.equal(last.sources.dvaMech, 359_351_932_800);
  assert.equal(last.sources.dvaBomb, 242_805_360_000);
  assert.equal(last.exp, 668_755_334_400);
  assert.equal(after.date, "2027-01-21");
  for (const key of ["dvaMech", "dvaBomb"]) {
    assert.equal(after.sources[key], 0);
    assert.equal(r.totals[key], last.sources[key]);
    assert.equal(r.evidence[key], "measured");
  }
  assert.equal(r.evidence.dvaRules, "official");
  assert.ok(r.assumptions.includes("dvaHunt") && r.assumptions.includes("dvaBomb"));
  const late = { current: at(297, 0, "2027-01-21") };
  assert.deepEqual(dvaPlan(true, late), dvaPlan(false, late));
});

test("D.Va · 가동·자폭 사이에 279→280을 넘으면 다음 지급부터 새 단가로 바꾼다", () => {
  const huntExp = 35_247_928_320;
  const low = 3_059_716 * 120, high = 3_436_027 * 168;
  // 한 번의 가동이 끝난 뒤만 자폭 가능하다. 누적 단계 분포의 생성함수로
  // i번째에 처음 10단계 이상이 될 확률을 구한다. 첫날은 자폭 잔량이 한 번이다.
  let distribution = [1], total = 0;
  const mass = [];
  for (let i = 1; i <= 10; i++) {
    const next = Array(3 * i + 1).fill(0);
    distribution.forEach((weight, j) => {
      for (const [n, p] of [[1, 15], [2, 8], [3, 2]]) next[j + n] += weight * p;
    });
    distribution = next;
    const charged = next.slice(10).reduce((s, n) => s + n, 0) / 25 ** i;
    mass.push(charged - total);
    total = charged;
  }
  assert.equal(total, 1);
  for (const units of [0, 73, 370]) {
    const current = at(279, required(279) - huntExp - low * units);
    const [day] = dvaPlan(true, { current, owned: { frigidCrystal: 1, booster: 1 } }).ledger;
    assert.equal(day.level, 280);
    assert.equal(day.sources.hunt, huntExp);
    let mech = 0, bomb = 0;
    const unit = () => mech + Math.round(bomb) < low * units ? low : high;
    for (const p of mass) {
      mech += 37 * unit();
      bomb += 250 * unit() * p;
    }
    assert.equal(day.sources.dvaMech, mech);
    assert.equal(day.sources.dvaBomb, Math.round(bomb));
    assert.equal(day.quantities.dvaMech, 10);
    assert.ok(Math.abs(day.quantities.dvaBomb - 1) < 1e-12);
    assert.equal(day.sources.frigidCrystal, fieldRaw("frigidCrystal", 280, 0));
    assert.equal(day.sources.booster, fieldRaw("booster", 280, 0));
  }
});

test("D.Va · 초기 게이지 0이면 가동이 필요하고, 자폭 뒤 다음 가동과 미사용 횟수를 이월한다", () => {
  for (const r of [dvaPlan(true, { routine: { huntHalfHours: 0 } }), dvaPlan(true, { toggles: { hunt: false } }),
    dvaPlan({ mechs: 0, bombs: 1 })]) {
    assert.equal(r.totals.dvaMech, 0);
    assert.equal(r.totals.dvaBomb, 0);
  }
  const five = dvaPlan({ mechs: 5 });
  // 독립.mjs의 297레벨·매일 5회·6일. 5회 후 10단계 이상 확률은 7.954432%.
  assert.ok(Math.abs(five.ledger[0].quantities.dvaBomb - 0.07954432) < 1e-12);
  assert.equal(five.ledger[0].dva.bombsLeft, 1 - 0.07954432);
  assert.deepEqual(five.ledger.slice(0, 6).map(day => day.sources.dvaBomb),
    [19_313_787_254, 225_379_180_788, 199_204_366_378, 136_917_804_395, 175_114_804_099, 189_960_548_963]);
  assert.equal(five.ledger[0].sources.dvaMech, 179_675_966_400);
  const noBomb = dvaPlan({ bombs: 0 });
  assert.equal(noBomb.totals.dvaBomb, 0);
  assert.ok(noBomb.totals.dvaMech > 0 && !noBomb.assumptions.includes("dvaBomb"));
});

test("D.Va · 추가율·버닝·패스·월드 효과와 3배·4배 쿠폰은 사냥에만 붙는다", () => {
  const plain = dvaPlan(true, { routine: { huntHalfHours: 2 } }).ledger[0];
  const boosted = dvaPlan(true, {
    routine: { huntHalfHours: 2, extraExpPct: 1000 }, burning: true, pass: { ...noPass, expPass: true },
    toggles: { challengersBonus: true }, owned: { coupon4x: 1 },
    events: { ...noNewEvents, dvaHunt: true, whiteArcus: { useCoupons: true } },
  }).ledger[0];
  assert.ok(boosted.sources.hunt > plain.sources.hunt);
  assert.equal(boosted.used.coupon3x, 1);
  assert.equal(boosted.used.coupon4x, 1);
  assert.equal(boosted.sources.dvaMech, plain.sources.dvaMech);
  assert.equal(boosted.sources.dvaBomb, plain.sources.dvaBomb);
});

test("D.Va · 끄면 기존 원장·합계·가정만 남고 직접 호출의 잘못된 설정은 거절한다", () => {
  const off = dvaPlan(false);
  assert.deepEqual(dvaPlan({ enabled: false, mechs: 3 }), off);
  assert.deepEqual(off, planExp({ current: at(297), pass: noPass, burning: false,
    routine: { huntHalfHours: 1 }, toggles: { challengersBonus: false } }));
  assert.ok(!off.assumptions.some(key => key.startsWith("dva")));
  for (const key of ["dvaMech", "dvaBomb"]) {
    assert.ok(!(key in off.totals) && off.ledger.every(day => !(key in day.sources)));
  }
  assert.deepEqual(sourceSettings({}, true).events.dvaHunt, { enabled: true, mechs: 10, bombs: 1 });
  for (const bad of [null, [], 1, { enabled: 1 }, { mechs: -1 }, { mechs: 11 }, { mechs: 1.5 },
    { bombs: -1 }, { bombs: 2 }, { bombs: 0.5 }, { bombs: "1" }]) {
    assert.throws(() => dvaPlan(bad), /invalidExpSource/);
  }
});

// 일반 실행은 위 손계산과 저장소 표만 읽는다. 사본 경로를 주면 원문을 실행하지 않고 직접 읽는다.
if (process.env.NOTICE_819) test("공지 819의 관측 40행·워밍업 6개 미션·발굴 조건과 일치한다", () => {
  const n = readFileSync(process.env.NOTICE_819, "utf8");
  const obs = n.slice(n.indexOf("관측 보상 수령 횟수", n.indexOf("관측 패스에서")), n.indexOf("※ 관측 보상은"))
    .split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(3);
  assert.equal(obs.length, 120);
  const rewards = { "VIP 부스터": "booster", "VIP 사우나 이용권": "sauna", "상급 EXP 교환권": "adv",
    "성장의 비약 (200~269)": "potion269", "성장의 비약 (200~279)": "potion279" };
  for (let i = 0; i < obs.length; i += 3) {
    const key = rewards[obs[i + 1]];
    assert.equal(Number(obs[i]), i / 3 + 1);
    assert.deepEqual(observationRewards(i / 3 + 1), key ? { [key]: Number(obs[i + 2]) } : {});
  }
  const missionNames = ["캐릭터 최초 생성 완료", "5차 전직 완료", "250레벨 달성", "6차 전직 완료",
    "벨룸 (카오스) 1인 격파", "루시드 (이지) 1인 격파", "모든 미션 완료"];
  const section = n.slice(n.indexOf("■ 워밍업 챌린지 미션 보상"));
  const fields = { ...rewards, "경험치 4배 쿠폰 (30분)": "coupon4x" };
  for (const [i, value] of Object.values(WARMUP_REWARDS).entries()) {
    const part = section.slice(section.indexOf(missionNames[i]), section.indexOf(missionNames[i + 1]));
    const cells = part.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const tally = {};
    for (const [j, cell] of cells.entries()) if (fields[cell]) tally[fields[cell]] = Number(cells[j + 1]);
    assert.deepEqual(tally, value);
  }
  assert.match(n, /무역상단의 금고\s+20\s+혹한의 폭실리언 결정\s+1\s+무역상단의 상자\s+1\s+얼어붙은 폭실리언 결정\s+1/);
  assert.match(n, /8주 차 러스티의 주간 의뢰는 2027년 2월 11일\(목\) 오전 0시에 초기화되지 않고/);
  assert.match(n, /혹한의 폭실리언 결정은 월드 내[^\n]*2027년 2월 18일\(목\) 오전 2시까지/);
});

if (process.env.HARU_15) test("번들 원표 4종을 260~299에서 대조한다. 결정과 VIP의 차이도 확인한다", () => {
  const b = readFileSync(process.env.HARU_15, "utf8");
  const table = (index, stop) => Object.fromEntries([...b.slice(index, b.indexOf(stop, index))
    .matchAll(/(\d{3}):(?:\{stage0:)?(0x[\da-f]+|[\de]+)/g)].map(m => [m[1], Number(m[2])]));
  const mob = table(6967, "}");
  const park = [...b.slice(15646, 15785).matchAll(/:(0x[\da-f]+|[\de]+)/g)].map(m => Number(m[1]));
  const epic = [23929, 28424, 32648, 36173].map(start => table(start, "}}"));
  const snow = table(106051, "}");
  for (let level = 260; level < 300; level++) {
    assert.equal(MOB_BASE_EXP[level], mob[level]);
    assert.equal(monsterParkRawForLevel(level), park[Math.floor((level - 260) / 5)]);
    assert.equal(epicDungeonBaseRaw(level), epic[Math.floor((level - 260) / 10)][level]);
    assert.equal(desertSnowHourly(level), snow[level]);
  }
  assert.match(b.slice(39218, 39390), /mobRate\*190.*혹한의 폭실리언 결정.*mobRate:800.*takesExpBonus:!1/);
  assert.match(b.slice(198277, 198410), /VIP 부스터.*mobRate:10,takesExpBonus:!0/);
  assert.match(b.slice(231980, 232090), /얼어붙은 폭실리언 결정.*VIP·HEXA 부스터와 같은 값/);
});
