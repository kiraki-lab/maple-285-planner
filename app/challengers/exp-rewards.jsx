import { useMemo, useState } from "react";
import { PASS_REWARDS, previewInventory } from "../../lib/challengers-exp-plan.mjs";
import { PASS_BOOSTERS, observationRewards, WINTER_END } from "../../lib/challengers-exp-sources.mjs";
import { DVA_HUNT_END } from "../../lib/challengers-s5-data.mjs";
import { ITEMS, PASSES, PASS_NAMES, itemSource, passLevel, withItem } from "./exp-input.mjs";
import { atLevel, due, fmt, md, names, pct, plus, point, quantity, timingRows, unitValues } from "./exp-model.mjs";
import { EditableNumber, Group, Icon, Note, Open, Pair, Picture, usePlanner } from "./exp-ui";
import { Leftovers } from "./exp-weeks";
import { RewardOrder } from "./exp-order";
import { TodayOrder } from "./exp-today";

const short = { blueberry: "농장", adv: "상급", sauna: "사우나", coupon4x: "4배", booster: "부스터", potion269: "269 비약", potion279: "279 비약" };
function Reward({ bundle }) {
  return Object.keys(bundle).length ? Object.entries(bundle).map(([k, n]) => <span key={k} className="reward">
    <Picture source={k} size={18} />{short[k] || names[k]} {fmt(n)}
  </span>) : "—";
}

export function RewardTables() {
  const { s } = usePlanner();
  const level = s.late ? s.passLevel : passLevel(s.date);
  return <>
    <details className="block"><summary>패스 30단계 보상표</summary>
      <p className="helper">경험치에 쓰는 품목만 표시합니다.</p>
      <table className="passTable gap8"><thead><tr><th>단계</th><th>무료</th><th>EXP</th><th>프리미엄</th></tr></thead>
        <tbody>{Array.from({ length: 30 }, (_, i) => i + 1).map(lv =>
          <tr className={level === lv ? "active" : ""} key={lv}><td>{lv}</td>
            {PASSES.map(k => {
              const pair = PASS_REWARDS[k][lv];
              const bundle = pair ? { [pair[0]]: pair[1] } : {};
              if (k === "free" && PASS_BOOSTERS[lv]) bundle.booster = PASS_BOOSTERS[lv];
              return <td key={k}><Reward bundle={bundle} /></td>;
            })}</tr>)}
        </tbody></table>
    </details>
    <details className="block"><summary>출석 보상 40회</summary>
      <p className="helper">회차마다 3배 쿠폰 3장이 더해집니다.</p>
      {Array.from({ length: 40 }, (_, i) => i + 1).map(i => {
        const reward = observationRewards(i);
        return Object.keys(reward).length ? <Pair key={i} label={i + "회"}><Reward bundle={reward} /></Pair> : null;
      })}
    </details>
  </>;
}

function Item({ item }) {
  const { s, edit, units } = usePlanner();
  const amount = s.bag[item];
  const unit = units.amounts[item], n = item === "adv" ? 1000 : 1;
  const label = unit == null ? "경험치 입력" : item === "hyperPotion284" && s.level < 284 ? "284부터 사용" :
    quantity(item, n) + " " + plus(atLevel(s.level, unit * n));
  return <div className="inv">
    <Open id={"item:" + item} className=""><Picture source={item} size={24} />{names[item]}</Open>
    <small>{label}</small>
    <EditableNumber name={"bag." + item} label={names[item] + " 보유량"} value={amount}
      onCommit={(v, group) => edit(old => withItem(old, item, v), group)} />
    <Open id={"item:" + item}>{amount ? due(s.expiry[item]) + "까지" : "수량·기한 설정"}<Icon name={amount ? "edit" : "right"} size={12} /></Open>
    {amount > 0 && !s.use[itemSource(item)] && <small className="rose">일과에서 제외됨</small>}
  </div>;
}

