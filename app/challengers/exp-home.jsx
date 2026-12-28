import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, dayNumber } from "../../lib/challengers-calendar.mjs";
import { MISSION_END } from "../../lib/challengers-s5-data.mjs";
import { epicReward, PARK, PIGGY_BANK, WINTER_END } from "../../lib/challengers-exp-sources.mjs";
import {
  changeLevel, isSunday, ITEM_LIMITS, passLevel, SUNDAY_PARK, sundayParkDays, pigPatch, todayRuns, usualLevel, validFieldNumber, withItem,
} from "./exp-input.mjs";
import {
  atLevel, cost, firstArrival, fmt, koDate, listItems, md, mp, names, parkPaths, pct, plus, point, quantity, raw, seconds,
  suggestion, weekDay,
} from "./exp-model.mjs";
import { scenery } from "./exp-art.mjs";
import { Go, Icon, Open, Picture, Toggle, usePlanner } from "./exp-ui";

const arrivalText = target => !target.date ? "시즌 내 미달" : target.days === 0 ? "이미 달성" : md(target.date);

/** 숫자를 치는 동안 바로 계산한다. 한 칸에서 이어 친 숫자는 되돌리기 한 번으로 묶는다. */
export function NumberBox({ field, label, value, onSet, min, max, suffix = "", options, keepSame = false }) {
  const { rollback } = usePlanner();
  const [draft, setDraft] = useState(null);
  const [listed, setListed] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null), group = useRef(null), timer = useRef(null);
  const text = draft ?? String(value);
  const step = field === "hours" || field === "quickHours" ? .5 : null;
  const read = raw => {
    const n = Number(raw);
    if (!/^\d+(?:\.\d{0,3})?$/.test(raw) || n < min || n > max) return null;
    return (step ? Number.isInteger(n / step) : validFieldNumber(field, n)) ? n : null;
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(""), 5000);
    return () => clearTimeout(id);
  }, [error]);
  // keepSame: 예시와 같은 수를 적어도 직접 적은 값으로 남긴다.
  const save = n => { if (n !== value || keepSame) onSet(n, group.current); };
  function type(e) {
    const typed = e.target.value.trim();
    const raw = /^\d{1,3}(?:,\d{3})+$/.test(typed) ? typed.replaceAll(",", "") : typed;
    clearTimeout(timer.current);
    setDraft(raw);
    setError("");
    const n = read(raw);
    // 이어 치다 틀린 수가 되면 앞자리만 남지 않게 적기 전으로 돌린다.
    if (n === null) rollback(group.current);
    else timer.current = setTimeout(() => save(n), 160);
  }
  function finish(cancel = false) {
    clearTimeout(timer.current);
    if (draft === null) return;
    const n = cancel ? null : draft === "" && min === 0 ? 0 : read(draft);
    if (n !== null) save(n);
    else {
      if (!cancel) setError(step ? "0~" + max + "시간, 0.5 단위" : fmt(min) + "~" + fmt(max, 3) + suffix);
      rollback(group.current, !cancel);
    }
    setDraft(null);
  }
  return <div className="entry" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setListed(false); }}>
    <label htmlFor={field}>{label}</label>
    <div className={"entryBox" + (error ? " bad" : "") + (options ? " listed" : "")}>
      <input ref={input} id={field} name={field} type="text" autoComplete="off" inputMode={field === "exp" || step ? "decimal" : "numeric"}
        aria-invalid={Boolean(error) || undefined} value={text} onChange={type} onBlur={() => finish()}
        onFocus={e => { group.current = Symbol(field); setError(""); e.target.select(); }}
        onKeyDown={e => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") { finish(true); setListed(false); }
        }} />
      {suffix && <span>{suffix}</span>}
      {options && <button type="button" className="entryDrop" aria-label={label + " 목록"} aria-expanded={listed}
        onClick={() => setListed(!listed)}><Icon name="down" size={15} /></button>}
    </div>
    {error && <small role="alert" className="error">{error} 안에서 적어 주세요</small>}
    {listed && <div className="entryList">
      {options().map(([n, name]) => <button type="button" key={n} aria-pressed={n === value}
        onClick={() => { onSet(n); setListed(false); }}>{name}</button>)}
      <button type="button" className="entryType" onClick={() => { setListed(false); input.current.focus(); }}>직접 입력</button>
    </div>}
  </div>;
}

