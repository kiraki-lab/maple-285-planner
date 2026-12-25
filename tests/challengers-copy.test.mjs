import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { copy, difficulties, messages, weeklyChoices } from "../lib/challengers-copy.mjs";
import {
  BOSS_PARTY_SIZE, GROWTH_END, HILDE_ENTRY, LEVEL_MISSIONS, MAX_LEVEL, MISSION_START,
  NOTICE_DATE, SAME_SCORE_FOR_ALL_JOBS, WEEKLY_GROWTH,
} from "../lib/challengers-s5-data.mjs";
import { levelTargets } from "../lib/challengers-score.mjs";

const number = value => value.toLocaleString("ko-KR", { maximumFractionDigits: 3 });
function date(value) {
  const [, month, day] = value.split("-").map(Number);
  return `${month}/${day}`;
}

test("레벨 입력 범위와 첫 보상은 첫 행을 따르고 예측 상한과 입력 상한은 구분한다", () => {
  const [{ level, points }] = LEVEL_MISSIONS;
  assert.equal(messages.invalidPosition, `${level}~299레벨과 경험치 0~99.999%를 입력해 주세요.`);
  assert.equal(messages.predictionLimit, "예상일은 299레벨 이하에서만 계산합니다.");
  assert.equal(copy.pastRange, `${level}~${MAX_LEVEL} 사이의 정수를 입력해 주세요.`);
  assert.equal(copy.early, `${level}레벨에 닿으면 레벨 미션 첫 ${number(points)}점을 받습니다. 그 전에는 ${level}레벨까지 키우는 것이 할 일입니다.`);
  assert.equal(copy.earlyLimit, `며칠 걸릴지 계산은 ${level}레벨부터 됩니다.`);
});

test("공지일, 미션 시작일, 성장 종료일을 각 용도에 맞게 표시한다", () => {
  assert.equal(copy.badge, undefined);
  assert.equal(copy.basis, `본 서버 공지(${date(NOTICE_DATE)}) 기준`);
  assert.equal(copy.preview, `시즌 시작 전이라 1주차 기준으로 미리 보여 드립니다. 목표를 정해 보는 데 쓰고, ${date(MISSION_START)}부터는 실제 레벨을 넣어 주세요.`);
  assert.equal(copy.maintenance, `${date(MISSION_START)} 점검이 끝난 뒤부터 미션이 시작됩니다.`);
  assert.equal(copy.previewDuration(7, false), `이 속도로 시즌 시작(${date(MISSION_START)})부터 키우면 약 7일 걸립니다. 시즌이 끝나는 ${date(GROWTH_END)} 전에 닿습니다.`);
  assert.equal(messages.afterSeason, `이 속도면 시즌이 끝나는 ${date(GROWTH_END)}까지 닿기 어렵습니다. 보스 점수를 더하면 필요한 레벨이 내려갑니다.`);
});

test("주간 조건은 공지 순서대로 이름, 횟수, 단위와 초기화 시각을 표시한다", () => {
  const { choices, required, resetHour } = WEEKLY_GROWTH;
  const words = ["영", "하나", "둘", "셋", "넷", "다섯"];
  const options = choices.map(row => `${row.name} ${number(row.count)}${row.unit}`);
  assert.equal(copy.weekly, `주간 성장 미션 ${required}개`);
  assert.equal(copy.choices, `${words[choices.length]} 중 ${words[required]}만 하면 됩니다. ${options.join(" / ")}`);
  assert.equal(copy.resetTime, `목요일 ${resetHour}시에 초기화됩니다. 게임에서 ‘완료하기’를 누른 뒤, 여기에도 체크해 두면 코인 합계에 들어갑니다.`);
});

test("원본을 바꾸지 않고 조건 수와 이름, 횟수, 단위, 필요 개수를 바꾸면 문장도 바뀐다", () => {
  const changed = weeklyChoices({
    required: 2,
    choices: [
      { name: "첫 조건", count: 8, unit: "판" },
      { name: "두 번째 조건", count: 12345, unit: "개" },
      { name: "세 번째 조건", count: 16, unit: "회" },
      { name: "마지막 조건", count: 20, unit: "마리" },
    ],
  });
  assert.equal(changed, "넷 중 둘만 하면 됩니다. 첫 조건 8판 / 두 번째 조건 12,345개 / 세 번째 조건 16회 / 마지막 조건 20마리");
  assert.equal(weeklyChoices(WEEKLY_GROWTH), copy.choices);
});