const timingNote = {
  blueberry: "입장 레벨로 계산합니다. 285 이후에는 284의 양을 받습니다.",
  adv: "레벨이 오르면 남은 장수는 새 레벨의 경험치로 계산합니다.",
  potion269: "269레벨을 넘으면 269 한 레벨 분량으로 계산합니다.",
  potion279: "279레벨을 넘으면 279 한 레벨 분량으로 계산합니다.",
  dvaBomb: "자폭은 5회까지 모을 수 있습니다. 1월 20일까지 사용하세요.",
  extremePark: "한 주에 5판을 채우고 수요일까지 받습니다. 다음 주로 넘어가지 않습니다.",
  epicDungeon: "목요일부터 수요일까지 한 번 받습니다. 한 주를 넘기면 그 주의 보상은 사라집니다.",
  hyperPotion: "284에 도달한 뒤에 쓸 수 있습니다.",
};
const when = level => level ? "Lv." + level + "까지" : "바로 사용";
const target = row => row.target.days === 0 ? "이미 달성" : row.target.date ? md(row.target.date) : point(row.seasonEnd);
function Timing({ source }) {
  const { s, input, edit } = usePlanner();
  const [expanded, setExpanded] = useState(false);
  const from = source === "hyperPotion" ? Math.max(s.level, 284) : s.level;
  const current = s.hold[source] > from ? s.hold[source] : 0;
  const threshold = [265, 270, 275, 280, 285, 290, 295, 299].find(l => l > from) ?? 299;
  const primary = current || threshold;
  const second = from < 280 && primary !== 280 ? 280 : Math.min(299, primary + 1);
  const levels = [...new Set([primary, second])].filter(l => l > from);
  const rows = useMemo(() => timingRows(input, source, expanded ?
    Array.from({ length: 299 - from }, (_, i) => from + i + 1) : [...new Set([primary, second])].filter(l => l > from)),
    [input, source, expanded, primary, second, from]);
  const samples = levels.map(l => rows.find(r => r.level === l)).filter(Boolean);
  const now = rows[0]?.now;
  const recommended = samples.find(r => r.recommend);
  const immediate = from > s.level ? "Lv.284부터" : "바로 사용";
  const optionName = level => level ? when(level) : immediate;
  const lost = (samples[0]?.later.lost ?? 0) - (now?.lost ?? 0);
  const choose = level => edit({ hold: { ...s.hold, [source]: level } });
  const value = level => {
    const units = unitValues(s, level);
    const n = units.amounts[source === "hyperPotion" ? "hyperPotion284" : source];
    return n == null ? "경험치 입력" : pct(atLevel(level, n * (source === "adv" ? 1000 : 1)), 3);
  };
  const unit = source === "adv" ? "1,000장" : quantity(source, 1);
  const available = now?.count > 0 || samples.some(r => r.later.count > 0);
  const options = [{ level: 0, result: now }, ...samples.map(r => ({ level: r.level, result: r.later }))];
  return <div className="holdGroup" data-timing={source}>
    <div className="holdTitle"><Picture source={source} size={25} /><b>{names[source]}</b>
      <Open id={"hold:" + source}>직접 선택<Icon name="right" size={12} /></Open></div>
    <p className="timingAdvice"><b className="purple">{!rows.length ? "현재 레벨에서 바로 사용" : !available ? "쓸 수 있는 양 없음 · 한 개 기준 비교" :
      recommended ? when(recommended.level) + " 보관 · " + target(recommended.later) : immediate + " · " + target(now)}</b></p>
    <div className="holdChoices">{options.map(({ level, result }) => <button key={level} className={"choice" + (current === level ? " active" : "")}
      aria-pressed={current === level} onClick={() => choose(level)} aria-label={names[source] + " " + optionName(level)}>
      <span>{optionName(level)}</span><b>{available ? target(result) : value(level || from)}</b>
      <small>{available ? result.firstLevel ? "Lv." + result.firstLevel + "부터" : "사용 안 함" : unit}</small>
    </button>)}</div>
    <p>{timingNote[source]} {rows.length > 0 && unit + "당 " + (from > s.level ? "Lv.284에서 " : "지금 ") + value(from) + ", Lv." + primary + "에서 " + value(primary) + "입니다."}</p>
    {lost > 1e-9 && <p className="rose">Lv.{primary}까지 미루면 {quantity(source, lost)} 더 잃습니다.</p>}
    {rows.length > 0 && <details className="block" onToggle={e => setExpanded(e.currentTarget.open)}>
      <summary>사용 시점 {300 - from}가지 비교</summary>
      <table className="gap8"><thead><tr><th>사용 기준</th><th>첫 사용</th><th>목표일 또는 마감</th></tr></thead><tbody>
        {[{ level: 0, later: now }, ...rows].map(({ level, later }) => <tr key={level}>
          <td><button className="text" onClick={() => choose(level)}>{optionName(level)}</button></td>
          <td>{later.firstDate ? md(later.firstDate) + " Lv." + later.firstLevel : "없음"}</td><td>{target(later)}</td>
        </tr>)}
      </tbody></table></details>}
  </div>;
}

