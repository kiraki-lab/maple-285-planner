import { useRef, useState } from "react";
import { carryItems, dailyLimits, editCount, setDayEdit, weeklyItems } from "../../lib/challengers-exp-edits.mjs";
import { PIGGY_BANK } from "../../lib/challengers-exp-sources.mjs";
import { weekOf } from "../../lib/challengers-calendar.mjs";
import { editInput, todayInput } from "./exp-input.mjs";
import { displayedGains, md, mp, names, plus, point, quantity, tryPlan, weekDay } from "./exp-model.mjs";
import { togglePatch } from "./exp-routine";
import { Icon, Open, Picture, usePlanner } from "./exp-ui";

// 경험치 기여 순위가 바뀌어도 조각의 순서는 그대로 둔다.
const order = ["hunt", "park", "grandis", "epicDungeon", "extremePark", "piggyBank",
  "adv", "blueberry", "coupon3x", "coupon4x", "sauna", "booster", "dvaMech", "dvaBomb",
  "potion269", "potion279", "hyperPotion", "frozenCrystal", "frigidCrystal", "saunaBought", "desertSnow"];
const labels = { ...names, grandis: "일일 퀘스트", piggyBank: "저금통", coupon3x: "3배 경험치 쿠폰", coupon4x: "4배 경험치 쿠폰" };
const short = { coupon3x: "3배 쿠폰", coupon4x: "4배 쿠폰", extremePark: "주간 퀘스트", dvaMech: "D.Va 가동",
  adv: "상급 EXP권", potion269: "269 비약", potion279: "279 비약", desertSnow: "함박눈" };
const amount = (day, key) => (key.startsWith("coupon") ? day.used[key] : day.quantities[key]) ?? 0;
const objectName = key => labels[key] + ((labels[key].charCodeAt(labels[key].length - 1) - 44032) % 28 ? "을" : "를");
const unit = key => key === "hunt" ? "분" : quantity(key, 1).slice(1);
const editable = key => dailyLimits[key] > 1;

function reason(s, day, key, n) {
  const first = day.date === s.date;
  if (!Number.isInteger(n) || n < 0) return key === "hunt" ? "사냥은 30분 단위로 입력해 주세요." : "0 이상의 정수를 입력해 주세요.";
  if (!n) return "";
  if (key === "hunt" && first && s.huntDone) return "오늘 이미 한 일에서 사냥 완료를 먼저 해제해 주세요.";
  if (key.startsWith("coupon")) {
    if (s.measured) return "직접 잰 사냥 경험치에는 쿠폰이 포함되어 있습니다.";
    const other = key === "coupon3x" ? "coupon4x" : "coupon3x";
    if (n + amount(day, other) > amount(day, "hunt")) return "3배·4배 쿠폰은 합쳐서 사냥 30분당 1장까지 쓸 수 있습니다.";
  }
  if (key === "blueberry") {
    if (day.before.level >= 285 && !s.after285) return "285레벨 이후 농장 사용이 꺼져 있습니다.";
    if (s.limitFarm && n > s.farmLimit) return "하루 농장 한도는 " + s.farmLimit + "장입니다.";
  }
  if (key === "piggyBank" && day.date > PIGGY_BANK.acquireThrough && n > amount(day, key)) return "저금통 획득 기간이 끝났습니다.";
  if (key === "hunt" && n + 2 * s.snowHours > 48) return "함박눈과 사냥을 합쳐 하루 24시간까지입니다.";
  const max = dailyLimits[key] - (first && key === "park" ? s.donePark : first && key === "piggyBank" ? s.pigUsed : 0);
  if (n > max) return "이 날짜에는 " + quantity(key, max) + "까지 입력할 수 있습니다.";
  if (weeklyItems.includes(key) && day.week === weekOf(s.date) && (key === "epicDungeon" ? s.epicDone : s.questDone)) {
    return "이번 주에 이미 완료했습니다. 세부 설정에서 완료 표시를 확인해 주세요.";
  }
  return "";
}