test("직업과 파티 조건, 힐데 입장 레벨과 격파 상태를 표시한다", () => {
  assert.equal(copy.job, SAME_SCORE_FOR_ALL_JOBS ? "직업은 묻지 않습니다. 점수는 직업과 상관없이 같습니다." : "");
  assert.equal(copy.bossRule, `${BOSS_PARTY_SIZE}인 파티로 잡아야 합니다. 연습 모드도 인정됩니다.`);
  assert.equal(copy.hildeTodo, `힐데 ${difficulties.normal}은 ${HILDE_ENTRY.normal}레벨부터 들어갈 수 있습니다.`);
  const entries = [];
  for (const [mode, level] of Object.entries(HILDE_ENTRY)) {
    entries.push(`${difficulties[mode]} ${level}`);
    assert.equal(copy.hilde(mode, false), `힐데 ${difficulties[mode]} 격파 필요`);
    assert.equal(copy.hilde(mode, true), `힐데 ${difficulties[mode]} 격파 완료`);
  }
  assert.ok(copy.entry.endsWith(`힐데는 ${entries.join(" · ")}입니다.`));
});

test("보스 없는 다이아몬드 안내는 levelTargets의 레벨과 경험치를 쓴다", () => {
  const { target } = levelTargets().find(row => row.id === "diamond");
  if (!target) return assert.equal(copy.diamond, "");
  const exp = target.exp ? ` ${number(target.exp)}%` : "";
  assert.equal(copy.diamond, `보스 없이 가려면 ${target.level}레벨${exp}까지 키워야 합니다. 보스 점수를 더하면 필요한 레벨이 내려갑니다.`);
});

test("수정 전 화면 문장을 띄어쓰기와 문장 부호까지 보존한다", () => {
  assert.equal(messages.invalidPosition, "260~299레벨과 경험치 0~99.999%를 입력해 주세요.");
  assert.equal(messages.predictionLimit, "예상일은 299레벨 이하에서만 계산합니다.");
  const original = {
    pastRange: "260~350 사이의 정수를 입력해 주세요.",
    early: "260레벨에 닿으면 레벨 미션 첫 3,000점을 받습니다. 그 전에는 260레벨까지 키우는 것이 할 일입니다.",
    earlyLimit: "며칠 걸릴지 계산은 260레벨부터 됩니다.",
    job: "직업은 묻지 않습니다. 점수는 직업과 상관없이 같습니다.",
    preview: "시즌 시작 전이라 1주차 기준으로 미리 보여 드립니다. 목표를 정해 보는 데 쓰고, 12/17부터는 실제 레벨을 넣어 주세요.",
    maintenance: "12/17 점검이 끝난 뒤부터 미션이 시작됩니다.",
    weekly: "주간 성장 미션 1개",
    choices: "셋 중 하나만 하면 됩니다. 몬스터파크 6회 / 레벨 범위 몬스터 5,000마리 / 심볼 일일 퀘스트 12회",
    resetTime: "목요일 0시에 초기화됩니다. 게임에서 ‘완료하기’를 누른 뒤, 여기에도 체크해 두면 코인 합계에 들어갑니다.",
    hildeTodo: "힐데 노멀은 270레벨부터 들어갈 수 있습니다.",
    entry: "입장 레벨은 칼로스 265 · 대적자 270 · 카링 275 · 벨로나 280 · 찬란한 흉성 280이고, 힐데는 노멀 270 · 하드 280 · 익스트림 285입니다.",
    diamond: "보스 없이 가려면 294레벨 60%까지 키워야 합니다. 보스 점수를 더하면 필요한 레벨이 내려갑니다.",
    bossRule: "1인 파티로 잡아야 합니다. 연습 모드도 인정됩니다.",
    basis: "본 서버 공지(12/17) 기준", noPrice: "상점 가격은 공지에 없음",
  };
  for (const [key, text] of Object.entries(original)) assert.equal(copy[key], text, key);
  for (const [mode, name] of Object.entries({ normal: "노멀", hard: "하드", extreme: "익스트림" })) {
    assert.equal(copy.hilde(mode, false), "힐데 " + name + " 격파 필요");
    assert.equal(copy.hilde(mode, true), "힐데 " + name + " 격파 완료");
  }
});