function Choices({ label, current, options, onPick }) {
  return <div className="choices" role="group" aria-label={label}>
    {options.map(([value, name, off = false]) => <button type="button" key={value} disabled={off}
      aria-pressed={current === value} onClick={() => onPick(value)}>{name}</button>)}
  </div>;
}

// 목록은 평소 일과와 같은 edit 경로를 사용한다. 직접 입력도 30분 단위를 유지한다.
function QuickChoice({ label, value, display, options, pick }) {
  const [shown, setShown] = useState(false);
  const box = useRef(null), trigger = useRef(null);
  useEffect(() => {
    if (!shown) return;
    const outside = e => { if (!box.current.contains(e.target)) setShown(false); };
    document.addEventListener("pointerdown", outside);
    const menu = box.current.querySelector(".entryList");
    (menu.querySelector('[aria-pressed="true"]') ?? menu.querySelector("button:enabled"))?.focus({ preventScroll: true });
    return () => document.removeEventListener("pointerdown", outside);
  }, [shown]);
  function close() {
    setShown(false);
    trigger.current.focus({ preventScroll: true });
  }
  function keyDown(e) {
    if (e.key === "Escape") { close(); return; }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    if (!shown) return setShown(true);
    const list = [...box.current.querySelectorAll(".entryList button:enabled")];
    const i = list.indexOf(e.target);
    const next = e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : (i + (e.key === "ArrowUp" ? -1 : 1) + list.length) % list.length;
    list[next].focus();
  }
  return <div className="entry quick" ref={box} onKeyDown={keyDown}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setShown(false); }}>
    <label htmlFor={"quick-" + label}>{label}</label>
    <button type="button" className="entryBox listed" id={"quick-" + label} ref={trigger}
      aria-label={label + " " + display} aria-expanded={shown} onClick={() => setShown(!shown)}>
      {display}<Icon name="down" size={15} />
    </button>
    {shown && <div className="entryList quickList" role="group" aria-label={label}>
      {options.map(([id, text, hint, disabled]) => <button key={id} type="button" disabled={disabled}
        aria-pressed={id === value} onClick={() => { close(); pick(id); }}>
        {text}{hint && <small>{hint}</small>}
      </button>)}
    </div>}
  </div>;
}

