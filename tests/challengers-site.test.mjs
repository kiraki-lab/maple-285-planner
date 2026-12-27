import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test, { before, after } from "node:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { createServer } from "vite";
import { copy, messages, bossNames, difficulties, tierNames } from "../lib/challengers-copy.mjs";
import { HILDE_ENTRY, TIERS, BOSS_MISSIONS } from "../lib/challengers-s5-data.mjs";
import { parse } from "../lib/challengers-saved.mjs";
import { entryLevel } from "../lib/challengers-entry.mjs";
import { omissions } from "../lib/challengers-score.mjs";
import { weekOf } from "../lib/challengers-calendar.mjs";

const root = new URL("../", import.meta.url);
const built = path => new URL("dist/" + path, root);
const read = path => readFile(new URL(path, root), "utf8");
let vite, planner, useChallengersInput, kstToday, validatePosition, restoreInput;

function server(base) {
  return createServer({
    base, configFile: false, appType: "custom",
    cacheDir: fileURLToPath(built("challengers-ssr-cache")),
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { "@": fileURLToPath(root) } },
    server: { middlewareMode: true, watch: null, ws: false },
    oxc: { jsx: { runtime: "automatic" } },
  });
}

before(async () => {
  vite = await server("/");
  planner = await vite.ssrLoadModule("/app/challengers/challengers-planner.tsx");
  ({ useChallengersInput, kstToday, validatePosition, restoreInput } = await vite.ssrLoadModule("/app/challengers/use-challengers-input.ts"));
});
after(async () => { await vite?.close(); });

function render(component) {
  return renderToString(createElement(component)).replaceAll("<!-- -->", "");
}

function screen(patch = {}, active = 0, open = false, today = "2026-12-25") {
  return render(function Scenario() {
    const initial = useChallengersInput();
    const input = restoreInput(JSON.stringify(patch), today);
    const week = weekOf(today);
    const state = { ...initial, today, week, ended: week > 13, input, weeks: input.weeks, example: !Object.keys(patch).length };
    state.current = { ...initial.current, level: String(input.character.level), exp: String(input.character.exp) };
    state.previous = { ...initial.previous, level: String(input.speed.prevLevel ?? ""), exp: String(input.speed.prevExp ?? "") };
    return createElement(planner.PlannerView, { state, active, open });
  });
}

test("서버 첫 화면은 시즌5 진행 카드와 이번 주 할 일, 가정, 탭 다섯 개를 표시한다", () => {
  const html = render(planner.default);
  for (const text of ["챌린저스 시즌5 플래너", "다른 계산기", "시즌 시작 전이라 1주차 기준으로 미리 보여 드립니다.",
    "브론즈까지", "2,000점", "3,000 / 5,000점", "보스를 안 잡아도 267레벨이면 됩니다",
    "내 속도로 며칠 걸릴지 계산하기", "이번 주 할 일", "261레벨 달성", "1,500코인", "점수 없음",
    "안 해도 되는 것", "계산 기준 보기", "본 서버 공지(12/17) 기준"]) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /챌섭 계산기|260→280|버닝 비욘드|공지 확인 전/);
  assert.match(html, /inputMode="numeric"/i);
  assert.match(html, /inputMode="decimal"/i);
  assert.equal((html.match(/<option /g) ?? []).length, 10);
  assert.match(html, /role="tablist"/);
  assert.match(html, /href="\/"/);
  assert.match(html, /id="ch-rules" hidden=""/);
  assert.deepEqual([...html.matchAll(/role="tab"[^>]*aria-selected="(true|false)"[^>]*>([^<]+)/g)].map(m => m.slice(1)),
    [["true", "이번 주"], ["false", "티어 보기"], ["false", "잡을 보스"], ["false", "코인·시즌 미션"], ["false", "285까지"]]);
  assert.equal((html.match(/role="tabpanel"/g) ?? []).length, 5);
  assert.equal(render(planner.default), html);
});

test("Pages 기본 경로에서 정적 페이지의 홈 링크와 제목을 서버 렌더한다", async () => {
  const pages = await server("/maple-285-planner/");
  try {
    const page = await pages.ssrLoadModule("/app/challengers/page.tsx");
    assert.equal(page.dynamic, "force-static");
    assert.equal(page.metadata.title, "챌린저스 시즌5 플래너");
    assert.match(render(page.default), /href="\/maple-285-planner\/"/);
  } finally {
    await pages.close();
  }
});

test("한국 시간 목요일 0시에 주차와 패스 가능 횟수가 바뀐다", () => {
  const boundary = Date.parse("2026-12-23T15:00:00Z");
  assert.equal(kstToday(boundary - 1), "2026-12-23");
  assert.equal(kstToday(boundary), "2026-12-24");
  assert.doesNotMatch(screen({}, 0, false, kstToday(boundary - 1)), /패스로 채울/);
  assert.match(screen({}, 0, false, kstToday(boundary)), /놓친 주간 미션 1번을 패스로 채울 수 있습니다/);
});

test("빈칸과 잘못된 범위는 계산 입력을 갱신하지 않고 경험치 소수는 버린다", () => {
  for (const level of ["", "0", "1e2", "260.5", "351"]) {
    const result = validatePosition(level, "40", false);
    assert.ok(result.level);
    assert.equal(result.value, null);
  }
  for (const exp of ["", "100", "-1", "0,1"]) {
    const result = validatePosition("260", exp, false);
    assert.ok(result.exp);
    assert.equal(result.value, null);
  }
  assert.equal(validatePosition("259", "0", true).value, null);
  assert.deepEqual(validatePosition("259", "99.9999", false).value, { level: 259, exp: 99.999 });
  assert.deepEqual(validatePosition("285", "49.99999999999999999", true).value, { level: 285, exp: 49.999 });
});

test("260 미만도 보스 보상은 받고 속도와 일과 예측은 열 수 없다", () => {
  const input = { character: { level: 259 }, lowerDifficulty: "include", bossClears: ["lotus.hard"], routine: { mode: "routine" } };
  const html = screen(input, 0, true);
  assert.match(html, /260레벨에 닿으면 레벨 미션 첫 3,000점을 받습니다/);
  assert.match(html, /1,900 \/ 5,000점/);
  assert.match(screen(input, 3), /보스<\/span><b>600코인/);
  const zakum = { ...input, bossClears: ["zakum.chaos"] };
  assert.match(screen(zakum, 1), /지금 100점/);
  assert.match(screen(zakum, 3), /보스<\/span><b>100코인/);
  assert.match(html, /<button[^>]*disabled[^>]*>내 속도로/);
  assert.doesNotMatch(html, /그때 경험치|몬스터파크 판수/);
});

test("티어 사다리의 10개 목표와 점수만 채운 힐데 조건을 구별한다", () => {
  const html = screen({ goal: "master", lowerDifficulty: "include", character: { level: 295 }, bossClears: ["lotus.extreme", "lucid.hard"] }, 1);
  assert.match(html, /점수는 채웠습니다. 힐데 격파가 남았습니다/);
  assert.match(html, /힐데 노멀 격파 필요/);
  assert.equal((html.match(/class="ch-rung"/g) ?? []).length, 10);
  assert.match(html, /보스 없이 294레벨 60%/);
  assert.match(html, /보스 최소 18,100점/);
  assert.doesNotMatch(html, /계산 기준에 따라|본섭 확인 전|확인 안 됨/);
});

test("5차 ① 마스터에서 힐데만 빼면 점수는 충분하고 격파 조건이 남는다", () => {
  const patch = { goal: "master", character: { level: 295 }, bossClears: ["lotus.extreme", "kalos.normal", "hilde.normal"] };
  const input = restoreInput(JSON.stringify(patch), "2026-12-25");
  const hilde = omissions(input).checks.find(row => row.id === "hilde.normal");
  assert.deepEqual([hilde.total, hilde.margin, hilde.hildeMet], [85800, 15800, false]);
  const html = screen(patch);
  assert.ok(html.includes("<span>힐데 노멀</span><b>" + messages.scoreOnly + "</b>"));
  assert.ok(html.includes("<span>스우 익스트림</span><b>" + copy.canSkip + "</b>"));
  assert.ok(html.includes("<span>칼로스 노멀</span><b>" + copy.canSkip + "</b>"));
});

test("하드를 잡으면 노멀 점수까지 더해 목표 달성을 가리고, 옛 저장값의 끔은 쓰지 않는다", () => {
  const patch = { goal: "gold", lowerDifficulty: "highestOnly", character: { level: 278 }, bossClears: ["lotus.hard"] };
  const html = screen(patch);
  assert.match(html, /15,100 \/ 15,000점/);
  assert.match(html, /빼면 지금 점수로는 모자랍니다/);
  assert.ok(html.includes(copy.lower));
  assert.match(html, /id="ch-rules" hidden/);
  const bosses = screen(patch, 2);
  assert.match(bosses, /15,100 \/ 15,000점/);
  assert.match(bosses, /노멀 270 · 하드 280 · 익스트림 285/);
  const checklist = bosses.match(/<section class="ch-card"><h2>잡을 보스<\/h2>.*?<\/section>/)[0];
  assert.equal((checklist.match(/type="checkbox"/g) ?? []).length, BOSS_MISSIONS.length);
});

