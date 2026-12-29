import assert from "node:assert/strict";
import test from "node:test";
import {
  PARK_QUEST_RUNS, planExp, seasonInput, compareRewardTiming, compareMaplePointRoutes, compareExpProducts, comparePassRoutes, previewInventory,
} from "../lib/challengers-exp-plan.mjs";
import {
  PASS_PARK_RUNS, sourceSettings, passMissionCount, supplyTickets, epicReward,
} from "../lib/challengers-exp-sources.mjs";
import { editorExpPlan, parse, serialize } from "../lib/challengers-saved.mjs";
import { itemConversionRequiredExperience as required, monsterParkRawForLevel } from "../lib/exp-tables.ts";
import { recommendRewardOrder } from "../lib/challengers-exp-order.mjs";
import { initialInput, toEngine } from "../app/challengers/exp-input.mjs";

const start = "2026-12-27";
const wed = "2027-03-17";
const thu = "2027-03-11";
const current = (level = 260, date = wed, exp = 0) => ({ level, date, exp });
const muted = { whiteArcus: false, dvaHunt: false, passBoosters: false, snowRush: false };
function fixture({ routine = {}, pass, events, ...input } = {}) {
  return {
    current: current(), burning: false, ...input,
    pass: pass ?? { enabled: false }, events: { ...muted, ...events },
    routine: { ...routine, daily: { grandis: false, ...routine.daily },
      weekly: { epicDungeon: false, ...routine.weekly } },
  };
}
const run = input => planExp(fixture(input), { analysis: false });
const day = input => run(input).ledger[0];
const near = (a, b, epsilon = 1e-8) => assert.ok(Math.abs(a - b) <= epsilon, a + " ≠ " + b);
const sum = object => Object.values(object).reduce((a, b) => a + b, 0);

// 개편 806과 가이드 463 §6, 패스 공지 819. 과거 저장 스위치는 판수에 영향을 주지 않는다.
test("B29 주간 퀘스트 5판과 패스 미션 7판을 분리하고, 미달 주에는 원량과 소멸 모두 0이다", () => {
  assert.equal(PARK_QUEST_RUNS, 5);
  assert.equal(PASS_PARK_RUNS, 7);
  for (const extremePark of [false, true]) for (let n = 0; n <= 7; n++) {
    const r = run({ pass: { loginDoneToday: true }, routine: { parkRuns: n, weekly: { extremePark } } });
    const d = r.ledger[0];
    assert.equal(d.quantities.extremePark ?? 0, Number(n >= 5));
    assert.equal(d.sources.extremePark ?? 0, n >= 5 ? 265_200_247_559 : 0);
    assert.equal(d.passPoints, n === 7 ? 100 : 0);
    assert.equal(d.weekProgress.parkQuestClaimed, n >= 5);
    assert.equal(r.rewards.expired.length, 0);
  }
});

test("목요일부터 하루 두 판이면 토요일 주간 수령, 일요일 패스, 다음 목요일 초기화", () => {
  const r = run({ current: current(260, "2027-03-04"), routine: { parkRuns: 2 }, pass: {mode:"missions"} });
  assert.deepEqual(r.ledger.slice(0, 10).map(d => d.quantities.extremePark), [0,0,1,0,0,0,0,0,0,1]);
  assert.deepEqual(r.ledger.slice(0, 7).map(d => d.passPoints), [100,100,200,300,400,400,400]);
  assert.equal(r.ledger[7].weekProgress.parkRuns, 2);
  assert.equal(r.ledger[7].weekProgress.passPoints, 100);
  assert.equal(r.ledger[3].sources.park, 2 * Math.round(37_474_604_460 * 1.5));
  assert.equal(r.ledger[0].sources.park, 2 * 37_474_604_460);
});

test("누적 4판과 남은 1판, 에픽과 주간 퀘스트의 완료 여부는 서로 독립이다", () => {
  for (const epicDone of [true, false]) for (const parkQuestClaimed of [true, false]) {
    const d = day({ routine: { parkRuns: 7, daily: { parkRunsToday: 1, freeRunsLeft: 0 },
      weekly: { parkRunsThisWeek: 4, parkQuestClaimed, epicDungeon: true, epicDone } } });
    assert.equal(d.weekProgress.parkRuns, 5);
    assert.equal(d.quantities.extremePark, Number(!parkQuestClaimed));
    assert.equal(d.quantities.epicDungeon, Number(!epicDone));
    assert.equal(d.cost.park, 600);
  }
  const ready = day({ routine: { weekly: { parkRunsThisWeek: 5 } } });
  assert.equal(ready.quantities.extremePark, 1);
  assert.equal(ready.quantities.park, 0);
});

test("지난주·어제의 완료 표시를 오늘 것으로 읽지 않고 기존 skipWeek는 유지한다", () => {
  const d = day({ current: current(260, thu),
    routine: { parkRuns: 1, daily: { grandis: true, asOf: "2027-03-10", grandisDone: true, parkRunsToday: 6 },
      weekly: { week: 12, parkRunsThisWeek: 5, epicDungeon: true, epicDone: true } },
    pass: { week: 12, pointsThisWeek: 500, loginDoneToday: true } });
  assert.deepEqual([d.quantities.park, d.quantities.extremePark, d.quantities.epicDungeon, d.quantities.grandis],
    [1, 0, 1, 1]);
  assert.equal(d.weekProgress.passPoints, 200);
  const old = run({ current: current(260, "2027-03-10"),
    routine: { parkRuns: 7, weekly: { skipWeek: 12, epicDungeon: true } } });
  assert.deepEqual(old.ledger.slice(0, 2).map(d => [d.quantities.epicDungeon, d.quantities.extremePark]), [[0,0],[1,1]]);
});

test("B10 이미 채운 주 500점은 목요일까지 다시 주지 않는다. 주중 누적과 새 문턱은 분리한다", () => {
  for (const mode of ["missions", "weekly"]) {
    const { ledger } = run({ current: current(270, start), pass: { mode, level: 5, pointsThisWeek: 500,
      loginsThisWeek: 3, expPass: true }, routine: { parkRuns: 7, huntHalfHours: 4, weekly: { epicDungeon: true } } });
    assert.deepEqual(ledger.slice(0,5).map(d => d.passLevel), [5,5,5,5,10]);
    assert.ok(ledger.slice(0,4).every(d => d.grants.length === 0));
  }
  const partial = day({ pass: { points: 860, pointsThisWeek: 400, loginsThisWeek: 2, killsThisWeek: 9999 },
    routine: { huntHalfHours: 1, killsPer30: 1, weekly: { parkRunsThisWeek: 7 } } });
  assert.equal(partial.passPoints, 960);
  assert.equal(partial.weekProgress.passPoints, 500);
  const prior = day({ pass: { points: 800, pointsThisWeek: 300, loginsThisWeek: 2, killsThisWeek: 10000 },
    routine: { weekly: { parkRunsThisWeek: 7, epicDone: true } } });
  assert.equal(prior.passPoints, 900);
  assert.equal(passMissionCount({logins:5, parkRuns:7, epicDone:true, kills:50000, bossClears:12}), 11);
});

test("패스 열별 미수령분만 주고 프리미엄·EXP 패스의 넥슨캐시를 MP에 합치지 않는다", () => {
  const r = run({ pass: { level: 6, pointsThisWeek: 500, premium: true, claimed: { free: 5, exp: 4, premium: 0 } },
    events: { passBoosters: true } });
  const d = r.ledger[0];
  assert.deepEqual([d.received.booster, d.received.blueberry, d.received.coupon4x], [5,2,4]);
  assert.deepEqual(d.grants.map(x => x.origin), ["free","exp","exp","premium","premium"]);
  assert.equal(r.maplePoints.total, 0);
  assert.equal(r.remaining.coupon4x, 4);
  assert.throws(() => run({ pass: { level: 5, claimed: { free: 6 } } }), /invalidCount/);
  assert.throws(() => run({ pass: { pointsThisWeek: 501 } }), /invalidCount/);
});

test("B11 출석은 오늘·주 5회·누적 40회를 각각 제한하며 새 계획과 저장값을 구분한다", () => {
  const { ledger } = run({ current: current(270, start), events: {
    whiteArcus: { completed: 10, thisWeek: 4, doneToday: true, useCoupons: true } } });
  assert.deepEqual(ledger.slice(0,5).map(d => d.observation), [0,11,0,0,12]);
  assert.deepEqual(ledger[0].attendance, { completed: 10, thisWeek: 4 });
  assert.equal(ledger[1].received.adv, 2000);
  assert.equal(ledger[1].received.coupon3x, 3);
  assert.equal(ledger[4].attendance.thisWeek, 1);
  assert.equal(ledger.filter(d => d.observation).length, 30);
  assert.equal(ledger.filter(d => d.received.potion279).length, 1);
  assert.equal(planExp({ current: current(270, start) }, {analysis:false}).ledger[0].observation, 1);
  const saved = parse(JSON.stringify({ expPlan:{ events:{whiteArcus:false} } }),start);
  assert.equal(editorExpPlan(saved,start).events.whiteArcus.enabled, false);
});

