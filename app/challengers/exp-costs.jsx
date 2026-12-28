import { useMemo, useState } from "react";
import { addDays, dayNumber } from "../../lib/challengers-calendar.mjs";
import { MISSION_END } from "../../lib/challengers-s5-data.mjs";
import { PIGGY_BANK, PASS_COLUMN_PRICE } from "../../lib/challengers-exp-sources.mjs";
import { compareExpProducts, comparePassRoutes } from "../../lib/challengers-exp-plan.mjs";
import { maxAttendBuy, maxPassBuy, PASS_NAMES, toEngine } from "./exp-input.mjs";
import { atLevel, cost, fmt, koDate, md, mp, names, pct, plus, point, routes, targetText, tryPlan, keepParkPlan, withoutPaidPark } from "./exp-model.mjs";
import { EditableNumber, Group, Icon, Note, Open, Pair, Tag, usePlanner } from "./exp-ui";

const freeMP = {
  parkOn: true, freeOnly: true, park: 2, sunday: 2, epic: true, stage: 0,
  buyPass: 0, buyAttend: 0, sauna: 0, adjustSauna: false,
};
const choices = [
  ["무료 두 판", {}], ["월~토 2판 · 일 7판", { sunday: 7 }], ["매일 7판", { park: 7, sunday: 7 }],
  ["에픽 1단계 (5배)", { stage: 1 }], ["에픽 2단계 (9배)", { stage: 2 }],
  ...[1, 6, 12].map(sauna => ["사우나 주 " + sauna + "시간", { sauna }]),
];
function summary(row, s) {
  const p = row.patch;
  return (row.freeOnly ? "유료 구매 없이 · " : "") +
    (s.parkOn ? "월~토 " + p.park + "판 · 일 " + p.sunday + "판" : "몬파 제외") +
    " · 에픽 " + (!s.epic ? "제외" : ["무료", "1단계", "2단계"][p.stage]) +
    " · 사우나 " + (p.sauna ? "주 " + p.sauna + "시간" : "구매 없음");
}

function BestRoute({ rows }) {
  const { s, plan, edit } = usePlanner();
  const [early, setEarly] = useState(0);
  const from = plan.target.date ?? MISSION_END;
  const options = [0, 1, 2, 3, 4].filter(n => dayNumber(from) - 7 * n >= dayNumber(s.date));
  const weeks = Math.min(early, options.at(-1));
  const by = addDays(from, -7 * weeks);
  const fits = rows.filter(r => r.target.date && r.target.date <= by)
    .sort((a, b) => a.maplePoints - b.maplePoints || a.target.days - b.target.days);
  const closest = [...rows].sort((a, b) => (a.target.days ?? 999) - (b.target.days ?? 999) ||
    (a.target.date ? a.maplePoints - b.maplePoints : b.seasonEnd.level - a.seasonEnd.level || b.seasonEnd.exp - a.seasonEnd.exp));
  const best = fits[0] ?? closest[0];
  const spent = best.maplePoints ?? best.seasonCost;
  const saved = cost(plan) - spent;
  const title = fits.length ? koDate(by) + "까지 가장 싼 길" :
    best.target.date ? "지정한 날까지 도착하기 어려워요" : "비교한 조합으로는 시즌 내 미달";
  const same = Object.entries(best.patch).every(([key, value]) => s[key] === value);
  return <section className="panel pad"><Group title="목표일에 맞춰 비용 줄이기"><Tag>Lv.{s.goal}</Tag></Group>
    {plan.target.days === 0 ? <Note>현재 레벨이 목표에 도달했습니다. 목표 레벨을 올리면 비용을 비교할 수 있습니다.</Note> : <>
      <div className="chips gap16">{options.map(n => <button key={n} className={"chip" + (weeks === n ? " active" : "")}
        aria-pressed={weeks === n} onClick={() => setEarly(n)}>{n ? n + "주 당기기" : plan.target.date ? "현재 도달일" : "3월 17일"}</button>)}</div>
      <div className="nowRoute"><Pair label="지금 일과">{mp(cost(plan))}<small>{s.parkOn ? "월~토 " + s.park + "판 · 일 " + s.sunday + "판" : "몬파 제외"}</small></Pair></div>
      <div className="pick"><h3><Icon name="spark" />{title}</h3>
        <strong data-result="best">{best.target.date ? md(best.target.date) + " · " + best.target.days + "일째" : point(best.seasonEnd)} · {mp(spent)}</strong>
        <p>{summary(best, s)}</p>
        {fits.length && saved > 0 ? <p>지금 경로보다 {mp(saved)} 적게 듭니다.</p> :
          !fits.length && best.target.date ? <p>비교한 경로 중 가장 빠른 날입니다.</p> : null}
        <div className="actions">{same ? <Tag variant="green">현재 설정과 같음</Tag> :
          <button className="primary" onClick={() => { edit(best.patch); setEarly(0); }}>이 경로 적용</button>}
          <Open id="pool">비교 범위 보기</Open></div>
      </div>
      <p className="helper">패스와 사냥은 그대로 두고 몬파·에픽·사우나만 바꿔 견줍니다. 비용은 목표에 닿을 때까지, 미달이면 3월 17일까지 합산합니다.</p>
      <details className="block"><summary>주차별 도달일과 가장 적은 비용</summary>
        {options.map(n => {
          const date = addDays(from, -7 * n);
          const candidate = closest.filter(r => r.target.date && r.target.date <= date)
            .sort((a, b) => a.maplePoints - b.maplePoints)[0];
          return <Pair label={md(date) + "까지"} key={n}>
            {candidate ? md(candidate.target.date) + " 도달 · " + mp(candidate.maplePoints) : "해당 경로 없음"}</Pair>;
        })}
      </details>
    </>}
  </section>;
}

