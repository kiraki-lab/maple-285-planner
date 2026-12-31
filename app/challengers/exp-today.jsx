import { useMemo, useState } from "react";
import { gaugePct, names, point, quantity } from "./exp-model.mjs";
import { Group, Picture, usePlanner } from "./exp-ui";
import { todayDefaults, todayKeys, todayOrder } from "./exp-today-input.mjs";

function Steps({ steps }) {
  return <ol className="todaySteps">{steps.map(({ key, count, before, after, hyperPotion }, index) =>
    <li key={key + index}>
      <span aria-hidden="true">{index + 1}</span>
      <Picture source={key} size={22} />
      <div><b>{names[key]}</b> {quantity(key, count)}
        {hyperPotion && <small>284 비약 1개 포함</small>}
      </div>
      <strong className={after.level > before.level ? "purple" : ""}>
        {after.level > before.level && <span aria-label="레벨 상승">↑ </span>}{point(after)}
      </strong>
    </li>)}</ol>;
}

function CountField({ source, count, max, change }) {
  const [draft, setDraft] = useState(null);
  const valid = value => /^\d+$/.test(value) && Number(value) <= max;
  return <div className="todayCount">
    <label><Picture source={source} size={20} />{names[source]}
      <input type="text" inputMode="numeric" value={draft ?? count}
        aria-label={names[source] + " 오늘 쓸 수량"} aria-invalid={draft !== null && draft !== "" && !valid(draft)}
        onFocus={e => e.target.select()}
        onChange={e => {
          const value = e.target.value;
          setDraft(value);
          if (valid(value) && Number(value) > 0) change(Number(value));
        }}
        onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
        onBlur={() => {
          if (draft === "" || (valid(draft) && !Number(draft))) change(0);
          setDraft(null);
        }} />
      {quantity(source, 1).slice(1)}
    </label>
    <button type="button" className="btn" aria-label={names[source] + " 빼기"} onClick={() => change(0)}>×</button>
    {draft && !valid(draft) && <small role="alert" className="rose">0부터 {quantity(source, max)}까지 입력할 수 있습니다.</small>}
  </div>;
}

function Card({ s, defaults }) {
  const [changes, setChanges] = useState({});
  const result = useMemo(() => todayOrder(s, changes, defaults), [s, changes, defaults]);
  const { start, steps, end, gainPp, counts, max, worst, left } = result;
  const empty = !steps.length;
  const [editing, setEditing] = useState(empty);
  const change = (key, n) => setChanges(old => ({ ...old, [key]: n }));
  const add = todayKeys.filter(key => !counts[key] && max[key]);
  return <section className="panel pad todayUse">
    <Group title="오늘 쓰는 순서" />
    {empty ? <p className="helper">오늘 쓸 보상을 넣으면 순서를 보여 드립니다.</p> : <>
      <div aria-live="polite">
        <div className="todayResult">
          <span>{point(start)}</span><span aria-hidden="true">→</span>
          <strong>Lv.{end.level}{end.level < 300 && " " + gaugePct(end.percent)}</strong>
        </div>
        <p className="todayGain">{gainPp < .005 ? "어떤 순서로 써도 같습니다" :
          "가장 손해 보는 순서보다 +" + gainPp.toFixed(2) + "%p"}</p>
      </div>
      <Steps steps={steps} />
      {end.level === 300 && todayKeys.some(key => left[key] > 0) &&
        <small>남은 수량 · {todayKeys.filter(key => left[key] > 0).map(key => names[key] + " " + quantity(key, left[key])).join(" · ")}</small>}
    </>}
    <details open={editing || empty} onToggle={e => setEditing(e.currentTarget.open)}>
      <summary>수량 바꾸기</summary>
      {todayKeys.filter(key => counts[key]).map(key =>
        <CountField key={key} source={key} count={counts[key]} max={max[key]} change={n => change(key, n)} />)}
      {add.length > 0 && <div className="todayAdd">{add.map(key =>
        <button key={key} type="button" className="btn" onClick={() => change(key, 1)}>
          <Picture source={key} size={18} />{names[key]} 넣기
        </button>)}</div>}
      <button type="button" className="text" onClick={() => setChanges({})}>처음 수량으로</button>
    </details>
    {gainPp >= .005 && <details>
      <summary>가장 손해 보는 순서</summary>
      <Steps steps={worst.steps} />
    </details>}
  </section>;
}

export function TodayOrder() {
  const { s } = usePlanner();
  const defaults = useMemo(() => todayDefaults(s), [s]);
  return <Card key={s.date + JSON.stringify(defaults)} s={s} defaults={defaults} />;
}
