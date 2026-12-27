import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");

test('오늘 시세 기본값과 직접 바꾼 시세·도핑은 저장 후 복원된다',async()=>{
  const {defaultMainInput}=await import('../lib/main-planner.mjs');
  const {mergeSaved,parseSaved,serializeSaved}=await import('../lib/saved-input.mjs');
  const {efficiencyDefaults}=await import('../lib/exp-efficiency.mjs');
  const input=defaultMainInput('2026-10-25');
  assert.equal(input.market.maplePoints,2150);assert.equal(input.market.ordinaryPrice,2050000);assert.equal(input.market.detectivePrice,1e8);
  Object.assign(input.market,{maplePoints:2300,ordinaryPrice:2100000,detectivePrice:0,won:1600});
  input.efficiency={bonus:250,doping:{coupon:200,extra:0,potion:20,ring:0,pendant:true,title:false,other:0}};
  const saved=parseSaved(serializeSaved(input),'2026-10-26');
  assert.deepEqual(saved.market,input.market);assert.deepEqual(saved.efficiency,input.efficiency);assert.equal(saved.routine.huntBonusPct,300);
  assert.equal(efficiencyDefaults(saved).maplePoints,2300);assert.equal(efficiencyDefaults(saved).bonus,250);
  const old=mergeSaved({routine:{huntBonusPct:500}},'2026-10-25');assert.equal(old.market.maplePoints,2150);assert.equal(old.routine.huntBonusPct,500);assert.equal(old.efficiency.bonus,null);assert.equal(efficiencyDefaults(old).bonus,500);
  for(const broken of [null,[],{maplePoints:0,won:NaN,ordinaryPrice:-1}])assert.equal(mergeSaved({market:broken},'2026-10-25').market.maplePoints,2150);
});

test("옛 PLUS 저장값은 저장한 날의 진행도로 복구하고 새 진행도·두 목표 입력은 그대로 되살린다", async () => {
  const { mergeSaved, parseSaved, serializeSaved } = await import(new URL("lib/saved-input.mjs", root).href);
  const old = mergeSaved({ start: "2026-09-17", plus: { tier: "prime", claimedLevel: 0 } }, "2026-10-10");
  assert.equal(old.plus.currentLevel, 3);
  assert.equal(old.plus.levelPoints, 250);
  assert.equal(old.plus.weeklyPoints, 2500);
  assert.equal(old.plus.thisWeekRemaining, 0);
  assert.equal(old.personal.mission.intervalEnabled, false);
  assert.equal(old.personal.mission.secondTarget, null);
  const before = mergeSaved({ start: "2026-09-17", plus: { claimedLevel: 10 } }, "2026-10-10");
  assert.equal(before.plus.currentLevel, 10, "이미 받아 썼다는 옛 입력을 낮추지 않는다");
  const actual = mergeSaved({ start: "2026-10-09", plus: { currentLevel: "2", claimedLevel: "1", levelPoints: "500", weeklyPoints: "1000", thisWeekRemaining: "250" }, personal: { mission: { intervalEnabled: true, secondTarget: { level: "290", exp: "91.978" } } } }, "2026-10-10");
  assert.deepEqual(actual.plus, { enabled: true, tier: "prime", currentLevel: 2, claimedLevel: 1, levelPoints: 500, weeklyPoints: 1000, thisWeekRemaining: 250 });
  assert.deepEqual(actual.personal.mission.secondTarget, { level: 290, exp: 91.978 });
  assert.deepEqual(parseSaved(serializeSaved(actual), "2026-10-11"), actual);
  assert.equal(mergeSaved({ start: "2026-09-17", plus: { currentLevel: 2 } }, "2026-10-10").plus.levelPoints, 0, "명시한 진행도에 옛 최대 포인트 잔량을 섞지 않는다");
});

const fetchBuilt = async (tag, path) => {
  const workerUrl = new URL("dist/server/index.js", root);
  const worker = await import(`${workerUrl.href}?${tag}-${Date.now()}`);
  return worker.default.fetch(new Request(`http://localhost${path}`), {
    ASSETS: { fetch: async () => new Response("", { status: 404 }) },
  }, {});
};

// 공개 경로에서 내려간 퍼스널 플래너의 기존 화면 단언은 보관된 컴포넌트를 직접 렌더해서 이어 간다.
let legacyPersonalHtml;
async function withSourceServer(name, render) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    configFile: false,
    appType: "custom",
    cacheDir: fileURLToPath(new URL(`dist/${name}-ssr-cache`, root)),
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { "@": fileURLToPath(root) } },
    server: { middlewareMode: true, watch: null, ws: false },
    oxc: { jsx: { runtime: "automatic" } },
  });
  try {
    return await render(vite);
  } finally {
    await vite.close();
  }
}

const renderLegacyPersonal = () => withSourceServer("legacy", async vite => {
  const [{ createElement }, { renderToString }, { defaultMainInput }] = await Promise.all([
    import("react"), import("react-dom/server"), import("../lib/main-planner.mjs"),
  ]);
  const { default: PersonalPlanner } = await vite.ssrLoadModule("/app/personal-planner.tsx");
  const { SSR_START } = await vite.ssrLoadModule("/app/use-main-input.ts");
  const { createMainContext } = await vite.ssrLoadModule("/lib/exp-tables.ts");
  return renderToString(createElement(PersonalPlanner, {
    ctx: createMainContext(),
    state: { today: SSR_START, input: defaultMainInput(SSR_START) },
  }));
});

// 드론 탭은 첫 화면이 아니라서 소스를 직접 그려 확인한다.
const renderDroneTab = () => withSourceServer("drone", async vite => {
  const [{ createElement }, { renderToString }] = await Promise.all([import("react"), import("react-dom/server")]);
  const { default: Home } = await vite.ssrLoadModule("/app/home.tsx");
  return renderToString(createElement(Home, { initialTab: "drone" }));
});

const renderBuiltSsrHtml = async (tag, path) => {
  if (!path) return legacyPersonalHtml ??= renderLegacyPersonal();
  const response = await fetchBuilt(tag, path);
  assert.equal(response.status, 200);
  return response.text();
};