function Route({ label, patch, result, base, cash }) {
  const { edit } = usePlanner();
  const { target, seasonEnd } = result;
  const delta = base.target.date && target.date ? base.target.days - target.days : null;
  const change = !target.date ? "시즌 내 미달" : !base.target.date ? "달성 가능" : !delta ? "같은 날" :
    Math.abs(delta) + "일 " + (delta > 0 ? "단축" : "늦음");
  const amount = cash == null ? cost(result) : cash;
  const added = cash == null ? amount - cost(base) : 0;
  const rate = delta == null ? "—" : added > 0 ? fmt(delta * 10000 / added, 2) + "일 / 1만 메포" : "추가 비용 없음";
  return <div className="route">
    <div><b>{label}</b><small>{targetText(target)}</small></div>
    <div><b className="purple">{change}</b><small>{!target.date ? "3/17 " + point(seasonEnd) : target.days ? target.days + "일째" : "이미 달성"}</small></div>
    <div className="price"><b>{cash == null ? mp(amount) : fmt(amount) + " 캐시"}</b><small>{cash == null ? rate : "넥슨캐시 전용"}</small></div>
    <button className="chip" aria-label={label + " 적용"} onClick={() => edit(patch)}>적용</button>
  </div>;
}

function paidChoices(s) {
  const all = [...choices];
  if (s.pass && maxPassBuy(s)) all.push(["패스 1단계 보충", { buyPass: 1 }]);
  if (s.attend && maxAttendBuy(s)) all.push(["출석 1회 보충", { buyAttend: 1 }]);
  return all.map(([label, p]) => {
    const settings = { ...freeMP, ...p, ...(p.sauna ? { use: { ...s.use, sauna: true } } : {}) };
    const patch = p.park || p.sunday ? keepParkPlan(s, settings) : withoutPaidPark(s, settings);
    return { label, patch, result: tryPlan({ ...s, ...patch }) };
  });
}
function Comparisons({ passes, rows }) {
  const { s } = usePlanner();
  const ended = s.date === MISSION_END && s.time > "23:50";
  return <>
    <section className="panel pad"><Group title="며칠 빨라질까요?"><Open id="help:paid">비교 기준<Icon name="info" size={15} /></Open></Group>
      <p className="helper">무료 몬파 두 판과 에픽 기본 보상을 기준으로 하나씩 바꿨습니다. 사냥과 패스는 현재 선택을 따릅니다. 오늘 무료 판수가 부족하면 두 판 경로는 남은 무료분만 돕니다.</p>
      <div className="gap16">{rows.map(row => <Route key={row.label} {...row} base={rows[0].result} />)}</div>
    </section>
    <section className="panel pad"><Group title="패스별 도달일" />
      <p className="helper">지금 일과에서 패스만 바꿉니다. 새로 여는 줄은 그날까지 쌓인 보상을 한꺼번에 받습니다.</p>
      <div className="gap16">{passes.map((row, i) => ended && i > 0 && s.pass < i + 1 ? null :
        <Route key={row.column} label={PASS_NAMES[i + 1]} patch={{ pass: i + 1, paidOn: s.pass >= 2 ? s.paidOn : s.date }}
          result={row} base={passes[0]} cash={row.nexonCash} />)}</div>
      <Note variant="soft">EXP 19,800 · 프리미엄 추가 19,800 넥슨캐시입니다. 메이플포인트로 살 수 없습니다. 이미 구매한 금액을 포함한 상품 총액입니다.</Note>
      {ended && <Note variant="sand">3월 17일 23시 50분에 판매가 끝났습니다. 활성화된 줄만 비교합니다.</Note>}
    </section>
  </>;
}

