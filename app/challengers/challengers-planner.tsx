"use client";

import { useState } from "react";
import { assetUrl } from "../asset-url";
import { addDays, weekOf, weekRange, weeklyProgress } from "@/lib/challengers-calendar.mjs";
import { bossRoute, levelScore, levelTargets, scoreGoal, omissions, coinTotals } from "@/lib/challengers-score.mjs";
import { canEnter, entryLevel, openAt } from "@/lib/challengers-entry.mjs";
import { predictSpeed, predictRoutine } from "@/lib/challengers-growth.mjs";
import { planExp } from "@/lib/challengers-exp-plan.mjs";
import {
  CRYSTAL_END, DVA_HUNT, HOURS_PER_DAY, SNOW_RUSH, WARMUP_REWARDS, WEEKLY_BOSS_LIMIT, WHITE_ARCUS, WINTER_END,
  epicDungeon, grandisRegion, snowWeekOf, weeklyBossRaw,
} from "@/lib/challengers-exp-sources.mjs";
import { PERSONAL_BOSS_TABLE } from "@/lib/personal-data.mjs";
import { blueberryRawForLevel, itemConversionRequiredExperience } from "@/lib/exp-tables";
import {
  BOSS_MISSIONS, DVA_HUNT_END, LEVEL_MISSIONS, SEASON_MISSIONS, TIERS, WEEKLY, MISSION_START, MISSION_END, GROWTH_END,
} from "@/lib/challengers-s5-data.mjs";
import { bossNames, coins, copy, difficulties, expAssumptions, messages, n, points, tierNames } from "@/lib/challengers-copy.mjs";
import { EXP_RULES, maxOwned, OBSERVATION_DAYS } from "@/lib/challengers-saved.mjs";
import { canToggleWeek, exceedsPredictionLimit, useChallengersInput, type ExpInput, type PlannerState, type Position } from "./use-challengers-input";

type StateProps = { state: PlannerState };
const tiers: Record<string, string> = tierNames;
const bosses: Record<string, string> = bossNames;
const modes: Record<string, string> = difficulties;
const notices: Record<string, string> = messages;
type Reward = { points: number; coins: number };
const tierRows: readonly { id: string; points: number; hilde: string | null }[] = TIERS;
const levelRows: readonly (Position & Reward)[] = LEVEL_MISSIONS;
const bossRows: readonly (Reward & { id: string; boss: string; difficulty: string })[] = BOSS_MISSIONS;
const seasonRows: readonly { id: string; category: string; mission: string; coins: number }[] = SEASON_MISSIONS;
const targets: { id: string; target: Position | null; bossPoints: number }[] = levelTargets();
const lastMission = levelRows[levelRows.length - 1];
// JS infers never[] from the default seasonDone = [].
type CoinInput = PlannerState["input"] & { weeklyDone: number; passUsed: number };
const sumCoins = coinTotals as unknown as (input: CoinInput) => ReturnType<typeof coinTotals>;
const unique = (values: string[]): string[] => Array.from(new Set(values));
const bossGroups = unique(bossRows.map(row => row.boss));
const categories = unique(seasonRows.map(row => row.category));
const tabIds = ["week", "tiers", "bosses", "coins", "exp"];

function calculate({ input: saved, weeks, today, week }: PlannerState) {
  const input: PlannerState["input"] = openAt(saved);
  const { character, goal } = input;
  const early = character.level < 260;
  const tier = tierRows.find(row => row.id === goal)!;
  const score = scoreGoal(input);
  const weekly = weeklyProgress(week === 0 ? MISSION_START : today, weeks);
  const totals = sumCoins({ ...input, weeklyDone: weekly.weeklyDone, passUsed: weekly.passUsed });
  const skip = omissions(input);
  const target = targets.find(row => row.id === goal)!;
  const minimum = Math.max(0, target.bossPoints - score.boss.points);
  const next = levelRows.find(row => row.level > character.level ||
    (row.level === character.level && row.exp > character.exp));
  // Keep checked boss rewards fixed. Never infer a boss clear date from EXP.
  const forecast = levelRows.find(row =>
    levelScore(row.level, row.exp).points + score.boss.points >= tier.points);
  return { early, tier, score, weekly, totals, skip, minimum, next, forecast };
}
type Props = StateProps & { plan: ReturnType<typeof calculate> };

function Fields({ fields, past = false }: { fields: PlannerState["current"]; past?: boolean }) {
  return (["level", "exp"] as const).map(key => {
    const id = "ch-" + (past ? "previous-" : "") + key;
    const label = past ? (key === "level" ? copy.pastLevel : copy.pastExp) : copy[key];
    const error = fields.errors[key];
    return <div key={id}>
      <label className="ch-field" htmlFor={id}>
        <span>{label}</span>
        <input id={id} type="text" inputMode={key === "level" ? "numeric" : "decimal"}
          placeholder={past ? copy.placeholder[key] : undefined}
          autoComplete="off" value={fields[key]} aria-invalid={!!error} aria-describedby={error ? id + "-error" : undefined}
          onChange={event => fields.edit(key, event.target.value)} />
      </label>
      {error && <p role="alert" className="ch-error" id={id + "-error"}>{error}</p>}
    </div>;
  });
}

type Prediction = {
  error?: string; dailyExp?: number; warnings?: string[]; date?: string | null;
  days?: number | null; unreachableBy?: string | null; approximate?: boolean;
};
function PredictionResult({ result, target, preview }: { result: Prediction; target: Position; preview: boolean }) {
  const { error, date, days, warnings = [], approximate, dailyExp, unreachableBy } = result;
  const arrival = preview && days != null ? addDays(MISSION_START, days) : date;
  const late = !!unreachableBy || (!!arrival && arrival >= GROWTH_END);
  return <div className="ch-result" aria-live="polite">
    <b>{copy.estimateFor(target)}</b>
    {error ? <p>{notices[error]}</p> : <>
      <strong>{unreachableBy ? messages.unreachableBy : days === 0 ? copy.already : preview ? copy.previewDuration(days, late) :
        (approximate ? copy.routineDate : copy.arrival)(days, date)}</strong>
      {dailyExp !== undefined && <p><small>{copy.average(dailyExp)}</small></p>}
      {approximate && <p className="ch-warning">{copy.routineNote}</p>}
      {late && <p className={approximate ? "ch-note" : "ch-error"}>{messages.afterSeason}{approximate && " " + copy.routineExtra}</p>}
    </>}
    {!approximate && <><p>{copy.speedNote}</p>{warnings.map(code => <p key={code} className="ch-warning">{notices[code]}</p>)}</>}
  </div>;
}