test("13주 직접 완료와 패스, 33개 시즌 체크 및 출처별 코인을 표시한다", () => {
  const html = screen({ weeks: { 1: { passUsed: true }, 2: { weeklyDone: true } }, seasonDone: ["hexa1"] }, 3);
  assert.match(html, /6,300코인/);
  assert.match(html, /시즌 미션 · 1\/33/);
  assert.equal((html.match(/class="ch-week-row"/g) ?? []).length, 13);
  assert.equal((html.match(/type="checkbox"/g) ?? []).length, 59);
  assert.match(html, /전투력 1,000만 달성/);
  assert.match(html, /상점 가격이 공지에 없어서 합계만 보여 드립니다/);
  assert.match(screen({}, 0, false, "2027-03-18"), /시즌이 끝났습니다/);
});

test("속도 예측과 대략적인 일과 예측은 따로 표시하고 누락 항목을 모두 밝힌다", () => {
  const patch = { character: { level: 270, exp: 10 }, goal: "gold", speed: { prevLevel: 267, prevExp: 0, prevDate: "2026-12-24" } };
  const html = screen(patch, 0, true);
  const routine = screen({ ...patch, routine: { mode: "routine", parkRuns: 7, huntHalfHours: 2 } }, 0, true);
  for (const text of ["어제", "3일 전", "7일 전", "하루 평균 오른 경험치", "속도가 계속된다고 가정한 값",
    "하루 평균 3레벨 이상"]) {
    assert.ok(html.includes(text), text);
  }
  for (const text of ["대략 179일 후", "이 속도면 시즌이 끝나는 3/18까지 닿기 어렵습니다.",
    "챌린저스 월드 추가 경험치·경험치 아이템·주간 보스와 주간 퀘스트·버닝 추가 레벨", "0.5시간", "24시간"]) {
    assert.ok(routine.includes(text), text);
  }
  assert.match(screen({ speed: { prevLevel: 261, prevExp: 0, prevDate: "2026-12-24" } }, 0, true), /두 칸을 서로 바꿀까요/);
  assert.match(screen({ routine: { mode: "routine" } }, 0, true), /하루에 몬스터파크를 몇 판/);
});

test("상태·오류·경고와 모든 보스·난이도·티어에 문구가 있다", () => {
  for (const key of ["reached", "needMore", "scoreOnly", "invalidPosition", "invalidDate", "invalidDays",
    "invalidCount", "invalidLevel", "invalidExp", "invalidBoss", "invalidGoal", "invalidAssumption", "invalidRoutine",
    "swapped", "noProgress", "suspiciousSpeed", "unreachableBy", "afterSeason", "approximate",
    "noWorldMultiplier", "noDoping", "noWeeklyContent", "noBurningBeyondMax"]) {
    assert.ok(messages[key]?.trim(), key);
  }
  for (const row of BOSS_MISSIONS) {
    assert.ok(bossNames[row.boss]?.trim(), row.boss);
    assert.ok(difficulties[row.difficulty]?.trim(), row.difficulty);
  }
  for (const row of TIERS) assert.ok(tierNames[row.id]?.trim(), row.id);
});

test("화면 문구는 한 파일에 모으고 내부 용어를 쓰지 않는다", async () => {
  assert.doesNotMatch(await read("lib/challengers-copy.mjs"), /셔요|원장|레인|엔진|챌섭 계산기|260→280|버닝 비욘드/);
  for (const file of ["page.tsx", "challengers-planner.tsx", "use-challengers-input.ts"]) {
    assert.doesNotMatch(await read("app/challengers/" + file), /[가-힣]/);
  }
});

test("일반 빌드의 챌린저스 라우트 또는 Pages 정적 HTML과 자산 경로를 확인한다", async t => {
  if (existsSync(built("client/index.html")) || existsSync(built("client/challengers/index.html"))) {
    const html = await read("dist/client/challengers/index.html");
    assert.match(html, /챌린저스 시즌5 플래너/);
    assert.match(html, /href="\/maple-285-planner\/"/);
    const assets = [...html.matchAll(/(?:href|src)="([^"]*\/assets\/[^"]+)"/g)].map(match => match[1]);
    assert.ok(assets.length > 0);
    for (const value of assets) assert.ok(value.startsWith("/maple-285-planner/assets/"), value);
    return;
  }
  if (!existsSync(built("server/index.js"))) return t.skip("빌드 산출물 없음");
  const worker = await import(built("server/index.js").href);
  const response = await worker.default.fetch(new Request("http://localhost/challengers"), {
    ASSETS: { fetch: async () => new Response("", { status: 404 }) },
  }, {});
  assert.equal(response.status, 200);
  assert.match(await response.text(), /챌린저스 시즌5 플래너/);
});

test("큰 경험치는 조·억 단위로, 날짜는 년 월 일로 읽는다", async () => {
  const { copy, bigNumber } = await import("../lib/challengers-copy.mjs");
  assert.equal(bigNumber(4187851798260), "4조 1,878억");
  assert.equal(bigNumber(497950087684), "4,979억");
  assert.equal(bigNumber(123456), "123,456");
  assert.match(copy.arrival(19, "2027-01-01"), /2027년 1월 1일/);
});

test("입장 레벨이 안 되는 보스는 점수·코인·추천에서 빠지고 레벨이 되면 돌아온다", () => {
  const ids = ["kalos.easy", "adversary.easy", "kaling.easy", "bellona.easy", "brilliantOmen.normal"];
  assert.deepEqual(ids.map(entryLevel), [265, 270, 275, 280, 280]);
  for (const id of ids) {
    const { boss, difficulty, points } = BOSS_MISSIONS.find(row => row.id === id);
    const at = (level, tab) => screen({ goal: "ranking", character: { level }, bossClears: [id] }, tab);
    const total = html => Number(html.match(/>지금 ([\d,]+)점/)[1].replaceAll(",", ""));
    const level = entryLevel(id);
    const without = lv => total(screen({ goal: "ranking", character: { level: lv } }, 1));
    assert.equal(total(at(level - 1, 1)) - without(level - 1), 0, id);
    assert.equal(total(at(level, 1)) - without(level), points, id);
    const low = at(level - 1, 2);
    const name = bossNames[boss] + " " + difficulties[difficulty];
    assert.ok(low.includes(copy.entryLow(level)), id);
    assert.ok(!low.match(/<section class="ch-card ch-route">.*?<\/section>/)[0].includes("<b>" + name + "</b>"), id);
    // 체크는 지우지 않는다. 레벨을 올리면 그대로 다시 센다.
    assert.match(low, new RegExp('checked=""/>' + difficulties[difficulty]));
    assert.match(at(level - 1, 3), /보스<\/span><b>0코인/);
  }
  // 못 들어가는 보스가 「제외한 보스」에 올라오지 않는다.
  assert.doesNotMatch(screen({ goal: "ranking", character: { level: 260 } }, 2), /제외한 보스/);
});

test("힐데 입장 문구와 세 경계가 같고 입장 전에도 체크는 남는다", () => {
  assert.deepEqual(HILDE_ENTRY, { normal: 270, hard: 280, extreme: 285 });
  assert.equal(copy.entry, "입장 레벨은 칼로스 265 · 대적자 270 · 카링 275 · 벨로나 280 · 찬란한 흉성 280이고, 힐데는 노멀 270 · 하드 280 · 익스트림 285입니다.");
  for (const [level, count] of [[269, 3], [270, 2], [279, 2], [280, 1], [284, 1], [285, 0]]) {
    const html = screen({ character: { level }, bossClears: ["hilde.extreme"] }, 2);
    const hilde = html.match(/<legend>힐데<\/legend>.*?<\/fieldset>/)[0];
    assert.equal((hilde.match(/레벨부터 입장 · 지금은 점수에서 뺍니다/g) ?? []).length, count);
    assert.match(html, /<input type="checkbox" checked=""\/>익스트림/);
  }
});

test("복원할 수 없는 기간은 칩을 비우고 날짜로 저장한 이틀 전 기록은 계산한다", () => {
  const patch = { character: { level: 261, exp: 50 }, speed: { prevLevel: 260, prevExp: 50, daysAgo: 2 } };
  const html = screen(patch, 0, true, "2026-12-30");
  assert.match(html, /기록해 둔 날을 골라 주세요/);
  assert.doesNotMatch(html, /aria-pressed="true"|하루 평균 오른 경험치|두 칸을 서로/);
  const fixed = screen({ ...patch, speed: { ...patch.speed, prevDate: "2026-12-28" } }, 0, true, "2026-12-30");
  assert.match(fixed, /2026년 12월 28일 기록/);
  assert.match(fixed, /하루 평균 오른 경험치 약 8,702억/);
  assert.match(screen({ speed: { daysAgo: 3 } }, 0, true), /aria-pressed="true">3일 전/);
});

