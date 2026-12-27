import { useMemo } from "react";
import { dayNumber } from "../../lib/challengers-calendar.mjs";
import { MISSION_END } from "../../lib/challengers-s5-data.mjs";
import { compareExpProducts, previewInventory } from "../../lib/challengers-exp-plan.mjs";
import { MOB_BASE_EXP } from "../../lib/personal-data.mjs";
import { DECEMBER, itemSource, measuredRate } from "./exp-input.mjs";
import {
  atLevel, bySize, eta, firstArrival, fmt, koDate, listItems, md, minimumHunt, minutes, mp, names, pct, plus, point,
  positive, quantity, raw, seconds, sum, targetText, weekDay,
} from "./exp-model.mjs";
import { Go, Icon, Modal, Note, Open, Pair, usePlanner } from "./exp-ui";
import { impact, settingId, sourceRows } from "./exp-routine";
import { GoldCalendar, Stock } from "./exp-weeks";

function AlternateTarget() {
  const context = usePlanner();
  const { s, plan } = context;
  const next = s.goal === 280 && s.level < 280;
  const alt = next ? firstArrival(context, 285) : plan.reachBy280;
  const label = alt.days === 0 ? "이미 달성" : alt.date ? koDate(alt.date) + (next ? "" : " " + weekDay(alt.date)) :
    next ? "시즌 뒤" : "시즌 내 미달";
  return <div className="decBanner"><Open id="result" className="">
    <span><Icon name="cal" size={16} />{next ? "다음 목표" : plan.dec31 ? "12월 31일" : "도달일"}</span>
    <strong>Lv.{next ? 285 : 280} 도달일</strong><b data-result="alternate">{label}</b>
    <em>{next ? "마감 때 " + point(plan.seasonEnd) : alt.days === 0 ? "Lv." + s.level + "에서 시작" :
      alt.days ? alt.days + "일째" : "3/17 " + point(plan.seasonEnd)}</em>
  </Open></div>;
}
function DecemberTime({ data, early = false }) {
  return <Open id="dec" className={"decItem" + (data && !data.reached ? " short" : "")}>
    <small>{early ? "12/31 새벽 2시 전 · 크림슨" : "12/31 밤 · 검은 마법사"}</small>
    <b data-result={early ? "early" : "night"}>{data ? point(data) : "마감 지남"}</b>
    <em>{data && (!data.reached ? "280까지 " + pct(data.missingPercent) + " 부족" : early ? "입장할 수 있어요" : "280 달성 예상")}</em>
  </Open>;
}
function RequiredTime() {
  const { s, plan } = usePlanner();
  const need = useMemo(() => minimumHunt(s), [s]);
  return <section id="december" className="afterDecember" aria-label="하루 필요한 사냥 시간">
    <AlternateTarget />
    <Open id="minimum" className="decItem">
      <small>하루 필요한 사냥 시간</small><b data-result="minHunt">{need ? minutes(need.hunt * 30) : "하루 안에 부족"}</b>
      <em>Lv.{s.goal} 목표 · 30분 단위</em>
    </Open>
    <Open id="hunt" className="decItem">
      <small>내 사냥 시간</small><b>{minutes(s.hunt * 30)}</b><em>하루 사냥 설정 <Icon name="right" size={11} /></em>
    </Open>
    <Open id="minimum" className="decItem needed">
      <small>3/17 마감까지</small><b>{!need ? "다른 일과 필요" : need.hunt > s.hunt ? minutes((need.hunt - s.hunt) * 30) + " 추가" :
        plan.target.date ? "목표 달성 가능" : "사냥 시간 조정"}</b>
      <em>{dayNumber(MISSION_END) - dayNumber(s.date) + 1}일 남음</em>
    </Open>
  </section>;
}
const threshold = (n, full = false) => n == null ? "278에서 미달" : n === 0 ? "0%부터 280" :
  (full || n > 99 ? pct(n, 3) : Math.ceil(n) + "%") + (full ? " 이상" : " 이상이면 280");