// 줄 번호 대신 줄의 시작과 숫자 전체를 대조한다. 같은 줄에 숫자를 덧붙여도 실패한다.
const allowed = [
  ["} from \"./challengers-s5-data.mjs\";", "5"], // 데이터 모듈 파일명의 시즌 식별자
  ["const format =", "3"], // 경험치 표시 소수 자릿수
  ["const shortDate =", "5"], // ISO 날짜의 연도와 붙임표를 건너뛰는 위치
  ["const jo =", "1e12"], // 조 단위 환산
  ["const eok =", "1e12 1e8"], // 조를 뺀 나머지의 억 단위 환산
  ["if (jo >", "0"], // 조 단위가 있을 때만 표시
  ["if (eok >", "0"], // 억 단위가 있을 때만 표시
  ["const predictionMaxLevel =", "299"], // 성장 예측 position의 레벨 상한
  ["invalidPosition:", "0 99.999"], // expUnits의 경험치 입력 범위
  ["invalidLevel:", "1"], // levelScore의 레벨 하한
  ["invalidExp:", "0 99.999"], // 경험치 입력 범위만 표시하는 오류
  ["suspiciousSpeed:", "3 3 7"], // predictSpeed의 하루 경고 기준과 OBSERVATION_DAYS의 비교 기간
  ["unreachableBy:", "1,000"], // firstArrival의 탐색 한도 LIMIT
  ["title:", "5"], // 플래너 이름의 시즌 식별자
  ["preview:", "1"], // 시작 전 미리보기의 첫 주차
  ["placeholder:", "261 15.5"], // 레벨과 경험치 입력 예시
  ["ago:", "1"], // 하루 전을 어제로 표시
  ["already:", "0"], // 이미 도달했을 때 남은 일수
  ["passHelp:", "0"], // 패스 잔여 횟수 소진 기준
  ["season:", "4"], // 천 단위 쉼표를 붙일 최소 자릿수
  ["clear:", "5"], // 입력 삭제 확인문의 시즌 식별자
];

function unexpectedNumbers(source) {
  const remaining = new Map(allowed);
  const problems = [];
  for (const [i, line] of source.split(/\r?\n/).entries()) {
    const numbers = line.match(/-?\d+(?:,\d{3})*(?:\.\d+)?(?:e[+-]?\d+)?/gi);
    if (!numbers) continue;
    const prefix = allowed.find(([start]) => line.trimStart().startsWith(start))?.[0];
    if (!prefix || remaining.get(prefix) !== numbers.join(" ")) problems.push(`${i + 1}행 ${line.trim()}`);
    remaining.delete(prefix);
  }
  return [...problems, ...Array.from(remaining.keys(), prefix => "사용하지 않는 허용 항목 " + prefix)];
}

test("문구 소스에는 이유를 명시한 숫자만 허용한다", async () => {
  const source = await readFile(new URL("../lib/challengers-copy.mjs", import.meta.url), "utf8");
  assert.deepEqual(unexpectedNumbers(source), []);
  assert.equal(unexpectedNumbers(source + '\nextra: "12/17",').length, 1);
  assert.equal(unexpectedNumbers(source.replace("1주차", "1주차 6회")).length, 1);
  assert.equal(unexpectedNumbers(source.replace("99.999%", "99.9%")).length, 1);
});

test("285 도달일, 미도달과 제외 항목은 한국 날짜와 경과일을 표시한다", () => {
  assert.equal(copy.expReach("2027-01-03", 17), "285레벨 예상 1월 3일(일) · 17일 뒤");
  assert.equal(copy.expReach("2026-12-17", 0), "285레벨 예상 12월 17일(목) · 오늘");
  assert.equal(copy.expMiss(284, 48), "시즌 안에 285는 어렵습니다. 3월 17일에 약 284레벨 48%");
  assert.equal(copy.expRow(270, "2026-12-20", 3), "270레벨 · 12월 20일(일) · 3일 뒤");
  assert.equal(copy.expEarly, LEVEL_MISSIONS[0].level + "레벨부터 계산합니다.");
  assert.equal(copy.expMissing, "VIP 버프는 넣지 않았습니다. 실제로는 이보다 빨라집니다.");
  assert.equal(copy.expEventMissing, "VIP 버프는 양을 알 수 없어 넣지 않았습니다. 주간 보스는 직접 고른 경우에만 어림값을 더합니다.");
  assert.deepEqual(Object.values(copy.expTags), ["공지 확인", "게임 화면 확인", "계산식"]);
  assert.deepEqual(Object.values(copy.expItemNames), ["블루베리 농장 입장권", "상급 EXP 교환권", "VIP 사우나 이용권",
    "경험치 4배 쿠폰(30분)", "성장의 비약(200~269)", "성장의 비약(200~279)", "하이퍼 성장의 비약(284)"]);
});