test("시작 전에는 속도와 일과 모두 예상 날짜 대신 시즌 시작부터의 소요일을 쓴다", () => {
  for (const mode of ["speed", "routine"]) {
    const patch = { character: { level: 266 }, speed: { prevLevel: 265, prevExp: 0, daysAgo: 1 },
      routine: { mode, parkRuns: 7, huntHalfHours: 2 } };
    const html = screen(patch, 0, true, "2026-12-13");
    assert.equal((html.match(/시즌 시작\(12\/17\)부터 키우면 약 [\d,]+일 걸립니다. 시즌이 끝나는 3\/18 전에 닿습니다/g) ?? []).length, 1);
    assert.doesNotMatch(html, /예상 \d{4}년|일 후 ·|12월 15일|무렵|닿기 어렵습니다/);
    const active = screen(patch, 0, true, "2026-12-17");
    assert.match(active, mode === "speed" ? /예상 2026년 12월 19일/ : /일 후 · .*무렵/);
  }
});

function weekChecks(html, number) {
  const row = html.split('role="group" aria-label="' + number + '주차">')[1].split("</div>")[0];
  return [...row.matchAll(/<input [^>]+>/g)].map(([tag]) => ({
    disabled: tag.includes("disabled"), checked: tag.includes("checked"),
  }));
}

test("첫 주에 미래 기록이 보이지 않고 미리보기에는 첫 주 직접 완료만 열린다", () => {
  const input = { weeks: { 1: { passUsed: true }, 2: { weeklyDone: true } } };
  for (const day of ["2026-12-16", "2026-12-17"]) {
    const html = screen(input, 3, false, day);
    assert.deepEqual(weekChecks(html, 1), [{ disabled: false, checked: false }, { disabled: true, checked: false }]);
    assert.deepEqual(weekChecks(html, 2), Array(2).fill({ disabled: true, checked: false }));
    assert.match(html, /주간<\/span><b>0코인/);
  }
});

test("시즌 중 과거 기록 정정은 허용하고 패스 소진 시 추가 사용과 종료 후 수정은 막는다", () => {
  const day = "2026-12-31";
  const partial = { weeks: { 1: { weeklyDone: true } } };
  const available = screen(partial, 3, false, day);
  assert.match(available, /지금 패스로 채울 수 있는 횟수 1회/);
  assert.equal(weekChecks(available, 2)[1].disabled, false);
  const full = { weeks: { ...partial.weeks, 2: { passUsed: true } } };
  const used = screen(full, 3, false, day);
  assert.match(used, /지금 패스로 채울 수 있는 횟수 0회/);
  assert.deepEqual(weekChecks(used, 1), [{ disabled: false, checked: true }, { disabled: true, checked: false }]);
  assert.deepEqual(weekChecks(used, 2)[1], { disabled: false, checked: true });
  assert.equal(weekChecks(used, 3)[1].disabled, true);
  const last = screen({ weeks: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, { passUsed: true }])) }, 3, false, "2027-03-17");
  assert.match(last, /지금 패스로 채울 수 있는 횟수 0회/);
  assert.equal(weekChecks(last, 13)[1].disabled, true);
  const ended = screen(full, 3, false, "2027-03-18");
  assert.match(ended, /시즌이 끝나서 기록을 바꿀 수 없습니다/);
  assert.equal(weekChecks(ended, 2)[1].checked, true);
  for (let n = 1; n <= 13; n++) assert.ok(weekChecks(ended, n).every(check => check.disabled));
});

test("날짜 역전은 날짜를 다시 고르게 하고 레벨·경험치 역전만 교환한다", () => {
  const reversed = screen({ speed: { prevLevel: 261, prevDate: "2026-12-31" } }, 0, true, "2026-12-30");
  assert.match(reversed, /이전 기록 날짜를 다시 골라 주세요/);
  assert.doesNotMatch(reversed, /서로 바꿀까요/);
  for (const chip of ["어제", "3일 전", "7일 전"]) assert.ok(reversed.includes(chip));
  for (const speed of [{ prevLevel: 261, prevExp: 0 }, { prevLevel: 260, prevExp: 1 }]) {
    assert.match(screen({ speed: { ...speed, daysAgo: 1 } }, 0, true), /두 칸을 서로 바꿀까요/);
  }
});

