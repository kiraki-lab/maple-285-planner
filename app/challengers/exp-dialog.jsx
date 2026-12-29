import { useState } from "react";
import { addDays, dayNumber, weekOf } from "../../lib/challengers-calendar.mjs";
import { MISSION_END, MISSION_START } from "../../lib/challengers-s5-data.mjs";
import {
  WARMUP_REWARDS, epicReward,
} from "../../lib/challengers-exp-sources.mjs";
import { compareRewardTiming } from "../../lib/challengers-exp-plan.mjs";
import {
  changeStart, DECEMBER, DRINKS, expiry, measuredRate, extraPct, fieldRange, isSunday, ITEMS, itemSource, maxAttendBuy,
  maxClaim, maxPassBuy, passLevel, PASS_NAMES, priorPass, RATES, todayInput, validFieldNumber,
} from "./exp-input.mjs";
import {
  atLevel, eta, fmt, historySpeed, koDate, listItems, md, mp, names, pct, quantity, raw,
} from "./exp-model.mjs";
import { Modal, Note, Pair, usePlanner } from "./exp-ui";
import { RewardTables } from "./exp-rewards";

const titles = {
  start: "계산 시작일", today: "오늘과 이번 주에 이미 한 일", hunt: "사냥과 추가 경험치",
  dvaHunt: "D.Va 가동과 자폭", warmup: "아직 안 받은 워밍업 보상", winter: "스노우 러시와 겨울 혜택",
  speed: "내 기록으로 비교", decTime: "12월 31일 시간 배분", expiry: "보유 물품의 사용 기한",
};
const numbers = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => i + from);
const rates = values => values.map(value => [value, value ? value + "%" : "없음"]);
const drinkOptions = DRINKS.map((v, i) => [i, v + "%"]);
const fieldValue = (s, name) => name.split(".").reduce((obj, key) => obj[key], s);
const dayTime = "2026-12-31T02:00";

function Field({ name, label, wide, type = "number", min, max, onChange }) {
  const { s } = usePlanner();
  const [lo, hi, step = 1] = fieldRange(name) ?? [];
  return <label className={wide ? "w" : ""}>{label}
    <input type={type} name={name} aria-label={label} min={min ?? lo} max={max ?? hi}
      step={type === "number" ? step : undefined} inputMode={type !== "number" ? undefined : step < 1 ? "decimal" : "numeric"}
      defaultValue={fieldValue(s, name)} onChange={onChange} required />
  </label>;
}
function Select({ name, label, options, wide, onChange }) {
  const { s } = usePlanner();
  return <label className={wide ? "w" : ""}>{label}
    <select name={name} aria-label={label} defaultValue={fieldValue(s, name)} onChange={onChange}>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select></label>;
}
function Check({ name, label, children, onChange }) {
  const { s } = usePlanner();
  return <label className="inputLine"><span>{label}{children && <small>{children}</small>}</span>
    <input type="checkbox" name={name} aria-label={label} defaultChecked={fieldValue(s, name)} onChange={onChange} /></label>;
}
function Multi({ name, options }) {
  const { s } = usePlanner();
  return options.map(([id, label]) => <label key={id} className="inputLine">{label}
    <input type="checkbox" name={name} value={id} defaultChecked={s[name].includes(id)} /></label>);
}

function Hyper() {
  return <div className="form"><Select name="hyper" label="284 비약 수령" wide options={[
    ["auto", "284에 새로 도달하면 받기"], ["received", "이미 받음"], ["unclaimed", "아직 안 받음 · 지금 284여도 받기"],
  ]} /></div>;
}
function Start() {
  const auto = e => { e.currentTarget.form.elements.followToday.checked = false; };
  return <>
    <div className="form">
      <Field type="date" name="date" label="시작 날짜" min={MISSION_START} max={MISSION_END} onChange={auto} />
      <Field type="time" name="time" label="시작 시각" min="00:00" max="23:59" onChange={auto} />
    </div>
    <Check name="followToday" label="오늘 날짜로 자동 갱신" onChange={e => {
      if (!e.target.checked) return;
      const fields = e.target.form.elements, today = todayInput();
      fields.date.value = today.date;
      fields.time.value = today.time;
    }}>한국 시각을 기준으로 계산합니다.</Check>
    <p className="helper gap8">시작일을 바꾸면 오늘과 이번 주에 한 일의 표시가 풀립니다. 보유량은 유지하고 기본 패스는 해당 주차로 맞춥니다.</p>
    <h3>버닝 지정</h3>
    <Check name="burning" label="버닝 BEYOND MAX 적용">260~282에서 지정할 수 있습니다. 283 이상은 이미 지정된 경우에만 켭니다.</Check>
    <Hyper />
  </>;
}