const passes = ["없음", "무료", "EXP", "프리미엄"];
const epicNames = ["무료", "1단계", "2단계"];
export function Character() {
  const context = usePlanner();
  const { s, edit, units } = context;
  const [direct, setDirect] = useState(false);
  const max = 48 - 2 * s.snowHours;
  const hunt = (n, group) => edit({ hunt: n, lastHunt: n || s.lastHunt }, group);
  const stage = s.epic ? s.stage : -1;
  const price = n => mp(epicReward(s.level, n, units.rates.epic).maplePoints);
  // 한 번 이어 적는 동안은 적기 전 상태에서 셈한다.
  const typed = useRef(null);
  function setLevel(level, group) {
    if (!group || typed.current?.group !== group) typed.current = { group, from: s };
    const { exp, goal, autoGoal } = changeLevel(typed.current.from, level);
    edit({ level, exp, goal, autoGoal }, group);
  }
  const levels = Array.from({ length: 41 }, (_, i) => 260 + i);
  function goalName(level) {
    const { date } = firstArrival(context, level);
    return level + (level <= s.level ? "" : date ? " · " + md(date) : " · 시즌 뒤");
  }
  // 시즌 안에 닿는 레벨과 그다음 하나까지만 고르게 한다. 더 높은 목표는 직접 적는다.
  function goals() {
    const ahead = levels.filter(lv => lv > s.level && usualLevel(lv));
    const far = ahead.find(lv => lv > 285 && !firstArrival(context, lv).date);
    return levels.filter(lv => lv === s.goal || (ahead.includes(lv) && (!far || lv <= far))).map(lv => [lv, goalName(lv)]);
  }
  return <section className="panel card character" aria-label="내 캐릭터">
    <div className="entries">
      <NumberBox field="level" label="현재 레벨" value={s.level} min={260} max={299}
        options={() => levels.filter(lv => lv < 300 && usualLevel(lv)).map(lv => [lv, lv])}
        onSet={setLevel} />
      <NumberBox field="exp" label="경험치" value={s.exp} min={0} max={99.999} suffix="%" keepSame={!s.expSet} onSet={(exp, group) => edit({ exp, expSet: true }, group)} />
      <NumberBox field="goal" label="목표 레벨" value={s.goal} min={s.level} max={300}
        options={goals}
        onSet={(goal, group) => edit({ goal, autoGoal: false }, group)} />
      <QuickChoice label="패스" value={s.pass} display={passes[s.pass]} options={passes.map((p, i) => [i, p])}
        pick={pass => { if (pass !== s.pass) edit({ pass, lastPass: pass || s.lastPass, paidOn: s.date }); }} />
      <QuickChoice label="하루 사냥" value={s.hunt} display={s.hunt ? s.hunt === 1 ? "30분" : s.hunt / 2 + "시간" : "없음"}
        options={[[0, "없음"], ...[1, 2, 4, 6].map(n => [n, quantity("hunt", n), null, n > max]), ["direct", "직접 입력"]]}
        pick={n => { setDirect(n === "direct"); if (n !== "direct") hunt(n); }} />
      <QuickChoice label="에픽 던전" value={stage} display={epicNames[stage] ?? "안 함"}
        options={[[1, "1단계 (5배)", price(1)], [2, "2단계 (9배)", price(2)], [0, "무료"], [-1, "안 함"]]}
        pick={n => edit(n < 0 ? { epic: false } : { epic: true, stage: n })} />
    </div>
    {direct && <div className="directHours">
      <NumberBox field="quickHours" label="하루 사냥 시간 (0.5시간 단위)" value={s.hunt / 2} min={0} max={max / 2}
        suffix="시간" onSet={(n, group) => hunt(n * 2, group)} />
      <button type="button" className="chip" onClick={() => setDirect(false)}>닫기</button>
    </div>}
    <div className="quickTools">
      <Open id="start" data-id="start" aria-label={"계산 시작일 " + koDate(s.date) + " " + s.time}>
        <Icon name="cal" size={15} />{md(s.date)} {weekDay(s.date)}부터
      </Open>
      <button className="quickBurn" type="button" role="switch" aria-label="버닝 BEYOND MAX" aria-checked={s.burning}
        onClick={() => edit({ burning: !s.burning })}><Icon name="fire" size={16} />버닝 {s.burning ? "켬" : "끔"}</button>
      <button type="button" className="text" onClick={context.showToday}>오늘 이미 한 일<Icon name="right" size={13} /></button>
      {stage > 0 && <div className="weeklyPrice" role="group" aria-label={"에픽 던전 " + epicNames[stage] + " · 현재 레벨 기준 주 " + price(stage)}>
        에픽 던전 {epicNames[stage]} · 주 {price(stage)}
        <button type="button" className="text" onClick={() => edit({ epic: true, stage: 0 })}>무료로</button>
      </div>}
    </div>
  </section>;
}

