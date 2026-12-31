import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { initialLiberation } from "../lib/liberation.mjs";

let vite, page, expPage, LiberationBody;
before(async () => {
  const root = new URL("../", import.meta.url);
  vite = await createServer({
    configFile: false, appType: "custom",
    cacheDir: fileURLToPath(new URL("dist/liberation-ui-cache", root)),
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { "@": fileURLToPath(root) } },
    server: { middlewareMode: true, watch: null, ws: false },
    oxc: { jsx: { runtime: "automatic" } },
  });
  const load = f => vite.ssrLoadModule("/app/" + f);
  page = await load("liberation/page.tsx");
  expPage = await load("challengers/page.tsx");
  ({ LiberationBody } = await load("liberation/liberation.jsx"));
});
after(async () => { await vite?.close(); });

const start = "2026-12-31";
const render = (input, date = start) => renderToStaticMarkup(createElement(LiberationBody, { input, date }));
const text = html => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("해방 계산기는 자기 화면을 갖고 경험치 계산기에는 연결 단추만 남는다", () => {
  const exp = renderToStaticMarkup(createElement(expPage.default));
  assert.match(exp, /<a href="[^"]*\/liberation\/">해방 계산기<\/a>/);
  assert.doesNotMatch(exp, /어둠의 흔적|모은 흔적|libBody|id="liberation"/);
  assert.equal(exp.match(/role="tab"/g)?.length, 4);
  const html = renderToStaticMarkup(createElement(page.default));
  assert.match(html, /<h1>제네시스 무기 <span>해방 계산기<\/span><\/h1>/);
  assert.match(html, /<a href="[^"]*\/challengers\/">경험치 계산기<\/a>/);
  assert.match(html, /data-ready="false"/);
  assert.match(page.metadata.title, /해방 계산기/);
});

test("입력은 기본값에서 시작하고 비교 날짜는 그달 말일이다", () => {
  const html = render(initialLiberation(), "2027-02-14");
  assert.match(html, /2월 28일까지 검은 마법사/);
  assert.match(html, /매주 155 · 매달 600 · 남은 흔적 6,500/);
  assert.doesNotMatch(html, /type="date"|계산하기|undefined|NaN|Infinity/);
  assert.equal(html.match(/role="radiogroup"/g)?.length, 9);
  assert.equal(html.match(/role="radio"[^>]*aria-checked="true"/g)?.length, 9);
  assert.equal(html.match(/<select /g)?.length, 8);
  assert.equal(html.match(/type="checkbox"/g)?.length, 8);
  assert.match(html, /aria-label="검은 마법사 이번 달 완료"/);
  assert.match(html, /aria-label="스우 이번 주 완료"/);
  assert.match(html, /role="switch" aria-label="제네시스 패스" aria-checked="false"/);
  assert.match(html, /liberation-icons\/von-leon.png/);
  assert.match(html, /liberation-icons\/trace.png/);
});

test("패스 사용 시 결과와 비교를 입력보다 먼저 표시하고 표는 접는다", () => {
  const html = render({ ...initialLiberation(), pass: true });
  assert.match(text(html), /해방 날짜 2027년 2월 1일 \(월\) 32일 뒤 1차 해방 2027년 1월 1일 목요일과 1일에 바로 잡을 때/);
  assert.match(text(html), /12월 31일까지 검은 마법사 잡으면 2027년 2월 1일 안 잡으면 2027년 2월 11일 10일 빨라집니다 지금 상태 .*잡는 보스/);
  assert.match(html, /매주 465 · 매달 1,800 · 남은 흔적 6,500/);
  assert.match(html, /<details class="libLedger"><summary>날짜별 흔적<\/summary>/);
  assert.match(html, /aria-label="검은 마법사 하드·익스트림 1,800개"/);
  assert.match(html, /aria-label="더스크 카오스 195개"/);
  assert.equal(html.match(/<tbody>.*?<\/tbody>/s)[0].match(/<tr>/g).length, 7);
});

test("파티 보상과 비교 숨김, 이미 1차를 지났거나 모두 모은 상태", () => {
  const input = initialLiberation();
  input.pass = true;
  input.bosses.will.party = 6;
  input.stage = "verus-hilla";
  input.traces = 1000;
  assert.match(render(input), /해방 날짜는 같습니다/);
  input.blackMage.done = true;
  const html = render(input);
  assert.match(html, /aria-label="윌 노멀 12개"/);
  assert.match(html, /흔적을 모두 모았습니다/);
  assert.doesNotMatch(html, /libCompare|까지 검은 마법사|libMilestones[^<]*>.*?1차 해방 [0-9]/);
  input.blackMage.on = input.blackMage.done = false;
  input.traces = 0;
  for (const boss of Object.values(input.bosses)) boss.mode = "none";
  const none = render(input);
  assert.match(none, /잡는 보스가 없습니다/);
  assert.doesNotMatch(none, /넘게 걸림/);
  assert.doesNotMatch(none, /libCompare|null일|NaN/);
});