test("워밍업은 선택·미수령 임무만 한 번, 서플라이는 전주 실적을 그 다음 목요일부터 반영한다", () => {
  const p = run({ current: current(282, "2027-03-10"), events: {
    warmup: {newCharacter:true, missions:["fifth","sixth","sixth","vellum"], claimed:["fifth","vellum"]},
    supply: {ready:12, firstWeekPoints:29999, pointsPerWeek:12000000} } });
  assert.deepEqual([p.ledger[0].received.coupon4x,p.ledger[0].received.sauna,p.ledger[0].received.booster],[2,2,0]);
  assert.deepEqual(p.ledger.slice(0,3).map(d => d.received.adv),[12,12,0]);
  assert.equal(p.ledger.at(-1).received.adv, 0);
  assert.equal(p.ledger[1].grants[0].expiresAt, "2027-03-25T02:00:00");
  assert.equal(supplyTickets(12_009_999),7200);
  assert.equal(supplyTickets(9999),0);
});

test("B32 이미 284 보상을 받았으면 재지급하지 않고 보유 중인 한 병은 그대로 사용한다", () => {
  const base = { current:current(282,start,99.999), routine:{parkRuns:1}, burning:true };
  assert.equal(day(base).level,285);
  const done = day({...base,hyperPotionClaimed:true});
  assert.equal(done.level,284);
  assert.equal(done.received.hyperPotion284 ?? 0,0);
  const owned = day({...base,hyperPotionClaimed:true, owned:{hyperPotion284:1}});
  assert.equal(owned.received.hyperPotion284,0);
  assert.equal(owned.used.hyperPotion284,1);
  assert.equal(owned.level,285);
});

test("오늘·이번 주 진행과 기수령 선택은 저장 왕복 후에도 그대로이며 계산 중 입력을 바꾸지 않는다", () => {
  const nested = { daily:{ grandisDone:true,parkRunsToday:1,freeRunsLeft:1,asOf:start },
    weekly:{week:2,epicDone:true,parkRunsThisWeek:4,parkQuestClaimed:false,epicStage:2},
    events:{ dvaHunt:{mechsLeft:5,bombsLeft:3,gaugePct:90,asOf:start},
      whiteArcus:{completed:8,thisWeek:3,doneToday:true,week:2,asOf:start},
      warmup:{newCharacter:true,missions:["fifth"],claimed:["fifth"]} } };
  const restored = parse(serialize({expPlan:nested},start),start).expPlan;
  for(const key of Object.keys(nested)) assert.deepEqual(restored[key],sourceSettings(nested,true)[key]);
  const input = fixture({current:current(268,start),routine:nested,events:nested.events});
  const saved = structuredClone(input);
  planExp(input);
  assert.deepEqual(input,saved);
});

test("B13~15 D.Va는 당일 표시 잔량을 우선하고, 소진 뒤 다음 접속일에만 충전한다", () => {
  const hunt = (dvaHunt, daily, huntHalfHours=4) => run({current:current(270,start),
    routine:{huntHalfHours,daily},events:{dvaHunt} }).ledger;
  const stocked = hunt({mechsLeft:50,bombsLeft:5});
  assert.equal(stocked[0].quantities.dvaMech,50);
  near(stocked[0].quantities.dvaBomb,5);
  assert.equal(stocked[0].dva.mechsLeft,0);
  const empty = hunt({mechsLeft:0,bombsLeft:0,mechsUsedToday:1,bombsUsedToday:1});
  assert.deepEqual(empty.slice(0,2).map(d => d.quantities.dvaMech),[0,10]);
  assert.deepEqual(empty.slice(0,2).map(d => d.dva.bombsLeft),[0,0]);
  const used = hunt({mechsUsedToday:7,bombsUsedToday:1,gaugePct:40})[0];
  assert.equal(used.quantities.dvaMech,3);
  assert.equal(used.dva.gaugePct,40);
  const held = hunt({mechsLeft:48,bombsLeft:5},{huntHalfHoursToday:0});
  assert.deepEqual(held.slice(0,2).map(d => d.quantities.dvaMech),[0,50]);
  near(held[1].quantities.dvaBomb,5);
  assert.equal(hunt({mechsLeft:50,bombsLeft:5}, {}, 1)[0].quantities.dvaMech,19);
});

test("D.Va 가동 7회의 자폭 기대 횟수는 3⁷개 가능한 재발동 경로의 확률 합이다", () => {
  // 독립 전수 열거. 게이지 평균 103.6%를 1회 확정으로 읽지 않는다.
  let probability = 0, remainingGauge = 0;
  function visit(n, g, p, fired) {
    if (n === 0) {
      if (fired) probability += p;
      else remainingGauge += g * p;
      return;
    }
    for (const [k, weight] of [[1,0.6],[2,0.32],[3,0.08]]) {
      visit(n - 1, g + 10*k, p*weight, fired || g + 10*k >= 100);
    }
  }
  visit(7,0,1,false);
  const d = day({current:current(270,start),routine:{huntHalfHours:1},
    events:{dvaHunt:{mechsLeft:7,bombsLeft:1}}});
  near(d.quantities.dvaBomb,probability);
  near(d.dva.bombsLeft,1-probability);
  near(d.dva.gaugePct,remainingGauge);
  assert.equal(d.quantities.dvaMech,7);
  assert.ok(probability < 1);
});

test("D.Va 대상 처치 수와 현재 게이지, 자동 사용 선택, 1월 20일 만료를 구분한다", () => {
  const today = current(268,"2027-01-20");
  const h = {current:today,routine:{huntHalfHours:1,killsPer30:500},
    events:{dvaHunt:{gaugePct:90,mechsLeft:2,bombsLeft:2,countedKillsPer30:499,killProgress:1}}};
  const r = run(h), d = r.ledger[0];
  assert.equal(d.quantities.dvaMech,1);
  near(d.quantities.dvaBomb,1);
  assert.equal(d.dva.gaugePct,0);
  assert.deepEqual(r.rewards.expired.filter(x=>x.origin==="dvaHunt").map(x=>[x.key,x.count,x.date]),
    [["dvaMech",1,"2027-01-21"],["dvaBomb",1,"2027-01-21"]]);
  assert.equal(r.ledger[1].dva,undefined);
  assert.equal(r.status.dva.state,"unverified");
  const ready = day({current:today,events:{dvaHunt:{inField:true,mechsLeft:0,bombsLeft:1,gaugePct:100}}});
  assert.equal(ready.quantities.dvaBomb,1);
  const locked = day({...h,events:{dvaHunt:{gaugePct:100,bombs:0}}});
  assert.equal(locked.dva.readyProbability,1);
  assert.equal(locked.dva.gaugePct,100);
  assert.equal(locked.quantities.dvaBomb,0);
  assert.throws(() => day({...h,events:{dvaHunt:{gaugePct:55}}}),/invalidExpSource/);
  assert.throws(() => day({...h,events:{dvaHunt:{mechsLeft:51}}}),/invalidExpSource/);
});

test("사냥 실측에 쿠폰이 들어 있으면 소모하지 않고, 이벤트 사냥과 중복 계산하지 않는다", () => {
  const input = {current:current(268,start),owned:{coupon4x:1},
    routine:{huntHalfHours:1,huntPctPer30:2,measuredIncludesCoupons:true} };
  const measured = day(input);
  near(measured.percentages.hunt,2);
  assert.equal(measured.used.coupon4x,0);
  const boosted = day({...input,routine:{...input.routine,measuredIncludesCoupons:false}});
  near(boosted.percentages.hunt,6);
  assert.equal(boosted.used.coupon4x,1);
});

test("일요일 판수, 무료 잔량과 보유 티켓을 차례로 반영하며 유료 판당 600 MP를 쓴다", () => {
  const { ledger, maplePoints } = run({ current:current(260,thu),
    routine:{parkRuns:2,sundayParkRuns:7,daily:{freeRunsLeft:1,parkTickets:2}} });
  assert.deepEqual(ledger.slice(0,7).map(d=>d.quantities.park),[2,2,2,7,2,2,2]);
  assert.deepEqual(ledger[0].park,{free:1,tickets:1,paid:0,sunday:false});
  assert.deepEqual(ledger[3].park,{free:2,tickets:1,paid:4,sunday:true});
  assert.equal(ledger[3].sources.park,7*Math.round(monsterParkRawForLevel(260)*1.5));
  assert.equal(maplePoints.total,2400);
  assert.equal(maplePoints.bySource.park,2400);
});

