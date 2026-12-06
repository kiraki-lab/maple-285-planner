// 드론 계산기 화면용 순수 함수(표시 글자·목표 칸 상태). 화면은 app/drone-panel.tsx.
import { DRONE_TARGET_MAX } from "./drone-data.mjs";
import { clampDroneTarget } from "./drone-planner.mjs";

// 남은 경험치 / 필요 경험치를 0.01% 단위로 버린 값(정수, 0~9999). 정수 연산이라 99.99% 경계도 1 EXP 차이로 정확히 갈린다.
// 게임 경험치는 정수이므로, 시작 %를 경험치로 바꿀 때 생긴 1 EXP 미만의 소수 오차(0.29% → 0.28999…%)는 반올림으로 지운다.
export function percentHundredths(exp, required) {
  if (!(Number.isFinite(exp) && exp > 0 && Number.isFinite(required) && required > 0)) return 0;
  const denominator = Math.round(required);
  if (denominator < 1) return 0; // 필요 경험치 0.49 처럼 반올림하면 0 이 되는 값(실제 표에는 없음)에서 0 으로 나누지 않는다
  const hundredths = Number((BigInt(Math.round(exp)) * 10000n) / BigInt(denominator));
  return Math.min(9999, hundredths);
}

// 레벨·% 글자. 반올림하면 99.996% 가 100.00% 로 보여 레벨업한 것처럼 읽히므로 소수 둘째 자리에서 버린다.
// - 계산 결과는 exact({ exp, required })를 넘겨 정수로 자른다(고정 여유값은 99.98999…% 를 99.99% 로 올렸다).
// - 사용자가 친 시작 %처럼 exact 가 없으면, 0.29 × 100 = 28.999999999999996 같은 이진 소수 찌꺼기만
//   유효숫자 15자리로 걷어 낸 뒤 버린다(입력은 소수 셋째 자리까지라 이것으로 충분하다).
// 300 아래 레벨에서 100.00% 는 나올 수 없으므로 99.99 로 묶는다.
export function formatLevelPercent(level, percent, exact) {
  if (level >= DRONE_TARGET_MAX) return "Lv.300";
  let hundredths;
  if (exact && Number.isFinite(exact.required) && exact.required >= 1) {
    hundredths = percentHundredths(exact.exp, exact.required);
  } else {
    const safe = Number.isFinite(percent) && percent > 0 ? percent : 0;
    hundredths = Math.min(9999, Math.floor(Number((safe * 100).toPrecision(15))));
  }
  return `Lv.${level} ${(hundredths / 100).toFixed(2)}%`;
}

// 레벨별 계산 줄(rows: level·mobLevel·fieldLabel·fieldForce)에서 같은 사냥터가 이어지는 레벨을 한 줄로 묶는다.
// 「추천 사냥터」 칸에 Lv.200~219 블랙헤븐 내부 미로7 · 몬스터 Lv.219 처럼 보인다. force 는 그 사냥터의 필요 포스(없으면 null).
export function fieldSegments(rows) {
  const segments = [];
  for (const row of rows || []) {
    const last = segments[segments.length - 1];
    if (last && last.label === row.fieldLabel && last.mobLevel === row.mobLevel && last.to + 1 === row.level) {
      last.to = row.level;
      continue;
    }
    segments.push({ from: row.level, to: row.level, label: row.fieldLabel ?? null, mobLevel: row.mobLevel, force: row.fieldForce ?? null });
  }
  return segments;
}

// 두 계산(남은 드론 다 쓰기 / 목표까지) 중 더 높은 레벨까지 간 쪽의 줄. 추천 사냥터 칸이 두 결과를 다 덮게 한다.
export const longerRows = (a, b) => (b.rows.length > a.rows.length ? b.rows : a.rows);

// 저장값 되살리기: 지금 입력에 있는 키(defaults)만, 같은 자료형일 때만 쓴다.
// 예전 판의 키(multiplier·observed·observedLevel 등)는 버리고 나머지 입력은 그대로 복원한다.
export function restoreSavedInput(saved, defaults) {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return { ...defaults };
  return { ...defaults, ...Object.fromEntries(Object.entries(saved).filter(([key, value]) => Object.hasOwn(defaults, key) && typeof value === typeof defaults[key])) };
}

// 목표 칸 상태. draft 는 사용자가 목표 칸에 친 글자(안 쳤으면 null).
// - 치는 동안 계산은 친 글자를 지금 레벨에 맞춘 값으로 바로 보여 주지만, 저장 목표(localStorage)는 포커스를 잃을 때만 바뀐다.
// - 치지 않았으면 칸 글자는 늘 계산 목표이고, 포커스만 지나가도 저장 목표는 그대로다.
export const TARGET_FIELD_IDLE = Object.freeze({ draft: null });

export const targetFieldChange = (_state, text) => ({ draft: String(text) });

// 계산에 쓸 목표의 원본 글자: 치는 중이면 친 글자, 아니면 저장 목표.
export const targetFieldSource = (state, storedTarget) => state.draft ?? storedTarget;

// 칸에 보일 글자: 치는 중이면 친 글자, 아니면 계산 목표.
export const targetFieldText = (state, computedTarget) => state.draft ?? String(computedTarget);

// 포커스를 잃을 때: 친 글자가 있으면 지금 레벨에 맞춘 값을 저장하라고 돌려주고(commit), 없으면 null.
export function targetFieldBlur(state, level) {
  const commit = state.draft !== null ? String(clampDroneTarget(Number(state.draft), level)) : null;
  return { state: TARGET_FIELD_IDLE, commit };
}
