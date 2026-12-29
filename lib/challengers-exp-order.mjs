// 보상 쓰는 때 추천. planExp 와 같은 입력을 받고, 시즌 결과는 모두 planExp 로 다시 계산한다.
import { planExp } from "./challengers-exp-plan.mjs";

const KEYS = ["blueberry", "adv", "potion279", "potion269", "epicDungeon", "extremePark", "dvaBomb", "hyperPotion"];
const WEEKLY = ["extremePark", "epicDungeon"];
const DEC = "2026-12-31";
const EPS = 1e-9; // expected number of D.Va activations, never raw EXP
const item = k => k === "hyperPotion284" ? "hyperPotion" : k === "weeklyQuest" ? "extremePark" : k;
const signature = h => KEYS.map(k => h[k] ?? 0).join("/");
const add = (o, k, n) => { if (n) o[k] = (o[k] ?? 0) + n; };
const allowed = (lv, input) => lv > input.current.level && lv <= 299 &&
  (input.burning === false || lv % 2 === 0 || lv === 285);
const validHold = (input, h) => Object.entries(h).every(([key, lv]) =>
  allowed(lv, input) && (key !== "hyperPotion" || lv > 284));
const normalized = hold => Object.fromEntries(Object.entries(hold ?? {}).map(([k, v]) => [item(k), v]));
const side = (h, k, lv) => {
  const result = { ...h };
  if (lv) result[k] = lv;
  else delete result[k];
  return result;
};

// A numeric day edit means "remove", not "carry". The engine derives the
// removal from the unedited schedule, which can itself change under a hold.
// Reconcile the inventory at each edited date rather than counting a revived
// ticket as an optimization. Exclude purchased time and non-bag rewards.
function removedByEdits(input, days, end) {
  if (!input.dayEdits || !end) return "";
  const before = { ...input.owned }, retired = [];
  for (const lot of input.ownedLots ?? []) add(before, lot.key, lot.count);
  for (const day of days) {
    if (day.date > end.date) break;
    for (const g of day.grants) add(before, g.key, g.count);
    for (const key in day.used) if (key !== "saunaBought") add(before, key, -day.used[key]);
    for (const lot of day.expired) add(before, lot.key, -lot.count);
    const left = {};
    for (const lot of day.left) if (lot.key !== "parkTicket" && lot.key !== "saunaBought") add(left, lot.key, lot.count);
    for (const k in before) {
      const n = before[k] - (left[k] ?? 0);
      if (n) retired.push(day.date + "/" + k + "/" + n);
      before[k] = left[k] ?? 0;
    }
  }
  return retired.sort().join(",");
}

// Subtract the item-only grace period. The engine's totals and remaining include it,
// but its target, seasonEnd, weeks and rewards are cut off at the mission deadline.
function summarize(plan, hold, input) {
  const end = plan.seasonEnd;
  const raw = {}, counts = {}, fixed = {}, extra = {}, at = {}, weekEnd = {};
  const lost = new Map();
  const opt = input.events?.dvaHunt ?? {};
  let bombsLeft = opt.asOf && opt.asOf !== input.current.date ? 1 :
    opt.bombsLeft ?? Math.max(0, 1 - (opt.bombsUsedToday ?? 0));
  let jumps = 0, dvaDays = 0, bombWindow = 0, cap = 0, uncredited = 0, bombEdits = "";
  for (const week of plan.weeks) {
    for (const k in week.sources) add(raw, k, week.sources[k]);
    for (const k in week.quantities) add(counts, k, week.quantities[k]);
    weekEnd[week.week] = week.to.level;
  }
  for (const day of plan.ledger) {
    if (!end || day.date > end.date) break;
    jumps += day.bonusLevels;
    if (day.dva) {
      // Stock is an expectation, so min(5, E[stock] + 1) would be incorrect.
      // Charge conservation gives the excess. A manually suppressed activation
      // is absent from quantities. Never offset it against another day's cap.
      const missing = bombsLeft + (dvaDays ? 1 : 0) - (day.quantities.dvaBomb ?? 0) - day.dva.bombsLeft;
      if (input.dayEdits?.[day.date]?.dvaBomb === 0) {
        uncredited += missing;
        bombEdits += [day.date, bombsLeft, day.dva.bombsLeft, day.dva.gaugePct, day.dva.readyProbability].join("/") + ",";
      } else cap += missing;
      dvaDays++;
      bombsLeft = day.dva.bombsLeft;
      if (dvaDays <= 5) bombWindow = day.level;
    }
    for (const k of ["coupon3x", "coupon4x"]) add(counts, k, day.used[k]);
    for (const k of WEEKLY) add(fixed, k + "/" + day.week, day.quantities[k]);
    if (input.dayEdits) {
      for (const grant of day.grants) if (grant.origin === "dayEdit") add(extra, day.date + "/" + grant.key, grant.count);
      const edits = input.dayEdits[day.date];
      for (const k in edits) {
        const value = edits[k]?.count ?? edits[k];
        if (value > 0) add(fixed, k + "/" + day.date, day.quantities[k] ?? day.used[k]);
      }
    }
    for (const k of KEYS) if (!at[k] && day.firstUseLevel[k] != null) {
      at[k] = { level: day.firstUseLevel[k], date: day.date, week: day.week };
    }
  }
  if (dvaDays) {
    for (const [state, n] of [["chargeCap", cap], ["uncreditedCharge", uncredited]]) {
      if (n > EPS) lost.set(state, { key: "dvaBomb", origin: "dvaHunt", week: null,
        state, count: Number(n.toFixed(10)), expiresAt: null });
    }
    // At level 300 the season simulation can stop before the event expiry row.
    const last = plan.ledger.at(-1);
    if (last?.level === 300 && last.dva) {
      for (const [key, count] of [["dvaBomb", bombsLeft], ["dvaMech", last.dva.mechsLeft]]) {
        if (count > EPS && !plan.rewards.expired.some(l => l.key === key && l.origin === "dvaHunt"))
          lost.set("maxLevel/" + key, { key, count, state: "unusedAtMax", origin: "dvaHunt",
            week: null, expiresAt: "2027-01-21T00:00:00" });
      }
    }
  }
  for (const bucket of ["expired", "left"]) {
    for (const lot of plan.rewards[bucket]) {
      const key = item(lot.key);
      // Do not net a lost Wednesday against another week, or two different expiry dates.
      const id = [bucket, key, lot.origin, lot.week, lot.expiresAt].join("/");
      const old = lost.get(id);
      if (old) old.count += lot.count;
      else lost.set(id, { key, count: lot.count, origin: lot.origin, week: lot.week ?? null,
        expiresAt: lot.expiresAt, state: bucket === "left" ? "unusedAtClose" : "expired" });
    }
  }
  const levels = Object.values(hold);
  const seasonRaw = Object.values(raw).reduce((sum, n) => sum + n, 0);
  const reach = plan.reachBy280.date;
  const related = input.current.date <= DEC;
  const pastDawn = input.current.date === DEC && (input.current.time ?? "00:00") >= "02:00";
  return {
    hold, key: signature(hold), edits: levels.length, distance: levels.reduce((a, l) => a + l - input.current.level, 0),
    date: plan.target.date, days: plan.target.days, end, seasonRaw, jumps, raw, counts, fixed, extra, at, weekEnd, lost,
    bombWindow, bombEdits, removed: removedByEdits(input, plan.ledger, end),
    total: plan.maplePoints.total, toTarget: plan.maplePoints.toTarget,
    midnight: related ? !!reach && reach <= DEC : null,
    dawn: !related || pastDawn ? null : reach && (reach < DEC || input.current.level >= 280) ? true : undefined,
    unknownAdv: plan.status.adv291to299?.state === "unverified" ? plan.status.adv291to299.level : null,
  };
}