test("저장 입력은 PLUS 수량을 출석분으로 복제하지 않고 비약만 한 번 옮긴다", async () => {
  const { mergeSaved, parseSaved, serializeSaved } = await import(new URL("lib/saved-input.mjs", root).href);
  const old = { level: 286, items: { adv: "6000", sauna: "4", booster: "40", potion279: "1" }, routine: { huntHoursPerWeek: 4 } };
  const r = mergeSaved(old, "2026-10-09");
  assert.equal(r.items.adv, 6000);
  assert.equal(r.items.sauna, 4);
  assert.equal(r.items.booster, 40);
  assert.equal(r.items.potion279, 0);
  assert.deepEqual(r.attendance, { potion269: 0, potion279: 1, adv: 0, booster: 0, sauna: 0 });
  assert.equal(r.routine.huntFieldKey, "flame");
  assert.equal(r.routine.huntFieldLevel, 286);
  assert.equal(r.routine.huntMeasuredEokPer30Min, 0);
  assert.deepEqual(parseSaved(serializeSaved(r), "2026-10-10"), r, "재저장해도 옮기거나 더하지 않는다");
  const fresh = mergeSaved({ ...old, attendance: { adv: "2000", potion269: "1" }, routine: { huntFieldKey: "direct", huntFieldLevel: "293", huntMeasuredEokPer30Min: "1000" } }, "2026-10-09");
  assert.equal(fresh.items.adv, 6000);
  assert.equal(fresh.attendance.adv, 2000);
  assert.equal(fresh.attendance.potion269, 1);
  assert.equal(fresh.routine.huntFieldLevel, 293);
  assert.equal(fresh.routine.huntMeasuredEokPer30Min, 1000);
});

test("실제 서버 화면에서 입력과 결과는 버튼으로 한 묶음씩만 보인다", async () => {
  const html = await renderBuiltSsrHtml("reward-sections");
  // 실제 HTML의 hidden 속성을 검사한다: 입력은 첫 묶음, 결과는 포인트 배분만 처음에 보인다.
  const panes = [...html.matchAll(/<div class="(pb-pane|pb-result-section)" role="tabpanel"([^>]*)>/g)].map(m => ({ kind: m[1], hidden: /\bhidden/.test(m[2]) }));
  const inputs = panes.filter(row => row.kind === "pb-pane");
  const results = panes.filter(row => row.kind === "pb-result-section");
  assert.equal(inputs.length, 8);
  assert.deepEqual(inputs.map(row => row.hidden), [false, true, true, true, true, true, true, true]);
  assert.equal(results.filter(row => !row.hidden).length, 1);
  for (const label of ["캐릭터", "성장 미션", "패스", "보유 보상", "보스", "일과·사냥", "플레임", "사용 시점", "포인트 배분", "주차별", "단계표", "경험치 내역"]) assert.ok(html.includes(`<b>${label}</b>`), label);
  assert.doesNotMatch(html, /이 계산이 기대는 가정/);
  assert.doesNotMatch(html, /경험치 기준 · 하루1소재/);
  assert.match(html, /앞으로 받을 코인/);
  assert.match(html, /플레임에서 받을 조각/);
  assert.match(html, /출석 보상 전부 넣기/);
  assert.match(html, /이 캐릭터에 쓸 남은 것만 넣어 주세요/);
  assert.match(html, /지금 PLUS 레벨/);
  assert.match(html, /무료 이미 받은 보상 레벨/);
  assert.match(html, /프리미엄 이미 받은 보상 레벨/);
  assert.match(html, /프라임 이미 받은 보상 레벨/);
  assert.match(html, /무료 보상만 받았어요/);
  assert.match(html, /주간 획득 포인트/);
  assert.match(html, /그다음 목표도 넣기/);
  assert.doesNotMatch(html, /290레벨부터는 예상 목표가 조금 다를 수 있어요|PLUS는 매주 2,500포인트를 채운 기준으로 계산해요/);
  assert.match(html, /평소 사냥터 몬스터/);
  assert.match(html, /30분 사냥으로 실제 얻은 경험치\(억\)/);
  assert.match(html, /value="flame" selected=""/);
});

test("탭은 아이템 환산, 보상표·자료, 끝난 블루 아카이브 드론 순서이고 첫 화면은 아이템 환산이다", async () => {
  const [home, index] = await Promise.all([read("app/home.tsx"), read("app/page.tsx")]);
  const page = home;
  assert.match(page, /type ViewTab = "drone" \| "items" \| "reference"/);
  assert.match(page, /useState<ViewTab>\(initialTab\)/);
  assert.match(index, /<Home initialTab="items" \/>/);
  assert.match(page, /role="tablist"/);
  const at = ["아이템 환산", "보상표·자료", "블루 아카이브 드론"].map(label => page.indexOf(`label: "${label}"`));
  assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], at.join());
  assert.match(page, /12\/16에 끝난 이벤트/);
  assert.doesNotMatch(page, /label: "퍼스널 버닝"/);
  // 종료된 챌섭 계산기와 버닝 비욘드 탭은 없다.
  assert.doesNotMatch(page, /챌섭 계산기|260→280|버닝 비욘드|CHALLENGERS/);
  assert.doesNotMatch(page, /activeTab === "calculator"|activeTab === "pre280"/);
});

test("챌섭 계산기와 버닝 비욘드 코드가 소스에 남아 있지 않다", async () => {
  const [page, planner, items, reference, tables, hook] = await Promise.all([
    read("app/home.tsx"), read("app/personal-planner.tsx"), read("app/items-panel.tsx"), read("app/reference-panel.tsx"), read("lib/exp-tables.ts"), read("app/use-main-input.ts"),
  ]);
  const all = [page, planner, items, reference, tables, hook].join("\n");
  ["simulatePre280", "runPlanningImmediately", "calculateMayrinRoi", "eterionBonusesForDate", "challengerRewardForLevel", "simulateItemInventoryConversion(", "momentumRewardForLevel"].forEach(name => {
    if (name === "simulateItemInventoryConversion(") return; // 아이템 환산 패널이 쓰는 함수다.
    assert.ok(!all.includes(name), `${name} 가 남아 있다`);
  });
  assert.doesNotMatch(all, /advanceBurningBeyondExperience|메이린|메포샵|모멘텀 패스 1차/);
  assert.ok(!all.includes("2026-09-16"), "챌섭 종료일 상수가 남아 있다");
});

test("서버 렌더 첫 화면(/)은 아이템 환산이고 가진 아이템 계산이 시세 비교보다 먼저 나온다", async () => {
  const html = (await renderBuiltSsrHtml("ssr-items", "/")).replaceAll("<!-- -->", "");
  assert.match(html, /<title>메이플 경험치 플래너/);
  assert.match(html, /id="items-panel"/);
  assert.doesNotMatch(html, /id="personal-panel"|id="drone-panel"|id="reference-panel"/);
  assert.match(html, /아이템, 쓰면 어디까지\?/);
  const conversion = html.indexOf("전부 쓰면 어디까지 오르나요?");
  assert.ok(conversion > 0 && conversion < html.indexOf("돋보기, 얼마면 사도 될까요?"));
  assert.match(html, /<a class="topbar-link" href="[^"]*\/challengers\/">챌섭 경험치 계산기<\/a>/);
});