function Growth({ state, plan }: Props) {
  const { input, today, previous, current, update, swap } = state;
  const { character, speed, routine } = input;
  const preview = state.week === 0;
  const tooHigh = exceedsPredictionLimit(speed.prevLevel);
  const showRoutine = routine.mode === "routine" && !tooHigh;
  const incomplete = speed.prevLevel === null || speed.prevExp === null;
  const target = plan.forecast ?? lastMission;
  const now = { ...character, date: today };
  const dateError = speed.prevDate && speed.prevDate > today ? messages.futureDate : null;
  const result = showRoutine || incomplete || !speed.prevDate || dateError || tooHigh ? null : predictSpeed({
    previous: { level: speed.prevLevel, exp: speed.prevExp, date: speed.prevDate },
    current: now, target,
  });
  return <div className="ch-growth" id="ch-growth">
    {!showRoutine && <>
      <h3>{copy.speedTitle}</h3>
      <div className="ch-chips">
        {OBSERVATION_DAYS.map(value => {
          const prevDate = addDays(today, -value);
          return <button key={value} aria-pressed={speed.prevDate === prevDate}
            onClick={() => update({ speed: { ...speed, prevDate } })}>{copy.ago(value)}</button>;
        })}
      </div>
      {dateError ? <p role="alert" className="ch-error">{dateError}</p> :
        <p>{speed.prevDate ? copy.pastDate(speed.prevDate) : copy.chooseDate}</p>}
      <div className="ch-fields ch-pair"><Fields fields={previous} past /></div>
    </>}
    <p>{copy.today(character)}</p>
    {!plan.forecast && <p className="ch-warning">{copy.cap}</p>}
    {plan.forecast && !plan.score.hildeMet && <p className="ch-warning">{copy.missingHilde}</p>}
    {tooHigh && <p className="ch-warning">{messages.predictionLimit}</p>}
    {!showRoutine && incomplete && <p>{copy.pastHelp}</p>}
    {result && (!result.error && plan.score.remaining === 0
      ? <div className="ch-result"><strong>{copy.goalReached}</strong></div>
      : <PredictionResult result={result} target={target} preview={preview} />)}
    {result?.error === "swapped" && <button className="ch-action" disabled={previous.invalid || current.invalid}
      onClick={swap}>{copy.swap}</button>}
    <button className="ch-link" disabled={tooHigh} aria-expanded={showRoutine}
      onClick={() => update({ routine: { ...routine, mode: showRoutine ? "speed" : "routine" } })}>
      {showRoutine ? copy.backToSpeed : copy.routine}
    </button>
    {showRoutine && <>
      <div className="ch-fields ch-pair">
        <label className="ch-field"><span>{copy.park}</span>
          <select value={routine.parkRuns} onChange={e => update({ routine: { ...routine, parkRuns: Number(e.target.value) } })}>
            {Array.from({ length: 8 }, (_, i) => <option key={i} value={i}>{copy.runs(i)}</option>)}
          </select>
        </label>
        <label className="ch-field"><span>{copy.hunt}</span>
          <select value={routine.huntHalfHours} onChange={e => update({ routine: { ...routine, huntHalfHours: Number(e.target.value) } })}>
            {Array.from({ length: 49 }, (_, i) => <option key={i} value={i}>{copy.hours(i / 2)}</option>)}
          </select>
        </label>
      </div>
      {!routine.parkRuns && !routine.huntHalfHours ? <p>{copy.chooseRoutine}</p> :
        <PredictionResult result={predictRoutine({ current: now, target, ...routine })} target={target} preview={preview} />}
    </>}
  </div>;
}

function Progress({ state, plan, open, expand }: Props & { open: boolean; expand: () => void }) {
  const { tier, score, skip, minimum, early } = plan;
  const { input, current, update } = state;
  const tooHigh = exceedsPredictionLimit(input.character.level);
  const canPredict = !early && !tooHigh;
  return <div className="ch-stack">
    <div className="ch-fields ch-character">
      <Fields fields={current} />
      <label className="ch-field"><span>{copy.goal}</span>
        <select value={input.goal} onChange={event => update({ goal: event.target.value })}>
          {tierRows.map(row => <option key={row.id} value={row.id}>{copy.tierOption(row)}</option>)}
        </select>
      </label>
    </div>
    <p>{copy.job}</p>
    {current.invalid && <p className="ch-error">{copy.lastValid}</p>}
    {state.example && <p className="ch-now">{copy.example}</p>}
    <section className="ch-card">
      <div aria-live="polite">
        <h2>{copy.until(tiers[tier.id])}</h2>
        <div className="ch-big">{points(score.remaining)} <span>{notices[score.status]}</span></div>
        <progress aria-label={copy.progress} max={tier.points} value={Math.min(tier.points, score.total)} />
        <p>{copy.fraction(score.total, tier.points)} · <b>{skip.levelOnlyTarget ? copy.solo(skip.levelOnlyTarget) :
          minimum ? copy.bossNeed(minimum) : copy.enoughBoss}</b></p>
        {tier.hilde && <p className={score.hildeMet ? "" : "ch-error"}>{copy.hilde(tier.hilde, score.hildeMet)}</p>}
        {tier.id === "ranking" && <p>{copy.ranking}</p>}
        {early && <div className="ch-warning"><b>{copy.early}</b><p>{copy.earlyLimit}</p></div>}
      </div>
      {tooHigh && <p className="ch-warning">{messages.predictionLimit}</p>}
      <button className="ch-action" disabled={!canPredict} aria-expanded={open && canPredict}
        onClick={expand}>{copy.speedButton}<span aria-hidden="true">{open && canPredict ? "−" : "›"}</span></button>
      {open && canPredict && <Growth state={state} plan={plan} />}
    </section>
  </div>;
}