function Upcoming() {
  const { s } = usePlanner();
  const upcoming = [
    ["whiteArcus", "출석 보상", s.attend && s.date <= WINTER_END ? s.attended + " / 40회" : "꺼짐"],
    ["pass", "챌린저스 패스", s.pass ? PASS_NAMES[s.pass] + " " + (s.late ? s.passLevel : passLevel(s.date)) + "단계" : PASS_NAMES[0]],
    ["supply", "서플라이", s.use.supply ? fmt(s.supply) + "장/주" : "꺼짐"],
    ["warmup", "워밍업 보상", s.use.warmup ? s.warm.length + "묶음" : "꺼짐"],
    ["winter", "스노우 러시", s.snow && s.date <= WINTER_END ? "반영" : "꺼짐"],
  ];
  return <section className="panel pad"><Group title="받을 보상"><Open id="today">진행도 수정</Open></Group>
    {upcoming.map(([key, label, val]) => <Open key={key} id={key} className="milestone"><b>{label}</b><span>{val}</span><Icon name="right" size={14} /></Open>)}
    <RewardTables /></section>;
}

export function Rewards() {
  const { s, input, edit } = usePlanner();
  const inventory = useMemo(() => previewInventory(input), [input]);
  return <div className="columns"><div className="stack">
    <TodayOrder />
    <RewardOrder />
    <section className="panel pad" id="inventoryPanel">
      <Group title="직접 넣는 보유량"><button className="btn" onClick={() => edit({ bag: Object.fromEntries(ITEMS.map(k => [k, 0])) })}>보유량 비우기</button></Group>
      <p className="subtitle">이미 받은 물품 중 지금 가방에 남은 수량입니다. 같은 물품의 기한도 바꿀 수 있습니다.</p>
      <div className="invResult"><div><small>보유분만 전부 쓰면</small><strong data-result="inventory">{point(inventory.end)}</strong></div>
        <Open id="inventory">사용 내역<Icon name="right" size={14} /></Open></div>
      <div className="inventory">{ITEMS.map(key => <Item key={key} item={key} />)}</div>
      <p className="helper gap8">쿠폰은 사냥할 때만 적용합니다. 284 비약은 지금 보유한 경우에만 입력합니다.</p>
    </section>
    <section className="panel pad">
      <Group title="지금 쓸까요, 아껴 둘까요?"><Open id="help:timing">비교 기준<Icon name="info" size={14} /></Open></Group>
      <p className="subtitle">선택한 보상 한 종류만 바꿉니다. 날짜는 목표 도달일, 레벨은 마감 때의 예상입니다.</p>
      {["blueberry", "adv", "potion269", "potion279", ...(s.date <= DVA_HUNT_END ? ["dvaBomb"] : []),
        "extremePark", "epicDungeon", "hyperPotion"].map(key => <Timing key={key} source={key} />)}
      <Note>284 비약은 새로 받을 수 있으면 284에서 바로 씁니다. 이미 수령했다면 자동 지급을 끌 수 있습니다.</Note>
      <Open id="item:hyperPotion284">284 비약 설정<Icon name="right" size={14} /></Open>
    </section>
  </div><aside className="stack side">
    <Upcoming /><Leftovers />
    <section className="panel pad"><Group title="사용 기한"><Open id="expiry">한꺼번에 수정</Open></Group>
      <p className="subtitle">저금통은 1월 21일 02시 전까지입니다. 출석 보상과 결정은 2월 18일 02시, 패스와 워밍업은 3월 18일 02시 전까지입니다.</p>
      {s.date + "T" + s.time < "2026-12-31T02:00" && <Note variant="sand">쇼케이스에서 받은 상급 2,000장과 4배 쿠폰은 12월 31일 02시 전까지입니다. 남은 수량만 입력하세요.</Note>}
      <p className="helper gap8">3월 17일 이후의 획득분은 시즌 예상에서 제외합니다.</p>
    </section>
  </aside></div>;
}