const parkTimes = s => (100 + s.specialPct) / 100;
function Sunday() {
  const { s, edit } = usePlanner();
  const [opened, setOpened] = useState(false);
  const [taken, setTaken] = useState([]);
  const length = dayNumber(MISSION_END) - dayNumber(s.date);
  const sundays = Array.from({ length: length + 1 }, (_, i) => addDays(s.date, i)).filter(isSunday);
  if (!sundays.length) return null;
  const isSure = day => SUNDAY_PARK.confirmed.includes(day);
  const sure = s.special.filter(isSure), guess = s.special.filter(day => !isSure(day));
  const usual = sundayParkDays(s.date);
  const remaining = taken.filter(day => day >= s.date);
  const restore = remaining.length ? remaining : usual.filter(day => !isSure(day));
  function choose(list) {
    const special = [...new Set(list)].sort();
    edit({ special, specialAuto: special.join() === usual.join() });
  }
  const summary = [sure.length && sure.map(md).join("·") + " 확정", guess.length && guess.map(md).join("·") + " 예상"].filter(Boolean).join(", ");
  function guesses() {
    if (guess.length) { setTaken(guess); choose(sure); }
    else choose([...sure, ...restore]);
  }
  return <div className="sundayBox">
    <div className="sundayHead"><span><b><Icon name="spark" size={15} />선데이 메이플 몬파 {fmt(parkTimes(s), 1)}배</b>
      <small>{summary || "넣지 않음"}</small></span>
      <button type="button" className="text" aria-expanded={opened} onClick={() => setOpened(!opened)}>
        {opened ? "접기" : "날짜 바꾸기"}<Icon name="down" size={13} /></button></div>
    {opened && <>
      <p>4배로 열리는 날을 누르세요. 다시 누르면 빠집니다.</p>
      <div className="sundayDays">{sundays.map(day => <button type="button" key={day} data-sunday={day} aria-pressed={s.special.includes(day)}
        onClick={() => choose(s.special.includes(day) ? s.special.filter(d => d !== day) : [...s.special, day])}>
        {md(day)}{isSure(day) && <small>확정</small>}</button>)}</div>
      {(guess.length > 0 || restore.length > 0) &&
        <button type="button" className="softBtn" onClick={guesses}>{guess.length ? "예상한 날 모두 빼기" : "3주마다 예상으로 넣기"}</button>}
    </>}
  </div>;
}

function Habit({ source, title, note, id, children, short = false }) {
  return <div className={"habit" + (short ? " short" : "")} data-habit={source}>
    <div className="habitName"><Picture source={source} size={24} /><span><b>{title}</b>{note && <small>{note}</small>}</span>
      {id && <Open id={id} className="habitMore" aria-label={title + " 자세한 설정"}><span>설정</span><Icon name="right" size={13} /></Open>}</div>
    {children}
  </div>;
}

function Hunting() {
  const { s, edit } = usePlanner();
  const [direct, setDirect] = useState(false);
  const usual = [[0, "없음"], [1, "30분"], [2, "1시간"], [4, "2시간"]];
  const custom = !usual.some(([n]) => n === s.hunt);
  const max = 48 - s.snowHours * 2;
  const set = (hunt, group) => edit({ hunt, lastHunt: hunt || s.lastHunt }, group);
  return <>
    <Habit source="hunt" title="하루 사냥" note="일퀘·던전 시간은 빼고" id="hunt">
      <Choices label="하루 사냥" current={custom || direct ? "other" : s.hunt}
        options={[...usual.map(([n, name]) => [n, name, n > max]), ["other", custom ? s.hunt / 2 + "시간" : "직접"]]}
        onPick={n => { setDirect(n === "other" && !direct); if (n !== "other") set(n); }} />
    </Habit>
    {direct && <div className="habitExtra hours">
      <NumberBox field="hours" label="하루 몇 시간" value={s.hunt / 2} min={0} max={max / 2} suffix="시간" onSet={(n, group) => set(n * 2, group)} />
      <button type="button" className="softBtn" disabled={s.hunt <= 0} onClick={() => set(s.hunt - 1)}>30분 빼기</button>
      <button type="button" className="softBtn" disabled={s.hunt >= max} onClick={() => set(s.hunt + 1)}>30분 더하기</button>
      <small>0.5시간이 30분입니다</small>
    </div>}
  </>;
}