export function Checkpoints() {
  const { s, plan, days } = usePlanner();
  if (!plan.dec31) return <RequiredTime />;
  const { before02, byMidnight } = plan.dec31;
  const pass = days.find(d => d.date === DECEMBER)?.grants.filter(g => ["exp", "premium", "free"].includes(g.origin)) ?? [];
  const first = pass.find(g => g.key === "blueberry") ?? pass[0];
  const n = sum(pass.filter(g => g.key === first?.key).map(g => g.count));
  const dawn = before02?.minimumStart278;
  return <section id="december" aria-label="12월 31일의 280레벨 예상">
    <AlternateTarget />
    <DecemberTime data={before02} early /><DecemberTime data={byMidnight} />
    <Open id="dec" className="decItem needed">
      {s.level >= 280 ? <>
        <small>목요일 패스 보상</small><b>{s.pass ? byMidnight.passLevel + "단계" : "참여 안 함"}</b>
        <em>{first ? names[first.key] + " " + quantity(first.key, n) + " 등" : "추가 보상 없음"}</em>
      </> : <>
        <small>12/30 밤에 Lv.278이라면</small><b data-result="threshold">{threshold(byMidnight.minimumStart278)}</b>
        <em>{!before02 ? "첫날 02시 지남" : dawn == null ? "새벽은 278에서 미달" :
          "새벽 2시 전은 " + (dawn > 99 ? pct(dawn, 3) : Math.ceil(dawn) + "%")}</em>
      </>}
    </Open>
  </section>;
}

function ResultDetails({ average }) {
  const context = usePlanner();
  const { s, plan, days, edit } = context;
  const { target, seasonEnd, averageDays, averageDailyPercent, shortfall } = plan;
  const last = days[averageDays - 1];
  const skipped = sum(days.slice(0, averageDays).map(day => day.bonusLevels));
  const info = <div className="calcMain"><strong>{eta(plan)}{target.days > 0 && " · " + target.days + "일째"}</strong>
    <b>3월 17일 · {point(seasonEnd)}</b></div>;
  if (average) return <Modal title="하루 평균 경험치">{info}
    <div className="formula">실제로 채운 게이지 ÷ 계산한 날짜<br />
      <b>{averageDays ? pct(averageDays * averageDailyPercent, 4) + " ÷ " + averageDays + "일 = " + pct(averageDailyPercent, 4) : "현재 목표 달성"}</b>
    </div>
    <p className="helper">첫날과 목표 달성일을 포함합니다. 목표를 못 넘으면 3월 17일까지 계산합니다. 비약은 받은 경험치에 포함하고, 버닝으로 건너뛴 레벨은 뺍니다.</p>
    {last && <><Pair label={target.date ? "도달일을 마친 뒤" : "마감 때"}>{point(last)}</Pair>
      <Pair label="버닝으로 추가된 레벨">{skipped}레벨</Pair>
      <Pair label="첫날 시작 비율">{pct(s.exp, 3)}</Pair></>}
    <Go tab={2} className="softBtn full gap16">날짜별로 보기<Icon name="right" /></Go>
  </Modal>;
  const weekly = plan.sourceDelays.extremePark;
  return <Modal title="예상 도달일과 범위">{info}
    <Pair label="시작">{koDate(s.date)} · Lv.{s.level} {pct(s.exp, 3)}</Pair>
    <Pair label="일과를 반영한 첫날">{point(days[0])}</Pair>
    {[...new Set([s.goal, 280, 285])].map(lv => <Pair label={"Lv." + lv + " 도달일"} key={lv}>{targetText(firstArrival(context, lv))}</Pair>)}
    <Pair label="하루 평균">{plus(averageDailyPercent)}</Pair>
    <Pair label="버닝 추가">{sum(days.map(d => d.bonusLevels))}레벨</Pair>
    {!target.date && <>
      <h3>목표까지 남은 양</h3>
      <Pair label="직접 더 얻을 경험치">{raw(shortfall.missingExp)}</Pair>
      <Pair label="상급만 추가한다면">{shortfall.advCount == null ? <Open id="item:adv">장당 경험치 입력</Open> : fmt(shortfall.advCount) + "장"}</Pair>
      {seasonEnd.level > s.level && <button className="softBtn gap8" onClick={() => edit({ goal: seasonEnd.level, autoGoal: false })}>
        닿는 레벨로 맞추기 · Lv.{seasonEnd.level}</button>}
    </>}
    {context.totals.extremePark > 0 && <>
      <h3>몬스터파크 주간 퀘스트</h3>
      <Pair label="현재 일과">{eta(plan)}</Pair>
      <Pair label="주간 퀘스트 제외 시">{eta({ target: weekly, seasonEnd: weekly.seasonEnd })}</Pair>
      <Open id="park" className="text gap8">실제 받은 경험치 입력<Icon name="right" size={13} /></Open>
    </>}
    {s.level === 284 && <div className="actions"><Open id="item:hyperPotion284" className="btn">284 비약 수령 설정</Open></div>}
    {seasonEnd.level >= 291 && <Open id="item:adv" className="text gap8">291 이상 상급 교환권 경험치 입력</Open>}
    <Go tab={2} className="softBtn full gap16">주차별 레벨 보기<Icon name="right" /></Go>
  </Modal>;
}

