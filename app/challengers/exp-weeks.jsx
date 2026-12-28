import { useId, useMemo, useState } from "react";
import { DailyRow } from "./exp-daily";
import { PIGGY_BANK } from "../../lib/challengers-exp-sources.mjs";
import { Go, Group, Header, Icon, Open, Pair, Picture, Tag, usePlanner } from "./exp-ui";
import { usualLevel } from "./exp-input.mjs";
import { bySize, due, firstArrival, fmt, md, mp, names, parkPaths, pct, plus, point, quantity, raw, sum, weekDay } from "./exp-model.mjs";

export function Graph({ large = false, others = [] }) {
  const id = useId();
  const { s, days, plan: { seasonEnd, weeks, target } } = usePlanner();
  const width = large ? 624 : 318, height = large ? 186 : 137;
  const left = large ? 46 : 29, right = width - 12, bottom = height - 23, top = 14;
  const level = d => d.level + (d.percent ?? 0) / 100;
  const low = s.level;
  let high = Math.max(s.level + 1, Math.ceil(level(seasonEnd)), ...others.map(r => Math.ceil(level(r.seasonEnd))));
  if (s.goal > low && s.goal - low <= Math.max(4, high - low + 3)) high = Math.max(high, s.goal);
  const y = lv => bottom - (bottom - top) * (lv - low) / (high - low);
  const x = i => left + i * (right - left) / days.length;
  const line = list => "M" + left + "," + y(low + s.exp / 100) + list.map((d, i) => " L" + x(i + 1) + "," + y(level(d))).join("");
  const path = line(days);
  const space = large ? 24 : 16;
  const middle = y(s.goal) - top >= space && bottom - y(s.goal) >= space ? s.goal : Math.round((low + high) / 2);
  const labels = [...new Set([low, middle, high])];
  const ends = weeks.map(w => days.findIndex(d => d.date === w.end) + 1);
  const interval = Math.ceil((weeks.length + 1) / (large ? 6 : 3));
  const margin = large ? 72 : 43;
  const ticks = [0, ...ends].filter((i, j, a) => j === 0 || j === a.length - 1 ||
    (j % interval === 0 && j < a.length - 1 && x(i) - left >= margin && right - x(i) >= margin));
  return <svg className="chart" role="img" aria-label={"주차별 예상 레벨. 현재 " + low + "에서 마감 " + seasonEnd.level + "레벨"}
    viewBox={"0 0 " + width + " " + height}>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop stopColor="#8667ff" stopOpacity=".26" /><stop offset="1" stopColor="#8667ff" stopOpacity=".025" />
    </linearGradient></defs>
    {labels.map(lv => <g key={lv}><text x="0" y={y(lv) + 3}>{lv}</text>
      <path d={"M" + left + " " + y(lv) + "H" + right} stroke={lv === s.goal ? "#bbaaf7" : "#e1dfde"}
        strokeDasharray={lv === s.goal ? "4 4" : "2 3"} /></g>)}
    <path d={path + " L" + right + " " + bottom + " L" + left + " " + bottom + "Z"} fill={"url(#" + id + ")"} />
    {others.map(r => <path key={r.label} d={line(r.days)} stroke={r.color} strokeWidth="1.8" fill="none" strokeLinejoin="round" />)}
    <path d={path} stroke="#7656ec" strokeWidth="2.6" fill="none" strokeLinejoin="round" />
    {ends.map(i => <circle key={i} cx={x(i)} cy={y(level(days[i - 1]))} r={large ? 3.4 : 2.8} fill="#fffefa" stroke="#7656ec" strokeWidth="1.7" />)}
    {target.days > 0 && <g><path d={"M" + x(target.days) + " " + y(s.goal) + "V" + bottom} stroke="#8c78df" strokeDasharray="4 4" />
      <circle cx={x(target.days)} cy={y(s.goal)} r="5.3" fill="#6e4ce3" stroke="white" strokeWidth="2" /></g>}
    {ticks.map(i => <text key={i} x={x(i)} y={height - 4} textAnchor={!i ? "start" : i === days.length ? "end" : "middle"}>
      {md(i ? days[i - 1].date : s.date)}</text>)}
  </svg>;
}

