"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { assetUrl } from "../asset-url";
import { weekOf } from "../../lib/challengers-calendar.mjs";
import {
  changeLevel, changeStart, editInput, initialInput, linkedPosition, readInput, savedBefore, todayInput, writeInput,
} from "./exp-input.mjs";
import { calculate } from "./exp-model.mjs";
import { Icon, PlannerContext, tabs, usePlanner } from "./exp-ui";
import { Details } from "./exp-details";
import { Bag, changeText, Character, Faster, Habits, LiveBar, Outcome, stamp } from "./exp-home";
import { Routine } from "./exp-routine";
import { Rewards } from "./exp-rewards";
import { Weeks } from "./exp-weeks";
import { Costs } from "./exp-costs";
import { Settings } from "./exp-dialog";

const panels = [Routine, Rewards, Weeks, Costs];

function Title({ undo, reset, canUndo }) {
  const { s } = usePlanner();
  return <>
    <header>
      <a className="brand" href={assetUrl("/")} aria-label="MAPLE EXP PLANNER">
        <span className="logo" aria-hidden="true"><svg viewBox="0 0 32 32">
          <path fill="#bba8ff" d="M5 24V10l4-4 7 9 7-9 4 4v14h-5V15l-6 8-6-8v9z" /><path fill="#fff8cd" d="M25 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" />
        </svg></span> MAPLE EXP PLANNER
      </a>
      <div className="topButtons">
        <a href="https://kiraki-lab.github.io/kiraki-spec-scanner/challengers/v2/">빌드 계산기</a>
        <button onClick={undo} disabled={!canUndo} aria-label="되돌리기"><Icon name="undo" /><span>되돌리기</span></button>
        <button onClick={reset} aria-label="기본값으로 되돌리기"><Icon name="rot" /><span>기본값</span></button>
      </div>
    </header>
    <div className="titlebar"><h1>챌린저스 월드 <span>경험치 계산기</span></h1><span className="season">시즌 5</span>
      <span className="tail">12월 17일 — 3월 17일 · {weekOf(s.date)}주차</span></div>
    <p className="lead">레벨과 하루 일과를 고르면 목표 레벨을 찍는 날이 바로 나옵니다.</p>
  </>;
}

const storageNotice = "이 브라우저에서는 저장할 수 없어요. 지금 입력한 값으로 계속 계산할 수 있습니다.";