function ThisWeek({ state, plan, openBosses }: Props & { openBosses: () => void }) {
  const { weekly, next, skip, tier } = plan;
  const index = Math.max(state.week, 1);
  return <div className="ch-stack">
    <section className="ch-card">
      <h2>{copy.todo}</h2>
      {next ? <div className="ch-row">
        <div><b>{copy.nextGoal(next)}</b><p>{copy.next}</p></div>
        <strong className="ch-reward">+{points(next.points)}<span>+{coins(next.coins)}</span></strong>
      </div> : <p>{copy.levelDone}</p>}
      <label className="ch-row">
        <input type="checkbox" disabled={state.ended} checked={!!state.weeks[index]?.weeklyDone}
          onChange={() => state.toggleWeek(index, "weeklyDone")} />
        <span><b>{copy.weekly}</b><span className="ch-note">{copy.choices}<br />{copy.resetTime}</span></span>
        <strong className="ch-reward"><span>+{coins(WEEKLY.coins)}</span><small>{copy.noPoints}</small></strong>
      </label>
      {!skip.levelOnlyTarget && <button className="ch-link ch-boss-link" onClick={openBosses}>{copy.bossTodo}</button>}
      {tier.hilde && <p>{copy.hildeTodo}</p>}
      {weekly.available > 0 && <p className="ch-pass">{copy.missed(weekly.available)}</p>}
    </section>
    <section className="ch-card ch-skip">
      <h2>{copy.skip(tiers[tier.id])}</h2>
      <ul>
        {skip.levelOnlyTarget && <li>{skip.allUnneededNow ? copy.skipAll : tier.id === "diamond" ?
          copy.diamond : copy.ifLevel(skip.levelOnlyTarget, tiers[tier.id])}</li>}
        <li>{copy.seasonNote}</li>
      </ul>
      {!!skip.checks.length && <p>{copy.checkOne}</p>}
      {skip.checks.map(({ id, margin, hildeMet }: { id: string; margin: number; hildeMet: boolean }) => {
        const [boss, mode] = id.split(".");
        return <div className="ch-split" key={id}>
          <span>{bosses[boss]} {modes[mode]}</span>
          <b>{margin < 0 ? copy.cannotSkip : hildeMet ? copy.canSkip : messages.scoreOnly}</b>
        </div>;
      })}
    </section>
  </div>;
}

function Ladder({ plan, state }: Props) {
  return <section className="ch-card">
    <h2>{copy.tabs[1]}</h2>
    <p className="ch-now">{copy.now(plan.score.total, state.input.character)}</p>
    {tierRows.map((tier, i) => {
      const active = tier.id === state.input.goal;
      const { target, bossPoints } = targets[i];
      const result = scoreGoal({ ...openAt(state.input), goal: tier.id });
      return <button key={tier.id} className="ch-rung" aria-pressed={active} onClick={() => state.update({ goal: tier.id })}>
        <span className="ch-dot" aria-hidden="true">{result.status === "reached" ? "✓" : ""}</span>
        <span><b>{tiers[tier.id]}</b><span className="ch-note">{points(tier.points)} · {target ?
          copy.soloLevel(target) : copy.bossMinimum(bossPoints)}</span>
          {tier.hilde && <span className="ch-note">{copy.hilde(tier.hilde, result.hildeMet)}</span>}
        </span>
        <strong>{active && <span>{copy.selected}</span>}{result.status === "reached" ? messages.reached : copy.remaining(result.remaining)}</strong>
      </button>;
    })}
    <p>{copy.ranking}</p>
  </section>;
}

function BossRoute({ state, plan }: Props) {
  const { input, toggle, toggleBossSkip } = state;
  const [order, setOrder] = useState<"easy" | "fewest">("easy");
  const route = bossRoute({ ...openAt(input), order });
  const gate = "needsLevel" in route ? route.needsLevel : undefined;
  const remainingHilde = route.current.status === "scoreOnly" && route.status === "reached"
    ? route.rows.find(row => !row.done && !row.locked && row.boss === "hilde") : undefined;
  const { tier, score } = plan;
  const name = tiers[tier.id];
  const skipped = bossRows.filter(row => input.bossSkips.includes(row.id));
  return <section className="ch-card ch-route">
    <h2>{copy.routeTitle}</h2>
    {route.current.status === "reached" ? <p>{route.reason === "levelEnough" ? copy.routeLevel : copy.routeDone}</p> : <>
      <p>{remainingHilde ? copy.routeHildeOnly(modes[remainingHilde.difficulty], name) :
        route.current.status === "scoreOnly" ? messages.scoreOnly : copy.routeNeed(name, tier.points - score.level.points)}</p>
      <div className="ch-chips">
        {(["easy", "fewest"] as const).map(key =>
          <button key={key} aria-pressed={order === key} onClick={() => setOrder(key)}>{copy.routeOrder[key]}</button>)}
      </div>
      {order === "easy" && <p>{copy.routeEasy}</p>}
      <ol>
        {route.rows.map((row, index) => <li key={row.id}>
          <div className="ch-route-line">
            <label className="ch-check">
              <input type="checkbox" checked={row.done} disabled={row.locked} onChange={() => toggle("bossClears", row.id)} />
              <span><b>{bosses[row.boss]} {modes[row.difficulty]}</b>
                {row.locked ? <span className="ch-note">{copy.routeLocked(row.entryLevel)}</span> :
                  <span className="ch-note">{points(row.points)} · {coins(row.coins)}</span>}
              </span>
            </label>
            <button className="ch-link" onClick={() => toggleBossSkip(row.id)}>{copy.routeSkip}</button>
          </div>
          <div className="ch-split">
            <b>{copy.routeTotal(row.cumulative)}</b>
            <span>{copy.remaining(row.remaining)}</span>
          </div>
          {row.reaches && <strong>{copy.routeReached(name)}</strong>}
          {row.scoreReached && !row.reaches && !row.done && !row.locked && !route.rows[index - 1]?.scoreReached &&
            <strong>{copy.routeScore(name)}</strong>}
        </li>)}
      </ol>
      {gate && <p className="ch-error">{copy.routeNeedsLevel(bosses[gate.boss] + " " + modes[gate.difficulty],
        gate.entryLevel, route.projected.status === "scoreOnly")}</p>}
      {route.status === "requiredBossExcluded" && <p className="ch-error">{copy.routeExcluded}</p>}
      {route.status === "difficultyCapBlocked" && <p className="ch-error">{copy.routeCap}</p>}
      {!gate && route.projected.remaining > 0 && <p className="ch-error">{copy.routeShort(route.projected.remaining)}</p>}
    </>}
    {skipped.length > 0 && <div className="ch-route-skipped">
      <h3>{copy.routeSkipped}</h3>
      {skipped.map(row => <div key={row.id} className="ch-route-line">
        <span>{bosses[row.boss]} {modes[row.difficulty]}</span>
        <button className="ch-link" onClick={() => toggleBossSkip(row.id)}>{copy.routeRestore}</button>
      </div>)}
    </div>}
  </section>;
}