function Market({ name, title, wide = false }) {
  const { s, edit } = usePlanner();
  return <label className={wide ? "w" : ""}>{title}
    <EditableNumber name={name} label={title} value={s[name]} onCommit={(v, group) => edit({ [name]: v }, group)}
      placeholder="직접 입력" blankZero /></label>;
}
function Products() {
  const { s, units, plan } = usePlanner();
  const price = s.meso && s.dopingPrice ? s.dopingPrice * 10000 / s.meso : undefined;
  const args = { level: s.level, parkBonusPct: units.rates.park, killsPer30: s.kills, dopingPct: s.doping, dopingCost: price,
    piggyBankMeso: s.ticketPrice, piggyBankMonsterLevel: units.monster, mesoPer1000Points: s.meso ? s.meso / 10 : undefined };
  const [park, epic, upgrade, sauna, pig] = compareExpProducts(args);
  const [sunday] = compareExpProducts({ ...args, sunday: true });
  const [eventPark] = compareExpProducts({ ...args, parkBonusPct: args.parkBonusPct + 300 });
  const ranked = [["선데이 메이플 몬파 1판", eventPark], ["일요일 몬파 1판", sunday], ["평일 몬파 1판", park], ["에픽 기본 → 1단계", epic],
    ["에픽 1 → 2단계", upgrade], ["사우나 1시간", sauna]].sort((a, b) => b[1].rawPerPoint - a[1].rawPerPoint);
  const total = plan.piggyBank;
  const breakEven = value => fmt(value, 2) + " 메포" + (s.meso ? " (" + fmt(value * s.meso / 10000) + " 메소)" : "");
  return <>
    <section className="panel pad"><Group title="상품별 효율"><Tag>Lv.{s.level}</Tag></Group>
      <p className="helper">1,000 메포당 추가 경험치가 큰 순서입니다. 에픽은 늘어난 양만 비교합니다.</p>
      <table className="gap8"><thead><tr><th>한 번 구매</th><th className="num">메포</th><th className="num">1천 메포당</th></tr></thead>
        <tbody>{ranked.map(([label, row]) => <tr key={label}><td>{label}</td><td className="num">{fmt(row.maplePoints)}</td>
          <td className="num"><b className="purple">{pct(row.percentPer1000Points, 3)}</b></td></tr>)}</tbody></table>
      <Open id="per" className="text gap8">계산식 보기<Icon name="right" size={14} /></Open>
    </section>
    {s.date + "T" + s.time < PIGGY_BANK.expiresAt.slice(0, 16) && <section id="goldMarket" className="panel pad">
      <Group title="금고 티켓 교환권"><Open id="item:piggyBank">저금통 설정</Open></Group>
      <p className="helper">한 장을 저금통 한 개로 교환할 때의 효율입니다. 직접 입력한 시세만 씁니다.</p>
      <div className="form gap16"><Market name="ticketPrice" title="교환권 한 장 가격 (메소)" wide /></div>
      <Pair label="저금통 1개 · 100초">{pig.outOfRange ? "레벨 범위 밖" : pct(atLevel(s.level, pig.raw), 4)}</Pair>
      <Pair label="전체 사용 / 첫 응모">{total.used}개 / {total.entries}번</Pair>
      {s.ticketPrice > 0 && <>
        <Pair label="100만 메소당 증가">{pct(pig.percentPerMillionMeso, 4)}</Pair>
        <Pair label={"직접 교환 " + total.exchanges + "장 전부 구매"}>{fmt(total.exchangeMeso)} 메소</Pair>
        {total.entries > 0 && <Pair label={"응모 티켓도 산다면 총 " + (total.entries + total.exchanges) + "장"}>{fmt(total.withEntryMeso)} 메소</Pair>}
        {s.meso > 0 && <Pair label="1천 메포 상당의 증가">{pct(pig.percentPer1000Points, 4)}</Pair>}
      </>}
      <p className="helper gap8">직접 얻은 교환권은 구매 비용이 없습니다. 메소는 메포 지출 합계에 넣지 않습니다.</p>
    </section>}
    <section className="panel pad"><Group title="도핑 가격 비교"><Open id="hunt">사냥 설정</Open></Group>
      <p className="helper">30분 동안 받는 추가 경험치를 에픽 1단계 구매분과 견줍니다. 시세는 직접 입력합니다.</p>
      <div className="form gap16"><Market name="doping" title="30분 추가율 (%)" /><Market name="dopingPrice" title="도핑 가격 (메소)" />
        <Market name="meso" title="1만 메포에 해당하는 메소" wide /></div>
      <Note>30분에 {plus(atLevel(s.level, epic.dopingRaw))} · 같은 효율의 가격은 <b>{breakEven(epic.breakEven)}</b>입니다.
        {price != null && <><br />입력한 가격은 {fmt(price, 2)} 메포로 {price === epic.breakEven ? "효율이 같습니다." :
          epic.cheaperDoping ? "도핑 쪽이 더 저렴합니다." : "에픽 1단계 쪽이 더 저렴합니다."}</>}</Note>
      <details className="block"><summary>추가율별 가격과 식</summary>
        {[10, 20, 50, 70, 100, 200, 300].map(n => <Pair key={n} label={"+" + n + "%"}>
          {breakEven(compareExpProducts({ ...args, dopingPct: n })[1].breakEven)}</Pair>)}
        <p className="helper">30분 추가 경험치 ÷ 에픽 추가 경험치 {fmt(epic.raw)} × {mp(epic.maplePoints)}입니다. 쿠폰을 바꿀 때는 차이만 넣습니다.</p>
      </details>
    </section>
  </>;
}