function DecemberSummary({ data, title, early }) {
  const { s, plan } = usePlanner();
  const alt = plan.dec31.before02WithoutNewPassLevels;
  if (!data) return <><h3>{title}</h3><Note variant="sand">시작 시각에 이미 마감되었습니다.</Note></>;
  const n = data.quantities;
  const duration = [
    ["농장", (n.blueberry || 0) * (early ? s.dawnMinutes : s.farmMinutes) * 60, "#7b5bef"],
    ["일과", data.activitySeconds, "#369287"], ["사냥", n.hunt * 1800, "#61449b"],
    ["저금통", (n.piggyBank || 0) * 100, "#d08724"],
    ["부스터·결정", ((n.booster || 0) + (n.frozenCrystal || 0) + (n.frigidCrystal || 0)) * 100, "#8c92b5"],
    ["사우나", (n.sauna || 0) * 1800 + (n.saunaBought || 0) * 5, "#66a4d4"],
    ["함박눈", (n.desertSnow || 0) * 5, "#489488"],
  ].filter(([, t]) => t > 0);
  return <>
    <h3>{title}</h3>
    <Pair label="예상 레벨">{point(data)}</Pair>
    <Pair label="280까지 더 필요한 게이지">{data.reached ? "달성" : pct(data.missingPercent, 3)}</Pair>
    {!data.reached && <Pair label="남은 경험치">{raw(data.missingExp)}</Pair>}
    {s.level < 280 && <Pair label="12/30 밤 278에서 필요한 비율">{threshold(data.minimumStart278, true)}</Pair>}
    {early && s.pass !== 0 && alt && <details className="block"><summary>새 패스 단계가 열리지 않으면</summary>
      <Pair label="새벽 2시 전">{point(alt)}</Pair><Pair label="패스">{alt.passLevel}단계</Pair>
      {s.level < 280 && <Pair label="278에서 필요한 비율">{threshold(alt.minimumStart278, true)}</Pair>}
      <Pair label="받은 보상">{listItems(alt.received) || "없음"}</Pair></details>}
    {(early || data.activitySeconds > 0) && <>
      <Pair label="소요 시간 / 가능 시간">{seconds(data.timedSeconds)} / {seconds(data.availableSeconds)}</Pair>
      <div className="timebar">{duration.map(([k, t, c]) => <span key={k} style={{ width: t * 100 / data.availableSeconds + "%", background: c }} />)}</div>
      <p className="helper">{duration.map(([label, t]) => label + " " + seconds(t)).join(" · ")}</p>
    </>}
    <Pair label="플레이">{n.park || 0}판 · 사냥 {minutes((n.hunt || 0) * 30)}</Pair>
    <Pair label="패스">{s.pass ? data.passLevel + "단계" : "참여 안 함"}</Pair>
    <Pair label="수령">{listItems(data.received) || "없음"}</Pair><Pair label="실제 사용">{listItems(data.used) || "없음"}</Pair>
    <details className="block"><summary>경험치 계산식과 수량</summary>
      {bySize(data.sources).map(([key, amount]) => <Pair key={key} label={names[key] + " " + quantity(key, n[key])}>{raw(amount)}</Pair>)}
      <Pair label="획득 합">{raw(sum(Object.values(data.sources)))}</Pair><Pair label="남은 경험치">{raw(data.exp)}</Pair>
    </details>
  </>;
}