export function Marks() {
  const context = usePlanner();
  const { s, plan } = context;
  const step = Math.max(2, Math.ceil((Math.max(s.goal, plan.seasonEnd.level) - s.level) / 5));
  const intermediate = [265, 270, 275, 280, 282, 284, 285, 290, 295, 300].filter(lv => lv > s.level && lv < s.goal);
  const options = s.goal <= s.level ? [s.level + 1, s.level + 2, s.level + 5] : [Math.min(s.level + step, s.goal), ...intermediate, s.goal];
  const levels = [...new Set(options.map(lv => lv === s.goal || usualLevel(lv) ? lv : lv + 1))].filter(lv => lv <= 300).sort((a, b) => a - b);
  const compact = levels.length > 4 ? [levels[0], levels[Math.floor(levels.length / 2)], ...levels.slice(-2)] : levels;
  const list = [...new Set([...compact, ...(s.level < 280 ? [280] : [])])].sort((a, b) => a - b);
  return list.map(lv => {
    const d = firstArrival(context, lv);
    const label = <><i className={d.date ? "" : "future"} /><b>Lv.{lv}</b>{lv === s.goal && <Tag>목표</Tag>}
      <span>{d.date ? md(d.date) + " " + weekDay(d.date) + " · " + d.days + "일째" : "시즌 내 미달"}</span></>;
    return d.date ? <Open key={lv} id={"day:" + d.date} className="milestone">{label}<Icon name="right" size={14} /></Open>
      : <div key={lv} className="milestone">{label}</div>;
  });
}

export function ChartCard() {
  return <section className="panel pad"><Group title="레벨별 도달일"><Go tab={2}>주차별로 보기<Icon name="right" size={13} /></Go></Group>
    <Graph /><Marks /></section>;
}

const arrival = r => r.target.date ? r.target.days ? md(r.target.date) + " " + weekDay(r.target.date) : "이미 달성" : "3/17 " + point(r.seasonEnd);
function Legend({ others }) {
  const { plan } = usePlanner();
  return <div className="legend">{[{ label: "지금 일과", color: "#7656ec", ...plan }, ...others].map(r =>
    <span key={r.label}><i style={{ background: r.color }} />{r.label}<b>{arrival(r)}</b></span>)}</div>;
}
const colors = ["#7154df","#38a898","#e7a340","#d06ea0","#6884db","#795992","#93b356","#6b708c","#d88958","#848391","#365573","#a37965","#517f73","#4d5679","#aea3bd"];
export function Share() {
  const { totals } = usePlanner();
  const rows = bySize(totals);
  const total = sum(Object.values(totals));
  return <section className="panel pad"><Group title="시즌 경험치 비중"><Open id="sum">EXP 보기<Icon name="right" size={13} /></Open></Group>
    {!total ? <p className="empty">선택한 경험치가 없습니다.</p> : <>
      <div className="ribbon">{rows.map(([key, n], i) => <span key={key} style={{ width: n * 100 / total + "%", background: colors[i % colors.length] }} />)}</div>
      {rows.slice(0, 5).map(([key, n], i) => <Open id={"source:" + key} key={key} className="shareItem">
        <i style={{ background: colors[i] }} />{names[key]}<b>{pct(n * 100 / total, 1)}</b>
      </Open>)}
      {rows.length > 5 && <Open id="sum" className="text gap8">나머지 {rows.length - 5}개 보기</Open>}
    </>}
  </section>;
}

export function Stock({ lots, empty = "남은 물품이 없습니다." }) {
  const grouped = new Map();
  for (const item of lots) {
    if (!(item.count > 0)) continue;
    const key = item.key + "@" + item.expiresAt;
    grouped.set(key, { ...item, count: (grouped.get(key)?.count ?? 0) + item.count });
  }
  return !grouped.size ? <p className="helper">{empty}</p> :
    [...grouped].map(([id, lot]) => <Pair key={id} label={names[lot.key] + " " + quantity(lot.key, lot.count)}>{due(lot.expiresAt)}</Pair>);
}

export function Leftovers() {
  const { plan: { rewards, target } } = usePlanner();
  return <section className="panel pad">
    <Group title="남거나 사라지는 보상"><Icon name="clock" size={18} /></Group>
    {rewards.targetDay && <><h4 className="gap16">{target.days === 0 ? "시작할 때" : md(target.date) + " 목표 달성일 종료"}</h4>
      <Stock lots={rewards.targetDay.left} /></>}
    <h4 className="gap16">3/17 종료 시 남은 양 · 사용 기한</h4><Stock lots={rewards.left} />
    <h4 className="gap16">기한 안에 쓰지 못한 양</h4><Stock lots={rewards.expired} empty="예측 기간에 사라지는 물품이 없습니다." />
  </section>;
}