export default function ChallengersPlanner() {
  const [s, setInput] = useState(() => initialInput());
  const [tab, setTab] = useState(0);
  const [dialog, setDialog] = useState("");
  const [notice, setNotice] = useState("");
  const [why, setWhy] = useState(false);
  const [history, setHistory] = useState([]);
  const [undone, setUndone] = useState(false);
  const [restored, setRestored] = useState(false);
  const latest = useRef(s);
  const tabsRef = useRef(null);
  const toggleBackupRef = useRef(null);
  const justLeft = useRef(false);

  function put(next) {
    latest.current = next;
    setInput(next);
  }
  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => {
      if (!mounted) return;
      const today = todayInput();
      try {
        const saved = readInput(window.localStorage, today);
        const given = linkedPosition(window.location.hash, saved);
        if (given) window.history.replaceState(null, "", window.location.pathname + window.location.search);
        if (given && (given.level !== saved.level || given.exp !== saved.exp || given.expSet !== saved.expSet)) {
          const next = { ...changeLevel(saved, given.level), exp: given.exp, expSet: given.expSet };
          put(next);
          setHistory([{ s: saved, stamp: null }]);
          setNotice("빌드 계산기에 적은 " + given.level + "레벨" + (given.exp ? " " + given.exp + "%로 맞췄습니다." : "로 맞췄습니다. 경험치도 적어 주세요."));
          writeInput(window.localStorage, next);
        } else {
          put(saved);
          if (savedBefore(window.localStorage, today.date))
            setNotice("지난번 입력을 불러왔습니다. 레벨·경험치와 「오늘 이미 한 일」을 오늘 상태로 맞춰 주세요.");
        }
      } catch {
        setNotice(storageNotice);
        put({ ...initialInput(today.date), time: today.time });
      }
      setRestored(true);
    });
    function refresh() {
      const today = todayInput(), old = latest.current;
      if (!old.followToday || (old.date === today.date && old.time === today.time)) return;
      // 날이 바뀌면 어제 상태로 되돌리지 않는다.
      if (old.date !== today.date) setHistory([]);
      put(changeStart(old, today.date, today.time, true));
    }
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const results = useMemo(() => calculate(s), [s]);
  const now = stamp(s, results.plan);
  const change = undone ? "" : changeText(now, history.at(-1)?.stamp);
  function commit(next) {
    put(next);
    setDialog("");
    try {
      writeInput(window.localStorage, next);
      setNotice("");
    } catch {
      setNotice(storageNotice);
    }
  }
  // group 이 같은 입력(한 칸에 이어 친 숫자)은 되돌리기 한 번으로 묶는다.
  // backup 은 「모두 끄기」 앞의 일과다. 되돌리면 이 기억도 함께 돌아간다.
  function edit(patch, group, backup) {
    const old = latest.current, kept = toggleBackupRef.current;
    const next = editInput(old, typeof patch === "function" ? patch(old) : patch);
    if (JSON.stringify(next) === JSON.stringify(old)) { setDialog(""); return; }
    setHistory(list => group && list.at(-1)?.group === group ? list : [...list.slice(-59), { s: old, stamp: now, group, backup: kept }]);
    if (backup !== undefined) toggleBackupRef.current = backup;
    setUndone(false);
    commit(next);
  }
  // 적던 칸을 취소하면 그 칸에서 바뀐 것과 되돌리기 기록을 함께 없앤다.
  // left 는 틀린 수를 둔 채 칸을 떠난 때다. 그 누름이 되돌리기 단추면 앞 칸까지 지우지 않는다.
  function rollback(group, left = false) {
    if (left) { justLeft.current = true; setTimeout(() => { justLeft.current = false; }, 600); }
    if (group && history.at(-1)?.group === group) undo();
  }
  function pressUndo() {
    if (!justLeft.current) undo();
    justLeft.current = false;
  }
  function undo() {
    if (!history.length) return;
    const { s: old, backup } = history.at(-1), today = todayInput();
    toggleBackupRef.current = backup ?? null;
    setHistory(history.slice(0, -1));
    setUndone(true);
    commit(old.followToday ? changeStart(old, today.date, today.time, true) : old);
  }
  function reset() {
    const today = todayInput();
    edit({ ...initialInput(today.date), time: today.time }, null, null);
    setTab(0);
    setWhy(false);
  }
  function jump(index, keyboard = false) {
    setDialog("");
    setTab(index);
    const bar = tabsRef.current;
    const { top } = bar.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight * .7) bar.scrollIntoView({ behavior: "instant" });
    if (keyboard) bar.children[index].focus({ preventScroll: true });
  }
  function keyDown(e) {
    const next = { ArrowRight: (tab + 1) % 4, ArrowLeft: (tab + 3) % 4, Home: 0, End: 3 }[e.key];
    if (next !== undefined) { e.preventDefault(); jump(next, true); }
  }
  const Panel = panels[tab];
  const info = /^(result|average|dec|day:|source:|sum|inventory|spend|minimum|pool|per|help:)/.test(dialog) && dialog !== "decTime";
  return <PlannerContext.Provider value={{ ...results, edit, rollback, open: setDialog, jump, toggleBackupRef, change, why, setWhy }}>
    <div className="exp-screen" data-ready={restored}>
      <div className="wrap">
        <Title undo={pressUndo} reset={reset} canUndo={history.length > 0} />
        <main>
          {notice && <p className="note sand" role="status">{notice}</p>}
          <div className="board">
            <div className="boardSide"><Outcome /><Bag /><Faster /></div>
            <div className="boardMain"><Character /><Habits /></div>
          </div>
          <div className="tabbar" ref={tabsRef} role="tablist" aria-label="계산기 메뉴" onKeyDown={keyDown}>
            {tabs.map(([icon, title], i) => <button key={icon} id={"tab" + i} role="tab" aria-selected={tab === i}
              aria-controls="view" tabIndex={tab === i ? 0 : -1} onClick={() => jump(i)}>
              <Icon name={icon} size={18} />{title}
            </button>)}
          </div>
          <section id="view" role="tabpanel" aria-labelledby={"tab" + tab}><Panel /></section>
        </main>
        <footer><span>MAPLE EXP PLANNER</span><span>챌린저스 월드 · 시즌 5</span></footer>
      </div>
      {!dialog && <LiveBar undo={pressUndo} />}
      {dialog && (info ? <Details key={dialog} id={dialog} /> : <Settings key={dialog + s.date} id={dialog} />)}
    </div>
  </PlannerContext.Provider>;
}
