import { useMemo, useState } from "react";
import { PIGGY_BANK, WINTER_END, WARMUP_REWARDS } from "../../lib/challengers-exp-sources.mjs";
import { DVA_HUNT_END } from "../../lib/challengers-s5-data.mjs";
import { initialInput, ITEMS, itemSource, PASS_NAMES, todayRuns, passLevel } from "./exp-input.mjs";
import {
  atLevel, fmt, koDate, listItems, md, minutes, names, pct, plus, point, quantity, suggestion, sum, tryPlan, weekDay,
} from "./exp-model.mjs";
import { Go, Group, Header, Icon, Open, Picture, Setting, Toggle, usePlanner } from "./exp-ui";
import { ChartCard, ParkCard, Share } from "./exp-weeks";

export function settingId(key) {
  if (ITEMS.includes(key)) return "item:" + key;
  return ({
    hyperPotion: "item:hyperPotion284", dvaMech: "dvaHunt", dvaBomb: "dvaHunt", extremePark: "park",
    snowRush: "winter", steamEngine: "winter", desertSnow: "winter", coupon: "hunt", passBoosters: "pass",
  })[key] ?? key;
}

const direct = { grandis: "daily", epicDungeon: "epic", dvaHunt: "dva", whiteArcus: "attend", snowRush: "snow" };
export function togglePatch(s, key, on) {
  if (key === "snowRush" && on && !s.frozen && !s.frigid) return null;
  if (direct[key]) return { [direct[key]]: on };
  if (key === "hunt") return on && s.snowHours === 24 ? null : { hunt: on ? Math.min(48 - 2 * s.snowHours, s.lastHunt) : 0, ...(!on && s.hunt ? { lastHunt: s.hunt } : {}) };
  if (key === "park") return { parkOn: on, ...(on && !s.park && !s.sunday ? { park: 2, sunday: 2 } : {}) };
  if (key === "extremePark") return null;
  if (key === "coupon") return s.measured ? null : { coupon: on, ...(on ? { attendCoupons: true, use: { ...s.use, coupon4x: true, coupon3x: true } } : {}) };
  if (key === "pass") return { pass: on ? s.lastPass : 0, ...(!on && s.pass ? { lastPass: s.pass } : {}) };
  if (key === "desertSnow") return on && s.hunt > 46 ? null : { snowHours: on ? 1 : 0 };
  if (key === "saunaBought") return { sauna: on ? 1 : 0, adjustSauna: false, ...(on ? { use: { ...s.use, sauna: true } } : {}) };
  if (key === "steamEngine") return on ? null : { steam: 0 };
  if (key === "warmup" && on && !s.warm.length) return null;
  if (key === "supply" && on && !(s.firstSupply || s.supply)) return null;
  const src = itemSource(key);
  if (on && s.use[src]) return null;
  return { use: { ...s.use, [src]: on } };
}

function Stepper({ label, field, max, unit = "시간" }) {
  const { s, edit } = usePlanner();
  const n = s[field];
  const show = field === "hunt" ? minutes(n * 30) : n + unit;
  return <div className="stepper">
    <button disabled={n <= 0} aria-label={label + " 줄이기"} onClick={() => edit({ [field]: Math.max(0, n - 1) })}><Icon name="sub" size={13} /></button>
    <span>{show}</span>
    <button disabled={n >= max} aria-label={label + " 늘리기"} onClick={() => edit({ [field]: Math.min(max, n + 1) })}><Icon name="add" size={13} /></button>
  </div>;
}