test("가이드 470 에픽은 총 1·5·9배, 두 단계의 가격은 누적액이다. 증기는 기본분에만 더한다", () => {
  for(const [lv,cost1,cost2] of [[260,7500,30000],[270,10000,40000],[280,12500,50000],[290,15000,60000]]) {
    const base=epicReward(lv).raw;
    for(const [stage,price] of [[0,0],[1,cost1],[2,cost2]]) {
      const d=day({current:current(lv),routine:{weekly:{epicDungeon:true,epicStage:stage}}});
      assert.equal(d.epic.multiplier,1+4*stage);
      assert.equal(d.maplePoints,price);
      assert.equal(d.sources.epicDungeon,base*(1+4*stage));
      assert.equal(d.quantities.epicDungeon,1);
    }
  }
  const r=run({current:current(270,"2027-02-04"),
    routine:{weekly:{epicDungeon:true,epicStage:1}},events:{steamEngine:true}});
  assert.equal(r.ledger[0].epic.bonusPct,170);
  assert.equal(r.ledger[0].epic.raw,Math.round(epicReward(270).raw*6.7));
  assert.equal(r.status.epicStacking.state,"unverified");
});

test("목표 달성 시점까지의 결제와 시즌 전체 비용을 구분하고 무료 경로를 실제 재실행한다", () => {
  const input=fixture({current:current(260,thu,90),targetLevel:261,routine:{parkRuns:7}});
  const r=planExp(input);
  // 260에서 한 판은 약 2.164%. 무료 2판을 포함한 5번째 판에서 목표 달성.
  assert.equal(r.target.days,1);
  assert.equal(r.maplePoints.toTarget,1800);
  assert.equal(r.maplePoints.total,7*5*600);
  assert.equal(r.maplePoints.daysSaved,2);
  assert.equal(r.maplePoints.daysPerPoint,2/1800);
  assert.deepEqual(r.maplePoints.freeTarget,run({...input,routine:{...input.routine,parkRuns:2}}).target);
  const short=planExp({...input,current:current(260,wed,90)});
  assert.equal(short.maplePoints.freeTarget.date,null);
  assert.equal(short.maplePoints.daysPerPoint,null);
  assert.equal(short.maplePoints.daysSaved,null);
  const prior=planExp({...input,targetLevel:260});
  assert.equal(prior.maplePoints.toTarget,0);
  assert.equal(prior.maplePoints.daysPerPoint,null);
});

test("지정일까지의 최저가 후보와 상품별 추가 원량·도핑 가격 차이를 검산한다", () => {
  const input=fixture({current:current(260,thu,90),targetLevel:261,routine:{parkRuns:7}});
  const today=compareMaplePointRoutes(input,{byDate:thu});
  assert.equal(today.cheapest.maplePoints,1800);
  assert.equal(today.cheapest.parkRuns,7);
  assert.equal(compareMaplePointRoutes(input).cheapest.maplePoints,0);
  assert.equal(compareMaplePointRoutes({...input,targetLevel:300}).cheapest,null);
  const [park,first,second,sauna]=compareExpProducts({level:260,sunday:true,dopingPct:100,dopingCost:0});
  assert.equal(park.maplePoints,600);
  assert.equal(park.raw,37_474_604_460*1.5);
  assert.equal(first.raw,4*260_900_000_000);
  assert.equal(second.raw,first.raw);
  assert.equal(second.maplePoints,22500);
  assert.equal(sauna.maplePoints,3000);
  assert.ok(park.cheaperDoping);
  near(park.breakEven,park.dopingRaw/park.rawPerPoint);
  assert.ok(compareExpProducts({level:260}).every(p=>p.breakEven===null && p.cheaperDoping===null));
});

test("목표 260~300, 버닝의 무료 레벨, 주차별 잔여·원천별 게이지가 같은 경로를 설명한다", () => {
  const input={current:current(262,start,98),burning:true,targetLevel:265,
    routine:{parkRuns:2,huntHalfHours:1,huntPctPer30:5},pass:{expPass:true}};
  const r=run(input);
  assert.equal(r.weeks[0].start,start);
  assert.equal(r.weeks[0].end,"2026-12-30");
  assert.equal(r.weeks[0].days,4);
  assert.equal(r.weeks.length,12);
  assert.equal(r.weeks.at(-1).end,wed);
  assert.equal(r.seasonEnd.date,wed);
  assert.equal(r.seasonEnd.exp,r.ledger.at(-2).exp);
  assert.equal(r.ledger[0].bonusLevels,1);
  assert.equal(r.target.date,r.ledger.find(d=>d.level>=265).date);
  let gauge=0;
  for(const d of r.ledger.filter(d=>d.date<=wed)) {
    const raw=sum(d.sources);
    let paid=0;
    for(let lv=d.before.level; lv<d.level;lv+=lv<284?2:1) paid+=required(lv);
    assert.equal(d.before.exp+raw-paid,d.exp,d.date);
    const filled=100*(d.level-d.before.level-d.bonusLevels)+d.percent-d.before.percent;
    near(d.percentGained,filled);
    near(sum(d.percentages),filled);
    gauge+=filled;
  }
  near(r.seasonAverageDailyPercent,gauge/81);
  near(r.averageDailyPercent,r.ledger.slice(0,r.target.days).reduce((n,d)=>n+d.percentGained,0)/r.target.days);
  near(r.weeks.reduce((n,w)=>n+w.percentGained,0),gauge);
  for(const w of r.weeks) near(sum(w.percentages),w.percentGained);
  for(let targetLevel=260;targetLevel<=300;targetLevel++) {
    const result=run({current:current(268),targetLevel});
    assert.equal(result.target.days,targetLevel<=268?0:null);
  }
  for (const value of [259,300.1,301,"285"]) assert.throws(()=>run({targetLevel:value}),/invalidGoal/);
  const cap=run({current:current(299,wed,99.999),targetLevel:300,routine:{parkRuns:7}});
  assert.equal(cap.target.date,wed);
  assert.equal(cap.seasonEnd.percent,null);
  assert.equal(cap.ledger[0].quantities.park,1);
  near(cap.averageDailyPercent,100-cap.ledger[0].before.percent);
});

test("원천별 제외는 연동된 주간 퀘스트와 패스까지 재계산하며 미도달을 0일로 바꾸지 않는다", () => {
  const input=fixture({current:current(260,thu,70),targetLevel:261,
    routine:{huntHalfHours:1,huntPctPer30:3,parkRuns:2},pass:{mode:"missions"}});
  const r=planExp(input);
  for (const source of ["park","extremePark","hunt","pass"]) {
    const off=run({...input,toggles:{[source]:false}});
    assert.equal(r.sourceDelays[source].date,off.target.date);
    assert.deepEqual(r.sourceDelays[source].seasonEnd,off.seasonEnd);
    assert.equal(r.sourceDelays[source].delayDays,off.target.days===null?null:off.target.days-r.target.days);
  }
  // 몬파를 빼도 사냥·접속 미션으로 일요일에 무료 농장을 받아 261에 닿는다.
  assert.equal(r.sourceDelays.park.state,"both");
  assert.equal(r.sourceDelays.park.delayDays,1);
  const lost=planExp({...input,pass:{enabled:false}});
  assert.equal(lost.sourceDelays.park.state,"lost");
  assert.equal(lost.sourceDelays.park.delayDays,null);
  assert.ok(r.sourceDelays.extremePark.delayDays>0);
  const neither=planExp({...input,targetLevel:300});
  assert.equal(neither.sourceDelays.park.state,"neither");
  assert.equal(neither.sourceDelays.park.delayDays,null);
});

test("선입력 순서와 관계없이 빠른 만료분부터 쓰며 3/17과 3/18 보유분을 구분한다", () => {
  const r=run({current:current(270,wed),ownedLots:[
    {key:"blueberry",count:1,expiresAt:"2027-03-18T02:00"},
    {key:"blueberry",count:2,expiresAt:"2027-03-17T00:30"},
    {key:"blueberry",count:1,expiresAt:"2027-02-18T02:00"},
  ],routine:{blueberryPerDay:1}});
  assert.equal(r.ledger[0].used.blueberry,1);
  assert.equal(r.ledger[1].used.blueberry,1);
  assert.deepEqual(r.rewards.left.map(x=>[x.count,x.date]),[[1,"2027-03-18"]]);
  assert.deepEqual(r.rewards.expired.map(x=>[x.count,x.date]),[[1,"2027-02-18"],[1,"2027-03-17"]]);
  assert.equal(r.remaining.blueberry,2);
  const grace=run({current:{...current(284,wed,99.999),time:"23:59"},owned:{blueberry:1},
    targetLevel:285,useBlueberryAfter285:true});
  assert.equal(grace.target.date,null);
  assert.equal(grace.seasonEnd.level,284);
  assert.equal(grace.reachBy285.date,"2027-03-18");
  assert.equal(grace.rewards.targetDay,null);
  const held=run({current:current(285),owned:{blueberry:5}});
  assert.equal(held.rewards.left[0].count,5);
  assert.equal(held.rewards.targetDay.left[0].count,5);
});

