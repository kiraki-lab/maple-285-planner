import { useEffect, useState } from "react";
import { TIMING_KEYS } from "./exp-input.mjs";
import { fmt, md, names, point, quantity } from "./exp-model.mjs";
import { Group, Picture, usePlanner } from "./exp-ui";

// 입력마다 작업을 분리한다. 입력을 바꾸거나 탭을 나가면 이전 계산도 멈춘다.
function useOrder(input, s, units) {
  const [answer, setAnswer] = useState(null);
  useEffect(() => {
    let stopped = false, worker, timer;
    function finish(result) {
      worker?.terminate();
      if (!stopped) setAnswer({ input, s, units, result });
    }
    function fallback() {
      worker?.terminate();
      clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          const { recommendRewardOrder } = await import("../../lib/challengers-exp-order.mjs");
          if (!stopped) finish(recommendRewardOrder(input));
        } catch {
          finish(null);
        }
      }, 300);
    }
    timer = setTimeout(() => {
      try {
        worker = new Worker(new URL("./exp-order.worker.mjs", import.meta.url), { type: "module" });
        worker.onmessage = event => finish(event.data);
        worker.onerror = event => { event.preventDefault(); fallback(); };
        worker.onmessageerror = fallback;
        worker.postMessage(input);
      } catch {
        fallback();
      }
    }, 80);
    return () => {
      stopped = true;
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [input, s, units]);
  return answer;
}

const reasons = {
  earlierGoal: "이 레벨까지 모아 쓰면 목표에 더 빨리 닿습니다.",
  higherUnit: "같은 수량으로 경험치를 더 받습니다.",
  moreUses: "이때부터 쓰면 시즌 안에 더 많이 쓸 수 있습니다.",
  jointGain: "다른 보상과 이 순서로 쓰면 경험치를 더 받습니다.",
  fixedUnit: "레벨이 올라도 받는 경험치가 같습니다.",
  noLaterTrial: "더 미룰 만한 레벨이 없습니다.",
  slower: "더 미루면 목표에 늦게 닿습니다.",
  noGain: "이 보상만 미뤄도 도달일이나 마감 경험치가 나아지지 않습니다.",
  belowThreshold: "미뤄도 도달일은 바뀌지 않고 마감 차이는 0.1%p 미만입니다.",
  otherCombination: "이 보상보다 다른 보상을 미루는 편이 유리합니다.",
  expired: "미루면 기한 안에 다 쓰지 못합니다.",
  unusedAtClose: "미루면 시즌이 끝날 때 보상이 남습니다.",
  unusedAtMax: "미루면 300레벨에 닿을 때 보상이 남습니다.",
  chargeCap: "더 모으면 한도를 넘겨 충전 기회를 놓칩니다.",
  uncreditedCharge: "미루면 경험치를 받지 못하는 날에 충전분을 씁니다.",
  fewerBombs: "미루면 자폭을 쓸 수 있는 횟수가 줄어듭니다.",
  fewerUses: "미루면 시즌 동안 쓸 수 있는 양이 줄어듭니다.",
  missedSlot: "미루면 정해진 날에 받을 보상을 놓칩니다.",
  extraDayGrant: "미루면 날짜별 계획보다 보상이 더 필요합니다.",
  changedDayRemoval: "미루면 날짜별 계획에서 뺀 수량이 달라집니다.",
  changedBombEdit: "미루면 자폭을 뺀 날의 충전량이 달라집니다.",
  moreMaplePoints: "미루면 시즌 동안 메포가 더 듭니다.",
  moreToTarget: "미루면 목표에 닿기까지 메포가 더 듭니다.",
  dawn280: "미루면 12/31 새벽 2시 전에 280레벨에 닿지 못합니다.",
  midnight280: "미루면 12/31 밤까지 280레벨에 닿지 못합니다.",
  dawnNotChecked: "미루면 12/31 새벽 2시 전 280레벨 도달을 확인할 수 없습니다.",
  protectPlan: "바로 쓰면 비용이나 놓치는 보상이 늘어날 수 있습니다.",
  currentConflict: "지금처럼 보관하면 비용이나 놓치는 보상이 늘어날 수 있습니다.",
};

