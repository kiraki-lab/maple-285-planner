"use client";

import { useEffect, useState } from "react";
import { SAVED_INPUT_KEY, editorExpPlan, kstTime, kstToday, parse, repairSaved, serialize } from "@/lib/challengers-saved.mjs";
import { CRYSTAL_END } from "@/lib/challengers-exp-sources.mjs";
import { expUnits } from "@/lib/challengers-score.mjs";
import { addDays, weekOf, weeklyProgress } from "@/lib/challengers-calendar.mjs";
import { GROWTH_END, MAX_LEVEL, MISSION_START, WEEKLY } from "@/lib/challengers-s5-data.mjs";
import { copy, messages } from "@/lib/challengers-copy.mjs";

type Week = { weeklyDone: boolean; passUsed: boolean };
export type Position = { level: number; exp: number };
type PastPosition = { level: number | null; exp: number | null };
export type ExpInput = {
  huntPctPer30: number | null;
  extraExpPct: number;
  saunaHoursPerWeek: number;
  burning: boolean;
  expPass: boolean;
  challengersBonus: boolean;
  pointsPerWeek: number;
  passLevel: number;
  useBlueberryAfter285: boolean;
  daily: { grandis: boolean; desertSnowHours: number };
  weekly: { epicDungeon: boolean; extremePark: boolean; bosses: string[]; skipWeek: number };
  events: {
    passBoosters: boolean;
    snowRush: { enabled: boolean; manual: boolean; weeklyFrozen: number; weeklyFrigid: number; skipWeek: number };
    steamEngine: boolean;
    whiteArcus: { enabled: boolean; completed: number; thisWeek: number; week: number; useCoupons: boolean };
    warmup: { newCharacter: boolean; missions: string[] };
  };
  owned: Record<"blueberry" | "adv" | "sauna" | "coupon4x" | "potion269" | "potion279" | "hyperPotion284" |
    "frozenCrystal" | "frigidCrystal" | "booster", number>;
};
type Input = {
  character: Position;
  goal: string;
  speed: { prevLevel: number | null; prevExp: number | null; prevDate: string | null };
  routine: { mode: string; parkRuns: number; huntHalfHours: number };
  expPlan: ExpInput;
  weeks: Record<number, Week>;
  bossClears: string[];
  bossSkips: string[];
  seasonDone: string[];
  lowerDifficulty: "include" | "highestOnly";
};

const assumptionKey = SAVED_INPUT_KEY + "-lower";
const previewKey = SAVED_INPUT_KEY + "-preview";
export const exceedsPredictionLimit = (level: number | null) => level !== null && level > 299;

export function restoreInput(raw: string | null, lower: string | null, today: string): Input {
  const saved = parse(raw, today);
  // A blocked routine opens the record editor. Keep it open when the level is cleared.
  if (exceedsPredictionLimit(saved.speed.prevLevel)) saved.routine.mode = "speed";
  const setting = lower === "include" || lower === "highestOnly" ? lower : saved.lowerDifficulty;
  return { ...saved, expPlan: editorExpPlan(saved, today) as ExpInput, weeks: saved.weeks as Input["weeks"],
    lowerDifficulty: setting === "include" ? setting : "highestOnly" };
}
const previewDate = addDays(MISSION_START, -1);
const defaults = () => restoreInput(null, null, previewDate);
export { kstToday };

export function canToggleWeek(week: number, index: number, key: keyof Week, entry: Week | undefined, available: number) {
  if (week > WEEKLY.maxWeeks || index < 1 || index > Math.max(week, 1)) return false;
  if (key === "weeklyDone") return true;
  return index < week && (entry?.passUsed === true || available > 0);
}

export function validatePosition(lv: string, pct: string, past: boolean) {
  const validLevel = /^\d+$/.test(lv) && Number(lv) >= (past ? 260 : 1) && Number(lv) <= MAX_LEVEL;
  const units = expUnits(pct);
  return {
    level: !lv ? (past ? "" : copy.empty) : validLevel ? "" : past ? copy.pastRange : messages.invalidLevel,
    exp: !pct ? (past ? "" : copy.empty) : units === null ? messages.invalidExp : "",
    partial: { level: validLevel ? Number(lv) : null, exp: units === null ? null : units / 1000 },
    value: validLevel && units !== null ? { level: Number(lv), exp: units / 1000 } : null,
  };
}

function useFields(position: PastPosition, past: boolean, commit: (value: ReturnType<typeof validatePosition>) => void) {
  const [draft, setDraft] = useState<Partial<Record<keyof Position, string>>>({});
  const level = draft.level ?? String(position.level ?? "");
  const exp = draft.exp ?? String(position.exp ?? "");
  const errors = validatePosition(level, exp, past);
  function edit(key: keyof Position, text: string) {
    const next = { level, exp, [key]: text };
    setDraft(next);
    commit(validatePosition(next.level, next.exp, past));
  }
  return { level, exp, errors, invalid: Boolean(errors.level || errors.exp), edit, clear: () => setDraft({}) };
}