test("드론 탭은 끝난 이벤트라고 알리고 200→250 결과를 보여 준다", async () => {
  const html = (await renderDroneTab()).replaceAll("<!-- -->", "");
  assert.match(html, /12\/16 종료/);
  assert.match(html, /id="drone-panel"/);
  assert.doesNotMatch(html, /id="personal-panel"|id="items-panel"|id="reference-panel"/);
  assert.match(html, /남은 드론, 몇 레벨까지\?/);
  assert.match(html, /드론으로 이 캐릭터는 몇 레벨까지 오를까요\?/);
  assert.match(html, /지금까지 잡은 드론/);
  assert.match(html, /Lv\.250까지 필요한 드론/);
  assert.match(html, /55,105/); // 추천 사냥터 기준 200→250
  assert.doesNotMatch(html, /68,229/);
  assert.match(html, /사냥터 몬스터 레벨/);
  // 추천 사냥터 칸: 같은 사냥터 레벨을 묶은 줄, 사냥터 칸 안내, 표의 사냥터 이름
  assert.match(html, /<h3 id="drone-spots-title">추천 사냥터<\/h3>/);
  // 동점이면 옮기지 않는다: 200~219 블랙헤븐 한 줄(포스 글자 없음), 255~264 리멘 한 줄
  assert.match(html, /<b>Lv\.200~219<\/b><span>블랙헤븐 내부 미로7<\/span><small>몬스터 Lv\.219<\/small>/);
  assert.match(html, /<b>Lv\.220~224<\/b><span>레헬른 악몽의 시계탑 4층<\/span><em>아케인포스 240<\/em><small>몬스터 Lv\.228<\/small>/);
  assert.match(html, /<b>Lv\.255~264<\/b><span>리멘 세계가 끝나는 곳 2-5<\/span><em>아케인포스 880<\/em><small>몬스터 Lv\.264<\/small>/);
  assert.match(html, /<b>Lv\.265~266<\/b><span>호텔 아르크스 종착지 없는 횡단열차 6<\/span><em>어센틱포스 100<\/em><small>몬스터 Lv\.269<\/small>/);
  assert.doesNotMatch(html, /츄츄 아일랜드|얌얌 아일랜드|불타는 왕립 도서관/);
  // 뉴비용 설명 두 줄(실사용 점검 반영). 포스 문장은 대표 말에 기댄 것이라 한 곳에만 있다.
  assert.match(html, /<p class="drone-spots-note">몬스터 Lv\.는 그 사냥터에 나오는 몬스터 레벨이에요\. 드론도 같은 레벨로 나와요\.<\/p>/);
  assert.match(html, /<p class="drone-spots-note drone-force-note">아케인포스·어센틱포스는 그 지역 몬스터를 잡을 때 필요한 수치예요\. 드론은 포스가 모자라도 잡을 수 있어요\.<\/p>/);
  assert.equal((html.match(/포스가 모자라/g) || []).length, 1);
  assert.equal(((await read("app/drone-panel.tsx")).match(/포스가 모자라/g) || []).length, 1);
  assert.doesNotMatch(html, /포스가 부족/);
  // ±20 은 풀어 쓴다
  assert.match(html, /드론은 내 레벨에서 20레벨 차이 안쪽의 몬스터가 나오는 사냥터에서만 나와요\./);
  assert.doesNotMatch(await read("app/drone-panel.tsx"), /±/);
  // 레벨별 표: 레벨 바로 옆에 이 레벨에 드는 드론
  assert.match(html, /<th>레벨<\/th><th>이 레벨에 드는 드론<\/th><th>누적<\/th><th>드론 1마리<\/th><th>사냥터<\/th>/);
  // 처음 화면에는 범위 밖 알림이 없다
  assert.doesNotMatch(html, /drone-notice|넣을 수 있어요|높아야 해요/);
  assert.match(html, /비우면 추천 사냥터/);
  assert.match(html, /<td>블랙헤븐 내부 미로7 · Lv\.219<\/td>/);
  assert.match(html, /사냥터 칸을 비우면 레벨이 오를 때마다 추천 사냥터로 옮겨 잡는다고 보고 계산해요\./);
  assert.match(html, /일반 몬스터 사냥으로 얻는 경험치는 넣지 않았어요\. 그래서 실제로는 조금 더 올라요\./);
  assert.doesNotMatch(html, /숨겨진|비우면 내 레벨|늘 내 레벨에 맞는 사냥터/);
  // 화면에서 배수를 바꾸는 길은 여전히 없다
  assert.doesNotMatch(html, /id="drone-multiplier"|name="multiplier"/);
  assert.doesNotMatch(html, /넉넉히 잡으면/);
  // 채팅창 경험치 입력 칸은 뺐다(입력 칸·제목·안내 모두)
  assert.doesNotMatch(html, /drone-observed/);
  assert.doesNotMatch(html, /채팅창/);
  assert.doesNotMatch(html, /게임에서 본 드론 경험치/);
  // 접힌 칸의 배수 표 3줄과 사냥터 칸은 그대로
  assert.match(html, /Lv\.200~284 사냥터<\/td><td>약 85\.8마리분/);
  assert.match(html, /Lv\.285~289 사냥터<\/td><td>약 101\.3마리분/);
  assert.match(html, /Lv\.290~299 사냥터<\/td><td>약 106\.4마리분/);
  assert.match(html, /id="drone-field-level"/);
  assert.match(html, /aria-selected="true"[^>]*><b>블루 아카이브 드론<\/b>|<b>블루 아카이브 드론<\/b>/);
  // 화면에 내부 작업 용어·출처 각주가 없다.
  // 번들 파일 이름의 해시(예: home-CWZ4UycC.js)가 우연히 글자 조합과 겹쳐도 실패하지 않게 자산 경로는 뺀다.
  assert.doesNotMatch(html.replace(/\/assets\/[^"'\s>]+/g, ""), /위컴알|WZ|나무위키|하루1소재|커뮤니티 표|단일 근거|실측|조사|블로그|인벤/);
});

test("서버는 /personal과 /personal/을 제공하지 않고 보관한 화면은 고정 날짜로 렌더된다", async () => {
  const canonical = await fetchBuilt("removed-personal", "/personal");
  const trailingSlash = await fetchBuilt("removed-personal-slash", "/personal/");
  assert.equal(canonical.status, 404);
  assert.doesNotMatch(await canonical.text(), /id="personal-panel"/);
  assert.equal(trailingSlash.status, 308);
  assert.equal(trailingSlash.headers.get("location"), "/personal");
  const html = await renderBuiltSsrHtml("legacy-personal");
  assert.match(html, /id="personal-panel"/);
  assert.doesNotMatch(html, /id="calculator-panel"|id="pre280-panel"|id="items-panel"|id="reference-panel"/);
  // 날짜는 서버와 클라이언트가 같게 시작하고 마운트 뒤에 오늘로 바뀐다.
  assert.match(html, /value="2026-10-22"/);
  // 입력과 결과가 서버 렌더에도 있다.
  assert.match(html, /11\/18 마감 위치/);
  assert.match(html, /성장 미션/);
  assert.match(html, /여기까지 한 번에/);
  assert.match(html, /사냥터/);
});

test("입력은 이 브라우저에 저장하고, 저장소를 못 써도 계산은 된다", async () => {
  const hook = await read("app/use-main-input.ts");
  const saved = await read("lib/saved-input.mjs");
  assert.match(saved, /SAVED_INPUT_KEY = "maple-personal-planner-v2"/);
  // 저장소를 직접 만지는 곳은 saved-input.mjs 의 try/catch 안뿐이고, 훅은 window.localStorage 를 넘길 때도 감싼다.
  assert.equal((hook.match(/localStorage\.(getItem|setItem)/g) || []).length, 0);
  assert.equal((hook.match(/try \{/g) || []).length, 2);
  assert.match(hook, /useEffect\(\(\) => \{[\s\S]*kstToday\(\)/);
  assert.match(hook, /export const SSR_START = "2026-10-22"/);
  assert.match(hook, /loadSaved\(window\.localStorage, now\)/);
  assert.match(hook, /persistSaved\(window\.localStorage, input\)/);
  // 렌더 중에는 오늘 날짜를 읽지 않는다(서버와 첫 클라이언트 렌더가 같아야 한다).
  const initStart = hook.indexOf("useState<MainInput>");
  const initEnd = hook.indexOf("useEffect(", initStart);
  assert.ok(initStart > 0 && initEnd > initStart, "초기 상태 구간을 찾지 못함");
  const stateInit = hook.slice(initStart, initEnd);
  assert.match(stateInit, /defaultMainInput\(SSR_START\)/);
  assert.ok(!stateInit.includes("Date.now") && !stateInit.includes("kstToday"));
});

test("저장된 입력을 되살리는 규칙: 깨졌거나 옛 형식이면 기본값, 빠진 항목은 채운다", async () => {
  const { defaultMainInput } = await import(new URL("lib/main-planner.mjs", root).href);
  const { mergeSaved, parseSaved, serializeSaved, SAVED_INPUT_VERSION } = await import(new URL("lib/saved-input.mjs", root).href);
  const today = "2026-10-10";
  assert.equal(SAVED_INPUT_VERSION, 2);
  // 깨진 저장값
  assert.equal(parseSaved("", today), null);
  assert.equal(parseSaved(null, today), null);
  assert.equal(parseSaved("{not json", today), null);
  assert.equal(parseSaved("[]", today), null);
  assert.equal(parseSaved(JSON.stringify({ version: 1, input: {} }), today), null, "옛 버전");
  assert.equal(parseSaved(JSON.stringify({ version: 2 }), today), null, "입력 없음");
  assert.equal(parseSaved(JSON.stringify({ version: 2, input: 5 }), today), null, "입력이 객체가 아님");
  // 왕복
  const input = defaultMainInput(today);
  input.level = 291; input.personal.flame.stock = 1234; input.personal.bosses = [{ id: "lotus-hard", party: 2, doneThisWeek: true }];
  const restored = parseSaved(serializeSaved(input), "2026-10-11");
  assert.equal(restored.level, 291);
  assert.equal(restored.personal.flame.stock, 1234);
  assert.equal(restored.start, today, "저장한 기준일을 그대로 둔다(오늘로 바꾸는 건 화면의 선택)");
  assert.deepEqual(restored.personal.bosses, [{ id: "lotus-hard", party: 2, doneThisWeek: true }]);
  // 새로 생긴 항목은 기본값, 옛 형식 보스(id 없음)는 버림
  const old = { level: 289, personal: { bosses: [{ name: "벨로나", raw: 3e12 }, { id: "bellona-hard", party: 1 }, null], flame: { stock: 5 } }, routine: { runsPerDay: 3 } };
  const merged = mergeSaved(old, today);
  assert.equal(merged.level, 289);
  assert.equal(merged.routine.runsPerDay, 3);
  assert.equal(merged.routine.weeklyMeasuredPercent, 0, "나중에 생긴 항목은 기본값으로 채운다");
  assert.equal(merged.personal.flame.stock, 5);
  assert.deepEqual(merged.personal.flame.alloc, { shard: 3, exp: 0, erda: 0 });
  assert.deepEqual(merged.personal.bosses.map(boss => boss.id), ["bellona-hard"]);
  assert.equal(merged.plus.claimedLevel, 0);
  // 일요일 판수가 없던 때 저장한 값은 평일 판수를 따른다(기본값 2로 덮지 않는다).
  assert.equal(merged.routine.sundayRuns, 3);
  assert.equal(mergeSaved({ start: "2026-10-05", routine: { runsPerDay: 7 } }, "2026-10-05").routine.sundayRuns, 7);
  assert.equal(mergeSaved({ routine: { runsPerDay: 7, sundayRuns: 2 } }, today).routine.sundayRuns, 2, "저장된 값이 있으면 그대로");
  assert.equal(mergeSaved({}, today).routine.sundayRuns, 2);
  // 배분이 일부만 저장돼 있으면 나머지는 0: 기본 조각 3과 합쳐져 합계 6이 되면 플레임이 계산에서 빠진다.
  assert.deepEqual(mergeSaved({ personal: { flame: { alloc: { exp: 3 } } } }, "2026-10-05").personal.flame.alloc, { shard: 0, exp: 3, erda: 0 });
  assert.deepEqual(mergeSaved({ personal: { flame: { alloc: { shard: 1, exp: 1, erda: 1 } } } }, today).personal.flame.alloc, { shard: 1, exp: 1, erda: 1 });
  // 형식이 틀린 값(문자열 숫자, null, 깨진 날짜)은 화면이 죽지 않게 엔진 규칙으로 바로잡는다.
  const fixed = parseSaved(JSON.stringify({ version: 2, input: { exp: "45", level: "288", start: "bad" } }), today);
  assert.equal(fixed.exp, 45);
  assert.equal(fixed.level, 288);
  assert.equal(fixed.start, today, "깨진 기준일은 오늘로");
  const nulls = parseSaved(JSON.stringify({ version: 2, input: { exp: null, level: null, personal: { flame: { stock: null, alloc: { shard: 1.9 } } } } }), today);
  [nulls.exp, nulls.level, nulls.personal.flame.stock].forEach(value => assert.ok(Number.isFinite(value), String(value)));
  assert.equal(nulls.inputWarnings, undefined);
  assert.equal(nulls.end, undefined);
});

test("저장소가 던져도 loadSaved/persistSaved 는 죽지 않는다", async () => {
  const { defaultMainInput } = await import(new URL("lib/main-planner.mjs", root).href);
  const { loadSaved, persistSaved, SAVED_INPUT_KEY } = await import(new URL("lib/saved-input.mjs", root).href);
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("quota"); } };
  assert.equal(loadSaved(broken, "2026-10-10"), null);
  assert.equal(persistSaved(broken, defaultMainInput("2026-10-10")), false);
  const memory = new Map();
  const fake = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  assert.equal(loadSaved(fake, "2026-10-10"), null, "아직 저장 전");
  assert.equal(persistSaved(fake, defaultMainInput("2026-10-10")), true);
  assert.ok(memory.has(SAVED_INPUT_KEY));
  assert.equal(loadSaved(fake, "2026-10-11").level, 288);
});

test("보스 프리셋과 사냥터 선택이 화면에 연결돼 있다", async () => {
  const planner = await read("app/personal-planner.tsx");
  assert.match(planner, /어디까지 잡나요\?/);
  assert.match(planner, /여기까지 한 번에/);
  assert.match(planner, /bossPreset\(\{ cutoffId, partyMode: bossParty \}\)/);
  assert.match(planner, /aria-label="자주 쓰는 보스 구성"/);
  assert.match(planner, /pb-bossgrid/);
  assert.match(planner, /toggleBoss\(entry\)/);
  assert.match(planner, /bossCommunityPreset\(presetId, bossParty\)/);
  assert.match(planner, /전부 솔로/);
  assert.match(planner, /보스별 최대 인원/);
  assert.match(planner, /WEEKLY_BOSS_LIMIT/);
  assert.match(planner, /사냥터 \(몬스터 레벨이 경험치를 정합니다\)/);
  assert.match(planner, /FIELD_REGIONS\.map\(region => <optgroup/);
  assert.match(planner, /플레임 1마리<\/b> = 몬스터 Lv\./);
  assert.match(planner, /교환권 1장<\/b> = Lv\./);
  // 입력 방식과 가정이 숨지 않는다.
  assert.match(planner, />다음 목표 직접 입력</);
  assert.match(planner, />지정할 때의 레벨로 입력</);
  assert.doesNotMatch(planner, /\(정확\)/, "추정 모형을 정확하다고 쓰지 않는다");
  assert.match(planner, /하루 사냥 30분 × 횟수/);
  assert.match(planner, /compareAlloc\(input, ctx\)/);
  assert.match(planner, /이 배분으로/);
  assert.match(planner, /추천: 갈 수 있는 지역의 가장 높은 몬스터/);
  assert.match(planner, /<option value="same">내 레벨과 같은 몬스터/);
  assert.match(planner, /보유 퍼스널 EXP 포인트/);
  assert.match(planner, /사냥 추가 경험치 %/);
  assert.match(planner, /몬스터파크 추가 경험치 %/);
  assert.match(planner, /에픽 던전 추가 경험치 %/);
  assert.match(planner, /sourceLabel/);
  assert.match(await read('app/experience-source.tsx'), /EXPERIENCE_SOURCE_LABELS/);
  assert.match(await read('lib/experience-breakdown.mjs'), /hunt: "사냥", coupon4x: "경험치 4배 쿠폰\(PLUS\)", booster: "VIP 부스터\(PLUS\)"/);
  assert.match(planner, /주간 컨텐츠 직접 입력 %/);
  assert.match(planner, /이미 완료/);
});

test("스타일이 퍼스널 화면 부품을 모두 갖고 좁은 화면에서 한 줄로 쌓인다", async () => {
  const css = await read("app/globals.css");
  [".pb-cards", ".pb-card", ".pb-advice", ".pb-steps", ".pb-step", ".pb-sources", ".pb-assume", ".pb-formula", ".pb-boss", ".pb-boss-add", ".pb-choice", ".pb-check", ".pb-table-wrap"].forEach(selector => assert.ok(css.includes(selector), selector));
  assert.match(css, /\.view-tabs \{[^}]*grid-template-columns: repeat\(3, 1fr\)/);
  assert.match(css, /\.drone-panel \{/);
  // 좁은 화면 전역 table { min-width: 520px } 를 드론 기준 표만 끈다(부모 폭 안에 값이 보이게)
  assert.ok(css.includes("  table { min-width: 520px; }"));
  assert.match(css, /\.drone-bands table \{[^}]*min-width: 0;/);
  assert.match(css, /\.drone-table th:nth-child\(5\), \.drone-table td:nth-child\(5\) \{ text-align: left; min-width: 10em;/);
  assert.match(css, /\.drone-notice \{ display: block;/);
  assert.match(css, /\.drone-table td:not\(:nth-child\(5\)\) \{ white-space: nowrap; \}/);
  assert.match(css, /@media \(max-width: 1100px\) \{ \.pb-cards \{ grid-template-columns: 1fr; \} \}/);
  assert.match(css, /\.item-conversion-panel \{/);
});

test("아이템 환산 탭은 자체 보유량 입력을 쓴다", async () => {
  const items = await read("app/items-panel.tsx");
  assert.match(items, /전부 쓰면 어디까지 오르나요/);
  assert.match(items, /aria-label=\{\x60\$\{row\.label\} 보유량\x60\}/);
  assert.match(items, /simulateItemInventoryConversion\(\{ level, exp, inventory \}\)/);
  assert.match(items, /assetUrl\(row\.iconSrc\)/);
  assert.ok(items.includes('type: "potion279", mark: "비약", iconSrc: "/efficiency-icons/growth-potion-279.png"'));
  for (const icon of ["crimson-mekaberry", "growth-potion-269", "growth-potion-279", "adv-exp-coupon"]) assert.ok((await stat(new URL(`../public/efficiency-icons/${icon}.png`, import.meta.url))).size > 300, icon);
  assert.doesNotMatch(items, /퍼스널( 버닝)? 탭|goPersonal/);
});

test("보상표·자료 탭이 공식 PLUS 표와 하루1소재 표를 보여 준다", async () => {
  const reference = await read("app/reference-panel.tsx");
  assert.match(reference, /모멘텀 패스 PLUS/);
  assert.match(reference, /9월 10\/21 · 10월 11\/18 23:59 수령 마감/);
  assert.match(reference, /프리미엄·프라임은 11\/18 23:00까지 판매/);
  assert.match(reference, /퍼스널 보스 미션 37개/);
  assert.match(reference, /레벨별 플레임·교환권/);
  assert.match(reference, /카르마 블랙 큐브 85\(100개\)/);
  assert.match(reference, /36,500/);
  assert.match(reference, /30,000/);
  assert.match(reference, /11\/19 02:00까지/);
  // 프리미엄 상급 EXP 1,500은 4·7·10레벨 행에 있다.
  const premium = [...reference.matchAll(/\{ level: (\d+), free: "[^"]*", premium: "([^"]*)"/g)].map(match => [Number(match[1]), match[2]]);
  assert.deepEqual(premium.filter(([, text]) => text.includes("상급 EXP 1,500")).map(([level]) => level), [4, 7, 10]);
});

test("배포 경로와 메타데이터는 아이템 환산을 첫 화면으로 둔다", async () => {
  const [layout, workflow, pkg] = await Promise.all([read("app/layout.tsx"), read(".github/workflows/pages.yml"), read("package.json")]);
  assert.match(layout, /메이플 경험치 플래너/);
  assert.match(layout, /아이템, 쓰면 어디까지\?/);
  assert.doesNotMatch(layout, /드론/);
  await assert.rejects(stat(new URL("app/personal/page.tsx", root)), { code: "ENOENT" });
  assert.doesNotMatch(layout, /챌린저스 EXP 패스|메이린|285·290, 언제 찍을까/);
  assert.match(workflow, /pnpm run build/);
  assert.match(pkg, /tests\/exp-tables\.test\.mjs/);
  assert.match(pkg, /tests\/main-planner\.test\.mjs/);
  assert.match(pkg, /tests\/site\.test\.mjs/);
  assert.match(pkg, /tests\/drone-planner\.test\.mjs/);
});

test("버튼 줄은 내용과 연결돼 있고 방향키로 옮겨 간다", async () => {
  const planner = await read("app/personal-planner.tsx");
  assert.match(planner, /id="pb-tab-s0" aria-controls="pb-pane-s0" tabIndex=\{sec === "s0" \? 0 : -1\} onKeyDown=\{tabKeys\}/);
  assert.match(planner, /id="pb-pane-s0" aria-labelledby="pb-tab-s0"/);
  assert.match(planner, /"ArrowRight", "ArrowLeft", "Home", "End"/);
});

test("299레벨·300 목표 저장값은 복구해도 낮아지지 않고 옛 295 입력도 유지한다", async () => {
  const { mergeSaved, parseSaved, serializeSaved } = await import(new URL("lib/saved-input.mjs", root).href);
  const high = mergeSaved({ level: "299", personal: { mission: { designLevel: "297", nextTarget: { level: "300", exp: "0" }, intervalEnabled: true, secondTarget: { level: "300", exp: "0" } } } }, "2026-10-09");
  assert.equal(high.level, 299); assert.equal(high.personal.mission.designLevel, 297);
  assert.deepEqual(high.personal.mission.nextTarget, { level: 300, exp: 0 });
  assert.deepEqual(parseSaved(serializeSaved(high), "2026-10-10"), high);
  assert.equal(mergeSaved({ level: 295 }, "2026-10-09").level, 295);
  assert.equal(mergeSaved({ level: 300 }, "2026-10-09").level, 299);
});

test("서버 화면의 현재 레벨은 280~299이며 다음 목표는 300까지 넣을 수 있다", async () => {
  const html = await renderBuiltSsrHtml("levels-299");
  for (const level of [280, 295, 296, 297, 298, 299]) assert.match(html, new RegExp(`<option[^>]*>${level}</option>`));
  assert.match(html, /max="300"/);
  const [items, reference] = await Promise.all([read("app/items-panel.tsx"), read("app/reference-panel.tsx")]);
  assert.match(items, /LEVEL_MAX = 299/); assert.ok(items.includes("260~299")); assert.ok(items.includes('"Lv.300"'));
  assert.ok(!reference.includes("level <= 295")); assert.ok(!reference.includes("296 이상은 필요 경험치 표가 없어"));
});


test("사과 보상과 사용 시점은 저장해도 섞이거나 초기화되지 않는다", async () => {
  const { mergeSaved, parseSaved, serializeSaved } = await import(new URL("lib/saved-input.mjs", root).href);
  const old = mergeSaved({ items: { adv: 2000, booster: 10 }, attendance: { adv: 6000, booster: 40 } }, "2026-10-12");
  assert.deepEqual(old.compensation, { adv: 0, booster: 0 });
  assert.equal(old.items.adv, 2000); assert.equal(old.attendance.adv, 6000);
  const actual = mergeSaved({ compensation: { adv: "2000", booster: "10" }, crimsonPlan: 290, couponPlan: "level295", rewardHold: 999 }, "2026-10-12");
  assert.deepEqual(actual.compensation, { adv: 2000, booster: 10 });
  assert.equal(actual.crimsonPlan, 290); assert.equal(actual.couponPlan, "level295"); assert.equal(actual.rewardHold, 999);
  assert.deepEqual(parseSaved(serializeSaved(actual), "2026-10-13"), actual);
});

test("서버 화면에 사과 보상 2,000장과 10개를 별도로 넣는 버튼이 있다", async () => {
  const html = await renderBuiltSsrHtml("compensation");
  assert.ok(html.includes("운영자 사과 보상"));
  assert.ok(html.includes("사과 보상 넣기"));
  assert.ok(html.includes("사과 보상 상급 EXP 교환권"));
  assert.ok(html.includes("사과 보상 VIP 부스터"));
  assert.ok(html.includes("10/22 02:00"));
});

test("서버 화면은 네 묶음과 개별 파티 인원 버튼을 연결한다", async () => {
  const html = await renderBuiltSsrHtml("boss-selection");
  assert.ok(!html.includes("더 많은 보스 묶음"));
  ["검밑솔", "하세이카", "노칼·노적자", "노흉·익스우"].forEach(text => assert.ok(html.includes(">" + text + "</button>"), text));
  assert.ok(!html.includes(">노칼이카</button>"));
  assert.match(html, /파티원 줄이기/);
  assert.match(html, /파티원 늘리기/);
  assert.match(html, /aria-label="보스 고르는 방법"/);
  assert.match(html, /aria-pressed="false"[^>]*>여기까지 한 번에/);
});


test("없어진 묶음 id가 저장돼 있어도 실제 보스·인원·잡음은 바꾸지 않는다", async () => {
  const { mergeSaved,parseSaved,serializeSaved } = await import(new URL("lib/saved-input.mjs", root).href);
  for (const presetId of ["noseical","haseical","haseijeokja","nokalika","cut-jupiter-hard"]) {
    const input={ personal: { presetId, bosses:[{id:"seren-hard",party:3,doneThisWeek:true},{id:"kaling-easy",party:6,doneThisWeek:false}] } };
    assert.deepEqual(parseSaved(serializeSaved(input),"2026-10-12").personal.bosses,input.personal.bosses);
    assert.deepEqual(mergeSaved(input,"2026-10-12").personal.bosses,input.personal.bosses);
  }
  assert.deepEqual(mergeSaved({personal:{presetId:"nokalika",bosses:[]}},"2026-10-12").personal.bosses,[]);
});


test("새 방문은 하세이카 12마리지만 저장된 10마리·개별 구성·빈 목록은 그대로다", async () => {
  const {defaultMainInput,bossListWeeklyRaw} = await import(new URL("lib/main-planner.mjs", root).href);
  const {loadSaved,parseSaved,serializeSaved} = await import(new URL("lib/saved-input.mjs", root).href);
  const absent=loadSaved({getItem:()=>null},"2026-10-13");
  assert.equal(absent,null);
  const fresh=absent??defaultMainInput("2026-10-13");
  assert.equal(fresh.personal.bosses.length,12);
  assert.equal(bossListWeeklyRaw(fresh.personal.bosses),1_193_473_100_000);
  const old10=["damien-hard","lotus-hard","lucid-hard","will-hard","dunkel-hard","hilla-hard","dusk-chaos","gas-chaos","seren-hard","kaling-easy"].map(id=>({id,party:1,doneThisWeek:false}));
  for(const bosses of [old10,[{id:"seren-hard",party:3,doneThisWeek:true},{id:"lotus-hard",party:2,doneThisWeek:false}],[]]) {
    const restored=parseSaved(serializeSaved({personal:{bosses}}),"2026-10-13");
    assert.deepEqual(restored.personal.bosses,bosses);
  }
  assert.equal(bossListWeeklyRaw(parseSaved(serializeSaved({personal:{bosses:old10}}),"2026-10-13").personal.bosses),856_174_300_000);
});


test("등급별 수령 레벨을 저장하고 옛 단일 수령 레벨은 그대로 복원한다", async () => {
  const {mergeSaved,parseSaved,serializeSaved} = await import(new URL("lib/saved-input.mjs", root).href);
  const old={plus:{tier:"prime",currentLevel:10,claimedLevel:7}};
  const restored=mergeSaved(old,"2026-10-13");
  assert.equal(restored.plus.claimedLevel,7);
  assert.ok(!("claimedLevels" in restored.plus));
  const late={plus:{tier:"prime",currentLevel:10,claimedLevel:10,claimedLevels:{free:"10",premium:0,prime:0}}};
  assert.deepEqual(parseSaved(serializeSaved(late),"2026-10-13").plus.claimedLevels,{free:10,premium:0,prime:0});
  assert.deepEqual(mergeSaved({plus:{tier:"prime",claimedLevels:{free:10}}},"2026-09-17").plus.claimedLevels,{free:10,premium:0,prime:0});
});

test("10월 입력은 9월 수령 레벨·재고와 섞이지 않고 저장된다", async () => {
  const {mergeSaved,parseSaved,serializeSaved}=await import('../lib/saved-input.mjs');
  const x=mergeSaved({start:'2026-10-22',plus:{tier:'free',currentLevel:10,claimedLevel:10},items:{adv:123},plusOctober:{enabled:true,tier:'prime',purchaseDate:'2026-11-05',currentLevel:'6',claimedLevels:{free:6,premium:0,prime:0},items:{adv:'456',booster:'2.5'}},magnifiers:{detectivePerDay:'2',ordinaryPerDay:'4',killsPerUse:'180',fieldKey:'direct',fieldLevel:294}},'2026-10-22');
  const y=parseSaved(serializeSaved(x),'2026-10-23');assert.deepEqual(y,x);
  assert.equal(y.items.adv,123);assert.equal(y.plusOctober.items.adv,456);assert.equal(y.plusOctober.items.booster,2.5);
  assert.deepEqual(y.plusOctober.claimedLevels,{free:6,premium:0,prime:0});assert.equal(y.plus.claimedLevel,10);
  const old=mergeSaved({start:'2026-10-09',plus:{tier:'prime',claimedLevel:3}},'2026-10-22');
  assert.equal(old.plus.claimedLevel,3);assert.equal(old.plusOctober.currentLevel,0);assert.equal(old.plusOctober.tier,'free');assert.equal(old.magnifiers.detectiveFree,true);assert.equal(old.magnifiers.detectiveBoughtPerDay,0);
});

test("서버 화면에 45단계·10월 PLUS 구매일·두 돋보기 입력이 있다", async () => {
  const html=await renderBuiltSsrHtml('october-update');
  assert.match(html,/\/45段階|\/45<!-- -->段階|\/<!-- -->45<!-- -->段階|\/45단계|\/<!-- -->45<!-- -->단계/);
  for(const label of ['10월 구매 등급','10월 패스 구매일','10월 지금 PLUS 레벨','한 번에 잡는 유령 수','탐정예티 돋보기 하루 구매 개수','수상한 돋보기 하루 사용 횟수']) assert.ok(html.includes(label),label);
  assert.doesNotMatch(html,/1,710마리/);
});

test("30단계 마지막 목표 입력은 선택한 경우에만 복원하고 옛 다음 목표를 자동 전환하지 않는다", async () => {
  const {mergeSaved,parseSaved,serializeSaved}=await import('../lib/saved-input.mjs');
  const mission={mode:'screen',stepsDone:30,nextTarget:{level:290,exp:34.956},nextRewardPct:0.819};
  const old=mergeSaved({level:290,exp:40,personal:{mission}},'2026-10-18');assert.equal(old.personal.mission.targetKind,'next');
  const selected=mergeSaved({...old,personal:{...old.personal,mission:{...mission,targetKind:'last30'}}},'2026-10-18');
  assert.equal(parseSaved(serializeSaved(selected),'2026-10-19').personal.mission.targetKind,'last30');
  assert.equal(mergeSaved({...selected,personal:{...selected.personal,mission:{...selected.personal.mission,stepsDone:31}}},'2026-10-23').personal.mission.targetKind,'next');
});


test("9월 프리미엄만 구매한 10월 프라임과 무료 수령 기록은 따로 복원한다", async () => {
  const {mergeSaved,parseSaved,serializeSaved}=await import('../lib/saved-input.mjs');
  const old=mergeSaved({start:'2026-10-22',plus:{enabled:true,tier:'premium',currentLevel:10,claimedLevel:10},plusOctober:{enabled:true,tier:'free',currentLevel:10,claimedLevel:10}},'2026-10-22');
  assert.equal(old.plus.tier,'premium');assert.equal(old.plusOctober.tier,'free');assert.equal(old.plusOctober.claimedLevel,10);
  old.plusOctober.claimedLevels={free:10,premium:0,prime:0};old.plusOctober.tier='prime';old.plusOctober.purchaseDate='2026-10-30';
  const saved=parseSaved(serializeSaved(old),'2026-10-30');
  assert.equal(saved.plusOctober.tier,'prime');assert.equal(saved.plusOctober.purchaseDate,'2026-10-30');assert.deepEqual(saved.plusOctober.claimedLevels,{free:10,premium:0,prime:0});
});


test("옛 탐정 돋보기 횟수는 무료·구매로 옮기고 새 저장값은 다시 나누지 않는다", async () => {
  const {mergeSaved,parseSaved,serializeSaved}=await import('../lib/saved-input.mjs');
  for(const[old,free,bought]of[[0,false,0],[1,true,0],[2,true,1],[3,true,2],['2',true,1]]){
    const x=mergeSaved({magnifiers:{detectivePerDay:old,ordinaryPerDay:4,killsPerUse:180}},'2026-10-23');
    assert.equal(x.magnifiers.detectiveFree,free);assert.equal(x.magnifiers.detectiveBoughtPerDay,bought);assert.equal(x.magnifiers.ordinaryPerDay,4);assert.equal(x.magnifiers.killsPerUse,180);assert.ok(!('detectivePerDay' in x.magnifiers));
    assert.deepEqual(parseSaved(serializeSaved(x),'2026-10-24').magnifiers,x.magnifiers);
  }
  const modern=mergeSaved({magnifiers:{detectivePerDay:1,detectiveFree:false,detectiveBoughtPerDay:3}},'2026-10-23');
  assert.equal(modern.magnifiers.detectiveFree,false);assert.equal(modern.magnifiers.detectiveBoughtPerDay,3);
  assert.equal(mergeSaved({magnifiers:{detectiveBoughtPerDay:2}},'2026-10-23').magnifiers.detectiveFree,true,'빠진 무료 선택은 기본값');
  for(const bad of [null,'broken',[]])assert.equal(mergeSaved({magnifiers:bad},'2026-10-23').magnifiers.detectiveFree,true);
});

test("서버 화면에 무료 탐정 돋보기 자격·구매 한도와 구분된 경험치 이름이 있다", async () => {
  const html=await renderBuiltSsrHtml('detective-daily');
  for(const label of ['하루 30분 사냥 + 일일 퀘스트로 1만','무료 돋보기 1개 받음','탐정예티 돋보기 하루 구매 개수','구매는 최대 2개','9,600'])assert.ok(html.replaceAll('<!-- -->','').includes(label),label);
  assert.doesNotMatch(html,/탐정예티 돋보기 하루 사용 횟수/);
});

test("매일1만마리 선택은 일과 입력에서 기본 켬이고 기간 무료 개수와 경험치가 보인다", async () => {
  const html=await renderBuiltSsrHtml('daily-10000');
  const {DAILY_HUNT_LABEL}=await import('../lib/main-planner.mjs');
  const plain=html.replaceAll('<!-- -->','');
  assert.ok(plain.includes(DAILY_HUNT_LABEL));
  assert.match(html.slice(html.indexOf('class="pb-daily-hunt"'),html.indexOf('class="pb-daily-hunt"')+500),/checked=""/);
  assert.ok(plain.includes('하루 30분 사냥은 9,600마리 기준이에요.'));
  assert.match(plain,/탐정 돋보기 무료 28개\(기간 합계\) · 경험치/);
  const panel=await read('app/exp-efficiency-panel.tsx');
  assert.match(panel,/DAILY_HUNT_LABEL/);assert.match(panel,/dailyHuntDescription\(input\)/);
});

test("날짜별 근거는 기본 결과 탭에서 기간 합계·주별 접기·전 출처를 실제 HTML로 제공한다", async () => {
  const html=await renderBuiltSsrHtml('daily-breakdown');
  assert.match(html,/id="pb-pane-r6"[^>]*>/);
  assert.doesNotMatch(html.match(/id="pb-pane-r6"[^>]*>/)[0],/hidden/);
  for(const label of ['날짜별 경험치 획득 근거','출처별 기간 합계','획득 당시 레벨 기준','EXP 숫자 보기','하루 사냥 30분 × 횟수'])assert.ok(html.includes(label),label);
  const tables=[...html.matchAll(/data-exp-date="([^"]+)"/g)];assert.equal(tables.length,28);
  assert.ok(html.includes('data-exp-source="hunt"'));
  assert.match(html,/<details[^>]*open=""[^>]*class="pb-trace-week"/);
  assert.match(html,/class="pb-gain-journey"/);
  assert.match(html,/data-exp-percent-total="[0-9.]+"/);
  assert.match(html,/그 외 /);
  assert.match(html,/src="\/experience-icons\/personal-flame.png"/);
});

test("경험치의 모든 출처는 로컬 게임 아이콘이 있고 새 WZ 원본 해시와 일치한다", async () => {
  const {EXPERIENCE_SOURCE_LABELS}=await import('../lib/experience-breakdown.mjs');
  const {EXPERIENCE_SOURCE_ICONS}=await import('../lib/experience-source-icons.mjs');
  const {createHash}=await import('node:crypto');
  const {readFile}=await import('node:fs/promises');
  for(const id of Object.keys(EXPERIENCE_SOURCE_LABELS)){
    const icon=EXPERIENCE_SOURCE_ICONS[id];assert.match(icon,/^\/(experience|efficiency)-icons\/[a-z0-9-]+\.png$/);
    const png=await readFile(new URL(`../public${icon}`,import.meta.url));assert.equal(png.subarray(1,4).toString(),'PNG');
  }
  const records=JSON.parse(await read('docs/research/daily-breakdown-readable-icons-2026-10-25.json'));
  assert.equal(records.length,11);
  const replacements=JSON.parse(await read('docs/research/doping-breakeven-icons-2026-10-25.json'));
  assert.equal(replacements.length,5);
  const followup=JSON.parse(await read('docs/research/icon-followup-2026-10-25.json'));
  assert.equal(followup.length,7);
  const epic=JSON.parse(await read('docs/research/epic-readable-icons-2026-10-27.json'));
  assert.equal(epic.length,2);
  const current=new Map([...records,...replacements,...followup,...epic].map(record=>[record.asset,record]));
  for(const record of current.values()){
    assert.equal(record.tool,'wz_tool.ps1');assert.match(record.dataRoot,/^C:\\Nexon\\MapleT?\\Data$/);
    const data=await readFile(new URL(`../${record.asset}`,import.meta.url));assert.equal(createHash('sha256').update(data).digest('hex'),record.sha256);
    assert.ok(record.node&&record.width>1&&record.height>1);
  }
});