function Runs({ compact = false }) {
  function update(e) {
    const el = e.currentTarget;
    const fields = el.form.elements;
    if (!fields.freeLeft.dataset.changed) fields.freeLeft.value = Math.max(0, 2 - Number(el.value));
  }
  return <>
    <Field name="donePark" label={compact ? "오늘 마친 몬파 판수" : "오늘 마친 판수"} onChange={update} />
    <Field name="freeLeft" label="오늘 남은 무료 판수" onChange={e => { e.currentTarget.dataset.changed = "1"; }} />
  </>;
}
function Today() {
  const { s } = usePlanner();
  return <>
    <h3>오늘 · {md(s.date)}</h3><div className="form"><Runs compact />
      {s.date + "T" + s.time < expiry("piggyBank") && <Field name="pigUsed" label="오늘 쓴 저금통" />}</div>
    <Check name="huntDone" label="오늘 사냥 완료" /><Check name="dailyDone" label="오늘 일퀘 완료" />
    <Check name="attendedToday" label="오늘 출석 보상 반영 완료" />
    <h3>이번 주 · 목요일 초기화</h3>
    <div className="form"><Field name="weekPark" label="오늘 포함 몬파 누계" /></div>
    <Check name="questDone" label="몬스터파크 주간 퀘스트 수령 완료" />
    <Check name="epicDone" label="에픽 던전 보상 수령 완료" />
    <Check name="snowDone" label="이번 지도 보상 수령 완료" />
    <h3>누적 진행도</h3>
    <div className="form"><Field name="attended" label="전체 출석 보상 누계" />
      <Field name="attendedWeek" label="이번 주 출석 누계" /><Field name="mechs" label="오늘 남은 D.Va 가동" /></div>
    <p className="helper gap8">가방에는 현재 남은 물품만 입력합니다. 패스 설정에서 늦은 시작과 이미 받은 보상을 따로 조정할 수 있습니다.</p>
  </>;
}

function Hunt() {
  const { s, units } = usePlanner();
  return <>
    <div className="form">
      <Field name="kills" label="30분에 잡는 마릿수" />
      <Field name="measured" label="30분 실제 경험치 (%)" /><Field name="extra" label="그 밖의 추가 경험치 (%)" />
    </div>
    <p className="helper gap8">실제 경험치가 0이면 내 레벨 몬스터를 잡는 마릿수로 계산합니다. 직접 잰 값에는 쿠폰과 버프를 포함하고 D.Va와 별도 보상은 빼세요.</p>
    {s.measuredBasis >= 0 && <>
      <div className="form gap8"><Select name="measuredBasis" label="직접 잴 때의 월드·버닝·패스 추가율" wide
        options={[[-1, "지금 설정으로 다시 측정"], ...rates([0, 20, 40, 50, 70, 90])]} /></div>
      <Note>현재 조건으로 바꾼 30분 예상은 {pct(measuredRate(s), 3)}입니다. 처음 잰 값은 그대로 둡니다.</Note>
    </>}
    <h3>사냥에 더할 효과</h3>
    <div className="form">
      <Select name="buff" label="추가 경험치 버프" options={rates([0, 50, 70])} />
      <Select name="accumulation" label="경험치 축적의 비약" options={rates([0, 10, 20])} />
      <Select name="ring" label="경험치 반지" options={rates([0, 10, 15])} />
      <Select name="field" label="평균 버닝 필드" options={rates(numbers(0, 10).map(n => n * 10))} />
    </div>
    <Check name="pendant" label="정령의 펜던트 +30%" />
    <Check name="world" label="챌린저스 월드 +50%" />
    <Check name="coupon" label="3·4배 쿠폰 사용">직접 잰 값을 넣으면 쿠폰을 자동으로 더하지 않습니다.</Check>
    <Note>현재 적용한 추가 경험치는 +{fmt(units.field + units.rates.hunt, 1)}%입니다. 월드·버닝·EXP 패스와 선택한 효과를 포함합니다.{s.measured > 0 && " 직접 잰 값에는 다시 더하지 않습니다."}</Note>
    <details className="block"><summary>일과별 소요 시간</summary><Duration /></details>
  </>;
}