function Parking() {
  const { s, edit, open, days } = usePlanner();
  const now = s.parkOn ? s.park + "-" + s.sunday : "0-0";
  const known = ["0-0", "2-2", "2-7", "7-7"].includes(now);
  const today = days[0];
  const quest = days.find(d => d.week === today.week && d.quantities.extremePark);
  const reached = s.weekPark >= 5 || s.questDone;
  const paid = today.park?.paid ?? 0;
  function pick(value) {
    if (value === "other") return open("park");
    if (value === "0-0") return edit({ parkOn: false });
    const [park, sunday] = value.split("-").map(Number);
    edit({ parkOn: true, park, sunday });
  }
  return <>
    <Habit source="park" title="몬스터파크" id="park">
      <Choices label="몬스터파크 하루 판수" current={known ? now : "other"} onPick={pick}
        options={[["0-0", "없음"], ["2-2", "매일 2판"], ["2-7", "월~토 2·일 7"], ["7-7", "매일 7판"],
          ...(known ? [] : [["other", s.park + " · 일 " + s.sunday + "판"]])]} />
    </Habit>
    {s.parkOn && <div className="habitExtra lineNote">
      <span>몬스터파크 주간 퀘스트{quest ? " · " + md(quest.date) + " 받음 예정" : s.questDone ? " · 이번 주 받음" : " · 주 5판을 채우면"}</span>
      {reached ? <button type="button" className="text" aria-pressed={s.questDone} onClick={() => edit({ questDone: !s.questDone })}>
        {s.questDone ? "아직 안 받음으로" : "이미 받음"}</button> :
        paid > 0 && <span>오늘 유료 {paid}판 {mp(paid * PARK.paidPrice)}</span>}
    </div>}
    {s.parkOn && s.sunday > 0 && <Sunday />}
  </>;
}

function Passes() {
  const { s, edit } = usePlanner();
  const opened = s.late ? s.passLevel : passLevel(s.date);
  return <>
    <Habit source="pass" title="패스" id="pass">
      <Choices label="챌린저스 패스" current={s.pass} options={[[0, "없음"], [1, "무료"], [2, "EXP"], [3, "프리미엄"]]}
        onPick={pass => edit({ pass, lastPass: pass || s.lastPass, paidOn: s.date })} />
    </Habit>
    {s.pass > 0 && <div className="habitExtra lineNote"><span>지금 {opened}단계까지 열린 것으로 계산합니다</span>
      <Open id="pass" className="text">단계 고치기<Icon name="right" size={13} /></Open></div>}
    {opened > 0 && [["claimExp", "EXP 보상", 2], ["claimPremium", "프리미엄 보상", 3]].filter(([, , need]) => s.pass >= need).map(([key, label]) => {
      const got = s[key] > 0;
      return <div className="habitExtra claimed" key={key}><span>{label}</span>
        <Choices label={label} current={got} options={[[false, "아직 안 받음"], [true, (s[key] || opened) + "단계까지 받음"]]}
          onPick={next => { if (next !== got) edit({ [key]: next ? opened : 0 }); }} />
      </div>;
    })}
  </>;
}

function Done() {
  const { s, edit } = usePlanner();
  const runs = s.parkOn ? todayRuns(s) : 0;
  const park = runs > 0 && s.donePark >= runs;
  function togglePark() {
    const donePark = park ? 0 : runs;
    const weekPark = Math.min(49, Math.max(0, s.weekPark - s.donePark) + donePark);
    const freeBefore = park ? s.freeBefore : Math.min(2, s.freeLeft + s.donePark);
    edit({ donePark, weekPark, freeBefore, freeLeft: park ? freeBefore : Math.max(0, s.freeLeft - (donePark - s.donePark)),
      ...(weekPark < 5 && s.questDone && s.weekPark >= 5 ? { questDone: false } : {}) });
  }
  const mark = (on, label, onClick, disabled) => <button type="button" className="doneMark" aria-pressed={on} disabled={disabled} onClick={onClick}>
    <i aria-hidden="true">{on && <Icon name="check" size={12} />}</i>{label}</button>;
  return <div className="doneLine"><b>오늘 이미 한 일</b>
    <div>{mark(park, "몬파 " + (runs || 0) + "판", togglePark, !runs)}
      {mark(s.dailyDone, "일퀘", () => edit({ dailyDone: !s.dailyDone }), !s.daily)}
      <Open id="today" className="text">더 있어요<Icon name="right" size={13} /></Open></div>
  </div>;
}

function piggyBankNote(s) {
  if (s.date > PIGGY_BANK.acquireThrough) return "새벽 2시 전 · 보유분만";
  const until = md(PIGGY_BANK.acquireThrough) + "까지";
  if (!s.pigDaily) return until;
  if (s.pigMode === "owned") return "보유분만";
  if (s.pigMode === "entry") return until + " · 첫 응모 1개";
  const tickets = s.pigDaily - (s.pigMode === "both" ? 1 : 0);
  return until + (tickets ? " · 교환권 하루 " + tickets + "장" : "");
}