export function Costs() {
  const { s, plan } = usePlanner();
  // 상품 시세 입력 중에는 수십 개의 동일한 일정을 매 글자마다 다시 돌리지 않는다.
  const calendar = JSON.stringify({ ...s, meso: 0, ticketPrice: 0, doping: 0, dopingPrice: 0 });
  const { rows, passes, paid } = useMemo(() => {
    const schedule = JSON.parse(calendar);
    const input = toEngine(schedule);
    return { rows: routes(schedule, input), passes: comparePassRoutes(input), paid: paidChoices(schedule) };
  }, [calendar]);
  return <div className="columns"><div className="stack"><BestRoute rows={rows} /><Comparisons passes={passes} rows={paid} /></div>
    <aside className="stack side">
      <section className="panel pad"><Group title="현재 선택한 비용"><Open id="spend">일자별 보기</Open></Group>
        {Object.entries(plan.maplePoints.bySource).map(([key, amount]) => <Pair key={key} label={names[key]}>{mp(amount)}</Pair>)}
        <Pair label="시즌 전체">{mp(plan.maplePoints.total)}</Pair>
        <Pair label="목표까지">{plan.target.date ? mp(cost(plan)) : "미달"}</Pair>
        <Pair label="패스 총액">{fmt(Math.max(0, s.pass - 1) * PASS_COLUMN_PRICE)} 캐시</Pair>
      </section>
      <Products />
    </aside>
  </div>;
}