function HoldSelect({ source }) {
  const { s } = usePlanner();
  const levels = numbers(Math.max(s.level + 1, source === "hyperPotion" ? 285 : 260), 299);
  const current = s.hold[source];
  if (current && !levels.includes(current)) levels.unshift(current);
  return <div className="form"><Select name={"hold." + source} wide label="언제부터 쓸까요?"
    options={[[0, "바로 사용"], ...levels.map(lv => [lv, "Lv." + lv + "부터"])]} /></div>;
}
function Park() {
  const { s, input } = usePlanner();
  const sundays = numbers(0, dayNumber(MISSION_END) - dayNumber(s.date)).map(i => addDays(s.date, i)).filter(isSunday);
  const next = [265, 270, 275, 280].find(l => l > s.level);
  const comparison = next && compareRewardTiming(input, { source: "weeklyQuest", level: next }).comparisons[0];
  return <>
    <Check name="parkOn" label="몬스터파크 일과 반영" />
    <div className="form">
      <Field name="park" label="월~토 하루 판수" /><Field name="sunday" label="일요일 판수" />
      <Runs /><Field name="weekPark" label="오늘 포함 이번 주 판수" /><Field name="tickets" label="보유한 추가 무료 이용권" />
    </div>
    <p className="helper gap8">하루 최대 7판, 무료 두 판과 이용권을 먼저 쓰고 이후 한 판에 600 메포입니다. 일반 일요일은 +50%입니다.</p>
    <Check name="freeOnly" label="두 판 이하로 정하면 무료분만 사용">오늘 다른 캐릭터로 무료 판수를 썼다면 남은 무료 판수와 이용권까지만 돕니다.</Check>
    <h3>몬스터파크 주간 퀘스트</h3><Check name="questDone" label="이번 주 보상 수령 완료" />
    <div className="form"><Field name="weeklyPct" label="주간 1회 실제 경험치 (%)" />
      <Select name="parkDrink" label="드링크 추가율" options={drinkOptions} /></div>
    <p className="helper gap8">한 주에 5판을 채워 한 번 받습니다. 패스 미션은 7판입니다. 비율이 0이면 수령할 때의 레벨로 계산합니다.</p>
    <HoldSelect source="extremePark" />
    {comparison && <Note>다음 지역에서 받는 경우
      <Pair label="바로 받기">{eta(comparison.now)}</Pair><Pair label={"Lv." + next + "부터 받기"}>{eta(comparison.later)}</Pair>
      <p>수요일까지 해당 레벨에 못 닿으면 이번 주 보상은 받지 못합니다.</p>
    </Note>}
    {sundays.length > 0 && <details className="block"><summary>특별 일요일 직접 선택</summary>
      <div className="form"><Field name="specialPct" label="일요일 추가 경험치 (%)" wide /></div>
      <p className="helper">선택한 날에는 일반 일요일의 50% 대신 입력한 값을 더합니다. 4배라면 300을 입력합니다.</p>
      <Multi name="special" options={sundays.map(day => [day, koDate(day)])} />
    </details>}
  </>;
}
function Epic() {
  const { s, units } = usePlanner();
  return <>
    <Check name="epic" label="매주 한 곳 완료" /><Check name="epicDone" label="이번 주에는 이미 받음" />
    <div className="form"><Select name="stage" wide label="보상 선택" options={[[0, "기본 · 무료"], [1, "1단계 (5배)"], [2, "2단계 (9배)"]]} /></div>
    <h3>현재 · {units.epic.name}</h3>
    {[0, 1, 2].map(stage => {
      const reward = epicReward(s.level, stage, units.rates.epic);
      return <Pair key={stage} label={["무료", "1단계 (5배)", "2단계 (9배)"][stage]}>{pct(atLevel(s.level, reward.raw))} · {mp(reward.maplePoints)}</Pair>;
    })}
    <p className="helper gap8">목요일마다 한 번, 이번 주가 미완료이면 오늘 받습니다. 보상 선택 비용은 합계입니다.</p>
  </>;
}