function DecemberDetails() {
  const { s, days, plan: { dec31 } } = usePlanner();
  const before = days.find(d => d.date === "2026-12-30");
  const day = days.find(d => d.date === DECEMBER);
  const pass = {};
  for (const grant of day?.grants ?? []) {
    if (["free", "exp", "premium"].includes(grant.origin)) pass[grant.key] = (pass[grant.key] ?? 0) + grant.count;
  }
  if (!dec31) return <Minimum />;
  return <Modal title="12월 31일에 280이 될까요?">
    {before ? <Pair label="12/30 밤 예상">{point(before)}</Pair> :
      <Pair label="계산 시작">{md(s.date)} {s.time} · Lv.{s.level} {pct(s.exp, 3)}</Pair>}
    <Pair label="목요일에 새로 받은 패스 보상">{listItems(pass) || "없음"}</Pair>
    <Note variant="sand">크림슨 메카베리 입장권은 12/30 밤까지 받은 경우에만 12/31 새벽 2시 전에 쓸 수 있습니다. 280에 도달한 뒤 입장할 시간을 남겨 두세요. 입장권 경험치는 합계에서 뺐습니다.</Note>
    <DecemberSummary data={dec31.before02} title="새벽 2시 전 · 크림슨" early />
    {dec31.before02 && <Open id="decTime" className="softBtn full gap16">새벽 시간 배분 바꾸기<Icon name="right" size={14} /></Open>}
    <DecemberSummary data={dec31.byMidnight} title="밤 11시 59분 · 검은 마법사" />
    <p className="helper gap8">두 시간표는 같은 날을 각각 계산합니다. 새벽 결과를 하루 전체에 더하지 않습니다.</p>
    <div className="actions"><Open id="pass" className="btn">패스 설정</Open><Open id="supply" className="btn">서플라이</Open>
      {day && <Open id={"day:" + DECEMBER} className="btn">하루 내역</Open>}</div>
  </Modal>;
}

function Minimum() {
  const { s, plan, edit } = usePlanner();
  const best = minimumHunt(s);
  return <Modal title="하루 필요한 사냥 시간">
    <Pair label="현재 일과">{minutes(s.hunt * 30)} · {eta(plan)}</Pair>
    <Pair label={"3/17까지 Lv." + s.goal + " 달성"}>{best ? minutes(best.hunt * 30) + " · " + targetText(best.target) : "사냥만 늘려서는 미달"}</Pair>
    <Note>다른 일과와 보상은 그대로 두고 매일 0분부터 30분씩 늘려 Lv.{s.goal}에 도달할 수 있는 가장 짧은 시간을 찾습니다.</Note>
    {best && best.hunt !== s.hunt && <button className="primary full" onClick={() => edit({ hunt: best.hunt })}>이 일과로 계산하기</button>}
    <Open id="hunt" className="softBtn full gap8">사냥 설정</Open>
  </Modal>;
}