function AmountEditor({ day, source, save, close, pair }) {
  const { s } = usePlanner();
  const old = amount(day, source);
  const step = source === "adv" ? 100 : source === "hunt" ? 30 : 1;
  const [draft, setDraft] = useState(String(old ? old * (source === "hunt" ? 30 : 1) : step));
  const [carry, setCarry] = useState(false);
  const [error, setError] = useState("");
  const n = draft === "" ? NaN : Number(draft) / (source === "hunt" ? 30 : 1);
  const issue = reason(s, day, source, n);
  const fewer = old > n && carryItems.includes(source);
  const change = next => { setDraft(String(next)); setError(""); };
  function submit(e) {
    e.preventDefault();
    if (issue) return;
    const value = fewer && carry ? { count: n, carry: true } : n;
    const edits = setDayEdit(s.dayEdits, day.date, source, value);
    // 만료 시각, 사냥 외 활동 예약 및 285 도달을 실제 엔진에서 확인한다.
    const today = todayInput();
    const clock = s.followToday && s.date === today.date ? { time: today.time, observed: today.observed ?? "" } : {};
    const row = tryPlan(editInput(s, { ...clock, dayEdits: edits })).ledger.find(d => d.date === day.date);
    if (n && (!row || amount(row, source) !== n)) {
      setError(source === "extremePark" ? "이날까지 몬스터파크 5판을 마쳐야 합니다." :
        "이날 가능한 수량은 " + quantity(source, row ? amount(row, source) : 0) + "입니다. 남은 시간과 사용 조건을 확인해 주세요.");
      return;
    }
    save(source, value);
  }
  return <form className="amountEditor" style={pair} onSubmit={submit} onKeyDown={e => { if (e.key === "Escape") close(); }}>
    <div className="adjustLine"><b>{labels[source]}</b>
      <div className="adjustCount">
        <button type="button" aria-label={step + unit(source) + " 줄이기"} onClick={() => change(Math.max(0, Number(draft) - step))}>−</button>
        <input aria-label={labels[source] + " 수량"} type="number" inputMode="numeric" value={draft} step="any"
          onFocus={e => e.target.select()} onChange={e => change(e.target.value)} /><span>{unit(source)}</span>
        <button type="button" aria-label={step + unit(source) + " 늘리기"} onClick={() => change(Number(draft) + step)}>＋</button>
      </div>
    </div>
    {fewer && <div className="carryChoices"><b>남은 {quantity(source, old - n)}</b>
      <button type="button" aria-pressed={!carry} onClick={() => setCarry(false)}>빼기</button>
      <button type="button" aria-pressed={carry} onClick={() => setCarry(true)}>다음 날부터 쓰기</button>
    </div>}
    {(issue || error) && <p role="alert">{issue || error}</p>}
    <div className="adjustEnd">
      {s.dayEdits[day.date]?.[source] !== undefined &&
        <button type="button" className="text" onClick={() => save(source, undefined)}>자동 계산으로</button>}
      <button type="button" className="text" onClick={close}>취소</button>
      <button className="primary" disabled={!!issue}>적용</button>
    </div>
  </form>;
}