function summary(p) {
  return { holdUntil: p.hold, targetDate: p.date, targetDays: p.days, seasonEnd: p.end, seasonRaw: p.seasonRaw,
    maplePoints: { total: p.total, toTarget: p.toTarget }, dec31: { before02: p.dawn ?? null, byMidnight: p.midnight },
    lostRewards: [...p.lost.values()], missingAdvRateAt: p.unknownAdv };
}

// Positive daysSaved and rawGain favour the recommendation. Only paid bars count in
// gaugeGainPp, so a 278 99.99 -> 280 0.01 transition does not invent a 100 pp gain.
function delta(a, b) {
  const both = a.date != null && b.date != null;
  const levels = a.end && b.end ? a.end.level - b.end.level : null;
  const gauge = levels == null ? null :
    (levels - (a.jumps - b.jumps)) * 100 + (a.end.percent ?? 0) - (b.end.percent ?? 0);
  return {
    reach: both ? "both" : a.date ? "gained" : b.date ? "lost" : "neither",
    daysSaved: both ? b.days - a.days : null, levelGain: levels, gaugeGainPp: gauge,
    rawGain: levels == null ? null : a.seasonRaw - b.seasonRaw,
    maplePointsChange: a.total - b.total, toTargetChange: both ? a.toTarget - b.toTarget : null,
  };
}
const compare = (a, b) => ((a.days ?? Infinity) - (b.days ?? Infinity)) ||
  b.seasonRaw - a.seasonRaw || a.edits - b.edits || a.distance - b.distance ||
  (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
const negligible = (a, base) => a.days === base.days && Math.abs(delta(a, base).gaugeGainPp) < 0.1;

// Guard both the user's actual plan and the unconstrained immediate one. A total
// count also catches D.Va recharges discarded at capacity and missing pass grants.
function conflicts(p, bases) {
  const issues = new Set();
  if (bases.length && p.removed !== bases.at(-1).removed) issues.add("changedDayRemoval");
  if (bases.length && p.bombEdits !== bases.at(-1).bombEdits) issues.add("changedBombEdit");
  for (const b of bases) {
    if (p === b) continue;
    if (b.midnight && !p.midnight) issues.add("midnight280");
    if (b.dawn && p.dawn === false) issues.add("dawn280");
    if (p.total > b.total) issues.add("moreMaplePoints");
    if (b.toTarget != null && p.toTarget != null && p.toTarget > b.toTarget) issues.add("moreToTarget");
    for (const [id, v] of p.lost) {
      if (v.count > (b.lost.get(id)?.count ?? 0) + EPS) issues.add(v.state);
    }
    for (const k in b.counts) if ((p.counts[k] ?? 0) + EPS < b.counts[k]) {
      issues.add(k === "dvaBomb" ? "fewerBombs" : "fewerUses");
    }
    for (const k in b.fixed) if ((p.fixed[k] ?? 0) + EPS < b.fixed[k]) issues.add("missedSlot");
    for (const k in p.extra) if (p.extra[k] > (b.extra[k] ?? 0)) issues.add("extraDayGrant");
  }
  return [...issues];
}

// Candidate prioritization only. Price a compact replay of the immediate ledger
// using the public engine's unit rates. No value here is returned as a forecast.
// Unusual schedules that cannot be reproduced use the engine-only search.
function makeProjection(input, plan, base, current) {
  const first = input.current.level, r = input.routine ?? {};
  if (first >= 290 || input.dayEdits || r.huntPctPer30 || r.daily?.grandisPct || r.weekly?.parkQuestPct ||
      input.pass?.mode === "missions" || r.blueberryPerDay != null || r.activityMinutes ||
      input.toggles?.hyperPotion === false || input.events?.piggyBank?.monsterLevel != null ||
      plan.maplePoints.total !== plan.maplePoints.bySource.epicDungeon ||
      !base.end || base.end.level >= 291 || !plan.ledger.length) return null;
  const ceiling = Math.min(290, base.end.level + 3);
  const req = [], mob = [], ticket = [], farm = [], epic = [], mp = [], daily = [], park = [], quest = [], tick = [];
  const x = [], y = [], mech = [], bomb = [];
  const stage = r.weekly?.epicStage ?? ({ 5: 1, 9: 2 }[r.weekly?.epicMultiplier] ?? 0);
  // Sample the last day through planExp. At early levels an epic plus park can
  // move the character before the tickets, so price the latter separately.
  const probe = {
    burning: false, targetLevel: 260, pass: { enabled: false }, toggles: { challengersBonus: false },
    events: { passBoosters: false, whiteArcus: false, snowRush: false, dvaHunt: false },
    routine: { parkRuns: 1, daily: { grandis: true }, weekly: { parkRunsThisWeek: 5, epicDungeon: true, epicStage: stage } },
    owned: { booster: 1, adv: 1, sauna: 1 },
  };
  for (let level = Math.min(284, first); level <= ceiling; level++) {
    const now = { date: base.end.date, level };
    const p = planExp({ ...probe, current: now }, { analysis: false, details: true });
    const row = p.ledger[0], v = row?.sources;
    if (!v?.booster || !v.extremePark || row.epic?.level !== level) return null;
    const items = row.level === level ? row : planExp({ ...probe, current: now,
      routine: { daily: { grandis: false }, weekly: { epicDungeon: false } } }, { analysis: false }).ledger[0];
    if (items.level !== level || !items.sources.adv || !items.sources.sauna) return null;
    req[level] = row.steps[0].required;
    mob[level] = v.booster / 1900;
    ticket[level] = items.sources.adv;
    farm[level] = mob[Math.min(284, level)] * 712800;
    epic[level] = v.epicDungeon;
    mp[level] = row.epic.maplePoints;
    daily[level] = v.grandis;
    park[level] = v.park;
    quest[level] = v.extremePark;
    tick[level] = items.sources.sauna / 360;
    x[level] = req[Math.min(level, 269)] ?? base.steps.result.potion269?.unitRaw;
    y[level] = req[Math.min(level, 279)] ?? base.steps.result.potion279?.unitRaw;
    mech[level] = mob[level] * (level < 280 ? 3000 : 4200);
    bomb[level] = mech[level] * 10;
  }
  const scaled = new Map();
  function scale(table, factor, kind) {
    if (factor === 1) return table;
    const id = kind + "/" + factor;
    if (scaled.has(id)) return scaled.get(id);
    const rates = [];
    for (let l = first; l <= ceiling; l++) rates[l] = Math.round(table[l] * factor);
    scaled.set(id, rates);
    return rates;
  }
  const days = [], earliest = {};
  function deadline(lot) {
    const day = lot.expiresAt?.slice(0, 10);
    if (day && (!earliest[lot.key] || day < earliest[lot.key])) earliest[lot.key] = day;
  }
  for (const lot of input.ownedLots ?? []) deadline(lot);
  let lastWeek;
  for (const row of plan.ledger) {
    if (row.date > base.end.date) break;
    for (const g of row.grants) deadline(g);
    const q = row.quantities;
    const day = {
      date: row.date, newWeek: row.week !== lastWeek, pre: [], tail: [],
      b: q.blueberry || 0, a: q.adv || 0, x: q.potion269 || 0, y: q.potion279 || 0,
      w: null, e: null, field: !!q.hunt && !!row.dva,
    };
    lastWeek = row.week;
    let pendingBomb = q.dvaBomb || 0;
    const append = (list, rate, n) => {
      if (list.at(-1)?.rate === rate) list.at(-1).n += n;
      else list.push({ rate, n });
    };
    for (const s of row.steps) {
      const k = s.source;
      if (k === "dvaBomb" || k === "hyperPotion" || k === "potion269" || k === "potion279") continue;
      if (pendingBomb && k !== "hunt" && k !== "dvaMech") {
        append(day.pre, bomb, pendingBomb);
        pendingBomb = 0;
      }
      if (k === "blueberry" || k === "adv") continue;
      if (k === "extremePark") { day.w = scale(quest, 1 + s.bonusPct / 100, k); continue; }
      if (k === "epicDungeon") { day.e = scale(epic, 1 + s.bonusPct / (100 * (1 + 4 * stage)), k); continue; }
      if (k === "sauna") { append(day.tail, tick, s.quantity); continue; }
      let rate;
      if (k === "park") rate = scale(park, 1 + s.bonusPct / 100, k);
      else if (k === "grandis") rate = scale(daily, 1 + s.bonusPct / 100, k);
      else if (k === "dvaMech") {
        rate = scale(mech, s.unitRaw / mech[s.before.level], k);
        rate.mech = true;
      }
      else if (["hunt", "piggyBank", "booster", "frigidCrystal", "frozenCrystal"].includes(k))
        rate = scale(mob, s.unitRaw / mob[s.before.level], k);
      else return null;
      append(day.pre, rate, s.quantity);
    }
    if (pendingBomb) append(day.pre, bomb, pendingBomb);
    days.push(day);
  }
  const start = plan.ledger[0].before, goal = plan.target.level, burning = input.burning !== false;
  const auto = (input.hyperPotionClaimed ?? r.weekly?.hyperPotionClaimed) !== true && burning && first < 284 && first % 2 === 0;
  const hasHyper = auto || !!base.at.hyperPotion;
  const budget = Math.min(base.total, current.total);
  const targetBudget = Math.min(base.toTarget ?? Infinity, current.toTarget ?? Infinity);
  const protectNight = base.midnight || current.midnight;
  const after285 = input.useBlueberryAfter285;
  function score(h) {
    let level = first, rest = start.exp, raw = 0, cost = 0, atCost = 0, reached = first >= goal ? 0 : null;
    let A = 0, B = 0, X = 0, Y = 0, D = 0, E, W, hyper = hasHyper, index = 0;
    const b = h.blueberry ?? 0, a = h.adv ?? 0, px = h.potion269 ?? 0, py = h.potion279 ?? 0;
    const d = h.dvaBomb ?? 0, e = h.epicDungeon ?? 0, w = h.extremePark ?? 0;
    const hp = Math.max(284, h.hyperPotion ?? 0);
    function give(rate, n = 1) {
      while (n > 0 && level <= ceiling) {
        const unit = rate[level];
        const used = Math.min(n, Math.ceil((req[level] - rest) / unit));
        const amount = used * unit;
        n -= used;
        rest += amount;
        raw += amount;
        while (level <= ceiling && rest >= req[level] - 0.01) {
          rest = Math.max(0, rest - req[level]);
          level += burning && level < 284 ? 2 : 1;
          if (level >= goal && reached == null) { reached = index; atCost = cost; }
          if (hyper && level >= hp) { hyper = false; raw += req[284]; rest += req[284]; }
        }
      }
    }
    function potions() {
      if (X && level >= px) { give(x, X); X = 0; }
      if (Y && level >= py) { give(y, Y); Y = 0; }
    }
    function weekly() {
      if (W && level >= w) { give(W); W = null; }
      if (E && level >= e) { cost += mp[level]; give(E); E = null; }
    }
    function items() {
      if (B && level >= b && (after285 || level < 285)) { give(farm, B); B = 0; }
      if (A && level >= a) { give(ticket, A); A = 0; }
    }
    for (const day of days) {
      if (day.newWeek && (E || W)) return null;
      if ((A && day.date >= earliest.adv) || (B && day.date >= earliest.blueberry) ||
          (X && day.date >= earliest.potion269) || (Y && day.date >= earliest.potion279)) return null;
      index++;
      if (index === 1 && hyper && level >= hp) {
        hyper = false;
        give(Array(ceiling + 1).fill(req[284]), 1);
      }
      X += day.x; Y += day.y; B += day.b; A += day.a;
      potions();
      for (const event of day.pre) {
        // With a full gauge from yesterday, only credit the banked bomb if it
        // can fire before today's mechs. Never project a burst of uncharged
        // bombs. Longer probabilistic deferrals still get full engine trials.
        if (D && event.rate !== bomb && event.rate.mech) {
          if (level < d || !day.field) return null;
          give(bomb, D);
          D = 0;
        }
        if (event.rate === bomb) {
          D += event.n;
          if (D > 5 + EPS) return null;
          if (level >= d) { give(bomb, D); D = 0; }
        } else give(event.rate, event.n);
      }
      if (day.w) W = day.w;
      if (day.e) E = day.e;
      weekly();
      items();
      for (const event of day.tail) give(event.rate, event.n);
      let previous;
      do {
        previous = level;
        if (D && level >= d && day.field) { give(bomb, D); D = 0; }
        potions();
        weekly();
        items();
      } while (level !== previous && level <= ceiling);
      if (level > ceiling || cost > budget || atCost > targetBudget ||
          (protectNight && day.date === DEC && level < 280)) return null;
    }
    if (A || B || X || Y || D > EPS || E || W || (hyper && base.at.hyperPotion) || !Number.isFinite(raw)) return null;
    return { days: reached, raw, level, cost, atCost };
  }
  const test = score({});
  if (!test || test.days !== base.days || test.level !== base.end.level || test.cost !== base.total ||
      (base.toTarget != null && test.atCost !== base.toTarget) ||
      Math.abs(test.raw - base.seasonRaw) > req[base.end.level] * 0.0005) return null;
  return score;
}


// Try every pair on the local grid, then vary one coordinate of several
// distinct outcomes. Prioritize only a few of them for actual engine runs.
function shortlist(input, plan, base, current) {
  if (!base.end || base.end.level <= input.current.level) return { hints: [], scored: 0 };
  const score = makeProjection(input, plan, base, current);
  if (!score) return { hints: [], scored: 0 };
  const seen = new Set(), choices = [];
  const keys = KEYS.filter(k => base.at[k]);
  const grid = {};
  for (const k of keys) {
    const hi = Math.min(290, base.end.level + 1,
      WEEKLY.includes(k) ? base.weekEnd[base.at[k].week] + 2 : 290);
    grid[k] = [];
    for (let v = Math.max(input.current.level + 1, k === "hyperPotion" ? 285 : 260); v <= hi; v++) {
      if (allowed(v, input)) grid[k].push(v);
    }
  }
  const budget = input.current.date <= DEC ? 2100 : 3600;
  function tryHold(h) {
    const key = signature(h);
    if (seen.has(key) || seen.size >= budget) return;
    seen.add(key);
    const estimate = score(h);
    if (!estimate) return;
    const vals = Object.values(h);
    choices.push({ ...estimate, key, hold: h, seasonRaw: estimate.raw,
      edits: vals.length, distance: vals.reduce((s, n) => s + n, 0) });
  }
  tryHold({});
  for (const k of keys) for (const v of grid[k]) if (v > base.at[k].level) tryHold({ [k]: v });
  for (const [i, a] of keys.entries()) for (const b of keys.slice(i + 1)) {
    for (const x of grid[a]) for (const y of grid[b]) {
      if (x <= base.at[a].level && y <= base.at[b].level) continue;
      if (seen.size < budget * 0.7) tryHold({ [a]: x, [b]: y });
    }
  }
  const expanded = new Set();
  function unique(limit, onlyNew) {
    const grades = new Set(), list = [];
    choices.sort(compare);
    for (const c of choices) {
      if (!c.edits || (onlyNew && expanded.has(c.key))) continue;
      const mark = c.days + "/" + Math.round(c.raw / 10000);
      if (grades.has(mark)) continue;
      grades.add(mark);
      list.push(c);
      if (list.length === limit) break;
    }
    return list;
  }
  for (let round = 0; round < 5 && seen.size < budget; round++) {
    const leaders = unique(6, true);
    if (!leaders.length) break;
    for (const top of leaders) {
      expanded.add(top.key);
      for (const k of keys) {
        if (top.hold[k]) tryHold(side(top.hold, k, 0));
        for (const v of grid[k]) tryHold(side(top.hold, k, v));
      }
    }
  }
  const top = unique(12, false).filter(p => compare(p, base) < 0);
  const hints = top.slice(0, 4).map(p => p.hold);
  if (hints[0]?.dvaBomb) hints.push(side(hints[0], "dvaBomb", 0));
  const without = choices.find(c => c.edits && !c.hold.dvaBomb && compare(c, base) < 0);
  if (without) hints.push(without.hold);
  const preferred = {};
  for (const c of choices) if (c.edits === 1) {
    const k = Object.keys(c.hold)[0];
    preferred[k] ??= c.hold[k];
  }
  return { hints, scored: seen.size, preferred };
}

// First use is a constraint on *single* moves only. Recompute it after an accepted
// change, since moving one reward can change the level of every subsequent one.
function branches(input, path, key) {
  const first = path.at[key];
  if (!first || input.toggles?.[key] === false) return [];
  let high = Math.min(299, path.end.level + 1);
  if (WEEKLY.includes(key)) high = Math.min(high, path.weekEnd[first.week] + 1);
  if (key === "blueberry" && !input.useBlueberryAfter285) high = Math.min(high, 284);
  if (key === "adv" && !Object.keys(input.routine?.advRawByLevel ?? {}).length) high = Math.min(high, 290);
  const levels = [];
  for (let lv = first.level + 1; lv <= high; lv++) {
    if (allowed(lv, input) && (key !== "adv" || lv < 291 || input.routine?.advRawByLevel?.[lv])) levels.push(lv);
  }
  // Include an informative failed trial even when the next step is unreachable.
  if (!levels.length && first.level < 299) {
    for (let lv = first.level + 1; lv <= 299; lv++) {
      if (allowed(lv, input)) { levels.push(lv); break; }
    }
  }
  const edges = key === "potion269" ? [268, 270] : key === "potion279" ? [278, 280] :
    key === "blueberry" ? [280, 276, 270, 284] : [280, 284, 285, 276, 270, 290, 295];
  return [...new Set([levels[0], ...edges.filter(lv => levels.includes(lv)), ...levels])].filter(Boolean);
}

function pathsToTry(input, base, current, evaluate, cache, limit, preferred = {}) {
  // Stagger the eight coordinates before taking a second sample of any of them.
  const byKey = Object.fromEntries(KEYS.map(k => [k, branches(input, base, k)]));
  for (const [k, v] of Object.entries(preferred)) byKey[k] = [v, ...byKey[k].filter(l => l !== v)];
  const one = Object.fromEntries(KEYS.map(k => [k, []]));
  const room = () => cache.size < limit;
  const safeFirst = (a, b) => Number(!!a.issues.length) - Number(!!b.issues.length) || compare(a, b);
  if (current !== base) {
    const h = Object.fromEntries(Object.entries(current.hold).filter(([k, l]) => validHold(input, { [k]: l })));
    if (Object.keys(h).length) {
      evaluate(h);
      for (const k of Object.keys(h)) if (room()) evaluate(side(h, k, 0));
    }
  }
  for (let i = 0; i < Math.max(...KEYS.map(k => byKey[k].length)); i++) {
    for (const k of KEYS) {
      const lv = byKey[k][i];
      if (lv && room() && (i === 0 || cache.size < Math.ceil(limit * 0.72)))
        one[k].push(evaluate({ [k]: lv }, i === 0));
    }
  }
  const axes = KEYS.filter(k => one[k].length);
  for (const k of axes) one[k].sort(safeFirst);
  axes.sort((a, b) => safeFirst(one[a][0], one[b][0]));
  // Keep joint trials even when both single moves were neutral or inferior.
  for (let i = 0; i < axes.length && cache.size < limit * 0.72; i++) {
    for (let j = i + 1; j < axes.length && cache.size < limit * 0.72; j++) {
      evaluate({ ...one[axes[i]][0].hold, ...one[axes[j]][0].hold });
    }
  }
  const leaders = () => [...cache.values()].filter(p => p.eligible && !p.issues.length && p.edits).sort(compare);
  const seen = new Set();
  for (let round = 0; room() && round < 8; round++) {
    const seed = leaders().find(p => !seen.has(p.key));
    if (!seed) break;
    seen.add(seed.key);
    const moves = axes.map(k => [k, [...new Set([
      ...(seed.hold[k] ? [0] : []), ...one[k].slice(0, 3).map(p => p.hold[k]),
      ...branches(input, seed, k), ...byKey[k],
    ])]]);
    for (let t = 0; room() && t < Math.max(...moves.map(([, arr]) => arr.length)); t++) {
      for (const [k, arr] of moves) if (arr[t] !== undefined && room()) evaluate(side(seed.hold, k, arr[t]));
    }
  }
  return one;
}

// The compact ranking is least reliable when a weekly trigger or the actual
// D.Va gauge carries to the next day. Check a few nearby levels exactly.
function refine(input, cache, evaluate, room) {
  const stop = cache.size + room;
  const best = () => [...cache.values()].filter(p => p.eligible && !p.issues.length && p.end).sort(compare)[0];
  for (const k of ["extremePark", "dvaBomb"]) {
    const p = best(), first = p?.at[k];
    if (!first || !p.edits) continue;
    const cap = k === "dvaBomb" ? p.bombWindow : p.weekEnd[first.week];
    const later = branches(input, p, k).filter(lv => lv <= cap).sort((a, b) => a - b);
    for (const lv of [...new Set([later[0], later[1], later.at(-1)])]) {
      if (lv && cache.size < stop) evaluate(side(p.hold, k, lv));
    }
  }
  const p = best();
  if (!p?.edits) return;
  let h = p.hold;
  for (const k of Object.keys(h)) {
    if (cache.size >= stop) break;
    const floor = k === "hyperPotion" ? 284 : input.current.level;
    let v = h[k] - 1;
    while (v > floor && !allowed(v, input)) v--;
    if (v <= floor) continue;
    const trial = evaluate(side(h, k, v));
    if (trial.eligible && !trial.issues.length && compare(trial, best()) <= 0) h = trial.hold;
  }
}

function firstSteps(plan) {
  const result = {}, order = [];
  for (const row of plan.ledger) {
    if (!plan.seasonEnd || row.date > plan.seasonEnd.date) break;
    for (const step of row.steps) {
      const key = step.source;
      if (result[key] || !KEYS.includes(key)) continue;
      result[key] = { date: row.date, level: step.before.level, unitRaw: step.unitRaw,
        unitPercent: step.unitRaw * 100 / step.required };
      order.push({ key, ...result[key] });
    }
  }
  return { result, order };
}

function usage(p, key) {
  return { count: p.counts[key] ?? 0, raw: p.raw[key] ?? 0, first: p.steps?.result[key] ?? p.at[key] ?? null };
}

function advice(key, p, base, current, single, tiny) {
  const delayed = p?.hold[key];
  const solo = single[0];
  const test = delayed ? p : solo;
  let code;
  if (delayed) {
    code = p.days != null && (base.days == null || p.days < base.days) ? "earlierGoal" :
      (p.counts[key] ?? 0) > (base.counts[key] ?? 0) + EPS ? "moreUses" :
      (p.raw[key] ?? 0) > (base.raw[key] ?? 0) ? "higherUnit" : "jointGain";
    if (p.issues.length === 0 && base.issues.length && compare(base, p) <= 0) code = "protectPlan";
  } else if (!base.at[key]) code = key === "adv" && base.unknownAdv ? "missingAdvRate" : "noUse";
  else if (!p) code = "noSafeChoice";
  else if (current.hold[key] && current.issues.length) code = "currentConflict";
  else if (tiny && tiny.hold[key]) code = "belowThreshold";
  else if (solo?.issues.length) code = solo.issues[0];
  else if (key === "hyperPotion" || (key === "blueberry" && base.at[key].level >= 284) ||
    (key === "potion269" && base.at[key].level >= 269) ||
    (key === "potion279" && base.at[key].level >= 279)) code = "fixedUnit";
  else if (!solo) code = "noLaterTrial";
  else if (delta(solo, base).reach === "lost" || solo.days > base.days && base.days != null) code = "slower";
  else if (compare(solo, base) < 0 && negligible(solo, base)) code = "belowThreshold";
  else code = compare(solo, base) < 0 ? "otherCombination" : "noGain";
  return {
    code, holdUntil: p ? delayed ?? 0 : null, now: usage(base, key), current: usage(current, key),
    recommended: p ? usage(p, key) : null,
    later: test ? { ...usage(test, key), threshold: test.hold[key], scope: delayed ? "joint" : "single",
      vsImmediate: delta(test, base), conflicts: test.issues, lostRewards: [...test.lost.values()].filter(l => l.key === key) } : null,
  };
}

// Only for the engine's before02 flag. All season outcomes still use the
// complete original schedule. planExp(analysis:true) also runs many unrelated
// season-long removal scenarios. Do not replay future hunting at full volume
// in those scenarios when the checkpoint cannot reach those sessions.
function dawnInput(input, path) {
  const date = input.current.date;
  const result = { ...input, holdUntil: path.hold };
  const r = input.routine ?? {}, daily = r.daily ?? {};
  const changes = input.dayEdits?.[date] ?? {}, keys = Object.keys(changes);
  const onlyToday = keys.length && Object.keys(input.dayEdits).length === 1;
  // cleanDayEdits ignores a count object without an explicit carry flag.
  const zero = v => v === 0 || (!Array.isArray(v) && v?.count === 0 && v.carry === true);
  // A zero edit may have done nothing, or removed an entire starting lot.
  // For a calendar pass, with no subsequent edit, the carry flag cannot
  // affect the next morning. Remove the costly reference run only if a
  // native replay matches the entire preceding day, including steps, stock,
  // pass progress, the D.Va path, cooldowns and timestamps.
  if (date === "2026-12-30" && onlyToday && input.pass?.mode === "calendar" &&
      keys.every(k => k === "hunt" ? changes[k] === 0 : ["adv", "blueberry"].includes(k) && zero(changes[k]))) {
    const prior = path.previousDay;
    const remove = keys.filter(k => k !== "hunt" && !changes[k]?.carry && !prior.received[k] &&
      !prior.left.some(l => l.key === k) && !prior.expired.some(l => l.key === k));
    const simple = { ...result, dayEdits: undefined, owned: { ...input.owned },
      ownedLots: (input.ownedLots ?? []).filter(l => !remove.includes(l.key)) };
    for (const k of remove) delete simple.owned[k];
    const replay = planExp(simple, { analysis: false, details: true }).ledger[0];
    if (JSON.stringify(prior) === JSON.stringify(replay)) Object.assign(result, simple);
  }
  if (date === DEC && onlyToday) {
    // At the first-day checkpoint a zero quantity and a disabled ticket
    // consume the same amount (zero). Removal vs carry only happens afterwards.
    if (keys.length && keys.every(k => (k === "adv" || k === "blueberry") && zero(changes[k]))) {
      result.dayEdits = undefined;
      result.toggles = { ...input.toggles };
      for (const k of keys) result.toggles[k] = false;
    } else if (keys.length === 1 && changes.hunt === 0 && !input.events?.dvaHunt?.inField &&
        input.pass?.mode === "calendar" && (!daily.asOf || daily.asOf === date)) {
      // No field, so neither coupons nor an uncredited D.Va activation can
      // grant EXP before this same-day checkpoint.
      result.dayEdits = undefined;
      result.routine = { ...r, huntHalfHours: 0, daily: { ...daily, huntHalfHoursToday: 0 } };
      return result;
    }
  }
  if (daily.asOf && daily.asOf !== date) return result;
  const n = r.huntHalfHours ?? 0;
  // The starting day is preserved exactly by huntHalfHoursToday. Starting
  // Dec 30 leaves at most 7199 seconds on the second day (3 sessions). Keep
  // the original if that day's edits can consult the full-day reference.
  const cap = date === DEC ? 0 : date === "2026-12-30" && !input.dayEdits?.[DEC] &&
    (!input.dayEdits || input.pass?.mode === "calendar") ? 3 : n;
  if (n > cap) result.routine = { ...r, huntHalfHours: cap,
    daily: { ...daily, huntHalfHoursToday: daily.huntHalfHoursToday ?? n } };
  return result;
}

// Same-day, farm-first checkpoint only. In simulate(), once the starting
// potions are used, the only dawn-specific rules are the remaining seconds,
// the per-entry duration and the pre-booking farm call. On a scratch replay
// with no competing deadlines, the first-day clock and the expiring-lot
// queue reproduce those three exactly. Never score this replay as a season.
function timedFirstDay(input) {
  const r = input.routine ?? {}, lots = input.ownedLots ?? [];
  if (input.current.date !== DEC || r.dawnPriority === "hunt" || input.pass?.mode !== "calendar" ||
      Object.keys(input.dayEdits ?? {}).length || lots.some(l => l.expiresAt?.slice(0, 10) <= DEC)) return;
  const [h, m, s = 0] = (input.current.time ?? "00:00").split(":").map(Number);
  const start = h * 3600 + m * 60 + s;
  const budget = start === 7199 ? 1 : 7199 - start;
  if (budget <= 0) return;
  const t = 86400 - budget;
  const time = [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60]
    .map(n => String(n).padStart(2, "0")).join(":");
  const seconds = r.dawnBlueberrySeconds ?? r.blueberrySeconds ?? 1800;
  const count = input.toggles?.blueberry === false ? 0 :
    Math.min(r.blueberryPerDay ?? Infinity, Math.floor(budget / seconds));
  const trial = { ...input, current: { ...input.current, time }, routine: { ...r, blueberrySeconds: seconds } };
  if (!count || (input.holdUntil?.blueberry ?? 0) > input.current.level) {
    const row = planExp(trial, { analysis: false, details: !!count }).ledger[0];
    if (!count) return row.level >= 280;
    // If the potions did not unlock farms, the pre-booking step is empty.
    // Farms can still unlock later, exactly as on an ordinary timed day.
    const next = row.steps.find(v => !["hyperPotion", "potion269", "potion279"].includes(v.source));
    const level = next?.before.level ?? row.level;
    if (level >= 280) return true;
    if (level < input.holdUntil.blueberry) return row.level >= 280;
  }
  // An existing lot must cover every possible early run and have one
  // second to spare. Otherwise use the original checkpoint, unchanged.
  const chosen = lots.find(l => l.key === "blueberry" && l.count >= count);
  if (!chosen || count * seconds >= budget) return;
  trial.ownedLots = lots.map(l => l === chosen ? { ...l, expiresAt: DEC + "T23:59:59" } : l);
  const row = planExp(trial, { analysis: false }).ledger[0];
  if (row.used.blueberry >= count || row.level >= 280) return row.level >= 280;
}

// Lower bound from guaranteed farm entries issued at the start of the day.
// No user lots may compete for the early time slot.
function farmsReachDawn(input, path) {
  const row = path.decemberDay;
  const r = input.routine ?? {};
  if (!row || input.current.date >= DEC || input.pass?.mode !== "calendar" ||
      r.dawnPriority === "hunt" || input.toggles?.blueberry === false ||
      input.dayEdits?.[DEC]?.blueberry !== undefined || (path.hold.blueberry ?? 0) > row.before.level ||
      input.ownedLots?.some(l => l.expiresAt?.slice(0, 10) === DEC)) return false;
  const seconds = r.dawnBlueberrySeconds ?? r.blueberrySeconds ?? 1800;
  let available = 0;
  for (const g of row.grants) if (g.key === "blueberry" && ["free", "exp", "premium"].includes(g.origin))
    available += g.count;
  const count = Math.min(available, r.blueberryPerDay ?? Infinity, Math.floor(7199 / seconds));
  if (!count) return false;
  // From burning 278, *all* rewards before reaching 280 use one denominator.
  // Count one unboosted park run only when even the maximum farm reservation
  // leaves room for it. On a farm-first day, park is the next reservation.
  const maxFarms = Math.min(r.blueberryPerDay ?? Infinity, Math.floor(7199 / seconds));
  const parkRuns = input.burning !== false && row.before.level === 278 && row.quantities.park > 0 &&
    !input.dayEdits?.[DEC] && maxFarms * seconds + (r.activityMinutes?.parkPerRun ?? 3) * 60 <= 7199 ? 1 : 0;
  // Isolate those guaranteed runs on one active day. Earlier instant
  // potions or more farms cannot reduce their pre-280 level or their yield.
  const test = planExp({ current: { level: row.before.level, exp: row.before.exp, expUnit: "raw", date: path.end.date },
    targetLevel: 280, burning: input.burning, pass: { enabled: false }, owned: { blueberry: count },
    events: { passBoosters: false, snowRush: false, whiteArcus: false, dvaHunt: false },
    routine: { parkRuns, blueberrySeconds: seconds, daily: { grandis: false }, weekly: { epicDungeon: false } } },
    { analysis: false });
  return test.firstHit?.source === "blueberry" || (parkRuns === 1 && test.firstHit?.source === "park");
}

// Converse upper bound for a Thursday with three guaranteed 30-minute
// entries. At most 1,799 seconds remain: no hunt, D.Va, sauna ticket, or
// 30-minute epic. Two park runs cannot complete a fresh weekly quest.
// Use this bound only if the full ledger actually paid every other possible
// source at 278. A 276 starter is credited the entire rest of that level.
function belowDawnEvenAt278(input, path) {
  const row = path.decemberDay, r = input.routine ?? {};
  if (!row?.steps || !path.decemberPrior || ![276, 278].includes(row.before.level) ||
      input.burning === false || input.pass?.mode !== "calendar" || input.dayEdits?.[DEC] ||
      r.dawnPriority === "hunt" || input.toggles?.blueberry === false ||
      (path.hold.blueberry ?? 0) > row.before.level || (r.blueberryPerDay ?? 3) < 3 ||
      (r.dawnBlueberrySeconds ?? r.blueberrySeconds ?? 1800) !== 1800 ||
      (r.activityMinutes?.epicDungeon ?? 30) < 30 || r.parkRuns !== 2 ||
      r.saunaHoursPerWeek || r.saunaHoursThisWeek || r.daily?.desertSnowHours ||
      row.quantities.bosses || row.quantities.park !== 2 || row.quantities.grandis !== 1 ||
      row.quantities.piggyBank !== 3 || input.events?.piggyBank?.monsterLevel != null) return false;
  let farms = 0, boosters = 0, tickets = 0;
  for (const g of [...path.decemberPrior.left, ...row.grants]) {
    if (!["blueberry", "adv", "booster", "sauna", "coupon3x", "coupon4x", "piggyBank"].includes(g.key) ||
        g.expiresAt?.slice(0, 10) <= DEC) return false;
    if (g.key === "blueberry" && ["free", "exp", "premium"].includes(g.origin)) farms += g.count;
    if (g.key === "booster") boosters += g.count;
    if (g.key === "adv") tickets += g.count;
  }
  if (farms < 3 || boosters !== row.quantities.booster) return false;
  const sources = ["piggyBank", "booster", "park", "grandis"];
  if (row.steps.some(s => sources.includes(s.source) && s.before.level !== 278)) return false;
  const extra = sources.reduce((n, k) => n + row.sources[k], 0);
  const adv = (path.hold.adv ?? 0) > 278 ? 0 : tickets;
  if (!Number.isSafeInteger(adv)) return false;
  const max = planExp({ current: { level: 278, date: path.end.date }, targetLevel: 280, burning: true,
    pass: { enabled: false }, owned: { blueberry: 3, adv },
    events: { passBoosters: false, snowRush: false, whiteArcus: false, dvaHunt: false },
    routine: { daily: { grandis: false }, weekly: { epicDungeon: false } } },
    { analysis: false, details: true }).ledger[0];
  const start = row.before.level === 278 ? row.before.exp : 0;
  // Reserve a whole point for the simulator's fractional starting balance.
  return max.level === 278 && start + max.exp + extra + 1 < max.steps[0].required;
}

/**
 * Pure, deterministic search. Pass the same input as planExp (not the form state).
 * A non-null holdUntil replaces the entire old map. {} is immediate, null means
 * there is no automatic action. Never merge the returned keys into the old hold.
 */
export function recommendRewardOrder(input) {
  const cache = new Map(), dawnCache = new Map();
  const edits = Object.keys(input.dayEdits ?? {}).length;
  let bases = [], dawnRuns = 0, immediatePlan;
  const evaluate = (h, details = false, original = false) => {
    const key = signature(h);
    if (cache.has(key)) return cache.get(key);
    const plan = planExp(original ? input : { ...input, holdUntil: h }, { analysis: false, details: details || edits > 0 });
    if (!Object.keys(h).length) immediatePlan = plan;
    const p = summarize(plan, h, input);
    if (p.dawn === undefined && input.current.date < DEC) {
      p.previousDay = plan.ledger[0];
      const index = plan.ledger.findIndex(day => day.date === DEC);
      p.decemberDay = plan.ledger[index];
      p.decemberPrior = plan.ledger[index - 1];
    }
    if (details || edits) p.steps = firstSteps(plan);
    p.eligible = validHold(input, h);
    p.issues = conflicts(p, bases);
    cache.set(key, p);
    return p;
  };
  const checkDawn = (p, allowRun = true) => {
    if (p.dawn !== undefined) return true;
    // Before the first 280 all thresholds >= 280 have the same effect.
    // Edits reference the unrestricted day's quantities, so keep their exact keys.
    const k = edits ? p.key : KEYS.map(key => Math.min(p.hold[key] ?? 0, 280)).join("/");
    if (dawnCache.has(k)) {
      p.dawn = dawnCache.get(k);
      return true;
    }
    if (!allowRun) return false;
    if (farmsReachDawn(input, p)) {
      p.dawn = true;
      dawnCache.set(k, true);
      return true;
    }
    if (belowDawnEvenAt278(input, p)) {
      p.dawn = false;
      dawnCache.set(k, false);
      return true;
    }
    const reduced = dawnInput(input, p);
    const timed = timedFirstDay(reduced);
    if (timed !== undefined) {
      p.dawn = timed;
      dawnCache.set(k, timed);
      return true;
    }
    // If the exact first-day replay does not apply, use the native dawn
    // analysis. A full day's outcome is not a proxy for it.
    const { dec31 } = planExp(reduced, { analysis: true, details: false });
    dawnRuns++;
    p.dawn = dec31?.before02?.reached ?? null;
    dawnCache.set(k, p.dawn);
    return true;
  };
  const h = normalized(input.holdUntil);
  // Validate the original input first. An invalid 0/null would otherwise alias
  // the immediate cache entry. Validate both names even when aliases coexist.
  const current = evaluate(h, true, true);
  const base = evaluate({}, true);
  bases = current === base ? [base] : [base, current];
  for (const b of bases) checkDawn(b);
  for (const b of bases) b.issues = conflicts(b, bases);
  const dec = input.current.date <= DEC;
  const { hints, scored, preferred } = shortlist(input, immediatePlan, base, current);
  const limit = edits ? Math.max(9, Math.floor((dec ? 12 : 26) / (1 + edits / 18))) :
    scored ? dec ? 12 : input.current.date <= "2027-01-20" ? 14 : input.current.date < "2027-02-10" ? 18 : 26 :
    dec ? 21 : input.current.date <= "2027-01-20" ? 32 : input.current.date < "2027-02-10" ? 48 : 72;
  const one = base.end ? pathsToTry(input, base, current, evaluate, cache, limit, preferred) :
    Object.fromEntries(KEYS.map(k => [k, []]));
  for (const h of hints) evaluate(h);
  const extra = scored ? 5 : 0;
  if (extra) refine(input, cache, evaluate, extra);
  const ranked = [...cache.values()].filter(p => p.eligible && !p.issues.length && p.end).sort(compare);
  let winner = null, tiny = null;
  for (const p of ranked) {
    if (p !== base && !base.issues.length && negligible(p, base)) {
      tiny = p;
      winner = base;
      break;
    }
    // Do not guess a protected dawn when the analysis budget has been spent.
    if (!checkDawn(p, dawnRuns < bases.length + 2 || !bases.some(b => b.dawn))) {
      p.issues.push("dawnNotChecked");
      continue;
    }
    p.issues = conflicts(p, bases);
    if (!p.issues.length) { winner = p; break; }
  }
  const describe = p => {
    if (p && !p.steps) p.steps = firstSteps(planExp({ ...input, holdUntil: p.hold }, { analysis: false, details: true }));
  };
  describe(winner);
  for (const k of KEYS) if (!winner?.hold[k] && one[k][0]?.at[k]) describe(one[k][0]);
  if (bases.some(b => b.dawn)) for (const k of KEYS) {
    const t = one[k][0];
    if (t && t.dawn === undefined) {
      if (checkDawn(t, false)) t.issues = conflicts(t, bases);
      else if (!t.issues.includes("dawnNotChecked")) t.issues.push("dawnNotChecked");
    }
  }
  const reasons = Object.fromEntries(KEYS.map(k => [k, advice(k, winner, base, current, one[k], tiny)]));
  const chosen = winner ? summary(winner) : null;
  return {
    status: !base.end ? "seasonClosed" : !winner ? "noSafeChoice" : !winner.edits ? "immediate" :
      winner === current ? "keep" : "hold",
    holdUntil: chosen?.holdUntil ?? null,
    recommendation: chosen, current: summary(current), immediate: summary(base),
    vsCurrent: winner ? delta(winner, current) : null, vsImmediate: winner ? delta(winner, base) : null,
    immediateVsCurrent: delta(base, current), reasons, firstUses: winner?.steps.order ?? [],
    lostRewards: chosen?.lostRewards ?? null,
    conflicts: { current: current.issues, immediate: base.issues },
    search: { tested: cache.size, limit: limit + hints.length + extra, scored, dawnRuns, exact: false,
      dawnSkipped: [...cache.values()].filter(p => p.issues.includes("dawnNotChecked")).length },
  };
}