function SourceDetails({ source }) {
  const ctx = usePlanner();
  const { s, units, days, totals, plan } = ctx;
  const row = sourceRows(ctx).find(r => r.key === source || itemSource(r.key) === source);
  const { levelExp, amounts, field, rates, monster, sunday } = units;
  const src = itemSource(source);
  const daily = days.filter(d => d.sources[src] > 0);
  const acquired = days.flatMap(d => d.grants.filter(g => g.origin === source ||
    source === "pass" && ["free", "premium", "exp"].includes(g.origin)).map(g => ({ ...g, date: d.date })));
  const formula = {
    hunt: s.measured ? "직접 잰 30분 " + pct(s.measured, 3) + "를 현재 조건과 레벨에 맞게 환산합니다. 지금은 " + pct(measuredRate(s), 3) + "입니다. 쿠폰을 다시 더하지 않습니다." :
      "30분마다 " + fmt(s.kills) + "마리 × " + fmt(MOB_BASE_EXP[s.level]) + " × 1.2 × (1 + 추가 " + fmt(field + rates.hunt, 1) + "% + 쿠폰)입니다.",
    park: "한 판 " + raw(amounts.park) + " · 일요일 " + sunday + "%, 콘텐츠 추가 " + rates.park + "%입니다. 한 주에 5판을 채우면 몬스터파크 주간 퀘스트를 한 번 더 받습니다.",
    extremePark: "한 주에 5판을 채우면 한 번 받습니다. 실제 받은 비율을 넣으면 그 값을 씁니다.",
    grandis: s.dailyPct ? "입력한 하루 " + pct(s.dailyPct, 3) + "를 해금 지역에 맞게 환산합니다." :
      "현재 레벨에 해금된 지역의 하루 합계입니다. 일퀘 설정에서 실제 받은 비율을 넣을 수 있습니다.",
    epicDungeon: units.epic.name + " · 기본 보상에 구매분 " + (s.stage * 4) + "배와 " + rates.epic + "%를 더합니다. 한 주에 한 곳만 완료합니다.",
    piggyBank: "필드 Lv." + monster + " 기본 경험치 " + fmt(MOB_BASE_EXP[monster]) + " × 170 × 190마리입니다. 한 개에 100초, 하루 3개까지입니다. 추가 경험치는 적용하지 않습니다.",
    dvaHunt: "오늘 가동 " + (days[0].quantities.dvaMech || 0) + "회, 자폭 " + fmt(days[0].quantities.dvaBomb || 0, 3) + "회 예상입니다. 가동 한 번은 " + (s.mechStages || 1.48) + "단계, 자폭은 10단계입니다.",
    dvaMech: "1단계는 내 레벨 몬스터 " + (s.level >= 280 ? "4,200" : "3,000") + "마리분입니다.",
    dvaBomb: "게이지가 차고 자폭 횟수가 남으면 10단계 분량을 받습니다.",
    whiteArcus: "다음 출석 보상과 오늘 사용할 3배 쿠폰을 현재 레벨에서 환산합니다. 경험치 합계에는 사용한 날 한 번만 더합니다.",
    pass: "다음 수령일에 받는 물품을 현재 레벨에서 환산합니다. 유료 줄은 구매일까지 열린 단계에서 이미 받은 양을 뺍니다.",
    warmup: "아직 안 받은 묶음에 든 부스터와 쿠폰, 사우나의 추가량입니다.",
    supply: "지난주 적립분과 목요일마다 새로 들어올 상급 EXP 교환권 수를 따로 봅니다.",
    steamEngine: "몬파 1판에 1단계 +30%, 7단계 +10%를 더합니다. 2단계는 일퀘 +30%, 3·8단계는 에픽 기본 보상 +130%와 +40%입니다.",
    snowRush: "지도에서 직접 받은 개수만큼 두 종류의 결정을 더합니다.",
    desertSnow: "몬스터 기본 경험치 × 3,900마리분이 한 시간입니다. 남은 시간 안에서 5초씩 나눠 받습니다.",
    saunaBought: "1시간 " + raw(amounts.saunaBought) + "입니다. 주 48시간까지 시간당 3,000 MP입니다.",
    sauna: "30분권 한 장은 " + fmt(amounts.saunaBought) + " ÷ 2입니다. 레벨이 바뀌면 다음 5초부터 새 레벨의 양을 받습니다.",
    blueberry: "입장 레벨로 계산합니다. 285 이상에서도 284와 같은 양을 받습니다.",
    adv: amounts.adv ? "한 장 " + fmt(amounts.adv) + " × 1,000장입니다. 레벨이 오르면 남은 장수는 새 레벨의 경험치로 계산합니다." : "레벨에 맞는 한 장의 경험치를 입력해 주세요.",
    hyperPotion: "284에 도달한 뒤 " + raw(amounts.hyperPotion284) + "를 한 번 얻습니다. 이미 받은 경우 수령 여부를 바꿔 주세요.",
    potion269: "현재 레벨과 269 중 낮은 레벨의 필요 경험치를 더합니다.",
    potion279: "현재 레벨과 279 중 낮은 레벨의 필요 경험치를 더합니다.",
    booster: "한 개는 내 레벨 몬스터 기본 경험치 × 10 × 190 × (1 + " + fmt(field, 1) + "%)입니다. 100초 동안 사용합니다.",
    frigidCrystal: "한 개는 내 레벨 몬스터 기본 경험치 × 800 × 190입니다. 사냥 추가율이 붙지 않습니다.",
    frozenCrystal: "한 개는 100초 동안 사용합니다. VIP 부스터와 같은 양으로 계산합니다.",
    coupon: "30분에 3배 쿠폰은 " + raw(amounts.coupon3x) + ", 4배 쿠폰은 " + raw(amounts.coupon4x) + "를 추가합니다. 한 번에 한 장만 사용합니다.",
  };
  const sources = src === "dvaHunt" ? ["dvaMech", "dvaBomb"] : [src];
  const total = sum(sources.map(k => totals[k] || 0));
  const cfg = settingId(source);
  return <Modal title={names[source]}>
    <div className="formula">Lv.{s.level} 필요 경험치 {fmt(levelExp)}<br /><b>{formula[src]}</b></div>
    {row?.value != null && <Pair label={row.unit}>{raw(row.value)} · {row.unit === "284에서" ? "+100%" : plus(atLevel(s.level, row.value), 4)}</Pair>}
    {row?.active && <><Pair label="현재 일과">{eta(plan)}</Pair>
      <Pair label="끄면">{eta(row.without)} · {impact(plan, row.without)}</Pair></>}
    {total > 0 && <Pair label="시즌 합계">{raw(total)}</Pair>}
    {daily.length > 0 && <details className="block"><summary>반영한 날짜와 수량</summary>
      {daily.map(d => <Pair key={d.date} label={<Open id={"day:" + d.date}>{md(d.date)} · {quantity(src, d.quantities[src])}</Open>}>{raw(d.sources[src])}</Pair>)}
    </details>}
    {acquired.length > 0 && <details className="block"><summary>받는 날짜와 수량</summary>
      {acquired.map((g, i) => <Pair key={i} label={md(g.date) + " · " + names[g.origin]}>{names[g.key]} {quantity(g.key, g.count)}</Pair>)}
    </details>}
    <Open id={cfg} className="primary full gap16">설정 바꾸기<Icon name="right" size={14} /></Open>
  </Modal>;
}