test("B40 291 이상 상급권은 게임 기본값으로 쓰고 사용자 입력이 있는 레벨만 그 값을 쓴다", () => {
  const late=run({current:current(299),owned:{adv:50}});
  assert.equal(late.totals.adv,50*1_330_242_000);
  assert.equal(late.rewards.left.length,0);
  assert.equal(late.status.adv291to299,undefined);
  // 경계 검증용 인공 단가 1. 실게임 단가로 사용하지 않는다.
  const raw=required(291)-1;
  const custom=run({current:{level:291,exp:raw,date:wed,expUnit:"raw"},owned:{adv:2},
    routine:{advRawByLevel:{291:1}}});
  assert.equal(custom.seasonEnd.level,292);
  assert.equal(custom.ledger[0].used.adv,2);
  assert.equal(custom.totals.adv,1+1_104_258_000);
  assert.equal(custom.status.adv291to299.state,"user");
  const exact=run({current:current(291),owned:{adv:2},routine:{advRawByLevel:{291:1}}});
  assert.equal(exact.status.adv291to299.state,"user");
  assert.equal(exact.totals.adv,2);
  const supply=run({current:current(299),events:{supply:{ready:12}},toggles:{adv:false}});
  assert.equal(supply.rewards.left[0].date,"2027-03-25");
});

test("보유량 환산에는 미래 패스·출석과 새 284 달성 보상이 끼어들지 않는다", () => {
  const r=previewInventory({current:current(282,thu,99.999),owned:{adv:1,coupon4x:2}});
  assert.equal(r.end.level,284);
  assert.equal(r.usage.length,1);
  assert.equal(r.usage[0].grants.length,0);
  assert.deepEqual(r.rewards.left.map(x=>[x.key,x.count]),[["coupon4x",2]]);
});

function thresholdInput(level, source, date="2027-03-15") {
  const weekly={epicDungeon:source==="epicDungeon",parkRunsThisWeek:source==="weeklyQuest"?5:0};
  const owned=["blueberry","adv","potion269","potion279"].includes(source)?{[source]:1}:{};
  const events=source==="dvaBomb"?{dvaHunt:{mechLimit:0,gaugePct:100,bombsLeft:1}}:{};
  return fixture({current:current(level,date,93),burning:true,owned,events,
    routine:{huntHalfHours:1,huntPctPer30:4,weekly}});
}
test("265·270·275·280 구간을 같은 주에 넘으면 새 레벨 단가와 실제 지급일을 비교한다", () => {
  for(const [from,level] of [[264,265],[268,270],[274,275],[278,280]]) {
    for(const source of ["weeklyQuest","epicDungeon"]) {
      const input=thresholdInput(from,source);
      const result=compareRewardTiming(input,{source});
      assert.equal(result.level,level);
      assert.equal(result.weekEnd,wed);
      const [{now,later,recommend,reason}]=result.comparisons;
      assert.equal(now.firstDate,"2027-03-15");
      assert.equal(now.firstLevel,from);
      assert.equal(later.firstDate,"2027-03-16");
      assert.equal(later.firstLevel,from+2);
      assert.ok(later.weekRaw>now.weekRaw);
      assert.ok(recommend,source+" "+level+" "+reason);
    }
  }
});

test("농장·교환권·비약·자폭을 같은 인벤토리에서 개별 비교하고 즉시 경로는 유지한다", () => {
  for(const source of ["blueberry","adv","potion269","potion279","dvaBomb"]) {
    const date=source==="dvaBomb"?"2027-01-18":"2027-03-15";
    const input=thresholdInput(268,source,date);
    const saved=structuredClone(input);
    const [row]=compareRewardTiming(input,{level:270,source}).comparisons;
    assert.equal(row.now.firstLevel,268);
    assert.equal(row.later.firstLevel,270);
    assert.equal(row.later.firstDate,source==="dvaBomb"?"2027-01-19":"2027-03-16");
    assert.ok(row.later.weekRaw>row.now.weekRaw,source);
    assert.ok(row.recommend,source+" "+row.reason);
    assert.deepEqual(input,saved);
  }
});

test("수요일에 보상 자체로만 문턱을 넘거나 기다리다 소멸하면 추천하지 않는다", () => {
  for(const source of ["weeklyQuest","epicDungeon","potion279","blueberry"]) {
    const input=thresholdInput(268,source,wed);
    const [row]=compareRewardTiming(input,{source,level:270}).comparisons;
    assert.ok(row.now.seasonEnd.level>=270);
    assert.equal(row.later.weekUses,0);
    assert.equal(row.recommend,false);
    assert.equal(row.later.lost,1);
    assert.equal(row.later.firstExpiry.slice(0,10),"2027-03-18");
  }
  const held=thresholdInput(268,"adv");
  held.owned={};
  held.ownedLots=[{key:"adv",count:1,expiresAt:"2027-03-16T00:00:00"}];
  const [row]=compareRewardTiming(held,{source:"adv",level:270}).comparisons;
  assert.equal(row.recommend,false);
  assert.equal(row.later.lost,1);
  assert.deepEqual(compareRewardTiming(fixture({current:current(280)})).comparisons,[]);
});

test("수요일 같은 날 나중에 농장으로 문턱을 넘으면 주간 보상을 목요일 전에 한 번만 쓴다", () => {
  const input=thresholdInput(268,"weeklyQuest",wed);
  input.owned={blueberry:1};
  const r=planExp({...input,holdUntil:{weeklyQuest:270}},{analysis:false});
  assert.equal(r.ledger[0].firstUseLevel.extremePark,270);
  assert.equal(r.ledger[0].quantities.extremePark,1);
  assert.equal(r.rewards.expired.length,0);
  const row=compareRewardTiming(input,270).comparisons.find(x=>x.source==="extremePark");
  assert.ok(row.recommend);
  assert.equal(row.later.firstDate,wed);
});

test("대표 기본 일정은 매주 목요일 5단계, 이미 열린 주는 소급 지급하지 않는다", () => {
  const r=run({current:current(278,"2026-12-17"),pass:{expPass:true}});
  assert.equal(r.status.pass.state,"policy");
  assert.equal(r.status.pass.mode,"calendar");
  assert.deepEqual(r.ledger.filter((_,i)=>!(i%7)).slice(0,7).map(d=>d.passLevel),[5,10,15,20,25,30,30]);
  const mid=run({current:current(278,start),pass:{expPass:true}});
  assert.equal(mid.ledger[0].passLevel,10);
  assert.equal(mid.ledger[0].grants.length,0);
  const thursday=mid.ledger[4];
  assert.equal(thursday.date,"2026-12-31");
  assert.equal(thursday.passLevel,15);
  assert.deepEqual([thursday.received.blueberry,thursday.received.sauna,thursday.received.adv],[3,2,1000]);
  assert.equal(thursday.used.blueberry,3);
  const capped=day({current:current(278,"2026-12-31"),pass:{expPass:true},routine:{blueberryPerDay:2}});
  assert.equal(capped.used.blueberry,2);
  assert.equal(capped.received.blueberry,3);
  const late=day({current:current(278,"2026-12-31"),pass:{expPass:true,level:10}});
  assert.equal(late.passLevel,11); // 접속 1회만 달성
  assert.equal(late.received.blueberry,1);
});

test("늦은 유료 줄 개방은 구매일에 이전 단계까지 한 번, 이후 단계는 열릴 때만 받는다", () => {
  const input={current:current(270,start),pass:{expOn:"2026-12-29",premiumOn:"2026-12-31"},
    routine:{huntHalfHours:1},events:{passBoosters:true}};
  const r=run(input);
  const [before,,purchase,after,thu]=r.ledger;
  assert.deepEqual([before.grants.length,purchase.passLevel,after.grants.length],[0,10,0]);
  assert.equal(purchase.grants.length,10);
  assert.ok(purchase.grants.every(g=>g.origin==="exp"));
  assert.deepEqual([purchase.received.blueberry,purchase.received.adv,purchase.received.sauna],[6,2000,4]);
  assert.equal(thu.received.coupon4x,6);
  assert.equal(thu.received.booster,5);
  assert.equal(thu.received.blueberry,3);
  assert.equal(thu.grants.filter(g=>g.origin==="exp").length,5);
  assert.equal(r.maplePoints.total,0);
  near(purchase.sources.hunt/before.sources.hunt,170/150);
  const first=day({...input,pass:{expOn:start}});
  assert.equal(first.grants.filter(g=>g.origin==="exp").length,10);
  assert.throws(()=>run({...input,pass:{expOn:start,premiumOn:"2026-12-24"}}),/invalidPassDate/);
  assert.throws(()=>run({...input,pass:{expOn:"2027-03-19"}}),/invalidPassDate/);
});

