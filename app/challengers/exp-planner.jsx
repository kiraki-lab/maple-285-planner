"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { assetUrl } from "../asset-url";
import { dayNumber, weekOf } from "../../lib/challengers-calendar.mjs";
import { MISSION_END } from "../../lib/challengers-s5-data.mjs";
import {
  changeLevel, changeStart, editInput, initialInput, linkedPosition, readInput, todayInput, usualLevel, writeInput,
} from "./exp-input.mjs";
import { calculate, firstArrival, gaugePct, md, koDate, weekDay, minutes, mp, raw, pct, plus, point, cost } from "./exp-model.mjs";
import { scenery } from "./exp-art.mjs";
import { Go, Icon, Open, PlannerContext, Toggle, tabs, usePlanner } from "./exp-ui";
import { Checkpoints, Details } from "./exp-details";
import { Routine } from "./exp-routine";
import { Rewards } from "./exp-rewards";
import { Weeks } from "./exp-weeks";
import { Costs } from "./exp-costs";
import { Settings } from "./exp-dialog";

const panels = [Routine, Rewards, Weeks, Costs];

function Character() {
  const context = usePlanner();
  const { s, edit } = context;
  const [draft, setDraft] = useState({});
  const [typing, setTyping] = useState(false);
  const level = draft.level ?? String(s.level);
  const exp = draft.exp ?? String(s.exp);
  const valid = (lv, value) => /^\d+$/.test(lv) && Number(lv) >= 260 && Number(lv) <= 299 &&
    /^(?:\d+\.?\d{0,3}|\.\d{1,3})$/.test(value) && Number(value) < 100;
  const invalid = !valid(level, exp);
  function update(key, value) {
    const next = { level, exp, [key]: value };
    setDraft(next);
    if (!valid(next.level, next.exp)) return;
    if (Number(next.level) !== s.level || Number(next.exp) !== s.exp) {
      edit({ ...changeLevel(s, Number(next.level)), exp: Number(next.exp) });
    }
  }
  function leave(e) {
    if (invalid) return;
    if (!e.currentTarget.contains(e.relatedTarget)) setDraft({});
    if (e.target.id === "lv") setTyping(false);
  }
  const levels = Array.from({ length: 41 }, (_, i) => 260 + i);
  function goalLabel(lv) {
    if (lv === s.goal) return lv;
    const { date } = firstArrival(context, lv);
    return lv + " · " + (date ? md(date) : "시즌 뒤");
  }
  const park = !s.parkOn ? "꺼짐" : s.park === s.sunday ? s.park + "판" : s.park + " · 일 " + s.sunday + "판";
  return <section className="panel inputs" aria-label="현재 캐릭터">
    <div className="flex between charHead"><b>내 캐릭터</b>
      <Open id="start" data-id="start" aria-label={"계산 시작일 " + koDate(s.date) + " " + s.time}>
        <Icon name="cal" size={15} />{koDate(s.date)} {weekDay(s.date)}<Icon name="down" size={13} />
      </Open>
    </div>
    <div className="formtop" onBlur={leave} onKeyDown={e => {
      if (e.key === "Escape") { setDraft({}); setTyping(false); }
      if (e.key === "Enter") e.target.blur();
    }}>
      <label>현재 레벨{typing ? <input id="lv" type="number" inputMode="numeric" min="260" max="299" step="1" required autoFocus
        value={level} onFocus={e => e.target.select()} onChange={e => update("level", e.target.value)} /> :
        <select id="level-pick" value={s.level} onChange={e => {
          if (e.target.value === "type") setTyping(true);
          else update("level", e.target.value);
        }}>
          {levels.filter(lv => lv < 300 && (usualLevel(lv) || lv === s.level)).map(lv => <option key={lv} value={lv}>{lv}</option>)}
          <option value="type">직접 입력</option>
        </select>}</label>
      <label>경험치<span className="percentInput"><input id="pct" type="number" inputMode="decimal" aria-label="경험치"
        min="0" max="99.999" step="0.001" required value={exp} onChange={e => update("exp", e.target.value)} /><i aria-hidden="true">%</i></span></label>
      <label>목표 레벨<select id="goal" value={s.goal} onChange={e => edit({ goal: Number(e.target.value), autoGoal: false })}>
        {levels.filter(lv => lv === s.goal || (lv > s.level && usualLevel(lv))).map(lv => <option key={lv} value={lv}>{goalLabel(lv)}</option>)}
      </select></label>
    </div>
    {invalid && <p role="alert" className="error">레벨 260~299, 경험치 0~99.999%를 입력하세요. 결과는 직전 입력 기준입니다.</p>}
    <div className="lineBurn">
      <span className="flex"><Icon name="fire" size={18} />버닝 BEYOND MAX {s.burning && s.level >= 283 && <span className="tag">기존 지정</span>}</span>
      <Toggle label="버닝 BEYOND MAX" active={s.burning} onClick={() => edit({ burning: !s.burning })} />
    </div>
    <div className="quick">
      <Open id="hunt" className="quickOption"><Icon name="sliders" size={15} />하루 사냥 {s.hunt ? minutes(s.hunt * 30) : "없음"}<Icon name="down" size={12} /></Open>
      <Open id="park" className="quickOption">몬파 {park}<Icon name="down" size={12} /></Open>
      <Open id="whiteArcus" className="quickOption">출석 {s.attend ? s.attended + "회" : "안 함"}<Icon name="down" size={12} /></Open>
    </div>
    <Open id="today" className="text status"><span><Icon name="list" />오늘과 이번 주에 이미 한 일</span><Icon name="right" size={15} /></Open>
  </section>;
}