export function GoldCalendar({ day }) {
  const lines = [];
  if (day.used.piggyBank) lines.push("저금통 " + day.used.piggyBank + "개 · " + day.used.piggyBank * PIGGY_BANK.seconds + "초");
  if (day.date === PIGGY_BANK.acquireThrough) lines.push("골드리치의 저금통 · 23:59 획득 마감");
  if (day.date === PIGGY_BANK.expiresAt.slice(0, 10)) lines.push("골드리치의 저금통 · 02시 전 사용");
  if (day.piggyBank?.outOfRange) lines.push("저금통 · 사냥터 레벨 범위 밖");
  return lines.length ? <small className="goldLabel">{lines.join(" / ")}</small> : null;
}

function DayRow({ day, index }) {
  const rows = bySize(day.percentages);
  return <Open id={"day:" + day.date} className="day" data-day={day.date}>
    <span><b>{md(day.date)} {weekDay(day.date)}</b><small>{index}일째</small></span>
    <span>{point(day.before)} → {point(day)}
      <small>{rows.slice(0, 4).map(([key, amount]) => names[key] + " " + plus(amount)).join(" · ") || "획득 없음"}
        {rows.length > 4 && " 외 " + (rows.length - 4) + "개"}</small>
      <GoldCalendar day={day} />
    </span>
    <em>{plus(day.percentGained)}<small>{day.maplePoints ? mp(day.maplePoints) : "계산 보기"}</small></em>
  </Open>;
}

const planColumns = [
  ["epicDungeon", "에픽 던전"], ["park", "몬스터파크"], ["extremePark", "주간 퀘스트"],
  ["piggyBank", "저금통"], ["hunt", "사냥"], ["blueberry", "농장·교환권"],
];
const huntTime = n => [n >= 2 && Math.floor(n / 2) + "시간", n % 2 && "30분"].filter(Boolean).join(" ");
const counts = (key, n) => key === "hunt" ? huntTime(n) : quantity(key, n);
const dash = <span className="emptyCount">—</span>;

function PlanWeek({ week: w, first, pigEnd }) {
  const { s, days, plan: { target } } = usePlanner();
  const [expanded, setExpanded] = useState(first);
  const q = w.quantities;
  const reached = target.days > 0 && w.start <= target.date && target.date <= w.end;
  function value(key) {
    if (first && ((key === "epicDungeon" && s.epicDone) || (key === "extremePark" && s.questDone))) return "완료";
    if (key === "piggyBank" && pigEnd) return <span className="ended">종료</span>;
    if (key === "blueberry") return q.blueberry || q.adv ? <>
      {q.blueberry > 0 && <span>농장 {quantity(key, q.blueberry)}</span>}
      {q.adv > 0 && <span>상급 {quantity("adv", q.adv)}</span>}
    </> : dash;
    if (!q[key]) return dash;
    return <>{counts(key, q[key])}{key === "epicDungeon" && <small>{s.stage ? s.stage + "단계" : "무료"}</small>}</>;
  }
  return <tbody data-week={w.week} className={first ? "currentWeek" : ""}>
    <tr className={"planRow" + (expanded ? " showing" : "")}>
      <th scope="row">
        <button type="button" className="weekToggle" aria-expanded={expanded}
          aria-label={w.week + "주차 " + md(w.start) + "부터 " + md(w.end) + "까지 날짜별 경험치"}
          onClick={() => setExpanded(!expanded)}>
          <span>{w.week}주차{first && <strong>이번 주</strong>}<Icon name="down" size={14} /></span>
          <small>{md(w.start)} ~ {md(w.end)}</small>
        </button>
      </th>
      <td className="weekLevel"><b>{point(w.to)}</b>
        {reached && <span className="goalMark">{md(target.date)} {s.goal} 달성</span>}</td>
      <td className="compactTasks">
        {["epicDungeon", "park", "piggyBank", "hunt", "blueberry", "adv"].map(key => q[key] > 0 &&
          <span key={key} aria-label={names[key] + " " + counts(key, q[key])}>
            <Picture source={key} size={16} />{counts(key, q[key])}
            {key === "epicDungeon" && <small>{s.stage ? s.stage + "단계" : "무료"}</small>}</span>)}
        {pigEnd && <span className="ended"><Picture source="piggyBank" size={16} />종료</span>}
      </td>
      {planColumns.map(([key, label]) => <td className={"planTask " + key} key={key}>
        <span className="taskLabel"><Picture source={key} size={17} />{key === "extremePark" ? names[key] : label}</span>
        <div>{value(key)}</div>
      </td>)}
      <td className="weekCost"><b>{fmt(w.maplePoints)}</b><span> 메포</span></td>
    </tr>
    {expanded && <tr className="dayList"><td colSpan={9}>
      {days.filter(d => d.week === w.week).map(day => <DailyRow key={day.date} day={day} />)}
    </td></tr>}
  </tbody>;
}