test("12/31 280 도달은 새벽 두 시와 당일 마감을 따로 계산한다. 필요치 바로 아래도 검산한다", () => {
  const date="2026-12-31";
  for (const [expPass,parkRuns,dawnPriority,early,late] of [
    [true,7,"farm",43.913,32.117],[true,7,"hunt",79.655,32.117],[false,2,"farm",91.169,90.976],
  ]) {
    const model=exp=>planExp({current:current(278,date,exp),targetLevel:285,
      routine:{parkRuns,huntHalfHours:2,dawnPriority},pass:{expPass}});
    const r=model(0), {before02,byMidnight}=r.dec31;
    assert.equal(r.dec31.status.crimsonExp.state,"unverified");
    assert.equal(before02.minimumStart278,early);
    assert.equal(byMidnight.minimumStart278,late);
    assert.equal(byMidnight.exp,r.ledger[0].exp);
    assert.equal(before02.timedSeconds,7160);
    assert.ok(before02.timedSeconds<=before02.availableSeconds);
    const used=before02.used;
    assert.equal(before02.timedSeconds,1800*(used.sauna+used.blueberry+before02.quantities.hunt)+
      used.booster*100+before02.activitySeconds);
    assert.equal(before02.passLevel,15);
    assert.equal(byMidnight.passLevel,15);
    assert.equal(before02.used.blueberry,expPass&&dawnPriority==="farm"?3:0);
    near(100-byMidnight.percent,byMidnight.missingPercent);
    for(const [key,needed] of [["before02",early],["byMidnight",late]]) {
      assert.equal(model(Number((needed-0.001).toFixed(3))).dec31[key].reached,false);
      assert.equal(model(needed).dec31[key].reached,true);
    }
    assert.equal(model(late).reachBy280.date,date);
    assert.equal(model(late).dec31.before02.reached,false);
  }
});

test("이미 지난 새벽·12/31은 소급하지 않고, 시간이 부족하면 사냥·발굴·주간 보상을 만들지 않는다", () => {
  const date="2026-12-31";
  const partial=planExp({current:{...current(278,date),time:"01:58:00"},
    routine:{parkRuns:7,huntHalfHours:4,killsPer30:40000},pass:{expPass:true}});
  const d=partial.dec31.before02;
  assert.equal(d.used.blueberry,0);
  assert.equal(d.quantities.park,0);
  assert.equal(d.quantities.extremePark,0);
  assert.equal(d.quantities.hunt,0);
  assert.equal(d.received.frozenCrystal,0);
  assert.equal(d.received.frigidCrystal,0);
  assert.equal(d.quantities.epicDungeon,0);
  const at02=planExp({current:{...current(278,date),time:"02:00:00"}});
  assert.equal(at02.dec31.before02,null);
  assert.ok(at02.dec31.byMidnight);
  assert.equal(planExp({current:current(278,"2027-01-01")}).dec31,null);
  const empty=planExp(fixture({current:current(278,date)}));
  assert.equal(empty.dec31.byMidnight.minimumStart278,null);
  assert.equal(empty.dec31.byMidnight.missingPercent,200);
});

test("사우나 구매는 한 시간 단위로 남는 충전량을 보존하며 다음 주에 재사용한다", () => {
  const r=run({current:current(299,"2027-03-04"),routine:{saunaHoursPerWeek:0.5,saunaTiming:"early"}});
  assert.equal(r.ledger[0].cost.saunaBought,3000);
  assert.equal(r.ledger[7].cost.saunaBought,0);
  assert.equal(r.maplePoints.total,3000);
  assert.equal(r.ledger[0].used.saunaBought,360);
  assert.equal(r.ledger[7].used.saunaBought,360);
  assert.equal(r.rewards.left.length,0);
  const half=run({current:current(299,thu),routine:{saunaHoursPerWeek:0.5}});
  assert.equal(half.rewards.left[0].date,"2027-06-17");
  assert.equal(half.rewards.left[0].count,360);
});

test("에픽 배수를 직접 입력하는 경우에도 가격표와 단계를 바꿔 비교할 수 있다", () => {
  const input=fixture({current:current(270),routine:{weekly:{epicDungeon:true,epicMultiplier:9}}});
  assert.equal(day(input).cost.epicDungeon,40000);
  const rows=compareMaplePointRoutes(input).rows.filter(row=>row.parkRuns===0 && row.saunaHoursPerWeek===0);
  assert.deepEqual(rows.map(row=>row.seasonCost),[0,10000,40000]);
  assert.throws(()=>day({routine:{weekly:{epicMultiplier:8}}}),/invalidExpSource/);
  assert.throws(()=>day({routine:{weekly:{epicMultiplier:5,epicStage:2}}}),/invalidExpSource/);
});

test("다 채운 패스는 미션 달성 점수와 실제 적용 점수를 따로 남긴다", () => {
  const d=day({current:current(278,start),pass:{level:30},routine:{parkRuns:7,huntHalfHours:3}});
  assert.equal(d.passLevel,30);
  assert.equal(d.passPoints,3000);
  assert.equal(d.weekProgress.missionPoints,400);
  assert.equal(d.weekProgress.passPoints,0);
  assert.deepEqual(d.grants,[]);
});

test("819 지난주 보충은 미달분까지만 결제하고 이번 주 한도와 미션 횟수는 유지한다", () => {
  // 12/27에 6단계 중 이번 주 300점 → 지난주 3단계. 출석 누적 7회 중 이번 주 4회 → 지난주 3회.
  const input=fixture({current:current(270,start),targetLevel:271,pass:{level:6,pointsThisWeek:300,
    loginsThisWeek:3,loginDoneToday:true,expPass:true,buyMissedLevels:5},
    events:{whiteArcus:{completed:7,thisWeek:4,doneToday:true,buyMissed:5}}});
  const r=planExp(input), d=r.ledger[0];
  assert.deepEqual(d.attendance,{completed:9,thisWeek:4,purchased:2});
  assert.deepEqual([d.passLevel,d.weekProgress.passPoints],[8,300]);
  assert.deepEqual([d.cost.passMakeup,d.cost.attendanceMakeup],[2000,6000]);
  assert.equal(d.maplePoints,8000);
  assert.equal(r.maplePoints.total,8000);
  assert.equal(d.received.blueberry,1);
  // 819 출석표 7회차가 사우나권이다. 이미 7회면 EXP 패스 7단계의 2장만 받는다.
  assert.equal(d.received.sauna,2);
  const earlier=day({...input,events:{whiteArcus:{completed:6,thisWeek:3,doneToday:true,buyMissed:5}}});
  assert.deepEqual(earlier.attendance,{completed:8,thisWeek:3,purchased:2});
  assert.equal(earlier.received.sauna,3);
  assert.equal(earlier.grants.filter(x=>x.origin==="whiteArcus"&&x.key==="sauna").length,1);
  assert.ok(r.sourceDelays.attendanceMakeup);
  assert.ok(r.sourceDelays.passMakeup);
  assert.ok(!r.assumptions.includes("noPointPurchases"));
  const unpaid=run({...input,toggles:{passMakeup:false,attendanceMakeup:false}});
  assert.equal(unpaid.maplePoints.total,0);
  assert.deepEqual(r.maplePoints.freeTarget,unpaid.target);
  const prior=day({...input,current:current(270,"2026-12-17")});
  assert.equal(prior.maplePoints,0);
});

test("유효기간을 모르는 몬스터파크 티켓은 남은 수량만 기록한다", () => {
  const input=fixture({current:current(262,wed),targetLevel:262,
    routine:{parkRuns:3,daily:{parkTickets:3}}});
  const p=run(input);
  assert.equal(p.rewards.left.find(x=>x.key==="parkTicket").count,2);
  assert.equal(p.rewards.left.find(x=>x.key==="parkTicket").date,null);
  assert.equal(p.rewards.targetDay.left.find(x=>x.key==="parkTicket").count,3);
  assert.equal(p.status.parkTicketDeadline.state,"unverified");
});

test("지난 원천의 제외는 이미 목표를 넘은 뒤에도 3월 마감 위치를 다시 계산한다", () => {
  const input=fixture({current:current(270,start),targetLevel:265,events:{winterPower:15,
    drink:{park:6,hunt:6},steamEngine:true},routine:{parkRuns:2,huntHalfHours:1}});
  const r=planExp(input);
  for (const source of ["drink","steamEngine","winterPower","challengersBonus"]) {
    const without=run({...input,toggles:{[source]:false}});
    assert.equal(r.sourceDelays[source].delayDays,0);
    assert.deepEqual(r.sourceDelays[source].seasonEnd,without.seasonEnd);
    assert.notDeepEqual(without.seasonEnd,r.seasonEnd);
  }
});