export function Habits() {
  const { s, edit } = usePlanner();
  const banking = s.date + "T" + s.time < PIGGY_BANK.expiresAt.slice(0, 16);
  const coins = s.pigDaily;
  const row = (source, title, note, id, active, patch) => <Habit source={source} title={title} note={note} id={id} short>
    <Toggle label={title} active={active} onClick={() => edit(patch)} /></Habit>;
  return <section className="panel card habits" aria-label="평소 일과">
    <div className="cardHead"><h2>평소 일과</h2><small>누르면 바로 계산됩니다</small></div>
    <Hunting />
    <Parking />
    {banking && <Habit source="piggyBank" title="저금통" note={piggyBankNote(s)} id="item:piggyBank">
      <Choices label="저금통 하루 개수" current={coins} options={[[0, "없음"], [1, "1개"], [2, "2개"], [3, "3개"]]}
        onPick={n => edit(pigPatch(s, n))} />
    </Habit>}
    <Passes />
    {row("grandis", "그란디스 일퀘", "매일", "grandis", s.daily, { daily: !s.daily })}
    {row("epicDungeon", "에픽 던전", "주 1회 · " + epicNames[s.stage], "epicDungeon", s.epic, { epic: !s.epic })}
    {s.date <= WINTER_END && row("whiteArcus", "출석 보상", "받은 횟수 " + s.attended + "회", "whiteArcus", s.attend, { attend: !s.attend })}
    <Done />
  </section>;
}

export function Bag() {
  const { s, edit, units } = usePlanner();
  const gain = { blueberry: ["1장", units.amounts.blueberry], adv: ["1,000장", units.amounts.adv && units.amounts.adv * 1000] };
  const others = Object.fromEntries(Object.entries(s.bag).filter(([key, n]) => n && !gain[key]));
  return <section className="panel card" id="bag" aria-label="가진 보상">
    <div className="cardHead"><h2>가진 보상</h2><Go tab={1}>다른 물품 넣기<Icon name="right" size={13} /></Go></div>
    <div className="bagPair">{Object.entries(gain).map(([key, [unit, amount]]) => <div key={key}>
      <NumberBox field={"bag." + key} label={<><Picture source={key} size={20} />{names[key]}</>} value={s.bag[key]} min={0} max={ITEM_LIMITS[key]}
        suffix="장" onSet={(n, group) => edit(b => withItem(b, key, n), group)} />
      <small>{unit}에 {amount ? plus(atLevel(s.level, amount)) : "경험치 입력 필요"}</small>
    </div>)}</div>
    {Object.keys(others).length > 0 && <p className="bagOthers">{listItems(others)}</p>}
    {Object.values(s.bag).some(Boolean) && <Open id="inventory" className="text">가진 보상만 쓰면 몇 레벨?<Icon name="right" size={13} /></Open>}
  </section>;
}

const levelUps = (level, burning) => {
  let n = 0;
  while (level < 280) { level += burning ? 2 : 1; n++; }
  return n;
};
function DecemberTime({ early, data }) {
  const { s } = usePlanner();
  const left = data && !data.reached ? levelUps(data.level, s.burning) : 0;
  return <Open id="dec" className="decTime">
    <small>{early ? "새벽 2시 전 · 크림슨" : "밤 · 검은 마법사"}</small>
    <b data-result={early ? "early" : "night"}>{data ? point(data) : "마감 지남"}</b>
    {data && <em className={data.reached ? "yes" : ""}>{data.reached ? "280 달성" :
      left > 1 ? "280까지 레벨업 " + left + "번" : "280까지 " + (data.missingPercent < .01 ? "0.01% 미만" : pct(data.missingPercent))}</em>}
    {!early && data && s.pass >= 2 && <small>패스 {data.passLevel}단계 기준</small>}
  </Open>;
}