export function WeekPlan({ december, onSettings }) {
  const { s, edit, plan: { weeks } } = usePlanner();
  const changed = Object.values(s.dayEdits).reduce((n, row) => n + Object.keys(row).length, 0);
  const expiry = PIGGY_BANK.expiresAt.slice(0, 10);
  const stopped = weeks.find(w => w.end >= expiry && !w.quantities.piggyBank);
  return <>{december}<section className="weeklyPlan" aria-labelledby="planTitle">
    <div className="planHead"><h2 id="planTitle">날짜별 계획</h2>
      {changed > 0 && <button type="button" className="text clearDays" onClick={() => edit({ dayEdits: {} })}>
        고친 곳 {changed}개 · 모두 되돌리기</button>}
      <button type="button" className="text" onClick={onSettings}><Icon name="sliders" size={15} />세부 설정</button>
    </div>
    <div className="panel"><table aria-label="날짜별 계획">
      <thead><tr><th scope="col">주차 · 날짜</th><th scope="col">주 끝 예상 레벨</th>
        {planColumns.map(([key, label]) => <th scope="col" key={key} aria-label={key === "extremePark" ? names[key] : undefined}>
          <span><Picture source={key} size={19} />{label}</span></th>)}
        <th scope="col">메포</th>
      </tr></thead>
      {weeks.map((w, i) => <PlanWeek key={s.date + w.week} week={w} first={!i} pigEnd={w === stopped} />)}
    </table></div>
  </section></>;
}

export function Weeks() {
  const { s, days, plan: { weeks, target } } = usePlanner();
  const others = useMemo(() => parkPaths(s).filter(r => !r.current), [s]);
  return <div className="columns"><div className="stack">
    <section className="panel pad bigChart"><Group title="주차별 예상 레벨"><Tag>목요일 시작</Tag></Group>
      <Graph large others={others} /><Legend others={others} /><p className="helper">몬파 판수만 바꿔 나란히 그렸습니다. 점은 각 주의 마지막 날입니다.</p></section>
    <section className="panel"><Header title="날짜별 경험치" description="날짜를 누르면 보상 수량과 레벨업 전후 경험치가 보입니다."><Open id="sum">전체 합계</Open></Header>
      {weeks.map((w, i) => <details className="week" key={w.week} open={i === 0}>
        <summary><span>{w.week}주차<small>{w.days}일</small></span>
          <span>{md(w.start)} ~ {md(w.end)} {target.days > 0 && target.date >= w.start && target.date <= w.end && <Tag variant="green">목표 달성</Tag>}
            <small>Lv.{w.from.level} → {point(w.to)}</small></span>
          <span className="daySum"><b>{plus(w.percentGained)}</b><small>{mp(w.maplePoints)}</small></span></summary>
        <div className="weekDays">
          <details className="block"><summary>이번 주 합계 · {raw(sum(Object.values(w.sources)))}</summary>
            {bySize(w.sources).map(([k, amount]) => <Pair label={names[k] + " " + quantity(k, w.quantities[k])} key={k}>{fmt(amount)} EXP</Pair>)}</details>
          {days.filter(d => d.week === w.week).map(d => <DayRow day={d} index={days.indexOf(d) + 1} key={d.date} />)}
        </div>
      </details>)}
    </section></div>
    <aside className="stack side"><section className="panel pad">
      <Group title="레벨별 도달일"><Open id="result">계산 보기</Open></Group><Marks />
      <Open id="speed" className="softBtn full gap16">지난 기록으로 비교<Icon name="right" size={13} /></Open>
    </section><Share /><Leftovers /></aside>
  </div>;
}