test("주간 퀘스트를 미룬 뒤 도달하지 못하면 수요일에서 끊고 다음 주분과 합치지 않는다", () => {
  const input=fixture({current:current(268,"2027-03-10",93),burning:true,
    routine:{huntHalfHours:1,huntPctPer30:4,parkRuns:0,weekly:{parkRunsThisWeek:5}}});
  const r=run({...input,holdUntil:{weeklyQuest:270}});
  assert.equal(r.ledger[1].level,270);
  assert.equal(r.totals.extremePark,0);
  assert.equal(r.rewards.expired[0].expiresAt,"2027-03-11T00:00:00");
  const [row]=compareRewardTiming(input,{source:"weeklyQuest"}).comparisons;
  assert.equal(row.recommend,false);
  assert.equal(row.reason,"missesThreshold");
});

test("몬스터파크 0판과 7판을 비교할 때 추가한 무료 2판은 유료 결제 효과에서 빠진다", () => {
  const input=fixture({current:current(260,thu,90),targetLevel:261});
  const {rows}=compareMaplePointRoutes(input);
  const paid=rows.find(x=>x.parkRuns===7);
  const free=rows.find(x=>x.parkRuns===2 && x.sundayParkRuns===2);
  assert.equal(rows[0].target.days,null);
  assert.equal(paid.freeTarget.date,free.target.date);
  assert.equal(paid.daysSaved,2);
  assert.equal(paid.daysPerPoint,2/1800);
});

test("12/31 01:59:59의 현재 위치와 02시 이후를 나누고 부족 원량에서 무료 레벨을 뺀다", () => {
  const date="2026-12-31";
  const reached=planExp(fixture({current:{...current(280,date),time:"01:59:59"}})).dec31;
  assert.equal(reached.before02.reached,true);
  assert.equal(reached.before02.missingExp,0);
  const burning=planExp(fixture({current:current(276,date),burning:true})).dec31;
  assert.equal(burning.byMidnight.missingExp,required(276)+required(278));
  assert.equal(burning.byMidnight.missingPercent,200);
  const ended=planExp(fixture({current:{...current(280,date),time:"02:00"}}));
  assert.equal(ended.dec31.before02,null);
});

// 4-설계 9~21행과 검산/첫화면.json. 같은 주차의 무료 보상을 이미 수령한 예시다.
test("첫 화면 기본 경로는 61일째 285, 주간 퀘스트 제외 시 3/16이며 평균은 도달일까지다", () => {
  const input=seasonInput({current:current(280,start,35.5),goal:"master"});
  const r=planExp(input);
  assert.equal(r.target.date,"2027-02-25");
  assert.equal(r.target.days,61);
  assert.equal(r.averageDays,61);
  near(r.averageDailyPercent,4.344506501652786);
  assert.equal(r.firstHit.source,"hyperPotion");
  assert.equal(r.firstHit.date,r.target.date);
  near(r.targetDayEnd.percent,0.514897,0.000001);
  near(r.seasonEnd.percent,14.448788,0.000001);
  assert.equal(r.sourceDelays.extremePark.date,"2027-03-16");
  assert.equal(r.sourceDelays.extremePark.delayDays,19);
  assert.equal(r.maplePoints.total,0);
  for(const k of ["before02","byMidnight"]) near(r.dec31[k].percent,56.473550,0.000001);
  assert.equal(r.reachBy280.days,0);
  assert.equal(r.ledger[0].quantities.grandis,undefined);
  assert.equal(r.ledger[0].quantities.hunt,1);
  const off=seasonInput({current:input.current,events:{whiteArcus:false},routine:{huntHalfHours:0,parkRuns:0}});
  assert.equal(off.routine.parkRuns,0);
  assert.equal(off.routine.huntHalfHours,0);
  assert.equal(off.events.whiteArcus,false);
});

test("최초 도달은 당일 마지막 활동 전이고 이미 달성한 목표는 0일이다", () => {
  const p=run({current:current(260,wed,99.99),targetLevel:261,routine:{parkRuns:3}});
  assert.equal(p.firstHit.source,"park");
  assert.ok(p.firstHit.exp<p.targetDayEnd.exp);
  const achieved=run({current:current(278,wed,21),targetLevel:277,routine:{parkRuns:3}});
  assert.equal(achieved.firstHit.source,null);
  assert.equal(achieved.averageDailyPercent,0);
  assert.equal(achieved.averageDays,0);
  assert.ok(achieved.seasonAverageDailyPercent>0);
});

test("미달분은 버닝·284 보상을 빼고 상급 올림의 초과분은 새 분모에 넘긴다", () => {
  const a=run({current:current(280),burning:true});
  assert.equal(a.shortfall.missingExp,required(280)+required(282));
  assert.equal(a.firstHit,null);
  assert.equal(a.averageDays,1);
  assert.equal(a.averageDailyPercent,a.seasonAverageDailyPercent);
  const b=run({current:current(280),burning:true,hyperPotionClaimed:true});
  assert.equal(b.shortfall.missingExp,a.shortfall.missingExp+required(284));
  const late=run({current:current(291),targetLevel:293});
  assert.equal(late.shortfall.advCount,Math.ceil(required(291)/1_090_578_000)+
    Math.ceil((required(292)-(Math.ceil(required(291)/1_090_578_000)*1_090_578_000-required(291)))/1_104_258_000));
  assert.equal(late.shortfall.missingExp,required(291)+required(292));
  const custom={291:required(291)-3,292:required(292)-10};
  const manual=run({current:current(291),targetLevel:293,routine:{advRawByLevel:custom}});
  assert.equal(manual.shortfall.advCount,3);
  for (const n of [a.shortfall.advCount-1,a.shortfall.advCount]) {
    const withAdv=run({current:current(280),burning:true,owned:{adv:n}});
    assert.equal(withAdv.target.date===wed,n===a.shortfall.advCount);
  }
});

test("4/7·사우나 7단계·내 시간과 1~4주 단축 후보의 가격 및 비율을 보존한다", () => {
  const input=fixture({current:current(260,thu,90),targetLevel:261,
    routine:{parkRuns:7,saunaHoursPerWeek:2,saunaHoursThisWeek:0.5}});
  const {rows,current:chosen,cheapest,byDate}=compareMaplePointRoutes(input,{weeksEarlier:1});
  assert.equal(byDate,"2027-03-04");
  assert.equal(cheapest,null);
  assert.equal(chosen.target.date,thu);
  const park=rows.filter(x=>x.parkRuns===4 && x.sundayParkRuns===7);
  assert.deepEqual(park.map(x=>x.saunaHoursPerWeek),[0,1,3,6,12,24,48,2]);
  assert.equal(park.at(-1).saunaHoursThisWeek,0.5);
  near(chosen.daysPer10000Points,chosen.daysSaved*10000/chosen.maplePoints);
  for (const p of compareExpProducts({level:275})) near(p.percentPer1000Points,p.raw*100/required(275)*1000/p.maplePoints);
  assert.throws(()=>compareMaplePointRoutes(input,{weeksEarlier:5}),/invalidCount/);
});

test("늦게 산 패스는 누적 미수령분을 받아도 넥슨캐시가 MP로 바뀌지 않는다", () => {
  const input=fixture({current:current(270),pass:{level:10,pointsThisWeek:500}});
  const rows=comparePassRoutes(input);
  assert.deepEqual(rows.map(r=>r.nexonCash),[0,19800,39600]);
  assert.deepEqual(rows.map(r=>r.seasonCost),[0,0,0]);
  assert.ok(rows[1].seasonEnd.level>rows[0].seasonEnd.level);
  const already=comparePassRoutes({...input,pass:{...input.pass,expPass:true}});
  assert.deepEqual(already[0].seasonEnd,already[1].seasonEnd);
  assert.equal(already[1].daysSaved,null);
});

test("실측 일퀘·주간 수령량에는 음료와 증기 증가분을 다시 더하지 않는다", () => {
  const input={current:current(268),routine:{daily:{grandis:true,grandisPct:1.75},
    weekly:{parkRunsThisWeek:5,parkQuestPct:11.23}}, events:{steamEngine:true,steamStage:5}};
  const r=run(input);
  assert.equal(r.ledger[0].sources.extremePark,Math.round(required(268)*11.23/100));
  assert.equal(r.ledger[0].sources.grandis,Math.round(required(268)*1.75/100));
  assert.equal(r.status.grandis.state,"user");
  assert.equal(r.status.weeklyQuestRaw.state,"user");
  assert.throws(()=>day({routine:{daily:{grandisPct:-1}}}),/invalidExpSource/);
  assert.throws(()=>day({routine:{weekly:{parkQuestPct:Infinity}}}),/invalidExpSource/);
});

