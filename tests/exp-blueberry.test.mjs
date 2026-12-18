import assert from "node:assert/strict";
import test from "node:test";
import haru from "./fixtures/haru-exp-2026-12-17.json" with { type: "json" };
import {
  BLUEBERRY_MOBS, blueberryRawForLevel, createMainContext, efficiency,
  itemConversionPercent, POST_290_EFFICIENCY_RAW, WEEKLY_CONTENT_RAW,
} from "../lib/exp-tables.ts";
import { defaultMainInput, simulateMain } from "../lib/main-planner.mjs";
import { MOB_BASE_EXP } from "../lib/personal-data.mjs";

const ctx = createMainContext();

test("블루베리 한 장이 테섭 280·282·284 실측에서 0.005%p 이내다", () => {
  for (const [level, measured] of [[280, 7.279], [282, 6.171], [284, 5.230]]) {
    const actual = itemConversionPercent("blue", level);
    assert.ok(Math.abs(actual - measured) <= 0.005, `${level}레벨 ${actual}%`);
  }
});

test("블루베리 262레벨은 하루1소재 제작자 실측 71.6%에서 0.1%p 이내다", () => {
  assert.ok(Math.abs(itemConversionPercent("blue", 262) - 71.6) <= 0.1);
});

test("블루베리는 260~284에서 동렙몹 712,800마리이며 285~299에서 284 절대량을 유지한다", () => {
  assert.equal(BLUEBERRY_MOBS, 712_800);
  for (let level = 260; level <= 299; level++) {
    const raw = blueberryRawForLevel(level);
    if (level <= 284) assert.equal(raw / MOB_BASE_EXP[level], 712_800, String(level));
    else assert.equal(raw, blueberryRawForLevel(284), String(level));
    assert.equal(raw, haru.blue[level], String(level));
    assert.equal(ctx.itemRaw("blue", level), raw);
    assert.equal(efficiency[level].blue, raw / ctx.reqRaw(level) * 100);
    if (level >= 291) assert.equal(POST_290_EFFICIENCY_RAW[level].blue, raw);
  }
});

test("VIP 사우나 1시간은 260~299 전부 하루1소재 12/17 배포본 l과 같다", () => {
  for (let level = 260; level <= 299; level++) {
    const hourly = haru.sauna[level];
    assert.equal(ctx.itemRaw("sauna", level), hourly, String(level));
    assert.equal(efficiency[level].sauna, hourly / ctx.reqRaw(level) * 100);
    if (level >= 285 && level <= 290) assert.equal(WEEKLY_CONTENT_RAW[level].sauna, hourly);
    if (level >= 291) assert.equal(POST_290_EFFICIENCY_RAW[level].sauna, hourly);
  }
});

test("메인 플래너는 사냥 추가 경험치와 무관하게 블루베리 1장과 VIP 사우나 30분을 소비한다", () => {
  // 기존 PLUS 보유분을 사용할 수 있는 날짜에 두 아이템만 분리한다.
  for (const level of [280, 284, 285, 290, 299]) {
    const input = defaultMainInput("2026-10-21");
    Object.assign(input, { level, exp: 0, end: input.start });
    Object.assign(input.routine, {
      runsPerDay: 0, sundayRuns: 0, grandis: false, extreme: false, epic: false,
      todayPending: true, weeklyPending: false, huntHoursPerWeek: 0, huntBonusPct: 700,
    });
    input.plus.enabled = false;
    input.plusOctober.enabled = false;
    input.personal.enabled = false;
    input.magnifiers.detectiveFree = false;
    Object.assign(input.items, { blue: 1, sauna: 0.5 });
    const result = simulateMain(input, ctx);
    assert.deepEqual(result.sourceRaw, { blue: haru.blue[level], sauna: haru.sauna[level] / 2 });
    assert.equal(result.items.leftover.blue, 0);
    assert.equal(result.items.leftover.sauna, 0);
  }
});