function DayDetails({ date }) {
  const { days, plan } = usePlanner();
  const day = days.find(d => d.date === date);
  if (!day) return <Modal title="하루 내역">시작일을 다시 확인하세요.</Modal>;
  const index = days.indexOf(day);
  return <Modal title={koDate(day.date) + " " + weekDay(day.date) + " · " + (index + 1) + "일째"}>
    <div className="calcMain"><strong>{plus(day.percentGained, 3)}</strong><b>{point(day.before)} → {point(day)}</b>
      {day.bonusLevels > 0 && <p>버닝 추가 {day.bonusLevels}레벨</p>}
      {day.date === plan.target.date && plan.target.days > 0 && <p>목표 달성 · {names[plan.firstHit.source]} 사용 후 {point(plan.firstHit)}</p>}
    </div>
    <GoldCalendar day={day} />
    <Pair label="획득 합계">{raw(sum(Object.values(day.sources)))}</Pair>
    {bySize(day.sources).map(([key, amount]) => <Pair key={key} label={names[key] + " " + quantity(key, day.quantities[key])}>
      {plus(day.percentages[key], 3)}<small>{raw(amount)}</small></Pair>)}
    <Pair label="사용 비용">{mp(day.maplePoints)}</Pair>
    <details className="block"><summary>레벨업 전후와 계산 순서</summary>
      {day.steps.map((step, i) => <div className="weekTrace" key={i}>
        <b>{i + 1}. {names[step.source]} · {quantity(step.source, step.quantity)} · {raw(step.raw)}</b>
        <p>{point(step.before)} → {point(step.after)}{step.bonusLevels > 0 && " · 버닝 +" + step.bonusLevels}</p>
      </div>)}
      <Pair label="시작 경험치">{raw(day.before.exp)}</Pair>
      <Pair label="레벨업에 쓴 양">{raw(day.before.exp + sum(Object.values(day.sources)) - day.exp)}</Pair>
      <Pair label="남은 경험치">{raw(day.exp)}</Pair>
    </details>
    <h3>오늘 받은 보상</h3>
    {day.grants.map((g, i) => <Pair label={names[g.origin]} key={i}>{names[g.key]} {quantity(g.key, g.count)}</Pair>)}
    {!day.grants.length && <p className="helper">받은 보상이 없습니다.</p>}
    <Pair label="실제 사용">{listItems(day.used) || "없음"}</Pair><Pair label="패스">{day.passLevel}단계</Pair>
    <Pair label="이번 주 몬파">{day.weekProgress.parkRuns}판</Pair>
    <Pair label="몬스터파크 주간 퀘스트">{day.weekProgress.parkQuestClaimed ? "받음" : "아직 안 받음"}</Pair>
    {day.park && <Pair label="오늘 몬파">무료 {day.park.free} · 이용권 {day.park.tickets} · 유료 {day.park.paid}</Pair>}
    <details className="block"><summary>남은 보상과 사용 기한</summary><Stock lots={day.left} /></details>
    <div className="actions">
      {index > 0 && <Open id={"day:" + days[index - 1].date} className="btn">이전 날</Open>}
      {index < days.length - 1 && <Open id={"day:" + days[index + 1].date} className="btn">다음 날</Open>}
    </div>
  </Modal>;
}

