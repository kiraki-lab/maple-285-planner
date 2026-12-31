"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { assetUrl } from "../asset-url";
import { weekOf } from "../../lib/challengers-calendar.mjs";
import { MISSION_END } from "../../lib/challengers-s5-data.mjs";
import { kstToday } from "../../lib/challengers-saved.mjs";
import {
  changeLevel, changeStart, editInput, initialInput, linkedPosition, mergeInputChanges, readInput, restoreFields,
  needsClockRefresh, sameInput, savedBefore, STORAGE_KEY, todayInput, writeInput,
} from "./exp-input.mjs";
import { calculate } from "./exp-model.mjs";
import { Icon, PlannerContext, tabs, usePlanner } from "./exp-ui";
import { Details } from "./exp-details";
import { Bag, changeText, Character, December, Faster, Habits, LiveBar, Outcome, stamp } from "./exp-home";
import { Routine } from "./exp-routine";
import { Rewards } from "./exp-rewards";
import { WeekPlan, Weeks } from "./exp-weeks";
import { Costs } from "./exp-costs";
import { Settings } from "./exp-dialog";
import { Liberation } from "./exp-liberation";

const panels = [Routine, Rewards, Weeks, Costs];

function Title({ undo, reset, canUndo, ended }) {
  const { s } = usePlanner();
  return <>
    <header>
      <a className="brand" href={assetUrl("/")} aria-label="MAPLE EXP PLANNER">
        <span className="logo" aria-hidden="true"><svg viewBox="0 0 32 32">
          <path fill="#bba8ff" d="M5 24V10l4-4 7 9 7-9 4 4v14h-5V15l-6 8-6-8v9z" /><path fill="#fff8cd" d="M25 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" />
        </svg></span> MAPLE EXP PLANNER
      </a>
      <div className="topButtons">
        {/* 주소가 이미 #liberation 이면 hashchange 가 나지 않아 직접 알린다. */}
        <a href="#liberation" onClick={() => {
          if (window.location.hash === "#liberation") window.dispatchEvent(new Event("hashchange"));
        }}>해방 계산기</a>
        <a href="https://kiraki-lab.github.io/kiraki-spec-scanner/challengers/v2/">빌드 계산기</a>
        <button onClick={undo} disabled={!canUndo} aria-label="되돌리기"><Icon name="undo" /><span>되돌리기</span></button>
        <button onClick={reset} aria-label="기본값으로 되돌리기"><Icon name="rot" /><span>기본값</span></button>
      </div>
    </header>
    <div className="titlebar"><h1>챌린저스 월드 <span>경험치 계산기</span></h1><span className="season">시즌 5</span>
      <span className="tail">12월 17일 — 3월 17일 · {weekOf(s.date)}주차</span></div>
    {ended && <p className="lead">시즌 5가 끝나 지난 일정만 계산할 수 있습니다.</p>}
  </>;
}

const storageNotice = "이 브라우저에서는 저장할 수 없어 지금 입력한 값으로만 계산합니다.";