test("5차 ② 일과로 저장된 과거 300레벨을 지우고 265를 넣는 동안 기록 칸이 유지된다", () => {
  const raw = JSON.stringify({ character: { level: 266 }, speed: { prevLevel: 300, prevExp: 0, daysAgo: 1 },
    routine: { mode: "routine", parkRuns: 7, huntHalfHours: 2 } });
  const original = globalThis.window;
  const saved = new Map();
  function editPast(...values) {
    let step = 0;
    return render(function EditPastLevel() {
      const state = useChallengersInput();
      if (step === 0) state.update(restoreInput(raw, state.today));
      else if (step <= values.length) state.previous.edit("level", values[step - 1]);
      step++;
      return createElement(planner.PlannerView, { state, active: 0, open: true });
    });
  }
  try {
    globalThis.window = { localStorage: { setItem: (key, value) => saved.set(key, value) } };
    assert.match(editPast(), /id="ch-previous-level"[^>]*value="300"/);
    const empty = editPast("");
    assert.match(empty, /id="ch-previous-level"[^>]*value=""/);
    assert.doesNotMatch(empty, /하루 몬스터파크 판수|ch-result/);
    const corrected = editPast("", "265");
    assert.match(corrected, /id="ch-previous-level"[^>]*value="265"/);
    assert.match(corrected, /하루 평균 오른 경험치/);
    assert.doesNotMatch(corrected, /하루 몬스터파크 판수/);
    const stored = JSON.parse(saved.get("maple-challengers-s5-v1"));
    assert.deepEqual(stored.routine, { mode: "speed", parkRuns: 7, huntHalfHours: 2 });
  } finally {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
});

test("새 285 계획은 그란디스·에픽·스노우 러시·출석을 켜고 옛 스위치와 보스 선택은 유지한다", () => {
  const panel = expPanel(expScreen({}));
  for (const label of [copy.expGrandis, copy.expEpic, copy.expSnowRush, copy.expPassBoosters, copy.expWhite]) {
    assert.ok(panel.includes('role="switch" checked=""/>' + label), label);
  }
  for (const label of [copy.expExtreme, copy.expWarmup, copy.expSteam]) {
    assert.ok(panel.includes('role="switch"/>' + label), label);
  }
  assert.match(panel, /<details class="ch-category ch-exp-bosses"><summary>주간 보스 · 0\/12마리<\/summary>/);
  assert.ok(panel.includes(copy.expRegion("세르니움")));
  assert.ok(panel.includes(copy.expDungeon("하이마운틴")));
  assert.ok(panel.includes(copy.expPointHelp));
  assert.ok(panel.includes(copy.expSnowAuto));
  assert.ok(panel.includes(copy.expCrystalHelp));
  for (const label of Object.values(copy.expFieldItems)) assert.ok(panel.includes('aria-label="' + label + '"'));
  assert.ok(!panel.includes(copy.expWarmupMissions.fifth));
  assert.doesNotMatch(panel, /undefined|NaN|Infinity|문구 필요|실측|조사|하루1소재|<sup\b|https?:\/\//);
  const next = expPanel(expScreen({ character: { level: 270 } }));
  assert.ok(next.includes(copy.expRegion("오디움")));
  assert.ok(next.includes(copy.expDungeon("앵글러 컴퍼니")));
});

test("D.Va 스위치는 무료 패스 아래에 있고 사냥 시간·설정·마감일에 따라 안내와 적용 수가 바뀐다", () => {
  const panel = (huntHalfHours, dvaHunt, date = "2027-01-20") =>
    expPanel(expScreen({ routine: { huntHalfHours }, expPlan: { events: { dvaHunt } } }, date));
  const idle = panel(0);
  const label = "D.Va 사냥 이벤트 하기";
  assert.ok(idle.includes('role="switch" checked=""/>' + label));
  assert.ok(idle.indexOf(copy.expPassBoosters) < idle.indexOf(label) && idle.indexOf(label) < idle.indexOf(copy.expSnowRush));
  assert.ok(idle.includes("1월 20일까지 사냥 500마리마다 부르는 메카와 자폭 경험치를 그날 레벨에 맞춰 더합니다."));
  assert.ok(idle.includes("자폭은 메이플ID마다 하루 한 번 쌓입니다. 다른 캐릭터로 쓴다면 0으로 적어 주세요."));
  assert.ok(idle.includes('<p class="ch-warning">하루 사냥 시간을 적어야 메카 경험치가 더해집니다.</p>'));
  assert.match(idle, /aria-label="하루에 부르는 메카"[^>]*value="10".*?aria-label="하루에 부르는 메카 \+" disabled/);
  assert.match(idle, /aria-label="하루에 쓰는 자폭"[^>]*value="1".*?aria-label="하루에 쓰는 자폭 \+" disabled/);
  assert.ok(idle.includes("2개 적용"));
  const on = panel(1);
  assert.ok(on.includes("3개 적용") && !on.includes(copy.expDvaWarning));
  const off = panel(1, false);
  assert.ok(off.includes('role="switch"/>' + label) && off.includes("2개 적용"));
  assert.ok(!off.includes(copy.expDvaHelp) && !off.includes(copy.expDvaMechs));
  const after = panel(1, true, "2027-01-21");
  assert.ok(!after.includes(label) && after.includes("2개 적용"));
});

test("D.Va 메카와 자폭은 원천 막대와 하루 합계에 각각 한 번만 더한다", () => {
  const html = expPanel(expScreen({ character: { level: 297 }, routine: { huntHalfHours: 1 },
    expPlan: { daily: { grandis: false }, weekly: { epicDungeon: false }, events: { passBoosters: false, snowRush: false },
      pointsPerWeek: 0, burning: false, challengersBonus: false } }, "2027-01-20"));
  assert.equal(copy.expAddedNames.dva, "D.Va 이벤트");
  assert.equal(copy.expShort.dva, "D.Va");
  assert.ok(html.includes("D.Va 이벤트 <b>"));
  const share = Number(html.match(/<span data-source="dva"[^>]*flex-grow:([^"]+)"/)[1]);
  const event = 359_351_932_800 + 242_805_360_000;
  assert.ok(Math.abs(share - event / (event + 66_598_041_600 * 57)) < 1e-12);
  const rows = html.match(/<tbody>(.*?)<\/tbody>/)[1];
  assert.equal(rows.match(/D\.Va /g).length, 1);
  assert.match(rows, /D\.Va 0\.057<\/td>/);
  assert.ok(html.includes(copy.expEventMissing));
});

test("저장된 출석 선택과 사우나 구매에 따른 도달일을 285 화면에서 재현한다", () => {
  // 기존 부분 저장은 출석 선택을 유지한다. 새 계획의 기본 일과와 별도로 검증한다.
  for (const [saunaHoursPerWeek, whiteArcus, day, elapsed] of [
    [0, undefined, "2027-02-03", 48], [48, undefined, "2027-01-04", 18],
    [0, true, "2027-01-28", 42], [48, true, "2027-01-03", 17],
  ]) {
    const panel = expPanel(expScreen({ character: { level: 262, exp: 0 }, routine: { huntHalfHours: 4, parkRuns: 7 },
      expPlan: { daily: { grandis: true }, events: { dvaHunt: false, whiteArcus }, expPass: true, huntPctPer30: 2, saunaHoursPerWeek } }));
    assert.ok(panel.includes(copy.expReach(day, elapsed)));
    assert.ok(panel.includes(copy.expRow(284, day, elapsed)));
    assert.ok(panel.includes(copy.expRow(285, day, elapsed)));
  }
});

test("원천 막대는 8색 이내로 묶고 하루별 합계에는 결정 두 종과 모든 활동을 각각 표시한다", () => {
  const input = { character: { level: 262 }, routine: { huntHalfHours: 4, parkRuns: 7 },
    expPlan: { daily: { grandis: true, desertSnowHours: 2 }, weekly: {
      extremePark: true, bosses: ["lotus-hard", "damien-hard"] },
    events: { whiteArcus: { useCoupons: true }, warmup: { newCharacter: true, missions: ["fifth", "sixth"] },
      steamEngine: true }, expPass: true, huntPctPer30: 2, saunaHoursPerWeek: 48 } };
  const html = expPanel(expScreen(input));
  const slices = [...html.matchAll(/<span data-source="(\w+)" data-tone="(\w+)" style="flex-grow:([^"]+)"/g)];
  assert.equal(slices.length, 8);
  assert.equal(new Set(slices.map(m => m[2])).size, 8);
  assert.ok(Math.abs(slices.reduce((sum, m) => sum + Number(m[3]), 0) - 1) < 1e-12);
  assert.equal(slices.at(-1)[1], "other");
  assert.ok(html.includes(copy.expOther));
  assert.ok(html.includes(copy.expBossEstimate));
  assert.ok(html.includes(copy.expEventMissing));
  assert.ok(!html.includes(copy.expMissing));
  for (const label of Object.values(copy.expWarmupMissions)) assert.ok(html.includes(label), label);
  const row = html.match(/<tbody><tr>(.*?)<\/tr>/)[1];
  const previous = expPanel(expScreen({ ...input, expPlan: { ...input.expPlan,
    events: { ...input.expPlan.events, dvaHunt: false } } }));
  // 농장 4장 사용. 받은 12,319,356,797,666 중 262·264·266·268에서 8,349,227,792,641 소모.
  // 기존 화면은 합계만 첫 분모로 환산한다. 실제 채운 게이지 합은 엔진에서 별도 검사한다.
  assert.match(previous.match(/<tbody><tr>(.*?)<\/tr>/)[1], /관측 1회.*270 · 73.351%.*<td>697.296<\/td>/);
  for (const key of Object.keys(copy.expAddedNames)) assert.ok(row.includes(copy.expShort[key] + " "), key);
  assert.ok(!row.includes(copy.expOther));
  assert.doesNotMatch(html, /undefined|NaN|Infinity|문구 필요|실측|조사|하루1소재|<sup\b|https?:\/\//);
});

test("2월 18일 실제 한국 시각으로 만료 안내와 계산이 함께 바뀐다", () => {
  function atTime(itemTime) {
    const today = "2027-02-18";
    const raw = JSON.stringify({ expPlan: { daily: { grandis: false }, weekly: { epicDungeon: false },
      events: { passBoosters: false }, pointsPerWeek: 0, owned: { frigidCrystal: 1 } } });
    const input = restoreInput(raw, today);
    return expPanel(render(function TimeScreen() {
      const state = { ...useChallengersInput(), input, itemTime, today, week: weekOf(today) };
      return createElement(planner.PlannerView, { state, active: 4, open: false });
    }));
  }
  const early = atTime("01:58:20");
  const tooLate = atTime("01:59:59");
  const expired = atTime("02:00:00");
  assert.ok(early.includes(copy.expCrystalHelp));
  assert.ok(early.includes(copy.expTop(copy.expAddedNames.frigidCrystal)));
  assert.ok(tooLate.includes(copy.expCrystalHelp));
  assert.doesNotMatch(tooLate, /가장 많이 오르는 곳|혹한의 결정 [\d.]+/);
  assert.ok(expired.includes(copy.expCrystalExpired));
  assert.ok(expired.includes(copy.expWinterEnded));
  assert.doesNotMatch(expired, /가장 많이 오르는 곳|혹한의 결정 [\d.]+|스노우 러시 결정 받기/);
});

test("일과·보스 난이도·직접 받을 결정·관측·가방을 화면에서 고른 뒤 복원해도 보스 격파 기록과 섞이지 않는다", () => {
  const original = globalThis.window;
  const saved = new Map();
  function find(node, match) {
    if (!node?.props) return;
    if (match(node.props)) return node;
    for (const child of [node.props.children].flat(Infinity)) {
      const result = find(child, match);
      if (result) return result;
    }
  }
  try {
    globalThis.window = { localStorage: { setItem: (key, value) => saved.set(key, value) } };
    let step = 0;
    render(function UpdateSources() {
      const state = useChallengersInput();
      const view = planner.PlannerView({ state, active: 4, open: false });
      const panel = find(view, props => props.id === "ch-panel-exp").props.children;
      const daily = find(panel.type(panel.props), props => props.state && props.edit);
      const fields = daily.type(daily.props);
      const [tasks, events] = fields.props.children.filter(node => node?.props?.edit).map(node => node.type(node.props));
      const change = (node, label, value) => find(node, props => props.label === label).props.change(value);
      const check = label => find(tasks, props => props["aria-label"] === label).props.onChange({ target: { checked: true } });
      switch (step++) {
        case 0: change(tasks, copy.expGrandis, false); break;
        case 1: change(tasks, copy.expExtreme, true); break;
        case 2: check("스우 하드"); break;
        case 3: check("스우 익스트림"); break;
        case 4: check("데미안 하드"); break;
        case 5: change(events, copy.expSnowManual, true); break;
        case 6: change(events, copy.expWeeklyFrozen, 3); break;
        case 7: change(events, copy.expWeeklyFrigid, 0); break;
        case 8: change(events, copy.expWhite, true); break;
        case 9: change(events, copy.expObservations, 4); break;
        case 10: change(events, copy.expObservationsWeek, 3); break;
        case 11: change(events, copy.expObservations, 2); break;
        case 12: change(fields, copy.expFieldItems.booster, 9); break;
        case 13: change(fields, copy.expFieldItems.frozenCrystal, 6); break;
        case 14: change(fields, copy.expFieldItems.frigidCrystal, 2); break;
        case 15: {
          const restored = restoreInput(saved.get("maple-challengers-s5-v1"), state.today);
          assert.deepEqual(restored, state.input);
          assert.deepEqual(restored.bossClears, []);
          const { daily, weekly, events, owned } = restored.expPlan;
          assert.equal(daily.grandis, false);
          assert.equal(weekly.extremePark, true);
          assert.deepEqual(weekly.bosses, ["lotus-extreme", "damien-hard"]);
          assert.equal(events.snowRush.manual, true);
          assert.equal(events.snowRush.weeklyFrozen, 3);
          assert.equal(events.snowRush.weeklyFrigid, 0);
          assert.equal(events.whiteArcus.thisWeek, 2);
          assert.deepEqual([owned.booster, owned.frozenCrystal, owned.frigidCrystal], [9, 6, 2]);
          break;
        }
      }
      return null;
    });
    assert.equal(step, 16);
  } finally {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
});

const expScreen = (patch, today = "2026-12-17") => screen(patch, 4, false, today);
const expPanel = html => html.split('id="ch-panel-exp"')[1];

test("285에서 공용 일과와 소수 사냥 속도를 편집하면 새로 읽은 값과 일치한다", () => {
  const original = globalThis.window;
  const saved = new Map();
  function find(node, check) {
    if (!node?.props) return;
    if (check(node.props)) return node;
    for (const child of [node.props.children].flat(Infinity)) {
      const result = find(child, check);
      if (result) return result;
    }
  }
  try {
    globalThis.window = { localStorage: { setItem: (key, value) => saved.set(key, value) } };
    let step = 0;
    render(function Edit() {
      const state = useChallengersInput();
      const view = planner.PlannerView({ state, active: 4, open: false });
      const panel = find(view, props => props.id === "ch-panel-exp").props.children;
      const daily = find(panel.type(panel.props), props => props.state && props.edit);
      const fields = daily.type(daily.props);
      const field = label => find(fields, props => props.label === label);
      switch (step++) {
        case 0: find(fields, props => props["aria-label"] === copy.expHunt + " +").props.onClick(); break;
        case 1: field(copy.expPark).props.change(7); break;
        case 2: find(fields, props => props.children === copy.expPct).props.onClick(); break;
        case 3: field(copy.expPct).props.change(2); break;
        case 4: field(copy.expPct).props.change(0); break;
        case 5: field(copy.expPct).props.change(0.5); break;
        case 6: field(copy.expItemNames.potion279).props.change(3); break;
        case 7: {
          const restored = restoreInput(saved.get("maple-challengers-s5-v1"), state.today);
          assert.deepEqual(restored, state.input);
          assert.deepEqual(restored.routine, { mode: "speed", huntHalfHours: 1, parkRuns: 7 });
          assert.equal(restored.expPlan.huntPctPer30, 0.5);
          assert.equal(restored.expPlan.owned.potion279, 3);
          assert.equal(field(copy.expExtra), undefined);
          break;
        }
      }
      return null;
    });
    assert.equal(step, 8);
  } finally {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
});

test("285까지 탭의 서버 HTML은 공용 일과로 주문 14의 날짜를 계산하고 금지어를 노출하지 않는다", () => {
  const input = { character: { level: 262, exp: 0 }, routine: { huntHalfHours: 4, parkRuns: 7 },
    expPlan: { expPass: true, huntPctPer30: 2, saunaHoursPerWeek: 48 } };
  const html = expScreen(input);
  assert.match(html, /id="ch-tab-exp" role="tab" aria-selected="true"[^>]*aria-controls="ch-panel-exp">285까지/);
  assert.equal(html.match(/role="tab"/g).length, 5);
  const panel = expPanel(html);
  assert.ok(panel.includes("285레벨 예상 1월 5일(화) · 19일 뒤"));
  assert.equal(panel.match(/<li[^>]*>\d+레벨 · /g).length, 6);
  for (const level of [284, 285]) assert.ok(panel.includes(level + "레벨 · 1월 5일(화) · 19일 뒤 · 3주 안"));
  assert.match(panel, /<output>2시간<\/output>/);
  assert.match(panel, /하루 몬스터파크[^>]*>.*?value="7"/);
  assert.ok(panel.includes(copy.expPct));
  assert.ok(!panel.includes(copy.expExtra));
  assert.ok(expPanel(expScreen({})).includes(copy.expExtra));
  assert.ok(panel.includes(copy.expBlueberry));
  assert.equal(panel.match(/<details /g).length, 5);
  assert.doesNotMatch(panel, /<details[^>]*open/);
  assert.ok(panel.indexOf(copy.expWorld) > panel.indexOf(copy.expBasis));
  // 옛 저장도 하루 7판이면 첫날 주간 퀘스트를 받아 추가 원천용 경고를 쓴다.
  assert.ok(panel.includes("<summary>계산 기준</summary><p class=\"ch-warning\">" + copy.expEventMissing));
  assert.ok(panel.includes(copy.expShort.extremePark + " "));
  const noPark = expPanel(expScreen({ ...input, routine: { ...input.routine, parkRuns: 0 } }));
  assert.ok(noPark.includes("<summary>계산 기준</summary><p class=\"ch-warning\">" + copy.expMissing));
  assert.ok(!noPark.includes(copy.expShort.extremePark + " "));
  for (const label of [...Object.values(copy.expItemNames), ...Object.values(copy.expTags), ...Object.values(copy.expNames)]) {
    assert.ok(panel.includes(label), label);
  }
  assert.equal(panel.match(/홀수 레벨에서 시작하면/g).length, 1);
  assert.equal(panel.match(/적어 준 사냥 속도는/g).length, 1);
  assert.equal(panel.match(/받는 하이퍼 성장의 비약으로/g).length, 1);
  for (const page of [html, expScreen({}), expScreen({ expPlan: { owned: { potion269: 1, potion279: 1, hyperPotion284: 1 } } })]) {
    assert.doesNotMatch(page.replace(/\/assets\/[^"'\s>]+/g, ""), /위컴알|WZ|나무위키|하루1소재|커뮤니티 표|단일 근거|실측|조사|블로그|인벤/);
    assert.doesNotMatch(page, /undefined|null|NaN|Infinity|<sup\b|https?:\/\//);
  }
});

test("285 화면은 첫날과 이미 지난 목표, 시즌 내 미도달, 블루베리 보유와 수령을 구별한다", () => {
  const early = expPanel(expScreen({ character: { level: 259 } }));
  assert.ok(early.includes(copy.expEarly));
  assert.doesNotMatch(early, /<section|<details|내 하루|어디서 오르나/);
  const idle = expPanel(expScreen({ character: { level: 284, exp: 48.3 }, expPlan: { pointsPerWeek: 0 } }));
  assert.ok(idle.includes(copy.expMiss(284, 48)));
  assert.equal(idle.match(/레벨 · 도달/g).length, 5);
  assert.ok(idle.includes("285레벨 · 시즌 안에 어려움"));
  assert.doesNotMatch(idle, /285 넘어서도|가장 많이 오르는 곳|NaN/);
  const day = expPanel(expScreen({ character: { level: 284 }, expPlan: { passLevel: 30,
    owned: { blueberry: 1, hyperPotion284: 1 } } }));
  assert.ok(day.includes(copy.expReach("2026-12-17", 0)));
  assert.ok(day.includes(copy.expBlueberryAfter));
  assert.ok(day.includes(copy.expTop("성장의 비약")));
  assert.match(day, /<td>285 · 0%<\/td><td>100<\/td><td>비약 100<\/td>/);
  for (const level of [285, 299, 300, 350]) {
    const done = expPanel(expScreen({ character: { level } }));
    assert.ok(done.includes(copy.expDone));
    assert.equal(done.match(/레벨 · 도달/g).length, 6);
  }
});

test("285 하루 표는 사우나와 비약을 각각 합쳐 한 칸에서 표시하고 작은 화면에 맞춰 줄바꿈한다", async () => {
  const panel = expPanel(expScreen({ character: { level: 260 }, expPlan: { pointsPerWeek: 0,
    saunaHoursPerWeek: 4, owned: { sauna: 1, potion269: 1, potion279: 1 } } }, "2027-03-17"));
  const rows = panel.match(/<tbody>(.*?)<\/tbody>/)[1].match(/<tr>.*?<\/tr>/g);
  assert.equal(rows.length, 2);
  assert.match(rows[0], /3\/17.*264 · .*사우나 [\d.]+ · 비약 [\d.]+<\/td>/);
  assert.equal(rows[0].match(/<td>/g).length, 3);
  assert.match(rows[1], /3\/18/);
  assert.equal(panel.match(/<span data-source=/g).length, 6);
  const css = await read("app/challengers/challengers.css");
  assert.match(css, /\.ch-exp-table \{[^}]*width: 100%;[^}]*table-layout: fixed;[^}]*overflow-wrap: anywhere/);
  assert.match(css, /\.ch-dock \[role=tab\] \{[^}]*min-width: 0/);
});

test("285 계획의 예외는 탭 안에 오류 한 줄로 표시한다", () => {
  const html = render(function InvalidPlan() {
    const state = useChallengersInput();
    const input = { ...state.input, expPlan: { ...state.input.expPlan, pointsPerWeek: 501 } };
    return createElement(planner.PlannerView, { state: { ...state, input }, active: 4, open: false });
  });
  const result = expPanel(html);
  assert.ok(result.includes("입력을 다시 확인해 주세요"));
  assert.doesNotMatch(result, /<section|<details|<table|내 하루/);
});

test("5차 ③ 브론즈 점수에 닿아도 역전과 정체 설명이 보이고 역전일 때만 교환한다", () => {
  const yesterday = prevLevel => screen({ goal: "bronze", character: { level: 267, exp: 0 },
    speed: { prevLevel, prevExp: 0, daysAgo: 1 } }, 0, true);
  const reversed = yesterday(268);
  assert.ok(reversed.includes(messages.swapped));
  assert.ok(reversed.includes(copy.swap));
  assert.ok(!reversed.includes(copy.goalReached));
  const same = yesterday(267);
  assert.ok(same.includes(messages.noProgress));
  assert.ok(!same.includes(copy.swap));
  assert.ok(!same.includes(copy.goalReached));
  const valid = yesterday(266);
  assert.ok(valid.includes(copy.goalReached));
  assert.ok(!valid.includes(copy.swap));
});

test("300·350레벨은 점수를 유지하고 경험치 표 범위를 넘으면 두 예측을 차단한다", () => {
  for (const level of [300, 350]) {
    assert.equal(validatePosition(String(level), "0", false).value.level, level);
    assert.equal(validatePosition(String(level), "0", true).value.level, level);
    const html = screen({ character: { level }, routine: { mode: "routine" } }, 0, true);
    assert.match(copy.pastRange, /260~350/);
    assert.match(html, /51,900 \/ 5,000점/);
    assert.match(html, /예상일은 299레벨 이하에서만 계산합니다/);
    assert.match(html, /<button[^>]*disabled[^>]*>내 속도로/);
    assert.doesNotMatch(html, /그때 경험치|몬스터파크 판수/);
    const past = screen({ speed: { prevLevel: level, daysAgo: 1 }, routine: { mode: "routine" } }, 0, true);
    assert.match(past, /예상일은 299레벨 이하에서만 계산합니다/);
    assert.doesNotMatch(past, /몬스터파크 판수|두 칸을 서로 바꿀까요/);
  }
  assert.match(screen({ character: { level: 299 }, speed: { prevLevel: 298, prevExp: 0, daysAgo: 1 } }, 0, true), /목표 점수에 이미 닿았습니다/);
});

test("1. 지난 레벨과 경험치 중 하나라도 비면 예시만 남고 결과는 없다", () => {
  for (const values of [{}, { prevLevel: 265 }, { prevExp: 0 }]) {
    const html = screen({ character: { level: 266 }, speed: { daysAgo: 1, ...values } }, 0, true);
    assert.match(html, /그날의 레벨과 경험치\(%\)를 넣으면 계산합니다/);
    assert.doesNotMatch(html, /ch-result|하루 평균 오른 경험치|서로 바꿀까요|값을 입력해 주세요/);
    if (values.prevLevel == null) assert.match(html, /id="ch-previous-level"[^>]*placeholder="예: 261"[^>]*value=""/);
    if (values.prevExp == null) assert.match(html, /id="ch-previous-exp"[^>]*placeholder="예: 15.5"[^>]*value=""/);
  }
  assert.doesNotMatch(screen({ character: { level: 280 } }, 0, true), /ch-result/);
});

test("1. 실제 입력에서 0%를 지우면 예측도 사라지고 재복원할 때 빈칸이다", () => {
  const original = globalThis.window;
  const saved = new Map();
  try {
    globalThis.window = { localStorage: { setItem: (key, text) => saved.set(key, text) } };
    let step = 0;
    const html = render(function EditRecord() {
      const state = useChallengersInput();
      switch (step++) {
        case 0: state.current.edit("level", "266"); break;
        case 1: state.update({ speed: { ...state.input.speed, prevDate: "2026-12-15" } }); break;
        case 2: state.previous.edit("level", "265"); break;
        case 3: state.previous.edit("exp", "0"); break;
        case 4:
          assert.equal(state.input.speed.prevExp, 0);
          state.previous.edit("exp", "");
          break;
      }
      return createElement(planner.PlannerView, { state, active: 0, open: true });
    });
    assert.equal(step, 6);
    assert.doesNotMatch(html, /ch-result/);
    const key = "maple-challengers-s5-v1";
    const restored = restoreInput(saved.get(key), "2026-12-16");
    assert.deepEqual(restored.speed, { prevLevel: 265, prevExp: null, prevDate: "2026-12-15" });
    assert.equal(saved.has(key + "-lower"), false);
    assert.equal(JSON.parse(saved.get(key)).lowerDifficulty, "include");
  } finally {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
});

test("2. 처음 날짜는 회색 안내이고 미래 날짜만 다시 고르라는 오류를 낸다", () => {
  const html = screen({}, 0, true);
  assert.match(html, /<p>기록해 둔 날을 골라 주세요\.<\/p>/);
  assert.doesNotMatch(html, /role="alert"|aria-invalid="true"|다시 골라/);
  assert.match(screen({ speed: { prevDate: "2026-12-26" } }, 0, true), /role="alert"[^>]*>이전 기록 날짜를 다시 골라 주세요/);
});

test("3. 일과로 전환하면 속도 결과를 접고 일과의 전제와 회색 주의를 표시한다", () => {
  const patch = { character: { level: 270, exp: 10 }, goal: "gold", speed: { daysAgo: 1, prevLevel: 267, prevExp: 0 } };
  const speed = screen(patch, 0, true);
  assert.match(speed, /기록이 없다면 하루 일과로 대충 보기/);
  assert.match(speed, /하루 평균 오른 경험치/);
  const html = screen({ ...patch, routine: { mode: "routine", parkRuns: 7, huntHalfHours: 2 } }, 0, true);
  assert.equal(html.match(/class="ch-result"/g)?.length, 1);
  assert.doesNotMatch(html, /하루 평균 오른 경험치|지금 속도가 계속|ch-previous|ch-error/);
  for (const text of ["기록으로 계산하기로 돌아가기", "하루 몬스터파크 판수", "하루 사냥 시간", copy.routineNote]) {
    assert.ok(html.includes(text), text);
  }
  assert.ok(html.includes('<p class="ch-note">' + messages.afterSeason + " " + copy.routineExtra + "</p>"));
});

test("3. 일과 0판·0시간은 안내만 표시한다", () => {
  const html = screen({ routine: { mode: "routine" } }, 0, true);
  assert.match(html, /하루에 몬스터파크를 몇 판, 사냥을 몇 시간 하는지 골라 주세요\./);
  assert.doesNotMatch(html, /ch-result|1,000일|닿기 어렵습니다|대략 본 값입니다/);
});

test("4. 낮은 난이도 점수를 늘 함께 세고 옛 저장값의 끔은 되살리지 않는다", () => {
  const day = "2026-12-25";
  assert.equal(restoreInput(null, day).lowerDifficulty, "include");
  for (const setting of ["include", "highestOnly"]) {
    assert.equal(restoreInput(JSON.stringify({ lowerDifficulty: setting }), day).lowerDifficulty, "include");
  }
  const patch = { bossClears: ["lotus.normal", "lotus.hard"] };
  const bosses = screen(patch, 2);
  assert.doesNotMatch(bosses, /role="switch"/);
  assert.ok(bosses.includes("<p>" + copy.lower + "</p>"));
  assert.match(bosses, /4,900 \/ 5,000점/);
  for (const lowerDifficulty of [undefined, "highestOnly", "include"]) {
    assert.match(screen({ ...patch, lowerDifficulty }, 3), /보스<\/span><b>600코인/);
  }
});

test("5. 소개·예시와 티어별 공지 점수를 보여 주고 실제 첫 입력 후 예시를 지운다", () => {
  const html = render(planner.default);
  for (const text of [copy.intro, copy.tierHelp, copy.job, copy.example]) assert.ok(html.includes(text), text);
  assert.match(html, /<option value="gold">골드 · 15,000점<\/option>/);
  for (const { id, points } of TIERS) assert.ok(html.includes(tierNames[id] + " · " + points.toLocaleString("ko-KR") + "점"));
  const edited = render(function Edit() {
    const state = useChallengersInput();
    if (state.example) state.current.edit("level", "262");
    return createElement(planner.PlannerView, { state, active: 0, open: false });
  });
  assert.doesNotMatch(edited, /예시 값으로 보여 드리는 중입니다/);
  assert.match(edited, /3,600 \/ 5,000점/);
});

test("6. 레벨만 올린 경우와 현재 점수에서 보스를 뺀 경우를 구별한다", () => {
  const patch = { goal: "gold", bossClears: ["lotus.hard"] };
  const html = screen(patch);
  assert.match(html, /280레벨까지 키우면 보스 없이도 골드에 닿습니다\./);
  assert.ok(html.includes(copy.checkOne));
  assert.match(html, /빼면 지금 점수로는 모자랍니다/);
  assert.match(screen({ ...patch, character: { level: 280 } }), /빼도 됩니다/);
  assert.match(screen({ goal: "diamond" }), /보스 없이 가려면 294레벨 60%까지 키워야 합니다\./);
});

test("7. 보스 필수 목표에서 안내 버튼은 잡을 보스 탭으로 이동한다", () => {
  assert.doesNotMatch(screen({ goal: "diamond" }), /이 목표는 보스 점수가 꼭 필요합니다/);
  const today = "2026-12-25";
  const state = { input: parse('{"goal":"master"}', today), today, week: 2, weeks: {} };
  const selected = [];
  const view = planner.PlannerView({ state, active: 0, open: false, setActive: index => selected.push(index) });
  function find(node, match) {
    if (!node?.props) return;
    if (match(node)) return node;
    for (const child of [node.props.children].flat()) {
      const result = find(child, match);
      if (result) return result;
    }
  }
  const panel = find(view, node => node.props.id === "ch-panel-week").props.children;
  const button = find(panel.type(panel.props), node => node.type === "button" && node.props.children === copy.bossTodo);
  const original = { document: globalThis.document, requestAnimationFrame: globalThis.requestAnimationFrame };
  try {
    globalThis.document = { getElementById: id => ({ focus: () => selected.push(id) }) };
    globalThis.requestAnimationFrame = () => {};
    button.props.onClick();
    assert.deepEqual(selected, [2, "ch-tab-bosses"]);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
  for (const goal of ["master", "grandmaster", "ranking"]) {
    const html = screen({ goal });
    assert.ok(html.includes(copy.bossTodo));
    assert.match(html, /힐데 노멀은 270레벨부터 들어갈 수 있습니다\./);
  }
});

test("8·5차 ⑤ 패스 가격·한도와 사용·해제 조건을 함께 보여 주고 이번 주에는 놓친 횟수만 보인다", () => {
  const text = "패스는 놓친 주간 성장 미션을 나중에 채우는 유료 아이템입니다(10,000 메이플포인트, 시즌 동안 최대 12번). 지난주까지 놓친 주라면 어느 주에나 쓸 수 있고, 채울 수 있는 횟수가 0회일 때는 새로 체크할 수 없지만 이미 패스를 체크한 주는 풀 수 있습니다.";
  for (const html of [screen({}, 3, false, "2026-12-17"), screen({}, 3), screen({ weeks: { 1: { passUsed: true } } }, 3)]) {
    assert.ok(html.includes("<h2>주간 성장 미션</h2><p>" + text + "</p>"));
    assert.doesNotMatch(html, /지금은 잠겨 있습니다/);
  }
  assert.doesNotMatch(screen({ weeks: { 1: { weeklyDone: true } } }), /패스로 채울/);
  assert.match(screen({}, 0, false, "2026-12-31"), /놓친 주간 미션 2번을 패스로 채울 수 있습니다\./);
});

test("9. 230레벨에서 첫 미션과 계산 가능 레벨을 안내한다", () => {
  const html = screen({ character: { level: 230 } });
  assert.match(html, /그 전에는 260레벨까지 키우는 것이 할 일입니다\./);
  assert.match(html, /며칠 걸릴지 계산은 260레벨부터 됩니다\./);
});

test("10·A. 시작 전 92일은 속도와 일과 모두 12월 17일부터 세어 경고한다", () => {
  const patches = [
    { character: { level: 266, exp: 0 }, goal: "bronze", speed: { prevLevel: 265, prevExp: 98.9, daysAgo: 1 } },
    { character: { level: 262, exp: 0 }, goal: "bronze", routine: { mode: "routine", parkRuns: 0, huntHalfHours: 5 } },
  ];
  for (const patch of patches) {
    const html = screen(patch, 0, true, "2026-12-13");
    assert.match(html, /시즌 시작\(12\/17\)부터 키우면 약 92일 걸립니다\./);
    assert.match(html, /이 속도면 시즌이 끝나는 3\/18까지 닿기 어렵습니다\. 보스 점수를 더하면 필요한 레벨이 내려갑니다\./);
    assert.doesNotMatch(html, /전에 닿습니다|3월 15일|3월 19일/);
  }
});

test("11. 보스 탭은 체크의 뜻과 입장 전 점수 제외를 안내한다", () => {
  const html = screen({}, 2);
  assert.ok(html.includes("<h2>잡을 보스</h2><p>" + copy.bossHelp + "</p><p>" + copy.bossRule));
  assert.ok(html.includes(copy.entryLow(270)) && html.includes(copy.entryLow(280)));
});

test("12. 티어 사다리의 1,400점은 남은 점수이고 랭킹 위 조건은 순위다", () => {
  const html = screen({ character: { level: 262 } }, 1);
  assert.match(html, /1,400점 남음<\/strong>/);
  assert.doesNotMatch(html, /\+1,400점/);
  assert.ok(html.includes(copy.ranking));
});

test("13. 코인 합계 제목 아래 집계 기준과 상급 코인의 출처를 둔다", () => {
  assert.ok(screen({}, 3).includes("<h2>지금까지 받은 챌린저스 코인</h2><p>" + copy.coinHelp + "</p>"));
});

test("14. 계산 기준은 한 줄 버튼으로 접혀 있고 낮은 난이도 규칙을 확정으로 말한다", () => {
  const html = screen({ character: { level: 262 }, bossClears: ["lotus.hard"] });
  assert.match(html, /aria-expanded="false" aria-controls="ch-rules">계산 기준 보기<\/button>/);
  assert.match(html, /id="ch-rules" hidden=""/);
  assert.match(html, /5,500 \/ 5,000점/);
  assert.match(html, /<p>높은 난이도를 잡으면 같은 보스의 낮은 난이도 점수와 코인도 함께 받습니다\.<\/p>/);
});

test("15. 게임에서 먼저 완료한 뒤 주간 미션을 체크하도록 안내한다", () => {
  assert.match(screen(), /목요일 0시에 초기화됩니다\. 게임에서 ‘완료하기’를 누른 뒤, 여기에도 체크해 두면 코인 합계에 들어갑니다\./);
});

test("16. 네 탭과 두 예측에 줄임말·내부 용어·영어 코드명이 노출되지 않는다", () => {
  for (const active of [0, 1, 2, 3]) {
    for (const mode of ["speed", "routine"]) {
      const html = screen({ character: { level: 262 }, speed: { daysAgo: 1, prevLevel: 260, prevExp: 0 },
        routine: { mode, parkRuns: 1 }, bossClears: ["lotus.hard"] }, active, true);
      const labels = [...html.matchAll(/(?:aria-label|placeholder)="([^"]*)"/g)].map(m => m[1]);
      const text = [html.replace(/<[^>]+>/g, " "), ...labels].join(" ");
      assert.doesNotMatch(text, /셔요|원장|레인|엔진|테섭|챌섭|도핑|하위 포함|최고만|undefined|null/);
      assert.doesNotMatch(text.replaceAll("HEXA", "").replace(/스탯I{1,3}V?/g, "").replaceAll("n%", ""), /[A-Za-z]/);
      assert.ok(text.includes("본 서버 공지(12/17) 기준"));
    }
  }
});

test("17. 미리보기의 용도와 주간 기록 안내는 시즌 전만 표시한다", () => {
  for (const active of [0, 1, 2, 3]) {
    for (const text of [copy.preview, copy.previewNote]) {
      assert.ok(screen({}, active, false, "2026-12-16").includes(text));
      assert.ok(!screen({}, active, false, "2026-12-17").includes(text));
    }
  }
});

test("B. 한국 날짜 12/17 하루만 1주차에 점검 종료 안내를 보인다", () => {
  for (const utc of ["2026-12-16T14:59:59Z", "2026-12-16T15:00:00Z", "2026-12-17T14:59:59Z", "2026-12-17T15:00:00Z"]) {
    const day = kstToday(Date.parse(utc));
    const html = screen({}, 0, false, day);
    assert.equal(html.includes("12/17 점검이 끝난 뒤부터 미션이 시작됩니다."), day === "2026-12-17");
    if (day === "2026-12-17") assert.match(html, /<b>1주차<\/b>/);
  }
});

test("C. 선택한 탭 다음 Tab 대상은 연결된 본문이다", () => {
  for (const active of [0, 1, 2, 3, 4]) {
    const html = screen({}, active);
    const nav = html.match(/<nav role="tablist".*?<\/nav>/)[0];
    const selected = nav.match(/<button [^>]*aria-selected="true"[^>]*>/g);
    assert.equal(selected.length, 1);
    assert.match(selected[0], /tabindex="0"/i);
    assert.equal(nav.match(/tabindex="-1"/gi)?.length, 4);
    const id = selected[0].match(/aria-controls="([^"]+)"/)[1];
    const rest = html.slice(html.indexOf(nav) + nav.length);
    const panel = rest.match(/<(?:button|input|select|a |div role="tabpanel")[^>]*>/g)
      .find(tag => !tag.includes("hidden") && !/tabindex="-1"/i.test(tag));
    assert.ok(panel.includes('role="tabpanel"') && panel.includes('id="' + id + '"'));
    assert.match(panel, /tabindex="0"/i);
  }
});

test("입력 지우기를 확인했을 때만 지금 레벨 입력으로 포커스를 옮긴다", () => {
  const calls = [];
  const today = "2026-12-25";
  const input = { ...parse(null, today), lowerDifficulty: "include" };
  const original = { window: globalThis.window, document: globalThis.document };
  try {
    globalThis.window = { scrollTo() {} };
    globalThis.document = { getElementById: id => ({ focus: () => calls.push(id) }) };
    for (const confirmed of [false, true]) {
      const state = { input, today, week: 2, weeks: {}, reset: () => confirmed };
      const view = planner.PlannerView({ state, active: 2, open: true, setOpen() {}, setActive() {} });
      const findClear = node => {
        if (!node?.props) return;
        if (node.type === "button" && node.props.children === copy.clear) return node;
        for (const child of [node.props.children].flat()) {
          const match = findClear(child);
          if (match) return match;
        }
      };
      findClear(view).props.onClick();
      assert.deepEqual(calls, confirmed ? ["ch-level"] : []);
    }
    assert.match(screen(), /<input id="ch-level"/);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

test("보스 탭 첫 카드에 체크, 누적, 남은 점수, 달성선과 제외 복구를 표시한다", async () => {
  const input = { character: { level: 295 }, goal: "master", bossClears: ["hilde.normal"], bossSkips: ["lotus.extreme"] };
  const html = screen(input, 2);
  const card = page => page.match(/<section class="ch-card ch-route">.*?<\/section>/)[0];
  const route = card(html);
  const rows = route.match(/<li>.*?<\/li>/g);
  assert.ok(html.indexOf(route) < html.indexOf("<h2>잡을 보스</h2>"));
  assert.match(route, /<h2>잡을 보스 길<\/h2>/);
  assert.deepEqual([...route.matchAll(/aria-pressed="(true|false)">([^<]+)/g)].map(match => match.slice(1)),
    [["true", "점수 낮은 순"], ["false", "횟수 적게"]]);
  assert.equal(rows.length, 9);
  assert.match(rows[0], /type="checkbox" checked="".*힐데 노멀.*보스 누적 5,000점.*13,100점 남음/);
  assert.match(rows.at(-2), /루시드 하드.*보스 누적 16,800점.*1,300점 남음/);
  assert.match(rows.at(-1), /진 힐라 노멀.*보스 누적 18,800점.*0점 남음.*여기까지 잡으면 마스터 달성/);
  assert.equal(route.match(/여기까지 잡으면/g).length, 1);
  assert.equal(route.match(/못 잡아요/g).length, rows.length);
  assert.doesNotMatch(route, /레벨부터 입장/);
  assert.doesNotMatch(route.split("</ol>")[0], /스우 익스트림/);
  assert.match(route, /제외한 보스.*스우 익스트림.*되돌리기/);
  assert.doesNotMatch(screen(input), /잡을 보스 길/);
  assert.doesNotMatch(await read("lib/challengers-copy.mjs"), /쉬운/);
  assert.doesNotMatch(route, /쉬운|undefined|null/);

  const full = card(screen({ character: { level: 259 }, goal: "ranking", lowerDifficulty: "include" }, 2));
  const missions = full.match(/<li>.*?<\/li>/g);
  // 힐데는 입장 레벨을 적어 보여 주고, 다른 보스는 들어갈 수 있을 때만 권한다.
  const direct = BOSS_MISSIONS.filter(row => row.boss === "hilde" || entryLevel(row.id) <= 259 &&
    !BOSS_MISSIONS.some(other => other.boss === row.boss && other.rank > row.rank));
  assert.equal(missions.length, 18);
  assert.deepEqual(missions.map(row => row.match(/<b>([^<]+)<\/b>/)[1]),
    direct.sort((a, b) => a.points - b.points).map(row => bossNames[row.boss] + " " + difficulties[row.difficulty]));
  assert.match(full, /스우 익스트림.*16,900점.*보스 누적 63,700점/);
  const locks = [];
  for (const row of missions) {
    const name = row.match(/<b>([^<]+)<\/b>/)[1];
    const labels = row.match(/\d+레벨부터 입장/g) ?? [];
    assert.equal(row.includes('disabled=""'), labels.length > 0, name);
    for (const label of labels) locks.push([name, label]);
  }
  assert.deepEqual(locks, [
    ["힐데 노멀", "270레벨부터 입장"], ["힐데 하드", "280레벨부터 입장"], ["힐데 익스트림", "285레벨부터 입장"],
  ]);
});

test("보스 길은 점수와 힐데 조건을 구별하고 가정, 빈 길과 부족분을 표시한다", () => {
  const plan = { character: { level: 295 }, goal: "master", lowerDifficulty: "include" };
  const route = input => screen({ ...plan, ...input }, 2).match(/<section class="ch-card ch-route">.*?<\/section>/)[0];
  assert.match(route({}), /힐데 노멀.*여기까지 잡으면 마스터 달성/);
  assert.doesNotMatch(route({}), /여기까지 잡으면 마스터 목표 점수 달성|힐데 노멀 격파 필요/);
  assert.ok(route({ goal: "diamond" }).includes(copy.routeLevel));
  assert.ok(route({ bossClears: ["lotus.extreme", "hilde.normal"] }).includes(copy.routeDone));
  const only = route({ bossClears: ["lotus.extreme", "kalos.normal"] });
  assert.match(only, /점수는 충분합니다. 노멀 힐데만 혼자 잡으면 마스터입니다.*힐데 노멀.*여기까지 잡으면 마스터 달성/);
  assert.equal(only.match(/여기까지 잡으면/g).length, 1);
  const excluded = route({ bossSkips: BOSS_MISSIONS.map(row => row.id) });
  assert.ok(excluded.includes(copy.routeShort(18100)));
  assert.ok(excluded.includes(copy.routeExcluded));
  assert.doesNotMatch(excluded, /마스터 달성/);
  const locked = route({ character: { level: 269 } });
  assert.match(locked, /마스터 목표 점수 달성.*힐데 노멀 격파에 270레벨이 필요합니다/);
  assert.doesNotMatch(locked, /마스터 달성|점수가 모자랍니다/);
});

test("저장된 미등록 정렬값은 점수 낮은 순으로 복구하고 잠긴 줄은 체크할 수 없다", () => {
  const input = { character: { level: 269 }, goal: "grandmaster" };
  const card = patch => screen(patch, 2).match(/<section class="ch-card ch-route">.*?<\/section>/)[0];
  const route = card({ ...input, order: "unknown", bossRouteOrder: "unknown" });
  assert.equal(route, card(input));
  assert.match(route, /aria-pressed="true">점수 낮은 순/);
  assert.match(route, /공지의 보스 미션 점수.*실제 난이도와 다를 수 있습니다/);
  assert.match(route, /<input type="checkbox" disabled=""\/><span><b>힐데 하드<\/b>.*280레벨부터 입장/);
  assert.ok(route.includes(copy.routeNeedsLevel("힐데 하드", 280)));
  assert.doesNotMatch(route, /힐데 하드 격파 필요|여기까지 잡으면|이 길을 모두 마쳐도/);
  const unlocked = card({ ...input, character: { level: 280 } });
  assert.doesNotMatch(unlocked, /280레벨부터 입장|지금 레벨로는 점수가 모자랍니다/);
});

test("길에서 제외하면 체크가 풀리고 되돌리거나 원래 목록에서 체크하면 제외가 풀린다", () => {
  const original = globalThis.window;
  const id = "lotus.extreme";
  const saved = new Map();
  try {
    globalThis.window = { localStorage: { setItem: (key, text) => saved.set(key, text) } };
    let step = 0;
    render(function EditRoute() {
      const state = useChallengersInput();
      const expected = [[[], []], [[id], []], [[], [id]], [[], []], [[], [id]], [[id], []]];
      assert.deepEqual([state.input.bossClears, state.input.bossSkips], expected[step]);
      if (step) {
        const restored = parse(saved.get("maple-challengers-s5-v1"));
        assert.deepEqual([restored.bossClears, restored.bossSkips], expected[step]);
      }
      switch (step++) {
        case 0: case 4: state.toggle("bossClears", id); break;
        case 1: case 2: case 3: state.toggleBossSkip(id); break;
      }
      return null;
    });
    assert.equal(step, 6);
  } finally {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
});