export function sourceRows({ s, plan, days, units }) {
  const today = days[0], rows = [];
  const { amounts, epic } = units;
  const add = (key, on, sub, value, unit, setting, step) => {
    const active = Boolean(on);
    const delay = plan.sourceDelays[itemSource(key)];
    let without = active && delay ? { target: delay, seasonEnd: delay.seasonEnd } : plan;
    if (active && (key === "coupon" || (key === "sauna" && s.sauna))) {
      without = tryPlan({ ...s, ...togglePatch(s, key, false) });
    }
    rows.push({ key, active, sub, value, unit, setting, step, without, label: names[key] });
  };
  const runs = today.quantities.park || (!s.parkOn ? Math.max(0, todayRuns(s) - s.donePark) : 0);
  const sessions = today.quantities.hunt;
  const hunt = sum(today.steps.filter(o => o.source === "hunt").map(o =>
    s.measured ? amounts.hunt : Math.round(units.huntBase * (100 + o.bonusPct) / 100)));
  add("hunt", s.hunt, s.measured ? "내 30분 기록" : fmt(s.kills) + "마리 / 30분", sessions ? hunt : amounts.hunt,
    !sessions ? "30분" : sessions < s.hunt ? "오늘 남은 시간" : "하루", null,
    { label: "하루 사냥", field: "hunt", max: 48 - s.snowHours * 2 });
  add("park", s.parkOn && (s.park || s.sunday || s.weekPark), "월~토 " + s.park + "판 · 일 " + s.sunday + "판",
    amounts.park * (runs || 1), runs ? (today.park?.sunday ? "일요일 " : "오늘 ") + runs + "판" : "1판", "판수 변경");
  add("extremePark", s.parkOn && plan.weeks.some(w => w.quantities.extremePark), s.weeklyPct ? "내 기록 반영" : "주 5판을 채우면",
    amounts.extremePark, "주 1회", s.questDone ? "이번 주 받음" : "자동 수령");
  add("epicDungeon", s.epic, epic.name + " · 주 1회", epic.raw, "1회", ["무료", "총 5배", "총 9배"][s.stage]);
  add("grandis", s.daily, s.dailyPct ? "내 기록 반영" : "열린 지역 합계", amounts.grandis, "하루", "하루 1번");
  if (s.date <= DVA_HUNT_END) {
    const { dvaMech = 0, dvaBomb = 0 } = today.quantities;
    add("dvaHunt", s.dva, (s.bomb && s.use.dvaBomb ? "가동 + 자폭" : "가동") + " · 1/20까지",
      s.dva ? amounts.dvaMech * dvaMech + amounts.dvaBomb * dvaBomb : amounts.dvaMech,
      s.dva ? "오늘 예상" : "가동 1회", (s.dva ? dvaMech : s.mechs) + "회");
  }
  function bundle(grants, origin, day = today) {
    return sum(grants.map(({ key, count }) => {
      if (!s.use[itemSource(key)]) return 0;
      if (key === "coupon3x" || key === "coupon4x") {
        if (!s.coupon || s.measured) return 0;
        if (origin === "whiteArcus") count = Math.min(count, day.used[key] || 0);
        else count = Math.min(count, s.hunt);
      }
      return (amounts[key] ?? 0) * count;
    }));
  }
  if (s.date <= WINTER_END) {
    const next = s.attended + 1;
    add("whiteArcus", s.attend, next <= 40 ? "다음 " + next + "회차 · 2/17까지" : "40회 완료",
      bundle(today.grants.filter(g => g.origin === "whiteArcus"), "whiteArcus"),
      s.attendedToday ? "오늘 완료" : s.attendedWeek >= 5 ? "이번 주 완료" : "당일 사용분", s.attended + " / 40");
    add("desertSnow", s.snowHours, "체류 경험치 · 2/17까지", amounts.desertSnow * (s.snowHours || 1),
      s.snowHours ? "하루" : "1시간", null, { label: "함박눈", field: "snowHours", max: 24 - s.hunt / 2 });
    add("snowRush", s.snow, "결정 두 종류 · 직접 획득",
      s.frigid * amounts.frigidCrystal + s.frozen * amounts.frozenCrystal, "지도 1회", "보상 설정");
    add("steamEngine", s.steam, "몬파·일퀘·에픽 추가", Math.round(amounts.park * (s.steam >= 7 && today.week >= 7 ? 40 : 30) /
      (100 + units.sunday + units.rates.park)), "몬파 1판 추가", s.steam + "단계");
  }
  const fromPass = g => ["free", "exp", "premium"].includes(g.origin);
  const first = days.find(d => d.grants.some(fromPass));
  add("pass", s.pass, s.pass ? (s.late ? s.passLevel : passLevel(s.date)) + "단계 · " + (s.late ? "직접 입력" : PASS_NAMES[s.pass]) : "참여 안 함",
    first ? bundle(first.grants.filter(fromPass), "pass", first) : 0, first ? md(first.date) + " 수령분" : "추가 보상 없음", PASS_NAMES[s.pass]);
  add("supply", s.use.supply && (s.supply || s.firstSupply), "목요일 적립 · 상급권",
    amounts.adv == null ? null : amounts.adv * (s.firstSupply || s.supply || 6),
    s.firstSupply ? "잔여분" : s.supply ? "한 주" : "6장", fmt(s.supply) + "장/주");
  add("saunaBought", s.use.sauna && (s.sauna || (s.adjustSauna && s.firstSauna)), "1시간 3,000 MP",
    amounts.saunaBought * (s.sauna || 1), s.sauna ? "한 주" : "1시간", s.sauna + "시간");
  const warm = s.warm.flatMap(k => Object.entries(WARMUP_REWARDS[k]).map(([key, count]) => ({ key, count })));
  add("warmup", s.use.warmup && s.warm.length, "남은 묶음만 선택", bundle(warm, "warmup"), "선택한 보상", s.warm.length + "묶음");
  const coupon = days.some(d => d.used.coupon3x || d.used.coupon4x);
  add("coupon", s.coupon && !s.measured && (coupon || s.attend && s.attendCoupons && s.date <= WINTER_END && s.attended < 40),
    "3·4배 중 하나만", amounts.coupon3x, "3배 쿠폰 30분", "쿠폰 설정");
  if (s.date + "T" + s.time < PIGGY_BANK.expiresAt.slice(0, 16)) {
    const n = today.used.piggyBank || 0;
    add("piggyBank", s.use.piggyBank && s.pigDaily, (s.monster ? "필드 Lv." + s.monster : "내 레벨 몬스터") + " · 보유 " + s.bag.piggyBank + "개",
      amounts.piggyBank * (n || 1), n ? "오늘 " + n + "개" : "1개당", "하루 " + s.pigDaily + "개");
  }
  for (const key of ITEMS.filter(k => k !== "piggyBank" && !k.startsWith("coupon"))) {
    const waiting = key === "hyperPotion284" && (s.level < 284 || s.level === 284 && s.hyper === "unclaimed");
    const have = s.bag[key], incoming = sum(days.map(day => day.received[key] || 0));
    const firstDay = days.find(d => d.received[key]);
    const award = waiting && s.burning && s.level % 2 === 0 && s.hyper !== "received";
    const sub = have ? incoming ? "추가 예정 " + quantity(key, incoming) : "보유 물품" :
      award ? "284 달성 보상" : incoming ? md(firstDay.date) + " 첫 수령" : "가방에서 입력";
    const setting = have ? "보유 " + quantity(key, have) : award ? "자동 수령" :
      incoming ? "예정 " + quantity(key, incoming) : "수량 입력";
    const n = key === "adv" ? 1000 : 1;
    add(key, s.use[itemSource(key)] && (have || incoming || award), sub, amounts[key] == null ? null : amounts[key] * n,
      waiting ? "284에서" : quantity(key, n) + "당", setting);
  }
  const rank = r => r.unit === "284에서" ? 0 : r.value ?? 0;
  return rows.sort((a, b) => Number(b.active) - Number(a.active) || rank(b) - rank(a));
}