function Dva() {
  return <>
    <Check name="dva" label="가동 사용 · 1월 20일까지" /><Check name="bomb" label="게이지가 차면 자폭" />
    <h3>접속한 뒤 화면에 보이는 값</h3>
    <div className="form">
      <Field name="mechs" label="남은 가동 횟수" /><Field name="bombs" label="남은 자폭 횟수" />
      <Select name="gauge" label="현재 게이지" options={numbers(0, 10).map(i => [i * 10, i * 10 + "%"])} />
      <Field name="progress" label="다음 가동까지 쌓은 수" />
    </div>
    <p className="helper">접속할 때 가동 10회, 자폭 1회를 충전합니다. 가동은 50회, 자폭은 5회까지 보관합니다.</p>
    <h3>사냥으로 채우는 횟수</h3>
    <div className="form"><Field name="mechLimit" label="하루에 쓸 가동 상한" />
      <Field name="counted" label="30분당 집계 마릿수" />
      <Select name="mechStages" label="가동 한 번당 단계" wide options={[[0, "평균 1.48단계"], [1, "1단계"], [2, "2단계"], [3, "3단계"]]} /></div>
    <p className="helper">집계 마릿수가 0이면 사냥 설정의 마릿수를 사용합니다.</p>
    <Check name="carryKills" label="남은 처치 수를 다음 날로 넘기기" />
    <Check name="inField" label="가득 찬 게이지로 사냥터에서 자폭">오늘 새로 사냥하지 않아도 남은 자폭을 쓰는 경우입니다.</Check>
    <Check name="use.dvaMech" label="메카 가동 경험치 반영" />
    <Note>자폭은 게이지가 다 차는 경우만 계산하므로 평균 횟수에 소수가 보일 수 있습니다.</Note>
  </>;
}

function Attendance() {
  return <>
    <Check name="attend" label="출석 보상 받기 · 2월 17일까지" />
    <div className="form"><Field name="attended" label="현재까지 누계" /><Field name="attendedWeek" label="이번 주 누계" />
      <Field name="buyAttend" label="지난 주차 보충 구매 (1회 3,000 메포)" wide /></div>
    <Check name="attendedToday" label="오늘 이미 받음" /><Check name="attendCoupons" label="받은 3배 쿠폰을 사냥에 사용" />
    <p className="helper gap8">지난 주차에서 빠진 횟수 중 실제 구매 가능한 수량만 적으세요.</p>
    <Note>앞으로 받을 몫만 셉니다. 남은 사우나와 상급 교환권은 「보상 쓰는 때」에 따로 넣을 수 있습니다.</Note>
    <RewardTables />
  </>;
}

function Pass({ progress }) {
  const { s } = usePlanner();
  const claimFields = ["claimFree", "claimExp", "claimPremium"];
  const edited = e => { e.target.dataset.changed = "1"; };
  function updateClaims(el, n) {
    for (const name of claimFields) {
      const field = el.form.elements[name];
      if (!field.dataset.changed) field.value = name === "claimFree" || s[name] > 0 ? n : 0;
    }
  }
  function adjust(e) {
    const el = e.target;
    if (el.name === "late") {
      const level = Number(el.form.elements.passLevel.value);
      const opened = el.form.elements.opened;
      if (!opened.dataset.changed) opened.value = el.checked ? Math.min(5, Math.max(0, level - (weekOf(s.date) - 1) * 5)) : 0;
      updateClaims(el, el.checked ? level : priorPass(s.date));
      return;
    }
    el.form.elements.late.checked = true;
    if (el.name === "passLevel" && el.validity.valid) {
      updateClaims(el, Number(el.value));
      const opened = el.form.elements.opened;
      if (!opened.dataset.changed) opened.value = Math.min(5, Math.max(0, Number(el.value) - (weekOf(s.date) - 1) * 5));
    }
  }
  return <>
    <div className="form"><Select name="pass" label="사용할 패스" options={PASS_NAMES.map((v, i) => [i, v])} />
      <Field type="date" name="paidOn" label="유료 줄 구매일" min={s.date} max={MISSION_END} /></div>
    <Note>{weekOf(s.date)}주차 기본 {passLevel(s.date)}단계 · 주간 미션을 모두 채운다고 보고 목요일에 5단계를 한꺼번에 넣습니다. 실제로는 미션을 채운 날 열립니다. 늦게 구매해도 쌓아 둔 단계까지 한꺼번에 받습니다.</Note>
    <h3>이미 받은 마지막 단계</h3>
    <div className="form">{claimFields.map((key, i) => <Field key={key} name={key} label={PASS_NAMES[i + 1] + " 줄 수령"} onChange={edited} />)}</div>
    <p className="helper">처음 사는 줄은 0으로 둡니다. 이미 받은 물품 중 남은 수량만 「보상 쓰는 때」에 넣으세요.</p>
    <Check name="use.passBoosters" label="무료 줄 VIP 부스터 받기" />
    <details className="block" open={s.late || progress} onChange={adjust}>
      <summary>늦게 시작했어요</summary>
      <Check name="late" label="실제 진행도로 계산">직접 입력한 단계에서 시작해 일과로 여는 단계만 더합니다.</Check>
      <div className="form">
        <Field name="passLevel" label="현재 패스 단계" /><Field name="opened" label="이번 주 열린 단계" onChange={edited} />
        <Field name="logins" label="이번 주 접속 일수" /><Field name="weekKills" label="이번 주 사냥 마릿수" />
        <Field name="weekPark" label="이번 주 몬파 판수" /><Field name="bossMissions" label="이번 주 완료한 추가 미션" />
        <Field name="buyPass" label="지난 주차 보충 구매 (1단계 1,000 메포)" wide />
      </div>
      <Check name="loginDone" label="오늘 접속은 이미 반영" /><Check name="epicDone" label="이번 주 에픽 완료" />
      <p className="helper">몬파 패스 미션은 주 7판입니다. 이미 진행도에 반영된 횟수를 넣어 주세요.</p>
    </details>
    <p className="helper gap8">프리미엄은 EXP 패스에 4배 쿠폰을 더합니다. 두 상품 모두 넥슨캐시 전용입니다.</p>
    <RewardTables />
  </>;
}