test("특별 일요일은 입력한 날의 일반 몬파에만 적용한다", () => {
  const sunday="2027-03-14";
  const base={current:current(270,sunday),routine:{parkRuns:2,weekly:{parkRunsThisWeek:3}}};
  const normal=day(base);
  const special=day({...base,routine:{...base.routine,sundayBonusPctByDate:{[sunday]:150}}});
  assert.equal(normal.sources.park,2*Math.round(monsterParkRawForLevel(270)*1.5));
  assert.equal(special.sources.park,2*Math.round(monsterParkRawForLevel(270)*2.5));
  assert.equal(special.sources.extremePark,normal.sources.extremePark);
  assert.throws(()=>day({routine:{sundayBonusPctByDate:{[wed]:200}}}),/invalidSunday/);
});

test("D.Va 1단계와 3단계 가정은 가동과 게이지가 같이 바뀐다", () => {
  const scenario=stagesPerMech=>run({current:current(270,"2027-01-20"),
    routine:{huntHalfHours:1},events:{dvaHunt:{stagesPerMech,mechsLeft:4,bombsLeft:1}}});
  const low=scenario(1), high=scenario(3), expected=scenario(undefined);
  const a=low.ledger[0], b=high.ledger[0], mean=expected.ledger[0];
  assert.equal(a.quantities.dvaMech,4);
  assert.equal(a.dva.gaugePct,40);
  assert.equal(a.quantities.dvaBomb,0);
  assert.equal(b.sources.dvaMech,3*a.sources.dvaMech);
  assert.equal(b.quantities.dvaBomb,1);
  assert.ok(mean.quantities.dvaBomb>0 && mean.quantities.dvaBomb<1);
  assert.equal(low.status.dva.state,"policy");
  assert.equal(expected.status.dva.state,"unverified");
  assert.throws(()=>scenario(4),/invalidExpSource/);
});

test("상세 원장의 전후 정수와 출처별 합은 일별 내역과 일치하며 기한 후 수량은 빠진다", () => {
  const input=seasonInput({current:current(282,"2027-02-15",99.9),
    ownedLots:[{key:"adv",count:3,expiresAt:"2027-02-16T02:00"}],
    holdUntil:{adv:300},routine:{parkRuns:7,saunaHoursPerWeek:0.5}});
  const plan=planExp(input,{analysis:false,details:true});
  const first=plan.ledger[0],second=plan.ledger[1];
  assert.equal(first.left.find(l=>l.key==="adv" && l.origin==="owned").count,3);
  assert.equal(second.expired.find(l=>l.key==="adv" && l.origin==="owned").count,3);
  assert.equal(second.left.some(l=>l.key==="adv" && l.origin==="owned"),false);
  assert.equal(plan.ledger[2].expired.some(l=>l.key==="adv" && l.origin==="owned"),false);
  for(const row of plan.ledger){
    let p=row.before;
    for (const step of row.steps) {
      assert.deepEqual(step.before,p);
      assert.equal(step.required,required(step.before.level));
      p=step.after;
    }
    assert.equal(p.level,row.level);
    assert.equal(p.exp,row.exp);
    near(row.steps.reduce((n,s)=>n+s.percent,0),row.percentGained);
    assert.equal(row.steps.reduce((n,s)=>n+s.raw,0),sum(row.sources));
  }
  const brief=planExp(input,{details:false,analysis:false});
  assert.equal(brief.ledger[0].steps,undefined);
  assert.deepEqual(brief.seasonEnd,plan.seasonEnd);
});

test("시각을 적은 첫날은 시간 예산을 넘겨 일과를 지급하지 않는다", () => {
  const input={current:{...current(270),time:"23:57:00"},
    routine:{parkRuns:7,huntHalfHours:1,daily:{grandis:true},weekly:{epicDungeon:true}}};
  const d=day(input);
  assert.equal(d.quantities.park,1);
  assert.equal(d.quantities.hunt,0);
  assert.equal(d.quantities.grandis,0);
  assert.equal(d.quantities.epicDungeon,0);
  assert.equal(d.timedSeconds,180);
});

test("무료 판이 없으면 2판 일정에서 이용권부터 쓰고 별도 허용 없이 MP를 결제하지 않는다", () => {
  const schedule=daily=>day({routine:{parkRuns:2,daily:{freeRunsLeft:0,...daily}}});
  const none=schedule({});
  assert.equal(none.quantities.park,0);
  assert.equal(none.cost.park,0);
  assert.equal(schedule({parkTickets:1}).quantities.park,1);
  assert.equal(schedule({allowPaidPark:true}).cost.park,1200);
  assert.equal(schedule({parkTickets:1,allowPaidPark:true}).cost.park,600);
});

test("저금통은 지정 사냥터 순경험치에만 비례하고 하루 3개·현재 잔여·직접 확보 계획을 구분한다", () => {
  const date="2026-12-30";
  const base=fixture({current:current(260,date),burning:true,owned:{piggyBank:2},
    events:{piggyBank:{perDay:3,usedToday:1,asOf:date,monsterLevel:270},winterPower:15},
    routine:{extraExpPct:900}});
  const r=planExp(base);
  const [d,thu]=r.ledger;
  assert.equal(d.received.piggyBank,0);
  assert.equal(d.quantities.piggyBank,2);
  assert.equal(d.sources.piggyBank,2*78_980_509_100);
  assert.equal(thu.received.piggyBank,3);
  assert.equal(thu.timedSeconds,300);
  assert.equal(thu.sources.piggyBank,3*78_980_509_100);
  assert.equal(thu.piggyBank.name,"골드리치의 저금통");
  assert.equal(r.calendar.piggyBank.expiresAt,"2027-01-21T02:00:00");
  assert.equal(r.status.piggyBank.state,"unverified");
  assert.equal(r.status.piggyBankRules.state,"confirmed");
  assert.ok(r.sourceDelays.piggyBank.seasonEnd.level<r.seasonEnd.level);
  assert.equal(r.maplePoints.total,0);
  const ownOnly=run({...base,events:{piggyBank:{stockOnly:true,perDay:3}}});
  assert.equal(ownOnly.ledger[0].sources.piggyBank,2*55_732_390_300);
  assert.equal(ownOnly.ledger[1].sources.piggyBank,0);
  const noDrops=run({current:current(260,date),routine:{huntHalfHours:5}});
  assert.equal(noDrops.totals.piggyBank,undefined);
  assert.throws(()=>day({events:{piggyBank:{perDay:4}}}),/invalidExpSource/);
  assert.throws(()=>day({events:{piggyBank:{monsterLevel:300}}}),/invalidExpSource/);
});

test("저금통 1/20 마지막 수령과 1/21 02시 만료를 분리하고 남은 수량은 다음 자정에 다시 쓸 수 있다", () => {
  const input={current:current(280,"2027-01-20"),owned:{piggyBank:8},events:{piggyBank:{perDay:3}}};
  const r=run(input);
  assert.deepEqual(r.ledger.slice(0,3).map(d=>d.quantities.piggyBank),[3,3,0]);
  assert.equal(r.ledger[1].received.piggyBank,0);
  assert.equal(r.rewards.expired.find(x=>x.key==="piggyBank").count,2);
  assert.equal(r.rewards.expired.find(x=>x.key==="piggyBank").date,"2027-01-21");
  const last=run({...input,owned:{}});
  assert.equal(last.ledger[0].received.piggyBank,3);
  assert.equal(last.ledger[1].received.piggyBank,0);
  const late=time=>run({...input,current:{...current(280,"2027-01-21"),time}});
  assert.equal(late("01:58:20").totals.piggyBank,110_983_672_100);
  assert.equal(late("01:58:21").totals.piggyBank,0);
  assert.equal(late("02:00").totals.piggyBank,0);
  const priced=compareExpProducts({level:280,piggyBankMeso:25000000,piggyBankMonsterLevel:285}).at(-1);
  assert.equal(priced.raw,131_233_769_500);
  assert.equal(priced.maplePoints,null);
  near(priced.percentPer100MillionMeso,4*priced.raw*100/required(280));
});