function Why() {
  const { s, days, plan, edit } = usePlanner();
  const { target, firstHit, seasonEnd, shortfall } = plan;
  if (target.days === 0) return <section className="panel card why"><p>시작할 때 이미 {s.goal}레벨입니다. 목표 레벨을 올려 보세요.</p></section>;
  const day = days.find(d => d.date === target.date) ?? days.at(-1);
  const hit = target.date ? day.steps.findIndex(step => step.after.level >= s.goal) : -1;
  const last = day.steps[hit];
  const line = (label, value, strong) => <div className={"dataPair" + (strong ? " strong" : "")}><span>{label}</span><b>{value}</b></div>;
  return <section className="panel card why" id="why" aria-label="계산 과정">
    <div className="cardHead"><h2>{target.date ? md(target.date) + "에 " + s.goal + "레벨이 되는 과정" : "3월 17일까지 모으면"}</h2></div>
    {line(md(s.date) + " 시작", point({ level: s.level, percent: s.exp }))}
    {day.date !== s.date && line(md(addDays(day.date, -1)) + " 밤", point(day.before))}
    {last && line(md(day.date) + " " + names[firstHit.source] + (last.source === "sauna" ? " " + seconds(last.quantity * 5) : " " + quantity(last.source, last.quantity)) + " 뒤",
      point(firstHit), true)}
    {line(md(day.date) + " 밤", point(day))}
    {!target.date && line(s.goal + "레벨까지", raw(shortfall.missingExp) + " 부족", true)}
    <div className="actions">
      {!target.date && seasonEnd.level > s.level && <button type="button" className="softBtn" onClick={() => edit({ goal: seasonEnd.level, autoGoal: false })}>
        목표를 {seasonEnd.level}레벨로</button>}
      <Open id={"day:" + day.date} className="softBtn">{md(day.date)} 하루 내역</Open><Go tab={2} className="softBtn">날짜별로 보기</Go></div>
  </section>;
}

export function December() {
  const { plan: { dec31 }, s } = usePlanner();
  if (!dec31) return null;
  const ready = s.use.supply && s.firstSupply;
  const weekly = s.use.supply && s.supply;
  const label = weekly ? (ready ? fmt(ready) + "장 + " : "") + "주 " + fmt(weekly) + "장" :
    ready ? "쌓인 " + fmt(ready) + "장" : "보상 넣기";
  return <div id="december" className={s.date === dec31.date ? "inWeek" : ""}>
    <div className="decHeading">
      <h3>12월 31일 (목) <span>· 3주차 시작</span></h3>
      <Open id="supply" className="text supplyLink">서플라이 {label} ›</Open>
    </div>
    <DecemberTime early data={dec31.before02} /><DecemberTime data={dec31.byMidnight} />
  </div>;
}

export function Outcome() {
  const context = usePlanner();
  const { s, plan, change, why, setWhy } = context;
  const { target, seasonEnd } = plan;
  const alt = s.goal === 280 ? 285 : 280;
  const next = s.level < alt ? firstArrival(context, alt) : null;
  return <>
    <section className="outcome resultStrip" aria-label="예상 결과" id="hero">
      <div aria-hidden="true" className="scene" dangerouslySetInnerHTML={{ __html: scenery }} />
      <button type="button" className="stripButton" aria-expanded={why} onClick={() => setWhy(!why)}>
        <span><small><span className="wideDate">Lv.</span>{s.goal} 도달{target.days > 0 && " · " + target.days + "일째"}</small>
          <b className="outcomeDate" data-result="arrival">{target.days > 0 ? <>
            <span className="wideDate">{koDate(target.date)}</span><span className="shortDate">{md(target.date)}</span> {weekDay(target.date)}
          </> : arrivalText(target)}</b></span>
        <span><small>3/17 마감</small><b data-result="season">{point(seasonEnd)}</b></span>
        <span><small>{target.date ? "목표까지" : "마감까지"} 메포{s.pass >= 2 && <span className="wideDate"> · 캐시 별도</span>}</small>
          <b data-result="cost">{fmt(cost(plan))}</b></span>
        <Icon name="down" size={16} />
      </button>
      {(change || !s.burning) && <div className="resultNote" role="status">{!s.burning && <span>버닝 없이</span>}{change}</div>}
    </section>
    {why && <><Why />{next?.date && <Open id="result" className="text">{alt} 도달일 · {md(next.date)}</Open>}</>}
  </>;
}