export function useChallengersInput() {
  const [input, setInput] = useState<Input>(defaults);
  const [date, setDate] = useState<string | null>(null);
  const [itemTime, setItemTime] = useState("00:00:00");
  const [previewDone, setPreviewDone] = useState(false);
  const [example, setExample] = useState(true);
  const [storageError, setStorageError] = useState(false);
  const today = date ?? previewDate;
  const week = weekOf(today);
  const weeks = week === 0 ? { 1: { weeklyDone: previewDone, passUsed: false } } : input.weeks;

  useEffect(() => {
    function restore(day: string) {
      try {
        const storage = window.localStorage;
        const raw = storage.getItem(SAVED_INPUT_KEY);
        const restored = restoreInput(raw, storage.getItem(assumptionKey), day);
        setInput(restored);
        const checked = storage.getItem(previewKey) === "true";
        setPreviewDone(checked);
        setExample(!raw && !(day < MISSION_START && checked));
        const repaired = repairSaved(raw, restored);
        if (repaired) storage.setItem(SAVED_INPUT_KEY, repaired);
      } catch {
        setStorageError(true);
      }
    }
    const refresh = () => {
      const now = Date.now();
      const day = kstToday(now);
      setDate(day);
      setItemTime(day === CRYSTAL_END || day === GROWTH_END ? kstTime(now) : "00:00:00");
    };
    let mounted = true;
    queueMicrotask(() => {
      if (!mounted) return;
      restore(kstToday());
      refresh();
    });
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  function update(patch: Partial<Input>) {
    setExample(false);
    const next = { ...input, ...patch };
    setInput(next);
    try {
      window.localStorage.setItem(SAVED_INPUT_KEY, serialize(next, today));
      window.localStorage.setItem(assumptionKey, next.lowerDifficulty);
    } catch {
      setStorageError(true);
    }
  }

  const { character, speed } = input;
  const current = useFields(character, false, ({ value }) => {
    if (value) update({ character: value });
    else setExample(false);
  });
  const previous = useFields({ level: speed.prevLevel, exp: speed.prevExp }, true, ({ partial }) => update({
    speed: { ...speed, prevLevel: partial.level, prevExp: partial.exp },
  }));
  function swap() {
    if (speed.prevLevel === null || speed.prevExp === null) return;
    const before = { level: speed.prevLevel, exp: speed.prevExp };
    current.clear();
    previous.clear();
    update({ character: before, speed: { ...speed, prevLevel: character.level, prevExp: character.exp } });
  }
  function toggleWeek(index: number, key: keyof Week) {
    if (!canToggleWeek(week, index, key, weeks[index], weeklyProgress(today, weeks).available)) return;
    if (week === 0) {
      setExample(false);
      setPreviewDone(!previewDone);
      try {
        window.localStorage.setItem(previewKey, String(!previewDone));
      } catch {
        setStorageError(true);
      }
      return;
    }
    const entry = { weeklyDone: false, passUsed: false, [key]: !input.weeks[index]?.[key] };
    update({ weeks: { ...input.weeks, [index]: entry } });
  }
  function toggle(group: "bossClears" | "seasonDone", id: string) {
    const list = input[group];
    const next = list.includes(id) ? list.filter(other => other !== id) : [...list, id];
    if (group === "bossClears") {
      update({ bossClears: next, bossSkips: input.bossSkips.filter(other => other !== id) });
    } else update({ seasonDone: next });
  }
  function toggleBossSkip(id: string) {
    const { bossClears, bossSkips } = input;
    if (bossSkips.includes(id)) {
      update({ bossSkips: bossSkips.filter(other => other !== id) });
    } else {
      update({ bossSkips: [...bossSkips, id], bossClears: bossClears.filter(other => other !== id) });
    }
  }
  function reset() {
    if (!window.confirm(copy.confirm)) return false;
    setInput(defaults());
    setExample(true);
    current.clear();
    previous.clear();
    setPreviewDone(false);
    try {
      window.localStorage.removeItem(SAVED_INPUT_KEY);
      window.localStorage.removeItem(assumptionKey);
      window.localStorage.removeItem(previewKey);
    } catch {
      setStorageError(true);
    }
    return true;
  }
  return {
    input, current, previous, today, itemTime, week, weeks, storageError, example,
    ended: week > WEEKLY.maxWeeks, update, swap, toggleWeek, toggle, toggleBossSkip, reset,
  };
}
export type PlannerState = ReturnType<typeof useChallengersInput>;