test("12/31 새벽 저금통 3개도 300초를 써서 남은 239초에는 부스터 2개만 들어간다", () => {
  const input={current:current(278,"2026-12-31"),routine:{parkRuns:7,huntHalfHours:2},
    events:{piggyBank:{perDay:3}},pass:{expPass:true}};
  const r=planExp(input);
  const early=r.dec31.before02;
  assert.equal(early.quantities.piggyBank,3);
  assert.equal(early.sources.piggyBank,3*97_481_012_400);
  assert.equal(early.used.blueberry,3);
  assert.equal(early.used.booster,2);
  assert.equal(early.timedSeconds,3*100+3*1800+7*180+2*100);
  assert.ok(early.timedSeconds<=7199);
  assert.equal(r.dec31.byMidnight.used.booster,5);
  const disabled=planExp({...input,toggles:{piggyBank:false}});
  assert.equal(disabled.dec31.before02.used.booster,5);
  assert.equal(disabled.dec31.before02.minimumStart278,43.913);
  assert.ok(early.minimumStart278<43.913);
});

test("연말감도.tsv 여섯 문턱은 시간을 다시 쓰지 않으며 사용자가 잰 지급량은 제외하지 않는다", () => {
  const date="2026-12-31";
  const input={current:current(278,date),routine:{parkRuns:7,huntHalfHours:2},pass:{expPass:true}};
  const paid=planExp(input).dec31;
  const mins=row=>row.sensitivity.map(e=>e.minimumStart278);
  assert.deepEqual(mins(paid.before02),[48.995]);
  assert.deepEqual(mins(paid.byMidnight),[37.199,33.023,38.105]);
  assert.deepEqual(paid.byMidnight.sensitivity.map(e=>e.removedExp),[769594246691,137179848900,906774095591]);
  const free=planExp({...input,routine:{...input.routine,parkRuns:2},pass:{expPass:false}}).dec31;
  assert.deepEqual(mins(free.before02),[92.075]);
  assert.deepEqual(mins(free.byMidnight),[91.882]);
  const recorded=planExp({...input,routine:{...input.routine,daily:{grandisPct:1.1},weekly:{parkQuestPct:5.1}}});
  assert.deepEqual(recorded.dec31.byMidnight.sensitivity,[]);
  for (const row of [paid.before02,paid.byMidnight,free.before02,free.byMidnight]) {
    const unit=BigInt(required(278));
    for (const {removedExp,minimumStart278} of row.sensitivity) {
      const amount=BigInt(row.exp-removedExp), at=BigInt(Math.round(minimumStart278*1000));
      assert.ok(amount+unit*at/100000n>=unit);
      assert.ok(amount+unit*(at-1n)/100000n<unit);
    }
  }
});

test("가방·첫 응모·교환권 순서, 중복 방지, 교환권만과 첫 응모만을 분리한다", () => {
  const get=(piggyBank,held=0)=>day({current:current(278,"2027-01-20"),
    owned:{piggyBank:held},events:{piggyBank:{perDay:3,...piggyBank}}});
  const d=get({},1);
  assert.deepEqual([d.used.piggyBank,d.received.piggyBank,d.piggyBank.entry,d.piggyBank.exchange],[3,2,1,1]);
  assert.deepEqual(d.grants.map(g=>g.origin),["piggyBankEntry","piggyBankExchange"]);
  assert.equal(get({mode:"entry"}).used.piggyBank,1);
  assert.equal(get({mode:"entry",entryClaimed:true}).used.piggyBank,0);
  assert.equal(get({mode:"entry",usedToday:1}).used.piggyBank,0);
  assert.equal(get({mode:"exchange"}).piggyBank.exchange,3);
  assert.equal(get({mode:"owned"},2).used.piggyBank,2);
  assert.equal(get({mode:"both",usedToday:2}).piggyBank.exchange,1);
  assert.equal(get({mode:"both",usedToday:3},2).used.piggyBank,0);
  assert.equal(get({perDay:0},3).used.piggyBank,0);
  assert.throws(()=>get({mode:"random"}),/invalidExpSource/);
  const price=run({current:current(278,"2027-01-20"),owned:{piggyBank:1},
    events:{piggyBank:{perDay:3,mesoPerTicket:12_000_000}}});
  assert.equal(price.piggyBank.exchangeMeso,12_000_000);
  assert.equal(price.piggyBank.withEntryMeso,24_000_000);
  assert.equal(price.maplePoints.total,0);
  const product=compareExpProducts({level:278,piggyBankMeso:12_000_000,mesoPer1000Points:20_000_000}).at(-1);
  near(product.percentPerMillionMeso,100*97_481_012_400/required(278)/12);
  near(product.percentPer1000Points,product.percentPerMillionMeso*20);
});

test("저금통을 한 개 쓴 다음 동레벨을 갱신하고 고정 필드 ±20을 벗어나면 사용을 멈춘다", () => {
  const d=(level,monsterLevel)=>day({current:current(level,"2027-01-20",99.999),burning:true,
    events:{piggyBank:{perDay:2,monsterLevel}}});
  assert.equal(d(278).sources.piggyBank,208_464_684_500);
  assert.equal(d(278,280).sources.piggyBank,221_967_344_200);
  assert.equal(d(260,281).sources.piggyBank,0);
  assert.equal(d(260,281).received.piggyBank,0);
  assert.equal(d(260,281).piggyBank.outOfRange,true);
  assert.equal(d(280,260).used.piggyBank,1);
  assert.equal(d(280,260).piggyBank.outOfRange,true);
});

test("1월 20일 밤에 받은 저금통은 다음 날 먼저 쓰고 12월 27일부터 25일간 재고를 중복 합산하지 않는다", () => {
  const input={current:{...current(278,"2027-01-20"),time:"23:59"},events:{piggyBank:{perDay:3}}};
  const rows=run(input).ledger;
  assert.deepEqual(rows.slice(0,2).map(d=>[d.received.piggyBank,d.used.piggyBank]),[[3,0],[0,3]]);
  for(const n of [0,3]){
    const p=run({...input,current:current(278,start),owned:{piggyBank:n}});
    assert.equal(p.piggyBank.used,75);
    assert.equal(p.piggyBank.entries+p.piggyBank.exchanges,75-n);
  }
});

test("무료 2판 새벽은 저금통에 239초만 남아 2개, 7판은 3개와 부스터 2개다", () => {
  const input={current:current(278,"2026-12-31"),events:{piggyBank:{perDay:3},whiteArcus:false,snowRush:false}};
  const get=(parkRuns,expPass)=>planExp({...input,routine:{parkRuns,huntHalfHours:2},pass:{expPass}}).dec31;
  const free=get(2,false),paid=get(7,true);
  assert.deepEqual([free.before02.used.piggyBank,free.before02.used.booster,free.before02.timedSeconds],[2,0,7160]);
  assert.deepEqual([paid.before02.used.piggyBank,paid.before02.used.booster,paid.before02.timedSeconds],[3,2,7160]);
  assert.deepEqual([free.before02.minimumStart278,free.byMidnight.minimumStart278],[90.011,89.045]);
  assert.deepEqual([paid.before02.minimumStart278,paid.byMidnight.minimumStart278],[42.198,30.186]);
});

test("300에서 계산을 먼저 멈춰도 목표일 재고와 시즌 말에 이미 만료된 재고를 구분한다", () => {
  const input={current:current(299,"2027-01-20",99.999),targetLevel:300,
    owned:{piggyBank:2},routine:{parkRuns:2},events:{piggyBank:{perDay:0}}};
  const r=run(input);
  assert.equal(r.target.days,1);
  assert.equal(r.rewards.targetDay.left.find(l=>l.key==="piggyBank").count,2);
  assert.equal(r.rewards.expired.find(l=>l.key==="piggyBank").count,2);
  assert.equal(r.rewards.left.length,0);
});

test("보상 추천을 보관 설정 전체에 적용하면 목표일과 마감 원 경험치가 일치한다", () => {
  const base = initialInput("2027-02-07");
  const s = { ...base, followToday: false, level: 266, exp: 49.046, autoGoal: false, goal: 280, pass: 0, hunt: 8,
    bag: { ...base.bag, blueberry: 2, adv: 6000, potion269: 1, potion279: 1, booster: 5 } };
  for (const adv of [0, 290]) {
    const current = { ...s, hold: { ...s.hold, adv } };
    const order = recommendRewardOrder(toEngine(current));
    assert.equal(order.status, "hold");
    if (!adv) assert.equal(order.vsCurrent.daysSaved, 8);
    const applied = { ...current, hold: { ...base.hold, ...order.holdUntil } };
    assert.equal(applied.hold.adv, 0);
    const plan = planExp(toEngine(applied));
    assert.equal(plan.target.date, order.recommendation.targetDate);
    assert.equal(plan.seasonEnd.level, order.recommendation.seasonEnd.level);
    assert.equal(plan.seasonEnd.exp, order.recommendation.seasonEnd.exp);
    assert.equal(plan.seasonEnd.percent, order.recommendation.seasonEnd.percent);
    assert.equal(plan.maplePoints.toTarget, order.recommendation.maplePoints.toTarget);
  }
});