test("기본 사냥과 직접 입력, 비약과 충전에서 반환하는 모든 가정에 확정 문구가 있다", async () => {
  const { expAssumptions } = await import("../lib/challengers-copy.mjs");
  const { planExp } = await import("../lib/challengers-exp-plan.mjs");
  const keys = new Set();
  for (const burning of [true, false]) {
    for (const useBlueberryAfter285 of [true, false]) {
      for (const routine of [{}, { huntPctPer30: 2, saunaHoursPerWeek: 48 }]) {
        const result = planExp({ current: { level: 262, date: MISSION_START }, burning, routine, useBlueberryAfter285,
          owned: { potion269: 1, potion279: 1, hyperPotion284: 1 } });
        for (const key of result.assumptions) keys.add(key);
      }
    }
  }
  assert.equal(expAssumptions.burningOddPlusTwo, expAssumptions.burning283To285);
  assert.equal(expAssumptions.hyperPotionOnlyWhenReached284, expAssumptions.hyperPotionGivesFullLevel284);
  assert.equal(expAssumptions.measuredHuntScalesWithMobExp, expAssumptions.measuredHuntIncludesBonuses);
  assert.deepEqual([...keys].filter(key => !expAssumptions[key]?.trim() || expAssumptions[key].includes("문구 필요")), []);
});

test("일퀘·주간·이벤트와 결정의 모든 가정에 표시할 수 있는 문장이 있다", async () => {
  const { expAssumptions } = await import("../lib/challengers-copy.mjs");
  const { planExp } = await import("../lib/challengers-exp-plan.mjs");
  const keys = new Set();
  for (const manual of [true, false]) {
    const r = planExp({
      current: { level: 262, date: MISSION_START },
      routine: { huntHalfHours: 4, daily: { desertSnowHours: 2 }, weekly: {
        extremePark: true, bosses: ["lotus-hard"], skipWeek: manual ? 1 : 0,
      } },
      events: { snowRush: { manual, skipWeek: manual ? 1 : 0 }, steamEngine: true,
        whiteArcus: { useCoupons: true }, warmup: { newCharacter: true, missions: ["fifth"] } },
    });
    for (const key of r.assumptions) keys.add(key);
  }
  assert.equal(expAssumptions.dvaHunt, "D.Va 이벤트는 메카 한 번에 부스터가 40%, 이어서 마이크로 미사일이 20%로 나오는 것까지 평균으로 넣었습니다. 추가 경험치는 붙지 않습니다.");
  assert.equal(expAssumptions.dvaBomb, "자폭은 메카로 게이지가 100% 찬 날에 바로 쓴다고 봅니다.");
  for (const key of ["dvaHunt", "dvaBomb", "dailyAndWeeklyOrder", "earlyGrandisEstimate", "weeklyOnFirstDayThenThursday",
    "weeklyAlreadyDone", "highestFreeDungeon", "earlyExtremeEstimate", "personalBossEstimate",
    "separateFieldItems", "frozenLikeBooster", "frigidNoBonuses", "crystalExpiry", "freePassBoosters",
    "manualSnowRush", "automaticSnowRush", "lastSnowMap", "snowAlreadyDone", "steamTuning",
    "whiteArcusProgress", "observationCoupons", "warmupSelected", "desertSnowSeparate"]) assert.ok(keys.has(key), key);
  for (const key of keys) {
    const text = expAssumptions[key];
    assert.ok(text?.trim(), key);
    assert.doesNotMatch(text, /문구 필요|실측|하루1소재|조사|https?:|<sup|undefined|NaN/);
    assert.match(text, /[다요]\.\)?$/);
  }
});

test("새 아이템·원천·보상 이름과 마감일을 빼놓지 않는다", async () => {
  const { WARMUP_REWARDS } = await import("../lib/challengers-exp-sources.mjs");
  assert.deepEqual(copy.expFieldItems, {
    frozenCrystal: "얼어붙은 폭실리언 결정", frigidCrystal: "혹한의 폭실리언 결정", booster: "VIP 부스터",
  });
  assert.deepEqual(Object.keys(copy.expWarmupMissions), Object.keys(WARMUP_REWARDS));
  for (const key of ["grandis", "epicDungeon", "extremePark", "bosses", "frigidCrystal",
    "frozenCrystal", "booster", "desertSnow"]) {
    assert.ok(copy.expAddedNames[key]);
    assert.ok(copy.expShort[key]);
  }
  assert.match(copy.expCrystalHelp, /2월 18일 새벽 2시/);
  assert.match(copy.expSnowAuto, /9,600마리.*20,000마리.*상자 10개.*30,000마리.*금고 1개/);
  assert.match(copy.expWarmupHelp, /12월 17일.*만든 캐릭터/);
  assert.doesNotMatch(copy.expEventMissing, /주간 보스 경험치는 넣지/);
});
