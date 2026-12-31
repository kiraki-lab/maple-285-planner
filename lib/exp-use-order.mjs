// 한 번에 쓰는 보상만 비교한다. items 배열 자체가 화면의 고정 우선순위다.
// exp는 입력 퍼센트, 경로 안의 exp는 원량이다. 단가는 같은 레벨에서 한 번만 읽는다.
export function bestUseOrder({ level, exp, burning = false, hyperPotion = false, required, items }) {
  const list = items.filter(item => item.count > 0 && Number.isFinite(item.count));
  const n = list.length, size = 1 << n;
  const limits = [], units = list.map(() => []);
  const need = lv => limits[lv] ??= required(lv);
  const rate = (i, lv) => units[i][lv] ??= list[i].unit(lv);
  const deps = list.map(item => {
    if (item.after == null) return 0;
    const index = list.findIndex(other => other.key === item.after);
    return index < 0 ? size : 1 << index;
  });
  const available = (s, mask, i) => s.level < 300 && !(mask & (1 << i)) &&
    (mask & deps[i]) === deps[i] && s.level >= (list[i].minLevel ?? 0);
  const compare = (a, b) => a.level - b.level || a.exp - b.exp;
  const pct = s => s.level === 300 ? 0 : s.exp * 100 / need(s.level);
  const point = s => ({ level: s.level, exp: s.exp, percent: pct(s) });
  const diff = (a, b) => (a.level - b.level - (a.skips - b.skips)) * 100 + (pct(a) - pct(b));
  // 천분율 입력에서 부동소수점 곱셈으로 한 EXP를 더 얻지 않도록 한다.
  function startRaw() {
    if (level >= 300) return 0;
    const milli = Math.round(exp * 1000);
    if (milli / 1000 === exp && Number.isSafeInteger(need(level))) {
      return Number(BigInt(need(level)) * BigInt(milli) / 100000n);
    }
    return Math.floor(need(level) * exp / 100);
  }
  const start = { level, exp: startRaw(), skips: 0 };
  const initial = hyperPotion && level === 284 ? { level: 285, exp: start.exp, skips: 0 } : start;

  // margin은 시작 경험치를 더 줘도 같은 단가로 같은 수량을 쓸 수 있는 경계다.
  function spend(s, i, count, trace) {
    let { level: lv, exp: x, skips } = s;
    let rest = count, raw = 0, margin = Infinity, potion = false;
    const continuous = list[i].continuous;
    while (rest > 0 && lv < 300 && lv < (list[i].beforeLevel ?? 300)) {
      const unit = rate(i, lv), gap = need(lv) - x;
      if (!(unit > 0)) return null;
      const batch = continuous ? gap / unit : Math.ceil(gap / unit);
      const take = Math.min(rest, batch);
      const amount = continuous && take === batch ? gap : unit * take;
      if (!continuous) margin = Math.min(margin, gap - (Math.ceil(take) - 1) * unit);
      x += amount;
      raw += amount;
      rest -= take;
      while (lv < 300 && x >= need(lv)) {
        x -= need(lv);
        if (burning && lv < 284) { lv += 2; skips++; }
        else lv++;
        if (lv === 284 && hyperPotion) { potion = true; lv++; }
      }
      if (lv < 300) margin = Math.min(margin, need(lv) - x);
    }
    if (rest > 0 && lv < 300 && !trace) return null;
    if (trace) {
      trace.count = count - rest;
      trace.raw = raw - (lv === 300 ? x : 0);
      if (potion) trace.hyperPotion = true;
    }
    return { level: lv, exp: lv === 300 ? 0 : x, skips, margin, path: 0, cut: 0, slope: 0 };
  }

  // 285 이후 사용을 끈 농장은 처음부터 연달아 써도 못 쓰는 장수를
  // 먼저 빼고, 남은 전량을 허용 레벨 안에서 쓰는 경로끼리만 비교한다.
  let mustFinish = 0;
  for (let i = 0; i < n; i++) {
    if (!list[i].beforeLevel) continue;
    const trace = {};
    spend(initial, i, list[i].count, trace);
    list[i] = { ...list[i], count: trace.count };
    if (trace.count) mustFinish |= 1 << i;
  }

  // 경로 번호는 항목 인덱스를 한 자리씩 붙인다. 같은 집합 안에서는 길이가 같다.
  const radix = n + 1;
  function put(table, mask, state, path, cut = 0, low = false) {
    const old = table[mask];
    if (old) {
      const order = compare(state, old) * (low ? -1 : 1);
      if (order < 0 || (!order && path >= old.path)) return;
    }
    state.path = path;
    state.cut = cut;
    table[mask] = state;
  }

  const length = new Uint8Array(size);
  for (let mask = 1; mask < size; mask++) length[mask] = length[mask >> 1] + (mask & 1);
  function finish(table, low = false, prefix = [], offset = 0) {
    let best;
    for (let mask = 0; mask < size; mask++) {
      const s = table[mask];
      if (!s) continue;
      const fixed = prefix[length[mask] + offset];
      let terminal = true;
      for (let i = 0; i < n; i++) {
        if (!available(s, mask, i)) continue;
        if (fixed !== undefined && fixed !== i) continue;
        const next = spend(s, i, list[i].count);
        if (!next) continue;
        terminal = false;
        put(table, mask | (1 << i), next, s.path * radix + i + 1, s.cut, low);
      }
      if (terminal && fixed === undefined && (mask & mustFinish) === mustFinish &&
        (!best || compare(s, best) * (low ? -1 : 1) > 0)) best = s;
    }
    return best;
  }
  function whole(s, mask, low = false, prefix = []) {
    const table = new Array(size);
    table[mask] = { ...s, path: 0 };
    return { table, end: finish(table, low, prefix) };
  }

  // k개를 먼저 쓰고 나머지는 나중에 쓴다. open[mask]에는 k에 따른
  // 최고점의 구간들을 둔다. 아직 나머지를 쓰지 않아 선행 조건은 미충족이다.
  // 한 구간은 같은 레벨에서 exp(k) = exp(lo) + (k-lo) * slope.
  function split(table, lastLevel, prefix = []) {
    const closed = new Array(size);
    for (let i = 0; i < n; i++) {
      const item = list[i], bit = 1 << i;
      const step = item.continuous ? 0.01 : 1;
      const stop = Math.ceil(item.count / step - 1e-10);
      if (stop <= 1 || item.minLevel > lastLevel) continue;
      // 단가가 고정이면 뒤 조각까지 앞에서 써도 손해가 없다.
      if (rate(i, Math.max(initial.level, item.minLevel ?? 0)) === rate(i, lastLevel)) continue;
      const open = new Array(size);
      for (let mask = 0; mask < size; mask++) {
        if (mask & bit) continue;
        const before = table[mask], fixed = prefix[length[mask]];
        const direct = before && (fixed === undefined || fixed === i) && available(before, mask, i);
        const parents = [];
        for (let j = 0; j < n; j++) {
          if (fixed !== undefined && fixed !== j) continue;
          const prev = mask ^ (1 << j);
          if (prev < mask && open[prev]?.length && (prev & deps[j]) === deps[j]) {
            parents.push({ j, rows: open[prev], index: 0, next: 1, line: null });
          }
        }
        if (!direct && !parents.length) continue;
        const rows = open[mask] = [];
        // 다른 경로의 경계에 도달해도 자기 구간이 남은 경로는 재계산하지 않는다.
        if (direct) parents.push({ j: i, next: 1, line: null });
        for (let k = 1; k < stop;) {
          let until = stop, best;
          const candidates = [];
          for (const parent of parents) {
            const { j, rows: source } = parent;
            if (parent.next <= k) {
              parent.line = null;
              parent.next = stop;
              let mid, slope, path, margin;
              if (j === i) {
                mid = spend(before, i, k * step);
                if (!mid || mid.level === 300) continue;
                slope = rate(i, mid.level) * step;
                path = before.path * radix + i + 1;
                margin = need(mid.level) - mid.exp;
              } else {
                while (source[parent.index]?.hi <= k) parent.index++;
                const row = source[parent.index];
                if (!row) continue;
                if (row.lo > k) {
                  parent.next = row.lo;
                  until = Math.min(until, parent.next);
                  continue;
                }
                parent.next = row.hi;
                until = Math.min(until, row.hi);
                if (row.level < (list[j].minLevel ?? 0)) continue;
                const s = { level: row.level, exp: row.exp + (k - row.lo) * row.slope, skips: row.skips };
                mid = spend(s, j, list[j].count);
                if (!mid || mid.level === 300) continue;
                slope = row.slope;
                if (list[j].continuous && mid.level !== s.level) {
                  slope *= rate(j, mid.level) / rate(j, s.level);
                }
                path = row.path * radix + j + 1;
                margin = mid.margin;
              }
              parent.next = Math.min(parent.next, k + Math.max(1, Math.ceil(margin / slope - 1e-9)));
              parent.line = mid;
              parent.base = mid.exp;
              parent.lo = k;
              mid.slope = slope;
              mid.path = path;
            }
            until = Math.min(until, parent.next);
            const line = parent.line;
            if (!line) continue;
            line.exp = parent.base + (k - parent.lo) * line.slope;
            candidates.push(line);
            if (!best || compare(line, best) > 0 || (!compare(line, best) && line.path < best.path)) best = line;
          }
          if (best) {
            for (const other of candidates) {
              if (other.level !== best.level || other.slope <= best.slope) continue;
              const cross = (best.exp - other.exp) / (other.slope - best.slope);
              until = Math.min(until, k + Math.max(1, Math.ceil(cross - 1e-9)));
            }
            const last = rows.at(-1);
            if (last && last.hi === k && last.path === best.path && last.level === best.level &&
              last.slope === best.slope && last.exp + (k - last.lo) * last.slope === best.exp) {
              last.hi = until;
            } else rows.push({ level: best.level, exp: best.exp, skips: best.skips, slope: best.slope,
              path: best.path, lo: k, hi: until });
          }
          k = until;
        }
        const closeKey = prefix[length[mask] + 1];
        if (closeKey !== undefined && closeKey !== i) continue;
        for (const row of rows) {
          if (row.path % radix === i + 1) continue; // 두 조각이 붙으면 몰아 쓰기다.
          // 뒤 한 개의 단가가 구간 기울기 이상이면 앞을 늘릴 이득이 없다.
          // 연속 시간 보상 등으로 이 조건을 벗어나면 구간 안도 직접 본다.
          const endK = row.slope <= rate(i, row.level) * step ? row.lo + 1 : row.hi;
          for (let k = row.lo; k < endK; k++) {
            const s = { level: row.level, exp: row.exp + (k - row.lo) * row.slope, skips: row.skips };
            const cut = k * step;
            const end = spend(s, i, item.count - cut);
            if (end) put(closed, mask | bit, end, row.path * radix + i + 1, cut);
          }
        }
      }
    }
    return finish(closed, false, prefix, 1);
  }

  function ids(path) {
    const list = [];
    while (path) { list.unshift(path % radix - 1); path = Math.floor(path / radix); }
    return list;
  }

  const high = whole(initial, 0);
  // 최저도 추천과 같은 보상을 다 쓴 순서끼리 견준다. 낮은 자리만 남기면 최소 레벨에
  // 걸려 끝까지 못 가는 수가 있어, 그때만 모든 순서를 직접 본다.
  const used = s => ids(s.path).reduce((mask, i) => mask | (1 << i), 0);
  function lowest(target) {
    let worst;
    (function visit(s, mask, path) {
      if (mask === target || s.level === 300) {
        if (!worst || compare(s, worst) < 0) worst = { ...s, path };
        return;
      }
      for (let i = 0; i < n; i++) {
        if (!(target & (1 << i)) || !available(s, mask, i)) continue;
        const next = spend(s, i, list[i].count);
        if (next) visit(next, mask | (1 << i), path * radix + i + 1);
      }
    })(initial, 0, 0);
    return worst;
  }
  let low = whole(initial, 0, true).end;
  if (high.end.level < 300 && used(low) !== used(high.end)) low = lowest(used(high.end));
  const extra = n >= 2 && high.end.level < 300 && high.end.level > initial.level && split(high.table, high.end.level);
  const worthSplit = result => result && diff(result, high.end) >= 0.1 - 1e-10;
  const sameDisplay = (a, b) => a.level === b.level && pct(a).toFixed(2) === pct(b).toFixed(2);

  // 분할 시에는 같은 첫 종류라도 앞 조각 수가 다를 수 있어, 수량을
  // 확정하지 않고 앞쪽 종류만 고정한 뒤 가능한 최대 도착점을 본다.
  function firstSplit() {
    let result = extra;
    const prefix = [];
    for (let pos = 0; pos <= n; pos++) {
      const next = ids(result.path)[pos];
      if (next === undefined) break;
      for (let j = 0; j < next; j++) {
        if (pos === 0 && !available(initial, 0, j)) continue;
        if (prefix.includes(j) && (list[j].count <= 1 && !list[j].continuous ||
          prefix.at(-1) === j || new Set(prefix).size < prefix.length)) continue;
        const fixed = [...prefix, j];
        const candidate = split(whole(initial, 0, false, fixed).table, high.end.level, fixed);
        if (!worthSplit(candidate) || !sameDisplay(candidate, extra)) continue;
        result = candidate;
        break;
      }
      prefix.push(ids(result.path)[pos]);
    }
    return result;
  }

  // 중간에 반올림하지 않는다. 최종 표시가 같은 경로 중 목록 순으로
  // 가장 이른 것을 찾을 때만 가능한 접두사마다 남은 최고점을 다시 본다.
  function stepsFor(target, tie) {
    const steps = [], left = Object.fromEntries(list.map(item => [item.key, item.count]));
    let s = initial, mask = 0;
    if (initial !== start) steps.push({ key: "hyperPotion", count: 1, before: point(start), after: point(s), raw: need(284) });
    const indices = ids(target.path);
    while (indices.length && s.level < 300) {
      let i = indices.shift();
      if (tie) {
        for (let j = 0; j < i; j++) {
          if (!available(s, mask, j)) continue;
          const next = spend(s, j, list[j].count);
          if (!next) continue;
          const alt = whole(next, mask | (1 << j)).end;
          if (!alt || !sameDisplay(alt, target)) continue;
          i = j;
          indices.splice(0, indices.length, ...ids(alt.path));
          break;
        }
      }
      const key = list[i].key, amount = indices.includes(i) ? target.cut : left[key];
      const step = { key, before: point(s) };
      s = spend(s, i, amount, step);
      step.after = point(s);
      steps.push(step);
      left[key] -= step.count;
      if (left[key] < 1e-10) { left[key] = 0; mask |= 1 << i; }
    }
    return { steps, state: s, end: point(s), left };
  }
  const best = worthSplit(extra) ? stepsFor(firstSplit(), false) : stepsFor(high.end, true);
  const worst = stepsFor(low, false);
  const blocked = best.end.level === 300 ? [] : list.filter(item => best.left[item.key] > 0).map(item => item.key);
  return { start: point(start), steps: best.steps, end: best.end, worst: { steps: worst.steps, end: worst.end },
    gainPp: diff(best.state, worst.state), blocked, left: best.left };
}