export function impact(plan, without) {
  if (!without.target.date) return plan.target.date ? "미달" : point(without.seasonEnd);
  if (!plan.target.date) return md(without.target.date) + " 달성";
  const diff = without.target.days - plan.target.days;
  return diff ? Math.abs(diff) + "일 " + (diff > 0 ? "늦음" : "빠름") : "같은 날";
}

function Source({ row }) {
  const { s, plan, open, edit } = usePlanner();
  const { key, active, sub, value, unit, setting, step, without, label } = row;
  const detail = "source:" + key;
  const config = settingId(key);
  const rate = value == null ? "경험치 입력" : unit === "284에서" ? "+100%" : plus(atLevel(s.level, value));
  const bothMissed = active && !plan.target.date && !without.target.date;
  const diff = active ? impact(plan, without) : "사용 안 함";
  function toggle() {
    if (!active && key === "piggyBank" && !s.pigDaily) return open(config);
    const patch = togglePatch(s, key, !active);
    if (patch) edit(patch);
    else open(config);
  }
  return <div className={"listGrid source" + (active ? "" : " off")} data-src={key}>
    {key === "extremePark" ? <span /> : <Toggle label={label} active={active} onClick={toggle} />}
    <Open id={detail} className="name" aria-label={label + " 상세"}><Picture source={key} /><span><b>{label}</b><small>{sub}</small></span></Open>
    {step ? <Stepper {...step} /> : <Setting id={config} label={label}>{setting}</Setting>}
    <Open id={detail} className="unitVal" aria-label={label + " 경험치 계산식"}><b>{rate}</b><small>{unit}</small></Open>
    <Open id={active ? detail : config} className="impact">
      <b className={!active || diff === "같은 날" ? "muted" : ""}>{active && <span className="impactPrefix">{key === "extremePark" ? "없으면 " : bothMissed ? "뺀 뒤 " : "끄면 "}</span>}
        {bothMissed ? "Lv." + without.seasonEnd.level : diff}</b>
      <small>{bothMissed ? pct(without.seasonEnd.percent) : active ? "" : "설정하기"}</small>
    </Open>
  </div>;
}