function Result() {
  const { s, plan } = usePlanner();
  const { target, seasonEnd, averageDailyPercent, shortfall } = plan;
  const done = target.days === 0;
  const hit = target.days > 0;
  const title = done ? "현재 목표를 달성했습니다" : hit ? "Lv." + s.goal + " 예상 도달일" : "3월 17일 예상 레벨";
  const badge = done ? "완료" : hit ? target.days === 1 ? "오늘" : target.days + "일째" : "Lv." + s.goal + " 미달";
  const note = done ? "목표 레벨을 더 높게 설정할 수 있어요" :
    hit ? "시즌 마감까지 " + (dayNumber(MISSION_END) - dayNumber(target.date)) + "일 여유" :
    "Lv." + s.goal + "까지 " + raw(shortfall.missingExp) + " 부족";
  const costName = s.pass >= 2 ? "비용 · 캐시 별도" : (done ? "현재" : hit ? "도달일까지" : "마감일까지") + " 비용";
  return <section className="expHero" aria-label="예상 결과" id="hero">
    {/* 시안의 고정 SVG만 삽입한다. 입력과 저장 문자열은 항상 React 텍스트 노드로 표시한다. */}
    <div aria-hidden="true" className="scene" dangerouslySetInnerHTML={{ __html: scenery }} />
    <div className="heroHead">{title}<span className="pill">{badge}</span></div>
    <Open id="result" className="bigNum" data-result="arrival"
      aria-label={title + " " + (hit ? koDate(target.date) + " " + weekDay(target.date) :
        done ? point({ level: s.level, percent: s.exp }) : point(seasonEnd))}>
      {hit ? <>{koDate(target.date)}<span className="dayName">{weekDay(target.date)}</span></> :
        <>Lv.{done ? s.level : seasonEnd.level}<em>{gaugePct(done ? s.exp : seasonEnd.percent)}</em></>}
    </Open>
    <Open id="result" className="heroNote">{note}<Icon name="info" size={14} /></Open>
    <div className="heroBottom">
      <Go tab={2} className=""><small>{hit || done ? "시즌 마감 3/17" : "남은 기간"}</small>
        <b data-result="season">{hit || done ? point(seasonEnd) : (dayNumber(MISSION_END) - dayNumber(s.date) + 1) + "일"}</b></Go>
      <Open id="average" className=""><small>하루 평균</small><b><em data-result="average">{plus(averageDailyPercent)}</em></b></Open>
      <Go tab={3} className=""><small>{costName}</small><b data-result="cost">{mp(cost(plan))}</b></Go>
    </div>
    <span className="sr-only" aria-live="polite">{title} {hit ? koDate(target.date) + " " + badge : point(seasonEnd)} 하루 평균 {pct(averageDailyPercent)}</span>
  </section>;
}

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
  </>;
}