function amount(raw) {
  return raw >= 1e12 ? fmt(raw / 1e12, 2) + "조" : fmt(raw / 1e8, 1) + "억";
}

function Efficiency({ first, now, level, code }) {
  const { key, unitRaw } = first;
  const n = key === "adv" ? 1000 : 1;
  const unit = quantity(key, n);
  if (key === "hyperPotion" && level < 284) return <>{unit} {amount(unitRaw)} · 더 기다려도 양이 같습니다</>;
  if (!now) return <>{unit} {amount(unitRaw * n)}</>;
  const fixed = code === "fixedUnit" || key === "hyperPotion" ||
    (key === "blueberry" && level >= 284) || (key === "potion269" && level >= 269) ||
    (key === "potion279" && level >= 279);
  if (fixed && now === unitRaw) return <>{unit} {amount(now * n)} · 더 기다려도 양이 같습니다</>;
  const ratio = unitRaw / now;
  if (Math.abs(ratio - 1) < .005) return <>{unit} {amount(unitRaw * n)}</>;
  return <>지금 {unit} {amount(now * n)} → 그때 {amount(unitRaw * n)}
    {fixed ? " · 더 기다려도 양이 같습니다" :
      <b className={ratio > 1.005 ? "purple" : ""}> · {ratio.toFixed(2)}배</b>}</>;
}

function costLine({ maplePointsChange: total, toTargetChange: target, daysSaved }) {
  const current = daysSaved < 0;
  const price = n => fmt(Math.abs(n)) + ((current ? -n : n) > 0 ? " 메포 더 듭니다" : " 메포 덜 듭니다");
  const text = [target && "목표까지 " + price(target), total && "시즌 전체 " + price(total)].filter(Boolean).join(" · ");
  return current && text ? "지금 방식은 " + text : text;
}

function comparison(diff) {
  const { reach, daysSaved, gaugeGainPp: gain } = diff;
  if (reach === "gained") return "이렇게 쓰면 목표에 닿습니다";
  if (reach === "lost") return "지금 방식으로만 목표에 닿습니다";
  if (daysSaved > 0) return daysSaved + "일 빨라집니다";
  if (daysSaved < 0) return "지금 방식이 " + -daysSaved + "일 빠릅니다";
  const change = Math.abs(gain) >= .1 ? "마감 " + (gain > 0 ? "+" : "−") + Math.abs(gain).toFixed(2) + "%p" : "";
  if (reach === "neither") return change || "두 방식 모두 목표에 닿지 못합니다";
  return change ? "도달일은 같고 " + change : "도달일은 같습니다";
}

function conflictText(items, codes, from, to) {
  const missed = Object.entries(items).map(([key, r]) => [key, r[to].count - r[from].count])
    .find(([, count]) => count > 1e-9);
  const label = from === "current" ? "지금 방식은 " : "모두 바로 쓰면 ";
  if (missed) {
    const count = quantity(...missed);
    return label + names[missed[0]] + " " + count + (count.endsWith("장") ? "을" : "를") + " 놓칩니다.";
  }
  const reason = reasons[codes[0]];
  return reason ? label + reason.replace(/^(더 )?미루면 /, "") : "두 방식 모두 지키기 어려운 조건이 있습니다.";
}

