"use client";

import { useEffect, useRef, useState } from "react";
import { assetUrl } from "../asset-url";
import {
  BLACK_MAGE, BOSSES, STAGES, TRACE_LIMIT, compareThisMonth, initialLiberation,
  liberationOnDate, planLiberation, restoreLiberation, traceReward,
} from "../../lib/liberation.mjs";
import { kstToday } from "../../lib/challengers-saved.mjs";
import { fmt, koDate, weekDay } from "../challengers/exp-model.mjs";
import { Icon, Toggle } from "../challengers/exp-ui";
import "./liberation.css";

const storageKey = "maple-challengers-liberation-v1";
const modes = { none: "안 잡음", normal: "노멀", easy: "이지", hard: "하드", chaos: "카오스", extreme: "익스트림" };
const beyond = "4년 넘게 걸림";

function Picture({ id, size = 34 }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt="" width={size} height={size} loading="lazy" src={assetUrl("/liberation-icons/" + id + ".png")} />;
}

function DateText({ day, start, weekday = false }) {
  if (!day) return beyond;
  const year = day.slice(0, 4);
  return <time dateTime={day}>
    {year !== start.slice(0, 4) && <span className="libYear">{year}년 </span>}
    {koDate(day)}{weekday && " " + weekDay(day)}
  </time>;
}

function Result({ plan, comparison, date }) {
  return <div className="libResult" aria-live="polite" aria-atomic="true">
    <div className="libHero">
      <div>
        <div className="libCaption"><Icon name="cal" />해방 날짜</div>
        <strong>{plan.date || plan.weekly || plan.monthly ? <DateText day={plan.date} start={date} weekday /> : "—"}</strong>
      </div>
      <div className="libMilestones">
        {plan.date && <b>{plan.days ? fmt(plan.days) + "일 뒤" : "시작일 당일"}</b>}
        {plan.firstDate && <span>1차 해방 <DateText day={plan.firstDate} start={date} /></span>}
        {!plan.date && !plan.weekly && !plan.monthly && <span>잡는 보스가 없습니다.</span>}
      </div>
      <small>목요일과 1일에 바로 잡을 때</small>
    </div>
    {comparison && <section className="libCompare">
      <h3>{koDate(comparison.deadline)}까지 검은 마법사</h3>
      <div className="libDates">
        <div><span>잡으면</span><b><DateText day={comparison.kill} start={date} /></b></div>
        <div><span>안 잡으면</span><b><DateText day={comparison.skip} start={date} /></b></div>
      </div>
      {comparison.days !== null && <p>{comparison.days === 0 ? "해방 날짜는 같습니다" :
        fmt(comparison.days) + "일 빨라집니다"}</p>}
    </section>}
  </div>;
}

function moveRadio(event) {
  const list = [...event.currentTarget.querySelectorAll('[role="radio"]')];
  const i = list.indexOf(event.target);
  if (i < 0) return;
  const next = { ArrowLeft: i - 1, ArrowUp: i - 1, ArrowRight: i + 1, ArrowDown: i + 1,
    Home: 0, End: list.length - 1 }[event.key];
  if (!Number.isInteger(next)) return;
  event.preventDefault();
  const button = list[(next + list.length) % list.length];
  button.focus();
  button.click();
}

function Choice({ checked, label, select, children }) {
  return <button type="button" role="radio" aria-label={label} aria-checked={checked}
    tabIndex={checked ? 0 : -1} onClick={select}>{children}</button>;
}