function Bosses(props: Props) {
  return <div className="ch-stack">
    <BossRoute {...props} />
    <BossChecklist state={props.state} />
  </div>;
}

function BossChecklist({ state }: StateProps) {
  const { input, toggle } = state;
  return <section className="ch-card">
    <h2>{copy.tabs[2]}</h2>
    <p>{copy.bossHelp}</p><p>{copy.bossRule}</p><p>{copy.lower}</p><p>{copy.entry}</p>
    {bossGroups.map(boss => <fieldset className="ch-group" key={boss}>
      <legend>{bosses[boss]}</legend>
      {bossRows.filter(row => row.boss === boss).map(row => {
        const allowed = canEnter(row.id, input.character.level);
        return <label className={allowed ? "ch-check" : "ch-check ch-warning"} key={row.id}>
          <input type="checkbox" checked={input.bossClears.includes(row.id)} onChange={() => toggle("bossClears", row.id)} />
          {modes[row.difficulty]}
          {allowed ? <strong>{points(row.points)} · {coins(row.coins)}</strong> : <b className="ch-error">{copy.entryLow(entryLevel(row.id))}</b>}
        </label>;
      })}
    </fieldset>)}
  </section>;
}

function Coins({ state, plan }: Props) {
  const { totals } = plan;
  const { weeks, week, toggleWeek, toggle, input } = state;
  return <div className="ch-stack">
    <section className="ch-card">
      <h2>{copy.coinTitle}</h2>
      <p>{copy.coinHelp}</p>
      <div className="ch-big" aria-live="polite">{coins(totals.total)} <span>{copy.advanced(totals.advCoins)}</span></div>
      {(["level", "boss", "season", "weekly"] as const).map(key => <div key={key} className="ch-split">
        <span>{copy.sources[key]}</span><b>{coins(totals[key])}</b>
      </div>)}
      <p className="ch-warning">{copy.shop}</p>
    </section>
    <section className="ch-card">
      <h2>{copy.weeks}</h2>
      {state.ended ? <p className="ch-warning">{copy.weeksLocked}</p> :
        <><p>{copy.passHelp}</p>
          <p>{copy.passes(plan.weekly.available)}</p></>}
      {Array.from({ length: WEEKLY.maxWeeks }, (_, index) => {
        const num = index + 1;
        return <div className="ch-week-row" key={num} role="group" aria-label={copy.week(num)}>
          <span><b>{copy.week(num)}</b><span className="ch-note">{copy.range(weekRange(num)!)}</span></span>
          <label className="ch-check">
            <input type="checkbox" disabled={!canToggleWeek(week, num, "weeklyDone", weeks[num], plan.weekly.available)} checked={!!weeks[num]?.weeklyDone}
              onChange={() => toggleWeek(num, "weeklyDone")} />{copy.direct}
          </label>
          <label className="ch-check">
            <input type="checkbox" disabled={!canToggleWeek(week, num, "passUsed", weeks[num], plan.weekly.available)} checked={!!weeks[num]?.passUsed}
              onChange={() => toggleWeek(num, "passUsed")} />{copy.pass}
          </label>
        </div>;
      })}
    </section>
    <section className="ch-card">
      <h2>{copy.season} · {input.seasonDone.length}/{seasonRows.length}</h2>
      <p>{copy.seasonNote}</p>
      {categories.map(category => {
        const rows = seasonRows.filter(row => row.category === category);
        return <details className="ch-category" key={category}>
          <summary>{category} · {rows.filter(row => input.seasonDone.includes(row.id)).length}/{rows.length}</summary>
          {rows.map(row => <label key={row.id} className="ch-check">
            <input type="checkbox" checked={input.seasonDone.includes(row.id)} onChange={() => toggle("seasonDone", row.id)} />
            <span>{copy.mission(row.mission)}</span><strong>{coins(row.coins)}</strong>
          </label>)}
        </details>;
      })}
    </section>
  </div>;
}

type ExpResult = ReturnType<typeof planExp>;
type ItemKey = keyof ExpInput["owned"];
type ExpEdit = (patch: Partial<ExpInput>) => void;
const itemNames: Record<string, string> = { ...copy.expItemNames, ...copy.expFieldItems };
const warmupNames: Record<string, string> = copy.expWarmupMissions;
const expBossGroups = [...new Set(PERSONAL_BOSS_TABLE.map(row => row.boss))].map(boss => ({
  boss, rows: PERSONAL_BOSS_TABLE.filter(row => row.boss === boss),
}));
const planStart = (today: string) => today < MISSION_START ? MISSION_START : today;