export function DailyRow({ day }) {
  const { s, edit, undo } = usePlanner();
  const [editor, setEditor] = useState("");
  const [notice, setNotice] = useState(null);
  const lastRemoval = useRef(0);
  const savedAmounts = useRef({});
  const panel = useRef(null);
  const date = day.date, first = date === s.date;
  const row = s.dayEdits[date] ?? {};
  const gains = displayedGains(day);
  const present = order.filter(key => amount(day, key) > 0);
  const removed = order.filter(key => row[key] !== undefined && !amount(day, key));
  const addable = order.filter(key => dailyLimits[key] && !amount(day, key) && !removed.includes(key) &&
    !(key === "piggyBank" && date > PIGGY_BANK.acquireThrough));
  function save(key, value) {
    if (value === 0) savedAmounts.current[key] = { value: row[key], time: s.editTimes?.[key] };
    // 시작일 몬파의 원래 계획은 이후 일과나 비용 경로가 바뀌어도 그대로 둔다.
    const stored = first && key === "park" && typeof value === "number" ?
      { count: value, planned: row.park?.planned ?? s.donePark + amount(day, key) } : value;
    const dayEdits = setDayEdit(s.dayEdits, date, key, stored);
    const restore = first && value !== undefined && value !== 0 && editCount(row[key]) === 0 && savedAmounts.current[key];
    edit(restore ? { dayEdits, editTimes: { ...s.editTimes, [key]: restore.time } } : { dayEdits });
    setEditor("");
    setNotice({ key, dayEdits, removed: value === 0, reset: value === undefined });
    requestAnimationFrame(() => {
      const line = panel.current?.querySelector(".dayFeedback");
      if (line && line.getBoundingClientRect().bottom > window.innerHeight - 72) {
        line.scrollIntoView({ block: "nearest" });
      }
    });
  }
  function remove(key, event) {
    // 재배치된 조각 위에서 일어난 더블 클릭과 연속 탭은 한 번만 처리한다.
    if (event.detail && event.timeStamp - lastRemoval.current < 600 && lastRemoval.current) return;
    lastRemoval.current = event.timeStamp;
    save(key, 0);
  }
  function removeAll(key) {
    const patch = key === "extremePark" ? { use: { ...s.use, extremePark: false } } :
      togglePatch(s, key === "dvaMech" ? "dvaHunt" : key, false);
    let dayEdits = s.dayEdits;
    for (const d of Object.keys(dayEdits)) dayEdits = setDayEdit(dayEdits, d, key, undefined);
    edit({ ...patch, dayEdits });
    setNotice(null);
  }
  const active = notice && notice.dayEdits === s.dayEdits && !editor;
  const lineOrder = index => ({ "--pair": Math.floor(index / 2) * 2 });
  const pick = key => {
    setNotice(null);
    setEditor(editor === key ? "" : key);
    if (key !== editor) requestAnimationFrame(() => {
      const box = panel.current?.querySelector(".amountEditor,.addList");
      if (box && (box.getBoundingClientRect().bottom > window.innerHeight - 24 || box.getBoundingClientRect().top < 66)) {
        box.scrollIntoView({ block: "center" });
      }
    });
  };
  const label = key => md(date) + " " + (key === "piggyBank" ? names[key] : labels[key]);
  return <article className={"dailyRow" + (first ? " todayRow" : "")} data-date={date} id={first ? "firstPlanDay" : undefined}>
    <div className="dayTitle">
      <Open id={"day:" + date} className="dateDetail" aria-label={md(date) + " 하루 상세"}>
        <b>{md(date)} {weekDay(date)}</b>{first && <span>{s.followToday ? "오늘" : "시작일"}</span>}<Icon name="right" size={14} />
      </Open>
      <div className="dayResult"><strong>{point(day)}</strong><span>{plus(day.percentGained)}</span></div>
      {day.maplePoints > 0 && <small>{mp(day.maplePoints)}</small>}
    </div>
    <div className="dayWork" ref={panel}>
      {first && <p className="firstHint">이미 한 일과 받은 보상은 ×로 빼 주세요.</p>}
      <div className="dayChips">
        {present.map((key, i) => {
          const count = quantity(key, amount(day, key));
          const details = <>
            <span className="chipName"><Picture source={key} size={18} />
              <span className="fullName">{labels[key]}</span><span className="shortName">{short[key] || labels[key]}</span>
            </span>
            <small>{key.startsWith("coupon") ? "사냥에 포함" : plus(gains[key] ?? 0)}</small>
            <b>{count}</b>
          </>;
          return <div className={"workChip" + (row[key] !== undefined ? " adjusted" : "")} key={key} data-source={key} style={lineOrder(i)}>
            {editable(key) || row[key] !== undefined ?
              <button type="button" className="chipBody" aria-expanded={editor === key}
                aria-label={label(key) + " 수량 고치기"} onClick={() => pick(key)}>{details}</button> :
              <div className="chipBody">{details}</div>}
            <button type="button" className="chipX" aria-label={label(key) + " 빼기"} onClick={e => remove(key, e)}>×</button>
          </div>;
        })}
        {removed.map((key, i) => <button type="button" key={key} style={lineOrder(present.length + i)} className="removedChip" aria-label={label(key) + " 되살리기"}
          onClick={() => save(key, editCount(row[key]) === 0 ? savedAmounts.current[key]?.value : undefined)}><Picture source={key} size={16} /><span>{labels[key]}</span>{" "}
          <b>{editCount(row[key]) > 0 ? "조건 미충족 · 자동으로" : row[key]?.carry ? "이월 취소" : "되살리기"}</b></button>)}
        <button type="button" className="addWork" style={lineOrder(present.length + removed.length)} aria-label={md(date) + " 넣기"} aria-expanded={editor === "add"}
          onClick={() => pick("add")}>＋ 넣기</button>
        {editor && editor !== "add" && <AmountEditor key={editor} day={day} source={editor} save={save}
          close={() => setEditor("")} pair={lineOrder(present.includes(editor) ? present.indexOf(editor) : present.length + removed.length)} />}
      </div>
      {active && <div className="dayFeedback" role="status">
        <span>{md(date)} {objectName(notice.key)} {notice.removed ? "뺐습니다." : notice.reset ? "복구했습니다." : "수정했습니다."}</span>
        <button type="button" className="text" onClick={() => { setNotice(null); undo(); }}>되돌리기</button>
        {notice.removed && <button type="button" className="text" onClick={() => removeAll(notice.key)}>모든 날 빼기</button>}
      </div>}
      {editor === "add" && <div className="addList">
        {addable.map(key => <button type="button" key={key} onClick={() => pick(key)}><Picture source={key} size={17} />{labels[key]}</button>)}
        <button type="button" className="text" onClick={() => setEditor("")}>닫기</button>
      </div>}
    </div>
  </article>;
}