function Winter() {
  return <>
    <h3>스노우 러시 · 결정을 받은 개수</h3>
    <Check name="snow" label="남은 지도에서 받을 결정 반영" />
    <Check name="snowDone" label="이번 지도는 이미 받음" />
    <div className="form"><Field name="frigid" label="지도당 혹한의 결정" /><Field name="frozen" label="지도당 얼어붙은 결정" /></div>
    <p className="helper">직접 받은 개수를 입력해 주세요. 이미 가방에 넣은 수량은 빼세요. 2월 11일에는 지도가 바뀌지 않습니다.</p>
    <h3>증기 엔진과 드링크</h3>
    <div className="form">
      <Select name="steam" label="튜닝할 최대 단계" options={numbers(0, 8).map(n => [n, n ? n + "단계" : "적용 안 함"])} />
      <Select name="winterPower" label="윈터 파워업" options={[[0, "없음"], [1, "몬파"], [5, "몬파·일퀘"], [15, "사냥까지"]]} />
      <Select name="dayDrink" label="일퀘 드링크" options={drinkOptions} />
      <Select name="parkDrink" label="몬파 드링크" options={drinkOptions} />
      <Select name="huntDrink" label="사냥 드링크" options={numbers(0, 6).map(n => [n, n * 2.5 + "%"])} />
      <Field name="snowHours" label="함박눈 하루 체류 시간" />
    </div>
    <p className="helper">각 단계가 열리는 주에 바로 튜닝합니다. 윈터는 12/30, 증기는 2/17, 드링크는 2/24까지 적용합니다.</p>
  </>;
}

function Duration() {
  return <>
    <div className="form">
      <Field name="dawnMinutes" label="새벽 농장 한 장 (분)" /><Field name="farmMinutes" label="평소 농장 한 장 (분)" />
      <Field name="parkMinutes" label="몬파 한 판 (분)" /><Field name="epicMinutes" label="에픽 한 번 (분)" />
      <Field name="dailyMinutes" label="일퀘 전체 (분)" />
    </div>
    <Check name="farmFirst" label="새벽에는 농장 먼저">끄면 사냥을 먼저 하고 남은 시간에 농장을 사용합니다.</Check>
    <Check name="timeAll" label="평소에도 일과 소요 시간 반영">몬파·에픽·일퀘 시간을 바꾸면 매일 반영합니다.</Check>
    <Note>새벽 2시 전까지 끝낼 수 있는 양만 셉니다. 농장 한 장에 최대 30분을 잡았습니다. 더 빨리 끝난다면 실제 소요 시간을 넣으세요.</Note>
  </>;
}