function ExpNumber({ label, value, max = Number.MAX_SAFE_INTEGER, step, decimal, change, finish }: {
  label: string; value: number | null; max?: number; step?: number; decimal?: boolean; change: (value: number) => void;
  finish?: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const amount = value ?? 0;
  function edit(text: string) {
    setDraft(text);
    if (text === "" || (decimal ? /^(?:\d+\.?\d*|\.\d+)$/.test(text) : /^\d+$/.test(text))) {
      change(Math.min(Number(text), max));
    }
  }
  return <div className="ch-exp-field">
    <span>{label}</span>
    <div className="ch-exp-controls">
      {step && <button aria-label={label + " −"} disabled={amount <= 0}
        onClick={() => change(Math.max(0, amount - step))}>−</button>}
      <input aria-label={label} type="text" inputMode={decimal ? "decimal" : "numeric"}
        autoComplete="off" value={draft ?? String(value ?? "")} onChange={e => edit(e.target.value)}
        onFocus={e => e.target.select()} onBlur={() => { setDraft(null); finish?.(); }} />
      {step && <button aria-label={label + " +"} disabled={amount >= max}
        onClick={() => change(Math.min(max, amount + step))}>+</button>}
    </div>
  </div>;
}

function ExpSwitch({ label, checked, change }: { label: string; checked: boolean; change: (checked: boolean) => void }) {
  return <label className="ch-check">
    <input type="checkbox" role="switch" checked={checked} onChange={e => change(e.target.checked)} />{label}
  </label>;
}

function ExpRoutines({ state, edit }: StateProps & { edit: ExpEdit }) {
  const { character: { level }, expPlan: { daily, weekly } } = state.input;
  const week = weekOf(planStart(state.today));
  const picked = weekly.bosses;
  const setWeekly = (patch: Partial<ExpInput["weekly"]>) => edit({ weekly: { ...weekly, ...patch } });
  return <section className="ch-card ch-exp-routines">
    <h2>{copy.expRoutines}</h2>
    <ExpSwitch label={copy.expGrandis} checked={daily.grandis} change={grandis => edit({ daily: { ...daily, grandis } })} />
    {daily.grandis && <p>{copy.expRegion(grandisRegion(level))}</p>}
    <ExpSwitch label={copy.expEpic} checked={weekly.epicDungeon} change={epicDungeon => setWeekly({ epicDungeon })} />
    {weekly.epicDungeon && <p>{copy.expDungeon(epicDungeon(level))}</p>}
    <ExpSwitch label={copy.expExtreme} checked={weekly.extremePark} change={extremePark => setWeekly({ extremePark })} />
    <details className="ch-category ch-exp-bosses">
      <summary>{copy.expBosses(picked.length)}</summary>
      <p>{copy.expBossHelp}</p>
      {!picked.length && <p className="ch-warning">{copy.expBossEstimate}</p>}
      {expBossGroups.map(({ boss, rows }) => {
        const otherBosses = picked.filter(id => !rows.some(row => row.id === id));
        return <fieldset key={boss} className="ch-exp-boss-group">
          <legend>{boss}</legend>
          {rows.map(({ id, difficulty }) => <label key={id} className="ch-check">
            <input type="checkbox" checked={picked.includes(id)} disabled={otherBosses.length >= WEEKLY_BOSS_LIMIT}
              aria-label={boss + " " + difficulty}
              onChange={e => setWeekly({ bosses: e.target.checked ? [...otherBosses, id] : otherBosses })} />
            {difficulty}
          </label>)}
        </fieldset>;
      })}
    </details>
    {picked.length > 0 && <>
      <strong>{copy.expBossTotal(weeklyBossRaw(picked))}</strong>
      <p className="ch-warning">{copy.expBossEstimate}</p>
    </>}
    {week <= WEEKLY.maxWeeks && (weekly.epicDungeon || weekly.extremePark || picked.length > 0) &&
      <ExpSwitch label={copy.expWeeklyDone} checked={weekly.skipWeek === week}
        change={done => setWeekly({ skipWeek: done ? week : 0 })} />}
  </section>;
}

function ExpEvents({ state, edit }: StateProps & { edit: ExpEdit }) {
  const { events, daily } = state.input.expPlan;
  const { dvaHunt: dva, snowRush: snow, whiteArcus: white, warmup } = events;
  const hunting = state.input.routine.huntHalfHours > 0;
  const day = planStart(state.today);
  const map = snowWeekOf(day);
  const week = weekOf(day);
  const winter = day <= WINTER_END;
  const showDva = day <= DVA_HUNT_END;
  const active = [events.passBoosters, showDva && dva.enabled && hunting && dva.mechs,
    winter && snow.enabled, winter && events.steamEngine,
    winter && white.enabled, winter && daily.desertSnowHours, warmup.newCharacter && warmup.missions.length].filter(Boolean);
  const setEvent = (patch: Partial<ExpInput["events"]>) => edit({ events: { ...events, ...patch } });
  const setDva = (patch: Partial<typeof dva>) => setEvent({ dvaHunt: { ...dva, ...patch } });
  const setSnow = (patch: Partial<typeof snow>) => setEvent({ snowRush: { ...snow, ...patch } });
  const thisWeek = white.week === week ? white.thisWeek : 0;
  const setWhite = (patch: Partial<typeof white>) => {
    const next = { ...white, thisWeek, ...patch };
    next.thisWeek = Math.min(next.thisWeek, next.completed);
    setEvent({ whiteArcus: { ...next, week: next.thisWeek ? week : 0 } });
  };
  return <details className="ch-card ch-category ch-exp-events">
    <summary>{copy.expEvents}<span className="ch-note">{copy.expEventCount(active.length)}</span></summary>
    <ExpSwitch label={copy.expPassBoosters} checked={events.passBoosters} change={passBoosters => setEvent({ passBoosters })} />
    {showDva && <div className="ch-exp-event">
      <ExpSwitch label={copy.expDvaHunt} checked={dva.enabled} change={enabled => setDva({ enabled })} />
      {dva.enabled && <>
        <p>{copy.expDvaHelp}</p>
        <ExpNumber label={copy.expDvaMechs} value={dva.mechs} max={DVA_HUNT.mechsPerDay} step={1}
          change={mechs => setDva({ mechs })} />
        <ExpNumber label={copy.expDvaBombs} value={dva.bombs} max={DVA_HUNT.bombsPerDay} step={1}
          change={bombs => setDva({ bombs })} />
        <p>{copy.expDvaBombHelp}</p>
        {!hunting && <p className="ch-warning">{copy.expDvaWarning}</p>}
      </>}
    </div>}
    {winter ? <>
      <div className="ch-exp-event">
        <ExpSwitch label={copy.expSnowRush} checked={snow.enabled} change={enabled => setSnow({ enabled })} />
        {snow.enabled && <>
          {!snow.manual && <p>{copy.expSnowAuto}</p>}
          <p>{copy.expLastMap}</p>
          <p>{copy.expSnowEstimate}</p>
          <ExpSwitch label={copy.expSnowManual} checked={snow.manual} change={manual => setSnow({ manual })} />
          {snow.manual && <>
            <ExpNumber label={copy.expWeeklyFrozen} value={snow.weeklyFrozen} max={SNOW_RUSH.chests} step={1}
              change={weeklyFrozen => setSnow({ weeklyFrozen })} />
            <ExpNumber label={copy.expWeeklyFrigid} value={snow.weeklyFrigid} max={SNOW_RUSH.safes} step={1}
              change={weeklyFrigid => setSnow({ weeklyFrigid })} />
          </>}
          <ExpSwitch label={copy.expSnowDone} checked={snow.skipWeek === map} change={done => setSnow({ skipWeek: done ? map : 0 })} />
        </>}
        <ExpSwitch label={copy.expSteam} checked={events.steamEngine} change={steamEngine => setEvent({ steamEngine })} />
        {events.steamEngine && <p>{copy.expSteamHelp}</p>}
      </div>
      <div className="ch-exp-event">
        <ExpSwitch label={copy.expWhite} checked={white.enabled} change={enabled => setWhite({ enabled })} />
        {white.enabled && <>
          <p>{copy.expWhiteHelp}</p>
          <ExpNumber label={copy.expObservations} value={white.completed} max={WHITE_ARCUS.max} step={1}
            change={completed => setWhite({ completed })} />
          <ExpNumber label={copy.expObservationsWeek} value={thisWeek} max={Math.min(WHITE_ARCUS.perWeek, white.completed)}
            step={1} change={thisWeek => setWhite({ thisWeek })} />
          <ExpSwitch label={copy.expWhiteCoupons} checked={white.useCoupons} change={useCoupons => setWhite({ useCoupons })} />
        </>}
      </div>
      <div className="ch-exp-event">
        <ExpNumber label={copy.expDesertSnow} value={daily.desertSnowHours} decimal max={HOURS_PER_DAY} step={1}
          change={desertSnowHours => edit({ daily: { ...daily, desertSnowHours } })} />
      </div>
    </> : <p>{copy.expWinterEnded}</p>}
    <div className="ch-exp-event">
      <ExpSwitch label={copy.expWarmup} checked={warmup.newCharacter}
        change={newCharacter => setEvent({ warmup: { ...warmup, newCharacter } })} />
      {warmup.newCharacter && <>
        <p>{copy.expWarmupHelp}</p>
        {Object.entries(WARMUP_REWARDS).map(([id, reward]) =>
          <label key={id} className="ch-check">
            <input type="checkbox" checked={warmup.missions.includes(id)}
              onChange={e => setEvent({ warmup: { ...warmup, missions: e.target.checked ?
                [...warmup.missions, id] : warmup.missions.filter(key => key !== id) } })} />
            <span>{warmupNames[id]}<span className="ch-note">
              {Object.entries(reward).map(([key, count]) => copy.expWarmupReward(itemNames[key], count)).join(" · ")}
            </span></span>
          </label>)}
      </>}
    </div>
  </details>;
}

function ExpDaily({ state, edit }: StateProps & { edit: ExpEdit }) {
  const { routine, expPlan: exp } = state.input;
  const [enterPct, setEnterPct] = useState(false);
  const measured = exp.huntPctPer30 !== null;
  const togglePct = () => {
    if (measured) edit({ huntPctPer30: null });
    setEnterPct(!enterPct && !measured);
  };
  const hunt = routine.huntHalfHours;
  const expired = state.today > CRYSTAL_END ||
    (state.today === CRYSTAL_END && state.itemTime >= EXP_RULES.itemEndHour + ":00:00");
  return <>
    <section className="ch-card">
      <h2>{copy.expDay}</h2>
      <div className="ch-exp-field">
        <span>{copy.expHunt}</span>
        <div className="ch-exp-controls">
          <button aria-label={copy.expHunt + " −"} disabled={!hunt}
            onClick={() => state.update({ routine: { ...routine, huntHalfHours: hunt - 1 } })}>−</button>
          <output>{copy.hours(hunt / 2)}</output>
          <button aria-label={copy.expHunt + " +"} disabled={hunt >= 48}
            onClick={() => state.update({ routine: { ...routine, huntHalfHours: hunt + 1 } })}>+</button>
        </div>
      </div>
      <ExpNumber label={copy.expPark} value={routine.parkRuns} max={7} step={1}
        change={parkRuns => state.update({ routine: { ...routine, parkRuns } })} />
      <button className="ch-link" aria-expanded={enterPct || measured} onClick={togglePct}>
        {enterPct || measured ? copy.expDefaultHunt : copy.expPct}
      </button>
      <p>{copy.expPctHelp}</p>
      {enterPct || measured ?
        <ExpNumber key="pct" label={copy.expPct} decimal value={exp.huntPctPer30} finish={() => setEnterPct(false)}
          change={value => { setEnterPct(true); edit({ huntPctPer30: value || null }); }} /> :
        <>
          <ExpNumber label={copy.expExtra} decimal value={exp.extraExpPct} max={EXP_RULES.maxExtraPct}
            change={extraExpPct => edit({ extraExpPct })} />
          <p>{copy.expExtraHelp}</p>
        </>}
      <ExpNumber label={copy.expSauna} decimal value={exp.saunaHoursPerWeek} max={EXP_RULES.maxSaunaHours} step={4}
        change={saunaHoursPerWeek => edit({ saunaHoursPerWeek })} />
      <p>{copy.expSaunaHelp}</p>
      <ExpSwitch label={copy.expBurning} checked={exp.burning} change={burning => edit({ burning })} />
      <ExpSwitch label={copy.expPass} checked={exp.expPass} change={expPass => edit({ expPass })} />
      <ExpNumber label={copy.expPoints} value={exp.pointsPerWeek} max={EXP_RULES.maxPoints} step={100}
        change={pointsPerWeek => edit({ pointsPerWeek })} />
      <ExpNumber label={copy.expPassLevel} value={exp.passLevel} max={EXP_RULES.maxPassLevel} step={1}
        change={passLevel => edit({ passLevel })} />
      <p>{copy.expPointHelp}</p>
    </section>
    <ExpRoutines state={state} edit={edit} />
    <ExpEvents state={state} edit={edit} />
    <details className="ch-card ch-category">
      <summary>{copy.expItems}</summary>
      <p>{copy.expStockHelp}</p>
      <p className={expired ? "ch-warning" : undefined}>{expired ? copy.expCrystalExpired : copy.expCrystalHelp}</p>
      {(Object.keys(exp.owned) as ItemKey[]).map(key =>
        <ExpNumber key={key} label={itemNames[key]} value={exp.owned[key]} max={maxOwned(key)}
          change={value => edit({ owned: { ...exp.owned, [key]: value } })} />)}
    </details>
  </>;
}

function groupExp(sources: Record<string, number>) {
  const { hunt, park, blueberry, adv, sauna, saunaBought = 0, potion269 = 0, potion279 = 0, hyperPotion = 0,
    grandis = 0, epicDungeon = 0, extremePark = 0, bosses = 0, frozenCrystal = 0, frigidCrystal = 0,
    booster = 0, desertSnow = 0, dvaMech = 0, dvaBomb = 0 } = sources;
  return { hunt, park, blueberry, adv, sauna: sauna + saunaBought, potion: potion269 + potion279 + hyperPotion,
    grandis, epicDungeon, extremePark, bosses, frozenCrystal, frigidCrystal, booster, desertSnow, dva: dvaMech + dvaBomb };
}
const sourceNames = { ...copy.expNames, ...copy.expAddedNames };
type SourceKey = keyof typeof sourceNames;
const sourceKeys = Object.keys(sourceNames) as SourceKey[];
const originalKeys = Object.keys(copy.expNames) as SourceKey[];
const totalExp = (group: ReturnType<typeof groupExp>) => sourceKeys.reduce((sum, key) => sum + group[key], 0);

function ExpSources({ result }: { result: ExpResult }) {
  const group = groupExp(result.totals);
  const total = totalExp(group);
  const ranked = sourceKeys.filter(key => group[key] > 0).sort((a, b) => group[b] - group[a]);
  const smaller = ranked.length > 8 ? ranked.slice(7) : [];
  const visible = ranked.every(key => originalKeys.includes(key)) ? originalKeys :
    ranked.slice(0, ranked.length - smaller.length);
  // Keep existing colors when possible. Only the bar groups small sources together.
  const palette = ["daily", ...originalKeys.filter(key => !visible.includes(key)), "other"];
  const slices = visible.map(key => ({ key, name: sourceNames[key], raw: group[key],
    tone: originalKeys.includes(key) ? key : palette.shift()! }));
  const segments = smaller.length ? [...slices, { key: "other", name: copy.expOther, tone: "other",
    raw: smaller.reduce((sum, key) => sum + group[key], 0) }] : slices;
  const share = (value: number) => n(total ? Math.round(value / total * 1000) / 10 : 0) + "%";
  return <section className="ch-card">
    <h2>{copy.expSources}</h2>
    <div className="ch-exp-bar" aria-hidden="true">
      {segments.map(({ key, raw, tone }) =>
        <span key={key} data-source={key} data-tone={tone} style={{ flexGrow: total ? raw / total : 0 }} />)}
    </div>
    <ul className="ch-exp-legend">
      {segments.map(({ key, raw, name, tone }) => <li key={key}>
        <i data-source={key} data-tone={tone} />{name} <b>{share(raw)}</b>
      </li>)}
    </ul>
    {smaller.length > 0 &&
      <p>{copy.expOtherDetails(smaller.map(key => sourceNames[key] + " " + share(group[key])).join(" · "))}</p>}
    {total > 0 && <strong>{copy.expTop(sourceNames[ranked[0]])}</strong>}
  </section>;
}

function ExpLedger({ result, start }: { result: ExpResult; start: number }) {
  return <details className="ch-card ch-category">
    <summary>{copy.expLedger}</summary>
    <p>{copy.expLedgerHelp}</p>
    <table className="ch-exp-table">
      <thead><tr>{copy.expColumns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{result.ledger.map((day, index, rows) => {
        const group = groupExp(day.sources);
        const required = itemConversionRequiredExperience(index ? rows[index - 1].level : start);
        const pct = (raw: number) => n(raw * 100 / required);
        return <tr key={day.date}>
          <th scope="row">{copy.expDate(day.date)}
            {!!day.observation && <span className="ch-note">{copy.expObservation(day.observation)}</span>}
          </th>
          <td>{day.level}{day.percent !== null && <> · {n(Math.floor(day.percent * 1000) / 1000)}%</>}</td>
          <td>{pct(totalExp(group))}</td>
          <td>{sourceKeys.filter(key => group[key] > 0).map(key => copy.expShort[key] + " " + pct(group[key])).join(" · ") || "—"}</td>
        </tr>;
      })}</tbody>
    </table>
  </details>;
}

function ExpBasis({ result, exp, edit }: { result: ExpResult; exp: ExpInput; edit: ExpEdit }) {
  const sentences = unique(result.assumptions.map(key => expAssumptions[key] ?? copy.expNeedsText));
  const official = [expAssumptions.saunaNormalSpeed, expAssumptions.finalDayItemsOnlyBefore02];
  return <details className="ch-card ch-category">
    <summary>{copy.expBasis}</summary>
    <p className="ch-warning">{"dvaMech" in result.totals || Object.keys(copy.expAddedNames).some(key => key in result.totals) ?
      copy.expEventMissing : copy.expMissing}</p>
    <ExpSwitch label={copy.expWorld} checked={exp.challengersBonus} change={challengersBonus => edit({ challengersBonus })} />
    <ul className="ch-exp-basis">
      <li><b>{copy.expTags.official}</b>{copy.expWorld} · {copy.expSaunaHelp}</li>
      <li><b>{copy.expTags.measured}</b>{copy.expBlueberryGame} · {n(blueberryRawForLevel(levelRows[0].level))}</li>
      {sentences.map(text => <li key={text}><b>{official.includes(text) ? copy.expTags.official : copy.expTags.formula}</b>{text}</li>)}
    </ul>
  </details>;
}

function forecastExp({ input, today, itemTime }: PlannerState) {
  const { character, routine, expPlan: exp } = input;
  try {
    return planExp({
      current: { ...character, date: planStart(today), time: itemTime, expUnit: "percent" },
      routine: { ...routine, daily: exp.daily, weekly: exp.weekly, huntPctPer30: exp.huntPctPer30 ?? undefined,
        extraExpPct: exp.extraExpPct, saunaHoursPerWeek: exp.saunaHoursPerWeek },
      pass: { expPass: exp.expPass, pointsPerWeek: exp.pointsPerWeek, level: exp.passLevel },
      toggles: { challengersBonus: exp.challengersBonus },
      owned: exp.owned, events: exp.events, burning: exp.burning, useBlueberryAfter285: exp.useBlueberryAfter285,
    });
  } catch {
    return null;
  }
}

function ExpPlan({ state }: StateProps) {
  const { character, expPlan: exp } = state.input;
  if (character.level < levelRows[0].level) return <p className="ch-card">{copy.expEarly}</p>;
  const beyond = exceedsPredictionLimit(character.level);
  const result = beyond ? null : forecastExp(state);
  if (!beyond && !result) return <p role="alert" className="ch-card ch-error">{copy.expError}</p>;
  const reach = result?.reachBy285;
  const end = result?.ledger.find(day => day.date === MISSION_END);
  const headline = character.level >= EXP_RULES.goal ? copy.expDone :
    reach ? copy.expReach(reach.date, reach.days! - 1) :
    copy.expMiss(end?.level ?? character.level, Math.floor(end?.percent ?? character.exp));
  const edit: ExpEdit = patch => state.update({ expPlan: { ...exp, ...patch } });
  const blueberry = exp.owned.blueberry > 0 || result?.ledger.some(day => day.received.blueberry > 0);
  return <div className="ch-stack ch-exp">
    <section className="ch-card" aria-label={copy.expTitle}>
      <h3>{copy.expTitle}</h3>
      <p>{copy.expIntro}</p>
      <h2 className="ch-exp-head" aria-live="polite">{headline}</h2>
      {!state.input.routine.huntHalfHours && !state.input.routine.parkRuns && !exp.saunaHoursPerWeek &&
        <p className="ch-warning">{copy.expNoRoutine}</p>}
      <ol className="ch-exp-goals">
        {result ? result.milestones.map(({ level, date, days }) =>
          <li key={level} className={days === 0 ? "ch-note" : undefined}>
            {date && days ? copy.expRow(level, date, days - 1) + (days - 1 >= 7 ? " · " + copy.expWeeks(Math.ceil((days - 1) / 7)) : "") :
              copy.expLevel(level) + " · " + (days === 0 ? copy.expRowDone : copy.expRowMiss)}
          </li>) : [265, 270, 275, 280, 284, 285].map(level =>
            <li key={level} className="ch-note">{copy.expLevel(level)} · {copy.expRowDone}</li>)}
      </ol>
    </section>
    {result && <>
      <ExpDaily state={state} edit={edit} />
      <ExpSources result={result} />
      {blueberry && <section className="ch-card">
        <p>{exp.useBlueberryAfter285 ? copy.expBlueberryLimit : copy.expBlueberry}</p>
        <ExpSwitch label={copy.expBlueberryAfter} checked={exp.useBlueberryAfter285}
          change={useBlueberryAfter285 => edit({ useBlueberryAfter285 })} />
      </section>}
      <ExpLedger result={result} start={character.level} />
      <ExpBasis result={result} exp={exp} edit={edit} />
    </>}
  </div>;
}

function Assumptions() {
  const [expanded, setExpanded] = useState(false);
  return <div className="ch-assumptions">
    <button aria-expanded={expanded} aria-controls="ch-rules" onClick={() => setExpanded(!expanded)}>
      {copy.assumption}
    </button>
    <div id="ch-rules" hidden={!expanded}>
      <p>{copy.lower}</p>
      <p>{copy.basis} · {copy.noPrice}</p>
    </div>
  </div>;
}

export default function ChallengersPlanner() {
  const state = useChallengersInput();
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  return <PlannerView state={state} active={active} setActive={setActive} open={open} setOpen={setOpen} />;
}

export function PlannerView({ state, active, setActive, open, setOpen }: StateProps & {
  active: number; setActive: (tab: number) => void; open: boolean; setOpen: (expanded: boolean) => void;
}) {
  const plan = calculate(state);
  const { week, ended } = state;
  const range = weekRange(week || 1);
  const panels = [ThisWeek, Ladder, Bosses, Coins, ExpPlan];

  function changeTab(index: number) {
    setActive(index);
    document.getElementById("ch-tab-" + tabIds[index])?.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      const panel = document.getElementById("ch-panel-" + tabIds[index]);
      if (panel && (panel.getBoundingClientRect().top < 0 || panel.getBoundingClientRect().top > window.innerHeight - 220)) {
        panel.scrollIntoView({ block: "start", behavior: "instant" });
      }
    });
  }

  function clear() {
    if (state.reset()) {
      setOpen(false);
      setActive(0);
      window.scrollTo({ top: 0, behavior: "instant" });
      document.getElementById("ch-level")?.focus({ preventScroll: true });
    }
  }

  return <main className="ch-planner">
    <header className="ch-bar">
      <h1>{copy.title}</h1><a href={assetUrl("/")}>{copy.home}</a>
    </header>
    <div className="ch-body">
      <div className="ch-intro"><b>{copy.intro}</b><p>{copy.tierHelp}</p></div>
      <div className="ch-week">
        {!week ? <div><p>{copy.preview}</p><p>{copy.previewNote}</p></div> :
          <><b>{ended ? copy.ended : copy.week(week)}</b>{range && <span>{copy.range(range)}</span>}</>}
        {week === 1 && state.today === MISSION_START && <p>{copy.maintenance}</p>}
      </div>
      {state.storageError && <p role="alert" className="ch-error">{copy.storageError}</p>}
      <div className="ch-columns">
        <Progress plan={plan} state={state} open={open} expand={() => setOpen(!open)} />
        <div className="ch-dock">
          <div className="ch-tools">
            <Assumptions />
            <button className="ch-link" onClick={clear}>{copy.clear}</button>
          </div>
          <nav role="tablist" aria-label={copy.tabLabel}>
            {tabIds.map((id, index) => <button key={id} id={"ch-tab-" + id} role="tab" aria-selected={index === active}
              tabIndex={index === active ? 0 : -1} aria-controls={"ch-panel-" + id} onClick={() => changeTab(index)}
              onKeyDown={event => {
                const count = tabIds.length;
                const next = { ArrowLeft: (index + count - 1) % count, ArrowRight: (index + 1) % count,
                  Home: 0, End: count - 1 }[event.key];
                if (next === undefined) return;
                event.preventDefault();
                changeTab(next);
              }}>{copy.tabs[index]}</button>)}
          </nav>
        </div>
        <div>
          {panels.map((Panel, index) => <div role="tabpanel" id={"ch-panel-" + tabIds[index]}
            key={tabIds[index]} aria-labelledby={"ch-tab-" + tabIds[index]} hidden={active !== index} tabIndex={active === index ? 0 : -1}>
            {active === index && <Panel state={state} plan={plan} openBosses={() => changeTab(2)} />}
          </div>)}
        </div>
      </div>
    </div>
  </main>;
}