const storageNotice = "이 브라우저에서는 저장할 수 없어요. 지금 입력한 값으로 계속 계산할 수 있습니다.";

export default function ChallengersPlanner() {
  const [s, setInput] = useState(() => initialInput());
  const [tab, setTab] = useState(0);
  const [dialog, setDialog] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [history, setHistory] = useState([]);
  const [restored, setRestored] = useState(false);
  const tabsRef = useRef(null);
  const toggleBackupRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => {
      if (!mounted) return;
      const today = todayInput();
      try {
        const saved = readInput(window.localStorage, today);
        const given = linkedPosition(window.location.hash, saved);
        if (given) window.history.replaceState(null, "", window.location.pathname + window.location.search);
        if (given && (given.level !== saved.level || given.exp !== saved.exp)) {
          const next = { ...changeLevel(saved, given.level), exp: given.exp };
          setInput(next);
          setHistory([saved]);
          setNotice("빌드 계산기에 적은 " + given.level + "레벨" + (given.exp ? " " + given.exp + "%로 맞췄습니다." : "로 맞췄습니다. 경험치도 적어 주세요."));
          writeInput(window.localStorage, next);
        } else setInput(saved);
      } catch {
        setNotice(storageNotice);
        setInput({ ...initialInput(today.date), time: today.time });
      }
      setRestored(true);
    });
    function refresh() {
      const today = todayInput();
      setInput(old => !old.followToday || (old.date === today.date && old.time === today.time) ? old :
        changeStart(old, today.date, today.time, true));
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
  function commit(next, remember = true) {
    if (remember) setHistory(list => [...list.slice(-59), s]);
    setInput(next);
    setDialog("");
    try {
      writeInput(window.localStorage, next);
      setNotice("");
    } catch {
      setNotice(storageNotice);
    }
  }
  function edit(patch) {
    commit(editInput(s, patch));
  }
  function undo() {
    if (!history.length) return;
    setHistory(history.slice(0, -1));
    setRevision(n => n + 1);
    commit(history.at(-1), false);
  }
  function reset() {
    toggleBackupRef.current = null;
    const today = todayInput();
    setRevision(n => n + 1);
    commit({ ...initialInput(today.date), time: today.time });
    setTab(0);
  }
  function jump(index, keyboard = false) {
    setDialog("");
    setTab(index);
    const bar = tabsRef.current;
    if (bar.getBoundingClientRect().top < 0) bar.scrollIntoView({ behavior: "instant" });
    if (keyboard) bar.children[index].focus({ preventScroll: true });
  }
  function keyDown(e) {
    const next = { ArrowRight: (tab + 1) % 4, ArrowLeft: (tab + 3) % 4, Home: 0, End: 3 }[e.key];
    if (next !== undefined) { e.preventDefault(); jump(next, true); }
  }
  const Panel = panels[tab];
  const info = /^(result|average|dec|day:|source:|sum|inventory|spend|minimum|pool|per|help:)/.test(dialog) && dialog !== "decTime";
  return <PlannerContext.Provider value={{ ...results, edit, open: setDialog, jump, toggleBackupRef }}>
    <div className="exp-screen" data-ready={restored}>
      <div className="wrap">
        <Title undo={undo} reset={reset} canUndo={history.length > 0} />
        <main>
          {notice && <p className="note sand" role="status">{notice}</p>}
          <div className="topgrid"><Character key={revision} /><Result /></div>
          <Checkpoints />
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
      {dialog && (info ? <Details key={dialog} id={dialog} /> : <Settings key={dialog} id={dialog} />)}
    </div>
  </PlannerContext.Provider>;
}