export function Details({ id }) {
  const { s, input, plan, totals, days, units } = usePlanner();
  if (id === "result" || id === "average") return <ResultDetails average={id === "average"} />;
  if (id === "dec") return <DecemberDetails />;
  if (id === "minimum") return <Minimum />;
  if (id.startsWith("source:")) return <SourceDetails source={id.slice(7)} />;
  if (id.startsWith("day:")) return <DayDetails date={id.slice(4)} />;
  if (id === "sum") {
    const total = sum(Object.values(totals));
    return <Modal title="시즌 경험치 비중">
      <Pair label="시즌 합계">{raw(total)}</Pair>
      {bySize(totals).map(([key, n]) => <Pair key={key} label={<Open id={"source:" + key}>{names[key]}</Open>}>
        {pct(n * 100 / total, 2)}<small>{raw(n)}</small></Pair>)}
      <Go tab={2} className="softBtn full gap16">날짜별로 보기</Go>
    </Modal>;
  }
  if (id === "inventory") {
    const inv = previewInventory(input);
    return <Modal title="보유분만 전부 쓰면">
      <div className="calcMain"><strong>{point(inv.end)}</strong><b>가방에 있는 물품만 사용</b></div>
      {inv.usage.map(d => <Pair key={d.date} label={md(d.date)}>{listItems(d.used)}<small>{point(d)}</small></Pair>)}
      <h3>남거나 사라지는 보상</h3><Stock lots={[...inv.rewards.left, ...inv.rewards.expired]} />
      <p className="helper gap8">사냥을 하지 않아 경험치 쿠폰은 남습니다. 저금통은 내 레벨 몬스터 기준으로 하루 3개까지 씁니다.</p>
    </Modal>;
  }
  if (id === "spend") return <Modal title="일자별 비용">
    <Pair label="시즌 전체">{mp(plan.maplePoints.total)}</Pair>
    {days.filter(d => d.maplePoints).map(d => <Pair key={d.date} label={<Open id={"day:" + d.date}>{md(d.date)}</Open>}>
      {mp(d.maplePoints)}<small>{positive(d.cost).map(([key, n]) => names[key] + " " + mp(n)).join(" · ")}</small></Pair>)}
  </Modal>;
  if (id === "per") {
    const offers = compareExpProducts({ level: s.level, parkBonusPct: units.rates.park });
    return <Modal title="상품별 효율"><Note>추가 경험치 ÷ 현재 레벨 필요 경험치 × 100 × 1,000 ÷ 메이플포인트입니다.</Note>
      {offers.map((r, i) => <Pair label={["평일 몬파 1판", "에픽 기본 → 1단계", "에픽 1 → 2단계", "사우나 1시간"][i]} key={r.key}>
        {raw(r.raw)}<small>{mp(r.maplePoints)} · {pct(r.percentPer1000Points, 4)}</small></Pair>)}
    </Modal>;
  }
  if (id === "pool") return <Modal title="비교 범위">
    <Pair label="몬스터파크">현재 판수 · 2/2 · 2/7 · 4/7 · 7/7</Pair>
    <Pair label="에픽 던전">기본 · 총 5배 · 총 9배</Pair><Pair label="사우나">주 0 · 1 · 3 · 6 · 12 · 24 · 48시간과 현재 설정</Pair>
    <Note>몬파와 에픽을 껐다면 끈 상태를 유지합니다. 날짜에 맞는 조합 중 비용이 같으면 먼저 도착하는 쪽을 고릅니다.</Note>
  </Modal>;
  return <Modal title="비교 기준">{id === "help:paid" ?
    <p>몬스터파크 매일 2판과 무료 에픽에 다른 선택을 하나씩 적용합니다. 메이플포인트는 목표 도달까지, 목표에 닿지 못하면 3월 17일까지 합산합니다. 넥슨캐시와 메소는 별도입니다.</p> :
    <p>한 종류만 미루고 나머지 일과는 유지합니다. 이번 주 안에 원한 레벨을 넘고, 보상을 잃거나 도달이 늦어지지 않으면서 경험치나 도달일에 이득이 있는지 비교합니다.</p>}
  </Modal>;
}