function PiggyBank() {
  const { s, units } = usePlanner();
  return <>
    <div className="form">
      <Select name="pigDaily" label="저금통 하루 몇 개" options={[[0, "사용 안 함"], [1, "1개"], [2, "2개"], [3, "3개"]]} />
      <Field name="bag.piggyBank" label="지금 보유한 개수" /><Field name="pigUsed" label="오늘 이미 쓴 개수" />
      <Select name="monster" label="사냥터 몬스터 레벨" options={[[0, "내 레벨 따라가기"], ...numbers(260, 299).map(n => [n, "Lv." + n])]} />
    </div>
    <h3>보유분이 부족하면</h3><div className="form"><Select name="pigMode" label="확보 방법" wide options={[
      ["owned", "보유분만 사용"], ["both", "첫 응모 후 교환권으로 보충"], ["exchange", "교환권으로만 보충"], ["entry", "첫 응모 1개만 추가"],
    ]} /></div>
    <Check name="entryDone" label="오늘 첫 응모분은 이미 반영" />
    <Note variant="sand">현재 설정에서 1개는 {raw(units.amounts.piggyBank)} · {pct(atLevel(s.level, units.amounts.piggyBank), 4)}입니다.
      필드 몬스터의 기본 경험치 × 170 × 190마리입니다. 도핑을 더하지 않으므로 갈 수 있는 사냥터 중 몬스터 레벨이 높은 곳이 유리합니다.</Note>
    <p className="helper">하루 3개까지 쓰고 자정에 초기화됩니다. 한 개에 100초가 걸립니다. 보유분을 먼저 씁니다. 첫 응모에는 금고 티켓 한 장이 필요합니다.</p>
    <p className="helper gap8">금고 티켓 교환권 한 장으로 티켓 또는 저금통 한 개를 고릅니다. 1월 20일 23시 59분까지 확보하고, 1월 21일 02시 전에 쓰세요. 마지막 새벽은 남은 보유분만 씁니다.</p>
  </>;
}
function Deadline({ item }) {
  return item === "piggyBank" ? <span className="helper">저금통 1/21 02시 전</span> :
    <Field name={"expiry." + item} label={names[item] + " 사용 기한"} type="datetime-local" wide min={MISSION_START + "T00:00"} max="2027-06-17T00:00" />;
}
function ItemForm({ item }) {
  const { s, units } = usePlanner();
  if (item === "piggyBank") return <PiggyBank />;
  const n = item === "adv" ? 1000 : 1, amount = units.amounts[item];
  return <>
    <Note>{amount == null ? "레벨별 교환권 경험치를 입력해 주세요." : item === "hyperPotion284" && s.level < 284 ?
      "284부터 사용할 수 있습니다." : quantity(item, n) + "당 " + pct(atLevel(s.level, amount * n), 4) + " · " + raw(amount * n)}</Note>
    {item === "adv" && amount != null && <Pair label="한 장당">{raw(amount)} · {pct(atLevel(s.level, amount), 5)}</Pair>}
    <div className="form"><Field name={"bag." + item} label="지금 가진 수량" wide /><Deadline item={item} /></div>
    {["adv", "coupon4x"].includes(item) && s.date + "T" + s.time < dayTime &&
      <button type="button" className="text gap8" onClick={e => { e.currentTarget.form.elements["expiry." + item].value = dayTime; }}>
        쇼케이스 기한으로 맞추기 · 12/31 02시 전</button>}
    <Check name={"use." + itemSource(item)} label="보상 사용에 포함">앞으로 받는 물품에도 적용합니다.</Check>
    {item === "hyperPotion284" && <Hyper />}
    {item === "blueberry" && <>
      <Check name="after285" label="285 이후에도 쓰기">285부터는 284 한 장과 같은 양을 받습니다.</Check>
      <Check name="limitFarm" label="하루 최대 사용 장수 정하기">끄면 남은 시간 안에서 사용합니다.</Check>
      <div className="form"><Field name="farmMinutes" label="농장 한 장 소요 (분)" /><Field name="farmLimit" label="하루 최대 사용 장수" /></div>
    </>}
    {item === "adv" && <details className="block" open={s.level >= 291}><summary>291 이상 레벨별 경험치</summary>
      <p className="helper">0으로 두면 게임 기본값으로 계산합니다. 실제 받은 양이 다를 때만 그 레벨에 적으세요.</p>
      <div className="form advRates">{RATES.map(lv => <Field key={lv} name={"advRates." + lv} label={"Lv." + lv + " 한 장 EXP"} />)}</div>
    </details>}
    <p className="helper gap8">보유분의 기한은 한 종류에 하나씩 지정됩니다. 기한이 다르면 가장 이른 시각을 적으세요.</p>
  </>;
}