function Conflict({ result }) {
  const { reasons: items, immediateVsCurrent: diff, conflicts } = result;
  const { daysSaved, maplePointsChange, toTargetChange } = diff;
  const extra = maplePointsChange > 0 ? "시즌 전체에 " + fmt(maplePointsChange) :
    toTargetChange > 0 ? "목표까지 " + fmt(toTargetChange) : "";
  const timing = daysSaved > 0 ? daysSaved + "일 빠르지만 " :
    diff.reach === "gained" ? "목표에 닿지만 " : "";
  return <div className="orderConflict">
    <b className="rose">{conflictText(items, conflicts.current, "current", "now")}</b>
    <p>{extra ? "모두 바로 쓰면 " + timing + extra + " 메포가 더 듭니다." :
      conflictText(items, conflicts.immediate, "now", "current")}</p>
  </div>;
}

export function orderHold(holdUntil) {
  return Object.fromEntries(TIMING_KEYS.map(key => [key, holdUntil[key] ?? 0]));
}

export function OrderResult({ result, s, units, edit, pending }) {
  const { recommendation: route, vsCurrent, firstUses, reasons: items, status } = result;
  const conflict = status === "noSafeChoice";
  const hold = orderHold(conflict ? {} : result.holdUntil);
  const same = TIMING_KEYS.every(key => hold[key] === s.hold[key]);
  const missing = route?.missingAdvRateAt ?? result.current.missingAdvRateAt ?? result.immediate.missingAdvRateAt;
  const cost = route && costLine(vsCurrent);
  return <div className="orderBody" inert={pending}>
    {conflict ? <Conflict result={result} /> : <>
      <div className="invResult orderOutcome">
        <strong>{route.targetDate ? route.targetDays ? "Lv." + s.goal + " 도달 " + md(route.targetDate) : "이미 달성" :
          "마감 " + point(route.seasonEnd)}</strong>
        <span>{same ? "지금 이 순서로 계산하고 있습니다" : comparison(vsCurrent)}</span>
        {status === "immediate" && <small>받는 대로 쓰면 됩니다</small>}
        {cost && <small>{cost}</small>}
      </div>
      {firstUses.length > 0 && <ol className="orderList">
        {firstUses.map(first => {
          const { key, date, level } = first;
          const now = units.amounts[key === "hyperPotion" ? "hyperPotion284" : key];
          const code = items[key].code;
          const available = key === "hyperPotion" && s.level < 284 ? 284 : key === "adv" && !now ? level : null;
          return <li key={key} data-order-key={key}><details>
            <summary>
              <Picture source={key} size={24} />
              <span className="orderName">{names[key]}</span>
              <span className="orderWhen"><b className={hold[key] ? "purple" : ""}>{hold[key] ? hold[key] + "부터" :
                available ? available + "부터 씁니다" : "바로"}</b>
                <span><span className="sr-only">첫 사용 </span>{md(date)} Lv.{level}</span></span>
              <span className="orderValue"><Efficiency first={first} now={now} level={s.level} code={code} /></span>
            </summary>
            <p>{reasons[code] ?? "이날 처음 쓸 수 있습니다."}</p>
          </details></li>;
        })}
      </ol>}
    </>}
    {missing && <p className="orderMissing rose">{missing}레벨의 상급 EXP 교환권 1장당 경험치를 입력해 주세요.</p>}
    {!same && <button className="btn purple orderApply" disabled={pending} onClick={() => edit({ hold })}>
      {conflict ? "모두 바로 쓰기" : "이 순서로 적용"}
    </button>}
  </div>;
}

export function RewardOrder() {
  const { input, s, units, edit } = usePlanner();
  const answer = useOrder(input, s, units);
  const pending = answer?.input !== input;
  if (!pending && answer.result?.status === "seasonClosed") return null;
  return <section className="panel pad rewardOrder" aria-busy={pending}>
    <Group title="추천 사용 순서">{pending && <small role="status">{answer ? "다시 계산하는 중" : "계산하는 중"}</small>}</Group>
    {answer?.result && answer.result.status !== "seasonClosed" &&
      <OrderResult {...answer} edit={edit} pending={pending} />}
    {!pending && !answer.result && <p className="rose">추천 순서를 계산하지 못했습니다.</p>}
  </section>;
}