export default function ChallengersPlanner() {
  const [s, setInput] = useState(() => initialInput());
  const [tab, setTab] = useState(0);
  const [dialog, setDialog] = useState("");
  const [notice, setNotice] = useState("");
  const [why, setWhy] = useState(false);
  const [history, setHistory] = useState([]);
  const [undone, setUndone] = useState(false);
  const [restored, setRestored] = useState(false);
  const [ended, setEnded] = useState(false);
  const latest = useRef(s);
  const stored = useRef({ raw: null });
  const tabsRef = useRef(null);
  const settingsRef = useRef(null);
  const toggleBackupRef = useRef(null);
  const justLeft = useRef(false);

  const put = useCallback(next => {
    latest.current = next;
    setInput(next);
  }, []);
  const save = useCallback((old, next) => {
    const storage = window.localStorage;
    const previous = storage.getItem(STORAGE_KEY);
    // 다른 탭이 먼저 저장하고 알림이 아직 오지 않은 경우다.
    if (previous !== null && previous !== stored.current.raw) {
      const first = readInput(storage);
      next = mergeInputChanges(old, first, next);
      old = first;
      setHistory([{ s: first, stamp: null }]);
      toggleBackupRef.current = null;
      put(next);
    }
    writeInput(storage, next);
    stored.current = { raw: JSON.stringify(next), previous, base: old };
  }, [put]);
  useEffect(() => {
    let mounted = true;
    function applyLink(saved, canSave = true) {
      const given = linkedPosition(window.location.hash, saved);
      if (!given) return;
      if (given.level !== saved.level || given.exp !== saved.exp || given.expSet !== saved.expSet) {
        const next = { ...changeLevel(saved, given.level), exp: given.exp, expSet: given.expSet };
        put(next);
        const backup = toggleBackupRef.current;
        setHistory(list => [...list.slice(-59), { s: saved, stamp: null, backup }]);
        setDialog("");
        setUndone(false);
        setNotice(given.expSet || given.exp
          ? "빌드 계산기에 적은 " + given.level + "레벨 " + given.exp + "%로 맞췄습니다."
          : "빌드 계산기의 " + given.level + "레벨을 반영했으니 경험치를 입력해 주세요.");
        if (canSave) {
          try { save(saved, next); } catch { canSave = false; }
        }
      }
      // 저장하지 못한 주소값은 새로고침해도 다시 읽을 수 있도록 둔다.
      if (!canSave) setNotice(storageNotice);
      else window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    function onHashChange() {
      applyLink(latest.current);
    }
    queueMicrotask(() => {
      if (!mounted) return;
      const today = todayInput();
      let saved, previous = false, canSave = true;
      try {
        stored.current = { raw: window.localStorage.getItem(STORAGE_KEY) };
        saved = readInput(window.localStorage, today);
        previous = savedBefore(window.localStorage, today.date);
      } catch {
        saved ??= { ...initialInput(today.date), ...today };
        canSave = false;
      }
      put(saved);
      if (!canSave) setNotice(storageNotice);
      else if (previous) setNotice("지난번 입력을 불러왔습니다. 레벨·경험치와 「오늘 이미 한 일」을 오늘 상태로 맞춰 주세요.");
      applyLink(saved, canSave);
      setEnded(kstToday() > MISSION_END);
      setRestored(true);
    });
    function syncInput(event) {
      if (event.key !== STORAGE_KEY || event.newValue === null) return;
      try {
        const storage = window.localStorage;
        if (event.storageArea !== storage) return;
        const raw = storage.getItem(STORAGE_KEY), last = stored.current;
        let next;
        if (raw === event.newValue) {
          next = readInput(storage);
        } else {
          // 두 탭 모두 같은 값에서 출발해 저장한 뒤에 서로의 알림을 받을 수 있다.
          // 마지막으로 쓴 탭만 같은 출발점의 변경을 한 번 합친다.
          if (!last.base || raw !== last.raw || event.oldValue !== last.previous) return;
          const first = restoreFields(JSON.parse(event.newValue), todayInput());
          next = mergeInputChanges(last.base, first, latest.current);
          if (JSON.stringify(next) === raw) return;
          writeInput(storage, next);
        }
        stored.current = { raw: storage.getItem(STORAGE_KEY) };
        if (JSON.stringify(next) === JSON.stringify(latest.current)) return;
        // 다른 탭의 새 입력을 예전 되돌리기 기록으로 덮어쓰지 않는다.
        put(next);
        setHistory([]);
        toggleBackupRef.current = null;
        setNotice("");
      } catch {
        setNotice(storageNotice);
      }
    }
    function refresh() {
      setEnded(kstToday() > MISSION_END);
      const today = todayInput(), old = latest.current;
      if (!needsClockRefresh(old, today)) return;
      // 날이 바뀌면 어제 상태로 되돌리지 않는다.
      if (old.date !== today.date) setHistory([]);
      put(changeStart(old, today.date, today.time, true, today.observed));
    }
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", syncInput);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", syncInput);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [put, save]);

  const results = useMemo(() => calculate(s), [s]);
  const now = stamp(s, results.plan);
  const change = undone ? "" : changeText(now, history.at(-1)?.stamp);
  function commit(next) {
    const old = latest.current;
    put(next);
    setDialog("");
    try {
      save(old, next);
      setNotice("");
    } catch {
      setNotice(storageNotice);
    }
  }
  // group 이 같은 입력(한 칸에 이어 친 숫자)은 되돌리기 한 번으로 묶는다.
  // backup 은 「모두 끄기」 앞의 일과다. 되돌리면 이 기억도 함께 돌아간다.
  function edit(patch, group, backup) {
    const old = latest.current, kept = toggleBackupRef.current;
    const fields = typeof patch === "function" ? patch(old) : patch;
    const today = todayInput();
    const live = (fields.followToday ?? old.followToday) && (fields.date ?? old.date) === today.date;
    const next = editInput(old, live ? { ...fields, time: today.time, observed: today.observed ?? "" } : fields);
    if (sameInput(next, old)) { setDialog(""); return; }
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
    commit(old.followToday ? changeStart(old, today.date, today.time, true, today.observed) : old);
  }
  function reset() {
    const today = todayInput();
    edit({ ...initialInput(today.date), ...today }, null, null);
    setTab(0);
    setWhy(false);
  }
  function showToday() {
    const header = document.querySelector(".currentWeek .weekToggle");
    if (header?.getAttribute("aria-expanded") === "false") header.click();
    requestAnimationFrame(() => {
      const today = document.getElementById("firstPlanDay");
      today?.scrollIntoView({ block: "start" });
      today?.querySelector("button")?.focus({ preventScroll: true });
    });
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
  return <PlannerContext.Provider value={{ ...results, edit, rollback, undo, showToday, open: setDialog, jump, toggleBackupRef, change, why, setWhy }}>
    <div className="exp-screen" data-ready={restored}>
      <div className="wrap">
        <Title undo={pressUndo} reset={reset} canUndo={history.length > 0} ended={ended} />
        <main>
          {notice && <p className="note sand" role="status">{notice}</p>}
          <div className="planFirst">
            <Character />
            <Outcome />
            <WeekPlan december={<December />} onSettings={() => {
              const settings = settingsRef.current;
              settings.open = true;
              settings.querySelector("summary").focus({ preventScroll: true });
              settings.scrollIntoView({ block: "start" });
            }} />
            <details className="planSettings" ref={settingsRef}>
              <summary>세부 설정</summary>
              <div className="board">
                <div className="boardMain"><Habits /></div>
                <div className="boardSide"><Bag /><Faster /></div>
              </div>
            </details>
            <Liberation ready={restored} />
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