// 경험치 입력의 되돌리기와 별도로, 취소하거나 범위를 벗어나면 편집 전 수량으로 복귀한다.
function TraceInput({ value, onChange }) {
  const original = useRef(value);
  const [draft, setDraft] = useState(null);
  function change(e) {
    const text = e.target.value;
    const valid = /^\d+$/.test(text) && Number(text) <= TRACE_LIMIT;
    setDraft({ text, invalid: !valid });
    onChange(valid ? Number(text) : original.current);
  }
  return <div>
    <label className="libTraces">
      <Picture id="trace" size={24} />모은 흔적
      <input type="number" aria-label="모은 흔적" min={0} max={TRACE_LIMIT} step={1} inputMode="numeric"
        aria-invalid={draft?.invalid || undefined} value={draft?.text ?? value}
        onFocus={e => { original.current = value; e.currentTarget.select(); }}
        onChange={change} onBlur={() => setDraft(null)} onKeyDown={e => {
          if (e.key === "Escape") { e.preventDefault(); onChange(original.current); }
          if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
        }} />개
    </label>
    {draft?.invalid && <small role="alert">0~{fmt(TRACE_LIMIT)} 사이의 정수만 입력할 수 있습니다.</small>}
  </div>;
}

function Progress({ input, edit }) {
  return <section className="libCard">
    <h2>지금 상태</h2>
    <div className="libStages" role="radiogroup" aria-label="지금 단계" onKeyDown={moveRadio}>
      {[0, 4].map(offset => <div key={offset}>
        <h3>{offset ? "2차 해방" : "1차 해방"}</h3>
        <div className="libSteps">
          {STAGES.slice(offset, offset + 4).map(stage => <Choice key={stage.key}
            label={stage.name + " 단계 " + fmt(stage.cost) + "개"} checked={input.stage === stage.key}
            select={() => edit({ stage: stage.key })}>
            <Picture id={stage.key} /><b>{stage.name}</b><span>{fmt(stage.cost)}개</span>
          </Choice>)}
        </div>
      </div>)}
    </div>
    <div className="libCurrent">
      <TraceInput value={input.traces} onChange={traces => edit({ traces })} />
      <div className="libPass">
        <Icon name="pass" />제네시스 패스
        <small>흔적 3배 · 3월 17일까지</small>
        <Toggle label="제네시스 패스" active={input.pass} onClick={() => edit({ pass: !input.pass })} />
      </div>
    </div>
  </section>;
}

function BossRow({ boss, value, update, pass, date }) {
  const monthly = boss.key === BLACK_MAGE.key;
  const options = monthly ? { raid: boss.reward } : boss.modes;
  const mode = monthly ? (value.on ? "raid" : "none") : value.mode;
  const done = monthly ? "이번 달 완료" : "이번 주 완료";
  return <div className={"libBoss" + (monthly ? " libMage" : "")}>
    <h3><Picture id={boss.key} />{boss.name}</h3>
    <div className="libModes" role="radiogroup" aria-label={boss.name + " 난이도"} onKeyDown={moveRadio}>
      {Object.entries({ none: 0, ...options }).map(([id, base]) => {
        const amount = fmt(traceReward(base, value.party, pass, date));
        const name = monthly && id === "raid" ? "하드·익스트림" : modes[id];
        return <Choice key={id} label={boss.name + " " + name + (base ? " " + amount + "개" : "")}
          checked={mode === id} select={() => update(monthly ? { on: id !== "none" } : { mode: id })}>
          {name}{base > 0 && <b>{amount}</b>}
        </Choice>;
      })}
    </div>
    <select aria-label={boss.name + " 파티 인원"} value={value.party} disabled={mode === "none"}
      onChange={e => update({ party: Number(e.target.value) })}>
      {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}인</option>)}
    </select>
    <label className="libDone">
      <input type="checkbox" aria-label={boss.name + " " + done} checked={value.done}
        onChange={e => update({ done: e.target.checked })} />{done}
    </label>
  </div>;
}

function Ledger({ plan, date }) {
  return <>
    <p className="libTotals">매주 {fmt(plan.weekly)} · 매달 {fmt(plan.monthly)} · 남은 흔적 {fmt(plan.need)}</p>
    <details className="libLedger">
      <summary>날짜별 흔적</summary>
      {plan.ledger.length ? <table aria-label="날짜별 흔적">
        <thead><tr><th>날짜</th><th>검은 마법사</th><th>획득</th><th>누적</th></tr></thead>
        <tbody>{plan.ledger.map(row => <tr key={row.date}>
          <td><DateText day={row.date} start={date} /></td><td>{row.blackMage ? "포함" : "—"}</td>
          <td>+{fmt(row.gain)}</td><td><b>{fmt(row.total)}</b></td>
        </tr>)}</tbody>
      </table> : <p>{plan.need ? "받을 흔적이 없습니다." : "흔적을 모두 모았습니다."}</p>}
    </details>
  </>;
}