function Hint() {
  const { s, plan, edit } = usePlanner();
  const offer = useMemo(() => suggestion({ s, plan }), [s, plan]);
  if (plan.target.days === 0) return <section className="panel sideHint pad"><h3>목표 레벨을 달성했어요</h3>
    <strong>{point(plan.seasonEnd)}</strong><p>같은 일과를 계속했을 때의 3월 17일 예상입니다.</p></section>;
  if (!plan.target.date) return <div className="missAction">
    <span><b>{offer?.label ?? "현재 일과"}</b><span>{offer?.target.date ? koDate(offer.target.date) + " 목표 달성" :
      "3/17에 " + point(offer?.seasonEnd ?? plan.seasonEnd)}</span></span>
    {offer ? <button className="primary" onClick={() => edit(offer.patch)}>적용하기</button> : <Go tab={3} className="primary">비용 비교</Go>}
  </div>;
  const date = offer?.target.date ?? plan.target.date;
  return <section className="panel pad sideHint">
    <div className="flex between"><h3>더 일찍 도달하려면</h3><Icon name="bolt" size={19} /></div>
    <strong>{koDate(date)} {weekDay(date)}</strong>
    {offer ? <><p>{offer.label} → {plan.target.days - offer.target.days}일 단축</p>
      <button className="primary" onClick={() => edit(offer.patch)}>이 일과로 계산하기</button></> :
      <><p>현재 계획</p><Go tab={3} className="primary">다른 방법 비교하기</Go></>}
  </section>;
}

const settings = [["today", "이미 한 일"], ["winter", "겨울 혜택"], ["warmup", "워밍업"], ["supply", "서플라이"], ["hunt", "사냥 설정"], ["pass", "패스 수령분"]];
const visible = ["hunt", "park", "extremePark", "grandis", "dvaHunt", "epicDungeon", "pass", "whiteArcus", "piggyBank", "blueberry", "adv"];

export function Routine() {
  const context = usePlanner();
  const { s, plan, edit, toggleBackupRef } = context;
  const [more, setMore] = useState(false);
  const rows = sourceRows(context);
  const collapsed = rows.filter(r => r.active || visible.includes(r.key));
  const off = !rows.some(r => r.active);
  function toggleAll() {
    const patch = {
      hunt: 0, daily: false, epic: false, parkOn: false, attend: false, pass: 0, dva: false, coupon: false,
      snow: false, steam: 0, snowHours: 0, sauna: 0, adjustSauna: false, burning: false,
      use: Object.fromEntries(Object.keys(s.use).map(k => [k,
        !["supply", "warmup", "piggyBank"].includes(k) && !s.bag[k === "hyperPotion" ? "hyperPotion284" : k] && s.use[k]])),
    };
    const pick = input => Object.fromEntries(Object.keys(patch).map(key => [key, input[key]]));
    if (off) {
      const backup = toggleBackupRef.current ?? pick(initialInput(s.date));
      toggleBackupRef.current = null;
      edit(backup);
      return;
    }
    toggleBackupRef.current = pick(s);
    edit(patch);
  }
  return <>
    {!plan.target.date && <Hint />}
    <div className="columns"><div className="stack">
      <section className="panel">
        <Header title="일과와 보상" description={"Lv." + s.level + "에서 많이 오르는 순입니다. 숫자를 누르면 계산식이 나옵니다."}>
          <div className="chips"><button className="btn" onClick={toggleAll}>{off ? "원래대로" : "모두 끄기"}</button>
            <Open id="hunt" className="softBtn"><Icon name="sliders" size={15} />추가 경험치</Open></div>
        </Header>
        <div className="colsHead listGrid"><span>얻는 곳</span><span>수량 · 설정</span><span>현재 레벨</span>
          <span>{plan.target.date ? "끄면" : "뺀 뒤 3/17"}</span></div>
        {(more ? rows : collapsed).map(row => <Source key={row.key} row={row} />)}
        <div className="sourceFoot"><span />
          {rows.length > collapsed.length && <button className="text" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? "접기" : (rows.length - collapsed.length) + "개 더 보기"}<Icon name="down" size={13} /></button>}</div>
      </section>
      <section className="panel pad"><Group title="추가 설정"><Open id="speed">내 기록으로 비교<Icon name="right" size={14} /></Open></Group>
        <div className="actions">{settings.map(([id, title]) => <Open key={id} id={id} className="btn">{title}</Open>)}</div>
      </section>
    </div><aside className="stack side">
      <ChartCard /><ParkCard />{plan.target.date && <Hint />}<Share />
      <section className="panel pad"><Group title="가진 물품"><Go tab={1}>보유량 넣기<Icon name="right" size={14} /></Go></Group>
        <p className="subtitle">{listItems(s.bag) || "블루베리와 상급 EXP 교환권이 남아 있다면 지금 쓸 때와 모아 쓸 때를 비교해 보세요."}</p>
      </section>
    </aside></div>
  </>;
}
