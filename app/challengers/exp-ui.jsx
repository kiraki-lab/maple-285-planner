import { createContext, useContext, useEffect, useRef, useState } from "react";
import { assetUrl } from "../asset-url";
import { lines } from "./exp-art.mjs";
import { names } from "./exp-model.mjs";
import { fieldRange, validFieldNumber } from "./exp-input.mjs";

export const PlannerContext = createContext(null);
export const usePlanner = () => useContext(PlannerContext);
export const tabs = [["list", "내 일과"], ["bag", "보상 쓰는 때"], ["chart", "주차별 레벨"], ["coin", "비용 비교"]];

export function Icon({ name, size = 17 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
    strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={lines[name] ?? lines.spark} /></svg>;
}

const experience = {
  whiteArcus: "climate-observation", piggyBank: "golden-piggy-bank", pass: "challengers-pass", grandis: "grandis", hunt: "hunting", extremePark: "extreme-park", warmup: "growth-mission",
};
const efficiency = {
  blueberry: "blueberry", adv: "adv-exp-coupon", coupon: "exp-4x-coupon", coupon4x: "exp-4x-coupon",
  coupon3x: "exp-4x-coupon", potion269: "growth-potion-269", potion279: "growth-potion-279", hyperPotion284: "growth-potion-279",
  hyperPotion: "growth-potion-279", sauna: "vip-sauna", saunaBought: "vip-sauna", booster: "vip-booster", supply: "sol-erda-fragment",
};
const art = {
  dvaHunt: ["dva", "heart"], dvaMech: ["dva", "heart"], dvaBomb: ["bomb", "bolt"],
  snowRush: ["snow", "snow"], desertSnow: ["snow", "snow"],
  frozenCrystal: ["frozen", "snow"], frigidCrystal: ["frigid", "snow"], steamEngine: ["steam", "fire"],
};
export function Picture({ source, size = 30 }) {
  const { s: { level } } = usePlanner();
  const park = level >= 295 ? "monster-park-geardrak" : level >= 290 ? "monster-park-tallahart"
    : level >= 285 ? "monster-park-carcion" : level >= 280 ? "monster-park-arteria" : "monster-park";
  const epic = level >= 290 ? "epic-aurum" : level >= 280 ? "epic-nightmare" : "epic-dungeon";
  const name = source === "park" ? park : source === "epicDungeon" ? epic : experience[source];
  const path = name ? "/experience-icons/" + name : efficiency[source] ? "/efficiency-icons/" + efficiency[source] : null;
  const [kind, icon] = art[source] ?? ["", "spark"];
  return <span className={"sprite " + kind} style={{ "--sz": size + "px" }} aria-hidden="true">
    {/* Same local pixel icons at their native aspect ratios on both static and worker builds. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {path ? <img alt="" width={size} height={size} src={assetUrl(path + ".png")} /> : <Icon name={icon} size={size * .74} />}
  </span>;
}

export function Open({ id, className = "text", children, ...props }) {
  const { open } = usePlanner();
  return <button type="button" className={className} onClick={() => open(id)} {...props}>{children}</button>;
}
export function Go({ tab, className = "text", children, ...props }) {
  const { jump } = usePlanner();
  return <button type="button" className={className} onClick={() => jump(tab)} {...props}>{children}</button>;
}
export function Toggle({ active, label, onClick }) {
  return <button className="switch" type="button" role="switch" aria-label={label}
    aria-checked={Boolean(active)} onClick={onClick} />;
}
export function Group({ title, children }) {
  return <div className="groupHead"><h2>{title}</h2>{children}</div>;
}
export function Header({ title, description, children }) {
  return <div className="panelHead"><div className="rowHead"><h2>{title}</h2>{children}</div>
    {description && <p>{description}</p>}</div>;
}
export function Pair({ label, children }) {
  return <div className="dataPair"><span>{label}</span><b>{children}</b></div>;
}
export function Modal({ title, children, onSubmit, error, action = "적용하기", initialFocus }) {
  const { open } = usePlanner();
  const ref = useRef(null);
  const close = () => open("");
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    const field = initialFocus && node.querySelector("form").elements.namedItem(initialFocus);
    if (field) {
      field.focus();
      if (field.type === "number") field.select();
    }
    return () => node.close();
  }, [initialFocus]);
  function outside(e) {
    if (e.target !== ref.current) return;
    const r = ref.current.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  }
  return <dialog ref={ref} id="modal" aria-labelledby="modalTitle" onCancel={close} onClick={outside}>
    <div className="modalHeader"><h2 id="modalTitle">{title}</h2>
      <button aria-label="닫기" className="iconbtn" onClick={close}><Icon name="close" /></button></div>
    <form id="modalBody" onSubmit={e => { e.preventDefault(); onSubmit?.(e.currentTarget); }}>{children}</form>
    <div className="modalFooter">
      {error && <small className="error" role="alert">{error}</small>}
      <button className="btn" type="button" onClick={close}>{onSubmit ? "취소" : "확인"}</button>
      {onSubmit && <button type="submit" form="modalBody" className="primary">{action}</button>}
    </div>
  </dialog>;
}
export function Note({ children, variant = "" }) {
  return <div className={"note " + variant}>{children}</div>;
}
export function Tag({ children, variant = "" }) {
  return <span className={"tag " + variant}>{children}</span>;
}
export function Setting({ id, label, children }) {
  return <Open id={id} className="config" aria-label={(label || names[id]) + " 설정"}>{children}<Icon name="down" size={12} /></Open>;
}

export function EditableNumber({ name, label, value, onCommit, placeholder, blankZero = false }) {
  const { rollback } = usePlanner();
  const group = useRef(null);
  const [draft, setDraft] = useState(null);
  const [min, max, step = 1] = fieldRange(name);
  const display = blankZero && !value ? "" : value;
  function change(e) {
    const el = e.currentTarget;
    const n = Number(el.value);
    const valid = el.validity.valid && validFieldNumber(name, n);
    setDraft({ text: el.value, invalid: !valid });
    // 한 번에 적은 수 전체를 되돌려야 틀린 수의 앞자리만 저장되지 않는다.
    if (valid) onCommit(n, group.current);
    else rollback(group.current);
  }
  return <input type="number" name={name} aria-label={label} inputMode={step < 1 ? "decimal" : "numeric"}
    aria-invalid={draft?.invalid || undefined} min={min} max={max} step={step} placeholder={placeholder} value={draft?.text ?? display} onChange={change}
    onFocus={() => { group.current = Symbol(name); }}
    onKeyDown={e => {
      if (e.key === "Enter") e.currentTarget.blur();
      if (e.key === "Escape") { e.preventDefault(); rollback(group.current); e.currentTarget.blur(); }
    }}
    onBlur={() => {
      if (draft?.invalid) rollback(group.current, true);
      setDraft(null);
    }} />;
}