const better = (now, next) => next.target.date ? !now.target.date || next.target.date < now.target.date :
  !now.target.date && (next.seasonEnd.level > now.seasonEnd.level ||
    (next.seasonEnd.level === now.seasonEnd.level && next.seasonEnd.exp > now.seasonEnd.exp));
/** 지금 일과에서 하나만 바꿨을 때 실제로 빨라지는 것만 보여 준다. */
export function Faster() {
  const { s, plan, edit } = usePlanner();
  const rows = useMemo(() => {
    const offer = suggestion({ s, plan });
    const parks = parkPaths(s).filter(r => !r.current && r.label !== "매일 2판")
      .map(r => ({ ...r, label: "몬파 " + r.label, extra: r.cost - cost(plan) }))
      .filter(r => r.target.date || r.extra <= 0);
    return [...(offer ? [offer] : []), ...parks].filter(r => better(plan, r));
  }, [s, plan]);
  if (plan.target.days === 0) return null;
  return <section className="panel card" id="faster" aria-label="더 빨리 찍으려면">
    <div className="cardHead"><h2>더 빨리 찍으려면</h2><Go tab={3}>비용 비교<Icon name="right" size={13} /></Go></div>
    {rows.map(r => <div className="fasterRow" key={r.label}>
      <span><b>{r.label}</b><small>{r.extra ? (r.extra < 0 ? "−" : "+") + mp(Math.abs(r.extra)) : "추가 비용 없음"}</small></span>
      <span><b className="purple">{r.target.date ? md(r.target.date) + " " + weekDay(r.target.date) : point(r.seasonEnd)}</b>
        <small>{!r.target.date ? "3/17 예상" : plan.target.date ? plan.target.days - r.target.days + "일 빨라짐" : "목표 달성"}</small></span>
      <button type="button" className="chip" aria-label={r.label + " 적용"} onClick={() => edit(r.patch)}>적용</button>
    </div>)}
    {!rows.length && <p className="helper">일과를 하나만 바꿔서는 날짜가 당겨지지 않습니다.</p>}
    <Open id="minimum" className="text">3/17까지 {s.goal}레벨에 필요한 하루 사냥 시간<Icon name="right" size={13} /></Open>
  </section>;
}

/** 큰 결과가 화면 밖으로 나가면 위에 따라붙는다. */
export function LiveBar({ undo }) {
  const { s, plan, change } = usePlanner();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const look = () => setShown((document.getElementById("hero")?.querySelector(".outcomeDate")?.getBoundingClientRect().bottom ?? 1) < 0);
    look();
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("resize", look);
    return () => { window.removeEventListener("scroll", look); window.removeEventListener("resize", look); };
  }, []);
  if (!shown) return null;
  // 12/31 은 새벽 2시 마감이 따로 있어, 그 뒤에야 닿거나 이미 2시가 지났으면 밤이라고 적는다.
  const { target, dec31 } = plan;
  const late = target.days > 0 && target.date === dec31?.date && !(dec31.before02?.level >= s.goal);
  return <div className="liveBar" role="region" aria-label="지금 결과"><div>
    <button type="button" className="liveDate" aria-label="결과로 올라가기" onClick={() => window.scrollTo({ top: 0 })}>
      <small>Lv.{s.goal}</small><b>{arrivalText(target)}{late && " 밤"}</b></button>
    <span>{change || "마감 " + point(plan.seasonEnd)}</span>
    {change && <button type="button" onClick={undo}><Icon name="undo" size={15} />취소</button>}
  </div></div>;
}

export const stamp = (s, plan) => ({ date: plan.target.date, days: plan.target.days, goal: s.goal, start: s.date, end: point(plan.seasonEnd) });
export function changeText(now, last) {
  if (!last || last.start !== now.start) return "";
  if (last.goal !== now.goal) return "";
  if (!now.date) return last.date ? md(last.date) + " → 시즌 내 미달" : last.end === now.end ? "그대로" : "마감 " + last.end + " → " + now.end;
  if (!last.date) return "시즌 안에 달성";
  const diff = now.days - last.days;
  return diff ? md(last.date) + " → " + md(now.date) + " · " + Math.abs(diff) + "일 " + (diff > 0 ? "늦어짐" : "빨라짐") : md(now.date) + " 그대로";
}