function Speed() {
  const { s, plan } = usePlanner();
  const [data, setData] = useState(s);
  const result = historySpeed(data);
  function handle(e) {
    const el = e.target;
    if (!el.validity.valid || (el.type === "number" && !validFieldNumber(el.name, Number(el.value)))) return;
    setData({ ...data, [el.name]: el.type === "date" ? el.value : Number(el.value) });
  }
  return <>
    <div className="form" onChange={handle}>
      <Field name="prevDate" label="기록한 날짜" type="date" min="2026-01-01" max={addDays(s.date, -1)} wide />
      <Field name="prevLevel" label="그때 레벨" /><Field name="prevExp" label="그때 경험치 (%)" />
    </div>
    <div className="chips gap8">{[1, 3, 7].map(n => <button type="button" className="chip" key={n} onClick={e => {
      const date = addDays(s.date, -n);
      e.currentTarget.form.elements.prevDate.value = date;
      setData({ ...data, prevDate: date });
    }}>{n === 1 ? "어제" : n + "일 전"}</button>)}</div>
    {result.error ? <p className="error">{result.error}</p> : <Note>
      기록 사이의 하루 평균은 {raw(result.daily)}입니다.
      <Pair label="기록 속도 유지">{!result.days ? "이미 달성" : !result.date ? "시즌 내 미달" : koDate(result.date) + " · " + result.days + "일째"}</Pair>
      <Pair label="현재 일과">{eta(plan)}</Pair>
    </Note>}
    <p className="helper">기록 사이에 큰 보상을 한 번 쓴 경우 평소 속도보다 빠르게 나올 수 있습니다.</p>
  </>;
}
function Contents({ id, progress }) {
  const { units, s } = usePlanner();
  if (id.startsWith("item:")) return <ItemForm item={id.slice(5)} />;
  if (id.startsWith("hold:")) return <>
    <HoldSelect source={id.slice(5)} />
    <p className="helper gap8">선택한 레벨에 도달하면 씁니다. 기한을 넘긴 보상은 더하지 않습니다.</p>
  </>;
  switch (id) {
    case "start": return <Start />;
    case "today": return <Today />;
    case "hunt": return <Hunt />;
    case "park": return <Park />;
    case "epicDungeon": return <Epic />;
    case "dvaHunt": return <Dva />;
    case "whiteArcus": return <Attendance />;
    case "pass": return <Pass progress={progress} />;
    case "winter": return <Winter />;
    case "decTime": return <Duration />;
    case "speed": return <Speed />;
    case "grandis": return <>
      <Check name="daily" label="일일 퀘스트 반영" /><Check name="dailyDone" label="오늘 이미 받음" />
      <div className="form"><Field name="dailyPct" label="하루 실제 경험치 (%)" />
        <Select name="dayDrink" label="드링크 추가율" options={drinkOptions} /></div>
      <p className="helper">0이면 해금된 지역의 합계로 예상합니다. 실제 경험치에는 현재 추가율이 포함됩니다.</p>
      <Note>현재 계산한 하루 합은 {raw(units.amounts.grandis)}입니다.</Note>
    </>;
    case "supply": return <>
      <div className="form"><Field name="firstSupply" label="쌓여 있고 아직 안 받은 장수" />
        <Field name="supply" label={s.date >= "2026-12-24" && s.date < DECEMBER ? "12/31부터 매주 받을 장수" :
          s.date === DECEMBER ? "1/7부터 매주 받을 장수" : "다음 목요일부터 매주 받을 장수"} /></div>
      <p className="helper">상급 EXP 교환권의 장수입니다. 이미 가방에 옮긴 양은 빼세요.</p>
      <Note>이전 주에 적립한 수량이 목요일에 열립니다. 매주 6장 단위로 최대 7,200장까지 입력합니다.</Note>
    </>;
    case "warmup": return <>
      <p className="helper">완료했지만 아직 받지 않은 묶음만 선택하세요. 버프는 사냥 추가율에 직접 넣습니다.</p>
      <Multi name="warm" options={Object.entries(WARMUP_REWARDS).map(([key, reward], i) =>
        [key, ["생성", "5차 전직", "250 달성", "6차 전직", "부스터 묶음", "사우나 묶음"][i] + " · " + listItems(reward)])} />
    </>;
    case "saunaBought": return <>
      <div className="form"><Field name="sauna" label="매주 구매할 시간" /><Field name="bag.sauna" label="가진 30분 이용권" /></div>
      <Check name="adjustSauna" label="이번 주만 다르게 구매" />
      <div className="form"><Field name="firstSauna" label="이번 주 남은 구매 시간" wide /></div>
      <Check name="saunaEven" label="요일별로 나누어 사용" />
      <p className="helper gap8">목요일부터 한 주에 최대 48시간, 1시간에 3,000 메포입니다. 이용권을 먼저 쓰고 구매한 시간을 씁니다.</p>
    </>;
    case "expiry": return <div className="form">{ITEMS.map(item => <Deadline key={item} item={item} />)}</div>;
    default: return null;
  }
}