export function LiberationBody({ input, date, edit }) {
  const plan = planLiberation(input, date);
  const comparison = compareThisMonth(input, date);
  return <div className="libBody">
    <Result plan={plan} comparison={comparison} date={date} />
    <Progress input={input} edit={edit} />
    <section className="libCard">
      <h2>잡는 보스</h2>
      <BossRow boss={BLACK_MAGE} value={input.blackMage} pass={input.pass} date={date}
        update={patch => edit({ blackMage: { ...input.blackMage, ...patch } })} />
      {BOSSES.map(boss => {
        const value = input.bosses[boss.key];
        return <BossRow key={boss.key} boss={boss} value={value} pass={input.pass} date={date}
          update={patch => edit({ bosses: { ...input.bosses, [boss.key]: { ...value, ...patch } } })} />;
      })}
      <Ledger plan={plan} date={date} />
    </section>
  </div>;
}

function readSaved() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey));
    if (saved?.input && typeof saved.input === "object" && !Array.isArray(saved.input)) {
      return { date: saved.date, input: restoreLiberation(saved.input) };
    }
  } catch { /* 저장이 막혔거나 이전 값이 깨진 경우에도 계산은 가능하다. */ }
  return null;
}

export default function LiberationPlanner() {
  // 미리 만들어 둔 화면에는 오늘 날짜가 없다. 브라우저에서 날짜와 저장값을 읽은 뒤에 결과를 보인다.
  const [{ date, input, dirty, ready }, setState] = useState(() => ({ date: "2026-12-17", input: initialLiberation() }));
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    function today() {
      setState(current => {
        const next = kstToday(new Date());
        if (current.ready && current.date === next) return current;
        const saved = current.ready ? current : readSaved();
        return saved ? { date: next, input: liberationOnDate(saved.input, saved.date, next), dirty: true, ready: true } :
          { ...current, date: next, ready: true };
      });
    }
    // 화면을 켜 둔 채 날짜가 바뀌면 다시 볼 때 오늘로 맞춘다.
    const frame = window.requestAnimationFrame(today);
    document.addEventListener("visibilitychange", today);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", today);
    };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ date, input }));
    } catch {
      queueMicrotask(() => setBlocked(true));
    }
  }, [date, input, dirty]);

  const edit = patch => setState(current => ({ ...current, input: { ...current.input, ...patch }, dirty: true }));
  return <div className="exp-screen libPage" data-ready={ready === true}>
    <div className="wrap">
      <header>
        <a className="brand" href={assetUrl("/")} aria-label="MAPLE EXP PLANNER">
          <span className="logo" aria-hidden="true"><svg viewBox="0 0 32 32">
            <path fill="#bba8ff" d="M5 24V10l4-4 7 9 7-9 4 4v14h-5V15l-6 8-6-8v9z" /><path fill="#fff8cd" d="M25 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" />
          </svg></span> MAPLE EXP PLANNER
        </a>
        <div className="topButtons">
          <a href={assetUrl("/challengers/")}>경험치 계산기</a>
          <a href="https://kiraki-lab.github.io/kiraki-spec-scanner/challengers/v2/">빌드 계산기</a>
        </div>
      </header>
      <div className="titlebar"><h1>제네시스 무기 <span>해방 계산기</span></h1></div>
      <main>
        {blocked && <p className="note sand" role="status">이 브라우저에서는 저장할 수 없어 지금 입력한 값으로만 계산합니다.</p>}
        <LiberationBody input={input} date={date} edit={edit} />
      </main>
      <footer><span>MAPLE EXP PLANNER</span></footer>
    </div>
  </div>;
}