function collect(s, id, form) {
  const next = { ...s };
  for (const input of form.elements) {
    const name = input.name;
    if (!name || input.tagName === "BUTTON") continue;
    if (name === "special" || name === "warm") {
      next[name] = new FormData(form).getAll(name);
      if (name === "special" && next.special.join() !== s.special.join()) next.specialAuto = false;
      continue;
    }
    const value = input.type === "checkbox" ? input.checked :
      typeof fieldValue(s, name) === "number" ? Number(input.value) : input.value;
    const [key, nested] = name.split(".");
    if (nested) next[key] = { ...next[key], [nested]: value };
    else next[key] = value;
  }
  if (id === "start") return changeStart({ ...s, burning: next.burning, hyper: s.bag.hyperPotion284 ? "received" : next.hyper }, next.date, next.time, next.followToday);
  if (id === "hunt" && next.measured !== s.measured) next.measuredBasis = -1;
  if (id === "pass" && next.pass > 0) next.lastPass = next.pass;
  if (id === "pass" && !next.late) {
    next.passLevel = passLevel(next.date);
    next.opened = 0;
    next.buyPass = 0;
  }
  if (id === "park" && (s.park !== next.park || s.sunday !== next.sunday) && s.parkOn === next.parkOn) {
    next.parkOn = Boolean(next.park || next.sunday || next.weekPark >= 5);
  }
  next.weekPark = Math.max(next.donePark, next.weekPark);
  if (id === "dvaHunt" && next.bomb && !next.use.dvaBomb) next.use = { ...next.use, dvaBomb: true };
  if (id === "item:piggyBank") next.pigBefore = next.pigDaily || s.pigDaily || s.pigBefore;
  if (id === "saunaBought" && (next.sauna || next.bag.sauna || next.firstSauna)) next.use = { ...next.use, sauna: true };
  if (id === "supply" || id === "warmup") next.use = { ...next.use, [id]: true };
  if (next.bag.hyperPotion284) next.hyper = "received";
  return next;
}
function problem(s, id) {
  if (s.attendedWeek > s.attended) return "이번 주 누계가 전체 누계보다 큽니다.";
  if (s.opened > s.passLevel) return "이번 주 열린 단계가 현재 단계를 넘습니다.";
  if (s.buyAttend > maxAttendBuy(s)) return "출석 보충은 지난 주차에서 빠진 횟수만 가능합니다. 최대 " + maxAttendBuy(s) + "회입니다.";
  if (s.buyPass > maxPassBuy(s)) return "패스 보충은 지난 주차에서 빠진 단계만 가능합니다. 최대 " + maxPassBuy(s) + "단계입니다.";
  if (Math.max(s.claimFree, s.claimExp, s.claimPremium) > maxClaim(s)) return "받은 단계가 현재 단계를 넘습니다.";
  if (s.counted > s.kills) return "D.Va 집계 마릿수가 30분 사냥 마릿수보다 많습니다.";
  if (s.snowHours + s.hunt / 2 > 24) return "하루 사냥과 체류 시간이 24시간을 넘습니다.";
  if (extraPct(s) > 1000) return "직접 넣은 사냥 추가 경험치를 합계 1,000% 이내로 맞춰 주세요.";
  if (s.snow && !s.frozen && !s.frigid) return "스노우 러시에서 결정을 받은 개수를 입력하세요.";
  if (id === "speed") return historySpeed(s).error;
  return "";
}

export function Settings({ id: requested }) {
  const { s, edit } = usePlanner();
  const progress = requested === "passProgress";
  const id = progress ? "pass" : requested;
  const initialFocus = progress ? "late" : id === "supply" && s.date <= DECEMBER ?
    (s.date === DECEMBER ? "firstSupply" : "supply") : undefined;
  const [error, setError] = useState("");
  function apply(form) {
    const bad = Array.from(form.elements).find(el =>
      el.type === "number" && !validFieldNumber(el.name, Number(el.value)));
    if (bad) {
      const group = bad.closest("details");
      if (group) group.open = true;
      bad.focus();
      setError(bad.getAttribute("aria-label") + " 항목은 " + bad.step + " 단위로 입력해 주세요.");
      return;
    }
    const next = collect(s, id, form);
    const message = problem(next, id);
    if (message) setError(message);
    else edit(next);
  }
  const title = id.startsWith("item:") ? names[id.slice(5)] : id.startsWith("hold:") ?
    names[id.slice(5)] + " 사용 시점" : titles[id] || names[id];
  return <Modal title={title} initialFocus={initialFocus} onSubmit={apply} action={id === "speed" ? "기록 저장" : "적용하기"} error={error}>
    <Contents id={id} progress={progress} />
  </Modal>;
}
