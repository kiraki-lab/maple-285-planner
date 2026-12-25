import {
  BOSS_PARTY_SIZE, GROWTH_END, HILDE_ENTRY, LEVEL_MISSIONS, MAX_LEVEL, MISSION_START,
  DVA_HUNT_END, NOTICE_DATE, SAME_SCORE_FOR_ALL_JOBS, WEEKLY, WEEKLY_GROWTH, MISSION_END,
} from "./challengers-s5-data.mjs";
import { BOSS_ENTRY } from "./challengers-entry.mjs";
import { levelTargets } from "./challengers-score.mjs";
import { EXP_RULES as rules } from "./challengers-saved.mjs";
import { BLUEBERRY_DAILY_LIMIT } from "./challengers-exp-plan.mjs";
import {
  CRYSTAL_END, DVA_HUNT, FIELD_SECONDS, FULL_PCT, ITEM_END_HOUR, MIN_QUANTITY, SNOW_RUSH, WARMUP_CONDITIONS, WEEKLY_BOSS_LIMIT,
  WHITE_ARCUS, WINTER_END,
} from "./challengers-exp-sources.mjs";

const format = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 3 });
export const n = value => format.format(value);
export const points = value => n(value) + "점";
export const coins = value => n(value) + "코인";
export const position = ({ level, exp }) => level + "레벨" + (exp ? " " + n(exp) + "%" : "");
const shortDate = date => date.slice(5).split("-").map(Number).join("/");
const fullDate = date => {
  const [year, month, day] = date.split("-").map(Number);
  return year + "년 " + month + "월 " + day + "일";
};
// 아주 큰 경험치는 조·억 단위로 읽기 쉽게 줄인다.
export const bigNumber = value => {
  const rounded = Math.round(value);
  const jo = Math.floor(rounded / 1e12);
  const eok = Math.floor((rounded % 1e12) / 1e8);
  if (jo > 0) return n(jo) + "조" + (eok ? " " + n(eok) + "억" : "");
  if (eok > 0) return n(eok) + "억";
  return n(rounded);
};

export const tierNames = {
  bronze: "브론즈", silver: "실버", gold: "골드", platinum: "플래티넘", emerald: "에메랄드",
  sapphire: "사파이어", diamond: "다이아몬드", master: "마스터", grandmaster: "그랜드마스터", ranking: "랭킹 진입",
};
export const bossNames = {
  zakum: "자쿰", magnus: "매그너스", vellum: "벨룸", papulatus: "파풀라투스", lotus: "스우",
  damien: "데미안", slime: "가디언 엔젤 슬라임", lucid: "루시드", will: "윌", dusk: "더스크",
  verusHilla: "진 힐라", darknell: "듄켈", blackMage: "검은 마법사", seren: "세렌", kalos: "칼로스",
  adversary: "대적자", kaling: "카링", bellona: "벨로나", brilliantOmen: "찬란한 흉성", mayrin: "메이린", hilde: "힐데",
};
export const difficulties = { normal: "노멀", hard: "하드", chaos: "카오스", easy: "이지", extreme: "익스트림" };

const [firstMission] = LEVEL_MISSIONS;
const { goal, burningCap, burningExtra, huntMinutes, itemEndHour } = rules;
const monthDay = date => {
  const [, month, day] = date.split("-").map(Number);
  return month + "월 " + day + "일";
};
const arrivalText = (date, days) => {
  const weekday = "일월화수목금토"[new Date(date).getUTCDay()];
  return monthDay(date) + "(" + weekday + ") · " + (days ? days + "일 뒤" : "오늘");
};
const oddBurning = "홀수 레벨에서 시작하면 버닝 마지막 단계가 실제와 하루쯤 다를 수 있습니다.";
const needsText = "(문구 필요)";
const blueberryLimit = `블루베리 한 판은 ${goal}레벨부터 ${burningCap}레벨과 같은 양이라 오르는 %가 크게 줄어듭니다.`;
const measuredHunt = "적어 준 사냥 속도는 레벨이 오르면 몬스터 경험치만큼 늘려 계산합니다.";
const hyperPotion = `버닝 BEYOND MAX로 ${burningCap}레벨에 닿으면 받는 하이퍼 성장의 비약으로 바로 ${goal}레벨이 됩니다. 이미 ${burningCap}레벨 이상이라면 가진 아이템에 넣어 주세요.`;
const crystalDeadline = `${monthDay(CRYSTAL_END)} 새벽 ${ITEM_END_HOUR}시`;
const personalBossEstimate = "주간 보스 경험치는 지난 이벤트에서 혼자 잡았을 때 받은 양으로 어림했습니다. 이번 시즌에도 보스가 같은 경험치를 주는지는 확인되지 않았습니다.";
const snowAutomatic = `러스티의 주간 의뢰는 혼자 사냥할 때 ${huntMinutes}분에 ${n(SNOW_RUSH.killsPerSession)}마리를 잡는다고 보고 셉니다. 한 주에 ${n(SNOW_RUSH.chestKills)}마리를 잡으면 받은 열쇠로 상자 ${SNOW_RUSH.chests}개(얼어붙은 결정), ${n(SNOW_RUSH.safeKills)}마리를 잡으면 금고 ${SNOW_RUSH.safes}개(혹한의 결정)까지 엽니다. 상자와 금고는 모든 용사가 함께 발굴하므로 매주 다 나온다고 봅니다.`;
const lastMap = `${SNOW_RUSH.maps}주 차 지도는 ${monthDay(WINTER_END)}까지 이어져서, 그동안 결정은 한 번만 받습니다.`;
const frozenEstimate = "얼어붙은 폭실리언 결정 한 개의 경험치는 알려진 값이 없어 VIP 부스터 한 개와 같다고 어림했습니다. 추가 경험치가 붙습니다.";
const steamTuning = `러스티의 주간 의뢰에서 매주 받는 튜닝키트로 날짜가 되는 대로 튜닝한다고 봅니다. 튜닝 혜택 가운데 몬스터파크·일퀘·에픽 던전 경험치가 늘어나는 단계만 이벤트가 끝나는 ${monthDay(WINTER_END)}까지 넣습니다.`;
export const expAssumptions = {
  startDayInclusive: "오늘 일과도 아직 안 했다고 보고 오늘부터 셉니다.",
  weeklyPointsOnFirstDayThenThursday: "패스 점수는 오늘 한 번, 그 뒤 매주 목요일에 받습니다.",
  priorPassLevelsClaimed: "지금 패스 레벨까지의 보상은 이미 받아서 가진 아이템에 넣었다고 봅니다.",
  noPointPurchases: "지난주 점수를 메이플포인트로 사는 것은 넣지 않았습니다.",
  premiumExcluded: "프리미엄 패스 보상은 넣지 않았습니다.",
  huntThenParkThenBlueberryAdvSauna: "하루에 사냥 → 몬스터파크 → 블루베리 → 교환권 → 사우나 순서로 씁니다.",
  sameLevelHuntAtDayStart: "사냥은 그날 아침 레벨의 몬스터를 잡는다고 봅니다.",
  huntBonusesAdditive: "추가 경험치는 서로 더합니다.",
  ordinarySundayPark: "일요일 몬스터파크 보너스를 넣었습니다.",
  blueberryTwoPerDay: `블루베리는 하루 최대 ${BLUEBERRY_DAILY_LIMIT}판까지 씁니다.`,
  saunaNormalSpeed: `사우나는 ${rules.normalSpeed}배속으로 계산합니다. 랭킹 마감 전에는 ${rules.fastSpeed}배속을 쓸 수 없습니다.`,
  [`finalDayItemsOnlyBefore${itemEndHour}`]: `시즌 마지막 날 새벽 ${Number(itemEndHour)}시까지는 아이템만 씁니다.`,
  burningOddPlusTwo: oddBurning,
  [`burning${burningCap - burningExtra}To${goal}`]: oddBurning,
  [`saveBlueberryAt${goal}`]: `${goal}부터 블루베리는 아낍니다.`,
  measuredHuntScalesWithMobExp: measuredHunt,
  measuredHuntIncludesBonuses: measuredHunt,
  saunaSeparateFromHunt: "사우나 시간은 사냥 시간과 따로입니다.",
  [`hyperPotionOnlyWhenReached${burningCap}`]: hyperPotion,
  [`hyperPotionGivesFullLevel${burningCap}`]: hyperPotion,
  burningAppliesToPotionLevelUp: `성장의 비약으로 오른 레벨에도 버닝 ${burningExtra}레벨이 더 붙는다고 봅니다.`,
  potionsBeforeRoutine: "성장의 비약은 그날 일과 전에 씁니다.",
  dailyAndWeeklyOrder: "켠 일과만 계산합니다. 하루에 사냥 → 몬스터파크 → 그란디스 일퀘 순서로 하고, 주간 콘텐츠는 익스트림 몬스터파크 → 에픽 던전 → 보스 순서로 합니다. 그 뒤 블루베리·교환권·사우나를 씁니다.",
  earlyGrandisEstimate: "아르테리아를 열기 전에는 그란디스 일퀘 경험치를 어림값으로 계산합니다. 아르테리아부터는 정확한 값을 씁니다.",
  weeklyOnFirstDayThenThursday: "이번 주에 남은 주간 콘텐츠는 오늘, 다음 주부터는 매주 목요일에 합니다.",
  weeklyAlreadyDone: "이번 주에 끝낸 주간 콘텐츠는 다음 목요일부터 더합니다.",
  highestFreeDungeon: "에픽 던전은 선행 퀘스트를 마쳤다고 보고, 갈 수 있는 가장 높은 던전의 기본 보상만 넣습니다.",
  earlyExtremeEstimate: `${goal}레벨 전의 익스트림 몬스터파크 경험치는 레벨별 비율로 어림해 실제와 조금 다를 수 있습니다.`,
  personalBossEstimate,
  separateFieldItems: `결정과 VIP 부스터는 한 번에 하나만 쓸 수 있어 레벨에 맞는 사냥터에서 ${FIELD_SECONDS}초씩 차례로 씁니다. 이 시간은 하루 사냥 시간과 따로 셉니다. ${monthDay(MISSION_END)}이 지나면 버닝과 패스 경험치는 빠집니다.`,
  frozenLikeBooster: frozenEstimate,
  frigidNoBonuses: "혹한의 폭실리언 결정은 사용 조건인 아케인포스 퀘스트까지 마쳤다고 봅니다. 추가 경험치는 붙지 않습니다.",
  crystalExpiry: `결정은 받는 대로 쓰고, ${crystalDeadline} 전까지 혹한의 결정부터 씁니다.`,
  freePassBoosters: "무료 패스에서 앞으로 받을 VIP 부스터도 씁니다.",
  dvaHunt: `D.Va 이벤트는 메카 한 번에 부스터가 ${DVA_HUNT.boosterPct}%, 이어서 마이크로 미사일이 ${DVA_HUNT.missilePct}%로 나오는 것까지 평균으로 넣었습니다. 추가 경험치는 붙지 않습니다.`,
  dvaBomb: `자폭은 메카로 게이지가 ${FULL_PCT}% 찬 날에 바로 쓴다고 봅니다.`,
  manualSnowRush: "직접 적은 결정 수는 아직 보상을 받지 않은 주마다 한 번씩 더합니다.",
  automaticSnowRush: snowAutomatic,
  lastSnowMap: lastMap,
  snowAlreadyDone: "이번 주 지도에서 이미 받은 결정은 다시 더하지 않습니다.",
  steamTuning,
  whiteArcusProgress: `오늘부터 매일 접속해 한 주에 ${WHITE_ARCUS.perWeek}회, 모두 ${WHITE_ARCUS.max}회까지 관측한다고 봅니다. 받은 보상은 바로 씁니다.`,
  observationCoupons: `관측할 때마다 ${WHITE_ARCUS.couponFactor}배 쿠폰을 ${WHITE_ARCUS.coupons}장 받습니다. 사냥할 때 ${rules.couponFactor}배 쿠폰을 먼저 쓰고, 남은 ${WHITE_ARCUS.couponFactor}배 쿠폰은 ${crystalDeadline}에 사라집니다.`,
  warmupSelected: "워밍업 챌린지는 고른 미션의 보상을 오늘 한 번 받는다고 봅니다.",
  desertSnowSeparate: `사막의 함박눈은 ${monthDay(WINTER_END)}까지 눈 내린 사막의 도시에 머무는 시간만큼 따로 더합니다. 사냥·사우나 시간과 겹치지 않는다고 봅니다.`,
};
const diamondTarget = levelTargets().find(tier => tier.id === "diamond")?.target;
const hildeModes = Object.fromEntries(Object.entries(HILDE_ENTRY)
  .map(([mode, level]) => [mode, { name: difficulties[mode], level }]));

export function weeklyChoices({ choices, required }) {
  const counts = ["영", "하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];
  const count = value => counts[value] ?? n(value);
  return `${count(choices.length)} 중 ${count(required)}만 하면 됩니다. ` +
    choices.map(({ name, count, unit }) => name + " " + n(count) + unit).join(" / ");
}

// challengers-growth.mjs의 position과 use-challengers-input.ts의 exceedsPredictionLimit에서 쓰는 예측 상한.
const predictionMaxLevel = 299;

export const messages = {
  needMore: "남음",
  reached: "목표 달성",
  scoreOnly: "점수는 채웠습니다. 힐데 격파가 남았습니다.",
  // challengers-score.mjs의 expUnits와 levelScore가 허용하는 경험치 정밀도와 레벨 하한.
  invalidPosition: `${firstMission.level}~${predictionMaxLevel}레벨과 경험치 0~99.999%를 입력해 주세요.`,
  invalidLevel: `1~${MAX_LEVEL} 사이의 정수를 입력해 주세요.`,
  invalidExp: "0~99.999%를 입력해 주세요.",
  invalidBoss: "보스와 난이도를 확인해 주세요.",
  invalidGoal: "목표 티어를 선택해 주세요.",
  invalidAssumption: "낮은 난이도 보상 설정을 확인해 주세요.",
  invalidDate: "기록 날짜를 확인해 주세요.",
  invalidDays: "며칠 전 기록을 다시 골라 주세요.",
  invalidCount: "주간 미션 횟수를 확인해 주세요.",
  invalidRoutine: "몬스터파크 판수와 사냥 시간을 확인해 주세요.",
  futureDate: "이전 기록 날짜를 다시 골라 주세요.",
  predictionLimit: `예상일은 ${predictionMaxLevel}레벨 이하에서만 계산합니다.`,
  swapped: "이전 기록이 오늘보다 앞서 있습니다.",
  noProgress: "오른 경험치가 없습니다. 다른 날의 기록을 입력해 주세요.",
  // challengers-growth.mjs의 predictSpeed 경고 기준과 challengers-saved.mjs의 OBSERVATION_DAYS 비교 기간.
  suspiciousSpeed: "하루 평균 3레벨 이상 올랐습니다. 성장의 비약이나 이벤트가 포함됐다면 3~7일 기록을 비교해 보세요.",
  // challengers-growth.mjs의 firstArrival이 탐색하는 LIMIT 일수.
  unreachableBy: "1,000일 안에 닿지 않습니다.",
  afterSeason: `이 속도면 시즌이 끝나는 ${shortDate(GROWTH_END)}까지 닿기 어렵습니다. 보스 점수를 더하면 필요한 레벨이 내려갑니다.`,
  approximate: "대략",
  noWorldMultiplier: "챌린저스 월드 추가 경험치",
  noDoping: "경험치 아이템",
  noWeeklyContent: "주간 보스와 주간 퀘스트",
  noBurningBeyondMax: "버닝 추가 레벨",
};

export const copy = {
  title: "챌린저스 시즌5 플래너",
  description: "목표 티어까지 남은 점수와 이번 주 미션을 확인하고, 내 성장 속도로 필요한 일수를 계산합니다.",
  home: "다른 계산기",
  intro: "레벨과 목표 티어를 넣으면 남은 점수와 이번 주에 할 일을 알려 드립니다.",
  tierHelp: "티어는 시즌 동안 모은 점수로 정해지는 등급입니다. 점수는 레벨을 올리거나 보스를 잡으면 받습니다.",
  job: SAME_SCORE_FOR_ALL_JOBS ? "직업은 묻지 않습니다. 점수는 직업과 상관없이 같습니다." : "",
  example: "예시 값으로 보여 드리는 중입니다. 내 레벨로 바꿔 주세요.",
  tierOption: tier => tierNames[tier.id] + " · " + points(tier.points),
  preview: `시즌 시작 전이라 1주차 기준으로 미리 보여 드립니다. 목표를 정해 보는 데 쓰고, ${shortDate(MISSION_START)}부터는 실제 레벨을 넣어 주세요.`, ended: "시즌이 끝났습니다",
  previewNote: "미리보기에서 체크한 주간 미션은 시즌이 시작되면 지워집니다.",
  maintenance: `${shortDate(MISSION_START)} 점검이 끝난 뒤부터 미션이 시작됩니다.`,
  week: value => value + "주차",
  range: ({ start, end }) => shortDate(start) + "(목) ~ " + shortDate(end) + "(수)",
  level: "지금 레벨", exp: "경험치(%)", goal: "목표 티어",
  empty: "값을 입력해 주세요.", pastRange: `${firstMission.level}~${MAX_LEVEL} 사이의 정수를 입력해 주세요.`,
  lastValid: "마지막으로 올바르게 입력한 값으로 계산했습니다.",
  early: `${firstMission.level}레벨에 닿으면 레벨 미션 첫 ${points(firstMission.points)}을 받습니다. 그 전에는 ${firstMission.level}레벨까지 키우는 것이 할 일입니다.`,
  earlyLimit: `며칠 걸릴지 계산은 ${firstMission.level}레벨부터 됩니다.`,
  until: name => name + "까지",
  progress: "목표 점수 진행률",
  fraction: (total, goal) => n(total) + " / " + points(goal),
  solo: target => "보스를 안 잡아도 " + position(target) + "이면 됩니다.",
  bossNeed: amount => "레벨 미션을 모두 마쳐도 보스 점수 " + points(amount) + " 이상이 더 필요합니다.",
  enoughBoss: "레벨 미션을 모두 마치면 지금 고른 보스 점수로 충분합니다.",
  hilde: (difficulty, met) => "힐데 " + hildeModes[difficulty].name + " 격파 " + (met ? "완료" : "필요"),
  ranking: "랭킹 진입 위의 챌린저·슈퍼챌린저는 점수가 아니라 월드 안 순위로 정해집니다.",
  remaining: value => points(value) + " 남음",
  speedButton: "내 속도로 며칠 걸릴지 계산하기",
  speedTitle: "며칠 전 기록을 알려 주세요", pastLevel: "그때 레벨", pastExp: "그때 경험치(%)",
  placeholder: { level: "예: 261", exp: "예: 15.5" },
  chooseDate: "기록해 둔 날을 골라 주세요.",
  pastHelp: "그날의 레벨과 경험치(%)를 넣으면 계산합니다. 기록이 없다면 오늘 레벨을 적어 두고 며칠 뒤에 다시 와 주세요. 아니면 아래 「하루 일과로 대충 보기」를 눌러 보세요.",
  ago: days => days === 1 ? "어제" : n(days) + "일 전",
  pastDate: date => fullDate(date) + " 기록",
  today: ({ level, exp }) => "오늘은 " + level + "레벨 " + n(exp) + "%로 자동 입력됩니다.",
  swap: "두 칸을 서로 바꿀까요?",
  speedNote: "지금 속도가 계속된다고 가정한 값입니다. 레벨이 높아지면 같은 경험치로 오르는 비율이 줄어듭니다.",
  average: value => "하루 평균 오른 경험치 약 " + bigNumber(value),
  goalReached: "체크한 보스까지 합치면 목표 점수에 이미 닿았습니다. 속도를 계산하지 않아도 됩니다.",
  previewDuration: (days, late) => `이 속도로 시즌 시작(${shortDate(MISSION_START)})부터 키우면 약 ${n(days)}일 걸립니다.` +
    (late ? "" : ` 시즌이 끝나는 ${shortDate(GROWTH_END)} 전에 닿습니다.`),
  arrival: (days, date) => "약 " + n(days) + "일 남음 · 예상 " + fullDate(date),
  already: "이미 도달했습니다. 남은 기간은 0일입니다.",
  estimateFor: target => position(target) + "까지",
  cap: "지금 고른 보스로는 점수가 부족해 마지막 레벨 미션까지만 계산합니다.",
  missingHilde: "점수에 필요한 레벨만 계산합니다. 힐데 격파일은 포함하지 않습니다.",
  routine: "기록이 없다면 하루 일과로 대충 보기",
  backToSpeed: "기록으로 계산하기로 돌아가기",
  park: "하루 몬스터파크 판수", hunt: "하루 사냥 시간", runs: value => value + "판", hours: value => n(value) + "시간",
  chooseRoutine: "하루에 몬스터파크를 몇 판, 사냥을 몇 시간 하는지 골라 주세요.",
  routineNote: "대략 본 값입니다. 내 레벨 몬스터를 쉬지 않고 잡는다고 치고 계산했고, 챌린저스 월드 추가 경험치·경험치 아이템·주간 보스와 주간 퀘스트·버닝 추가 레벨은 넣지 않았습니다. 그래서 실제보다 오래 걸리게 나옵니다. 직업과 장비에 따라서도 달라집니다.",
  routineExtra: "위에서 빠진 것들을 더하면 더 빨라집니다.",
  routineDate: (days, date) => "대략 " + n(days) + "일 후 · " + fullDate(date) + " 무렵",
  tabs: ["이번 주", "티어 보기", "잡을 보스", "코인·시즌 미션", goal + "까지"], tabLabel: "플래너 화면 선택",
  expTitle: goal + "레벨까지 며칠",
  expIntro: `오늘 레벨과 하루 일과를 넣으면 레벨마다 언제 닿는지 계산합니다. 버닝 BEYOND MAX는 레벨업마다 ${burningExtra}레벨을 더 올려 주고, ${burningCap}레벨에 닿으면 ${goal}레벨까지 올려 주는 비약을 줍니다.`,
  expReach: (date, days) => goal + "레벨 예상 " + arrivalText(date, days),
  expMiss: (level, pct) => `시즌 안에 ${goal}는 어렵습니다. ${monthDay(MISSION_END)}에 약 ${level}레벨 ${pct}%`,
  expDone: `이미 ${goal}레벨입니다. 블루베리는 ${goal}부터 ${burningCap}와 같은 양이라 아끼는 편이 낫습니다.`,
  expEarly: firstMission.level + "레벨부터 계산합니다.",
  expError: "입력을 다시 확인해 주세요",
  expNeedsText: needsText,
  expRow: (level, date, days) => level + "레벨 · " + arrivalText(date, days),
  expRowDone: "도달", expRowMiss: "시즌 안에 어려움",
  expNoRoutine: "사냥 시간과 몬스터파크 판수가 비어 있습니다. 매일 하는 만큼 아래에 적어 주세요.",
  expLevel: level => level + "레벨", expWeeks: weeks => weeks + "주 안",
  expDay: "내 하루", expHunt: "하루 사냥 시간", expPark: "하루 몬스터파크",
  expPct: `사냥 ${huntMinutes}분에 오르는 %(알면)`,
  expDefaultHunt: "기본 속도로 계산하기",
  expPctHelp: `지금 레벨에서 ${huntMinutes}분 사냥해 오른 %를 적어 주세요. 쿠폰·부스터·결정과 D.Va 메카로 오른 경험치는 뺀 값입니다. 비워 두면 기본 속도로 계산합니다.`,
  expExtra: "그 밖의 추가 경험치(%)",
  expExtraHelp: `월드·버닝·패스 외에 더 받는 경험치입니다. 아래에서 쓸 쿠폰은 빼고 적어 주세요. 모르면 ${rules.defaultExtraPct}으로 두세요.`,
  expSauna: "사우나 시간 충전(주마다)",
  expSaunaHelp: `메이플포인트로 일주일에 최대 ${rules.maxSaunaHours}시간까지 충전합니다. 패스에서 받는 이용권은 따로 더합니다.`,
  expBurning: "버닝 BEYOND MAX 캐릭터", expPass: "EXP 패스 샀음", expWorld: `챌린저스 월드 경험치 ${rules.worldFactor}배`,
  expPoints: "이번 주 패스 점수", expPassLevel: "지금 패스 레벨",
  expPointHelp: `패스 점수는 「이번 주 패스 점수」 칸으로만 셉니다. 아래에서 고른 일퀘·주간 콘텐츠로 점수가 더 오르지는 않습니다. 한 주에 ${points(rules.maxPoints)}까지 받습니다.`,
  expRoutines: "일퀘·주간", expGrandis: "그란디스 심볼 일퀘", expEpic: "에픽 던전", expExtreme: "익스트림 몬스터파크",
  expRegion: region => `지금은 ${region}까지입니다. 레벨이 오르면 새로 열린 지역도 더합니다.`,
  expDungeon: name => `지금은 ${name} 기본 보상으로 계산합니다. 레벨이 오르면 던전도 바뀝니다.`,
  expWeeklyDone: "이번 주 주간 콘텐츠 이미 함",
  expBosses: count => `주간 보스 · ${count}/${WEEKLY_BOSS_LIMIT}마리`,
  expBossHelp: `지금 혼자 잡을 수 있는 보스를 골라 주세요. 보스마다 한 난이도씩 최대 ${WEEKLY_BOSS_LIMIT}마리까지 고를 수 있습니다.`,
  expBossEstimate: personalBossEstimate,
  expBossTotal: raw => `주간 보스 합계 약 ${bigNumber(raw)} EXP`,
  expEvents: "이벤트 보상", expPassBoosters: "무료 패스 VIP 부스터 쓰기",
  expEventCount: count => count ? `${count}개 적용` : "선택 안 함",
  expDvaHunt: "D.Va 사냥 이벤트 하기",
  expDvaHelp: `${monthDay(DVA_HUNT_END)}까지 사냥 ${n(DVA_HUNT.killsPerMech)}마리마다 부르는 메카와 자폭 경험치를 그날 레벨에 맞춰 더합니다.`,
  expDvaMechs: "하루에 부르는 메카", expDvaBombs: "하루에 쓰는 자폭",
  expDvaBombHelp: `자폭은 메이플ID마다 하루 한 번 쌓입니다. 다른 캐릭터로 쓴다면 ${MIN_QUANTITY}으로 적어 주세요.`,
  expDvaWarning: "하루 사냥 시간을 적어야 메카 경험치가 더해집니다.",
  expSnowRush: "스노우 러시 결정 받기", expSnowAuto: snowAutomatic, expLastMap: lastMap,
  expSnowManual: "주마다 받을 결정 수 직접 적기", expSnowDone: "이번 주 지도 보상 이미 받음",
  expWeeklyFrozen: "한 주에 받는 얼어붙은 결정(상자)", expWeeklyFrigid: "한 주에 받는 혹한의 결정(금고)",
  expSnowEstimate: frozenEstimate,
  expSteam: "러스티의 튜닝 보너스 받기", expSteamHelp: steamTuning,
  expWhite: "화이트 아르크스 관측 보상 받기",
  expWhiteHelp: `어제까지 관측한 횟수를 적어 주세요. 접속하면 하루 한 번 자동으로 관측되고, 한 주에 ${WHITE_ARCUS.perWeek}회, 모두 ${WHITE_ARCUS.max}회까지 됩니다.`,
  expObservations: "어제까지 총 관측 횟수", expObservationsWeek: "그중 이번 주 횟수",
  expWhiteCoupons: `관측으로 받은 ${WHITE_ARCUS.couponFactor}배 쿠폰도 사냥에 쓰기`,
  expWarmup: "새 캐릭터로 워밍업 챌린지 참여",
  expWarmupReward: (item, amount) => `${item} ${n(amount)}개`,
  expWarmupHelp: `${monthDay(MISSION_START)} 점검 후 만든 캐릭터만 받을 수 있습니다. 완료하고 아직 보상을 받지 않은 미션만 골라 주세요.`,
  expWarmupMissions: {
    created: "캐릭터 생성", fifth: `${WARMUP_CONDITIONS.fifth}차 전직`,
    [`level${WARMUP_CONDITIONS.level}`]: `${WARMUP_CONDITIONS.level}레벨 달성`, sixth: `${WARMUP_CONDITIONS.sixth}차 전직`,
    vellum: "카오스 벨룸 혼자 격파", lucid: "이지 루시드 혼자 격파",
  },
  expDesertSnow: "사막의 함박눈에 머무는 하루 시간", expWinterEnded: `${monthDay(WINTER_END)}에 관측과 스노우 러시 보상 지급이 끝났습니다.`,
  expItems: "가진 아이템 넣기",
  expStockHelp: "지금 가방에 남은 수량만 적어 주세요. 앞으로 받을 보상은 따로 더합니다.",
  expCrystalHelp: `결정은 ${crystalDeadline} 전까지 쓸 수 있습니다. 혹한의 결정에는 추가 경험치가 붙지 않습니다. Yellow 메이플ID에서는 두 결정 모두 쓸 수 없습니다.`,
  expCrystalExpired: `${crystalDeadline}에 사용 기한이 지나 가방에 남은 결정은 계산에서 뺐습니다.`,
  expFieldItems: { frozenCrystal: "얼어붙은 폭실리언 결정", frigidCrystal: "혹한의 폭실리언 결정", booster: "VIP 부스터" },
  expItemNames: {
    blueberry: "블루베리 농장 입장권", adv: "상급 EXP 교환권", sauna: "VIP 사우나 이용권",
    [`coupon${rules.couponFactor}x`]: `경험치 ${rules.couponFactor}배 쿠폰(${huntMinutes}분)`,
    [`potion${rules.potionLow}`]: `성장의 비약(${rules.potionMin}~${rules.potionLow})`,
    [`potion${rules.potionHigh}`]: `성장의 비약(${rules.potionMin}~${rules.potionHigh})`,
    [`hyperPotion${burningCap}`]: `하이퍼 성장의 비약(${burningCap})`,
  },
  expSources: "어디서 오르나",
  expNames: { hunt: "사냥", park: "몬스터파크", blueberry: "블루베리", adv: "상급 EXP 교환권", sauna: "사우나", potion: "성장의 비약" },
  expAddedNames: {
    dva: "D.Va 이벤트",
    grandis: "그란디스 일퀘", epicDungeon: "에픽 던전", extremePark: "익스트림 몬스터파크", bosses: "주간 보스",
    frozenCrystal: "얼어붙은 결정", frigidCrystal: "혹한의 결정", booster: "VIP 부스터", desertSnow: "사막의 함박눈",
  },
  expShort: {
    dva: "D.Va",
    hunt: "사냥", park: "몬파", blueberry: "블루베리", adv: "교환권", sauna: "사우나", potion: "비약",
    grandis: "일퀘", epicDungeon: "에픽", extremePark: "익몬", bosses: "보스",
    frozenCrystal: "얼어붙은 결정", frigidCrystal: "혹한의 결정", booster: "부스터", desertSnow: "함박눈",
  },
  expOther: "그 밖", expOtherDetails: list => `그 밖에 포함된 경험치는 ${list}입니다.`,
  expObservation: count => `관측 ${count}회`,
  expTop: name => "가장 많이 오르는 곳: " + name,
  expBlueberry: `${blueberryLimit} ${burningCap}레벨까지 쓰는 것으로 계산했습니다.`,
  expBlueberryLimit: blueberryLimit,
  expBlueberryAfter: `${goal} 넘어서도 블루베리 쓰기`,
  expLedger: "하루씩 보기", expBasis: "계산 기준",
  expColumns: ["날짜", "끝 레벨·%", "합계(%)", "원천별(%)"], expDate: shortDate,
  expLedgerHelp: "오른 양은 그날 시작 레벨의 필요 경험치를 기준으로 계산합니다.",
  expTags: { official: "공지 확인", measured: "게임 화면 확인", formula: "계산식" },
  expBlueberryGame: `블루베리 ${firstMission.level}레벨 한 판`,
  expMissing: "VIP 버프는 넣지 않았습니다. 실제로는 이보다 빨라집니다.",
  expEventMissing: "VIP 버프는 양을 알 수 없어 넣지 않았습니다. 주간 보스는 직접 고른 경우에만 어림값을 더합니다.",
  todo: "이번 주 할 일", next: "다음 레벨 미션", nextGoal: target => position(target) + " 달성",
  levelDone: "레벨 미션을 모두 마쳤습니다.", weekly: `주간 성장 미션 ${WEEKLY_GROWTH.required}개`, noPoints: "점수 없음",
  choices: weeklyChoices(WEEKLY_GROWTH),
  resetTime: `목요일 ${WEEKLY_GROWTH.resetHour}시에 초기화됩니다. 게임에서 ‘완료하기’를 누른 뒤, 여기에도 체크해 두면 코인 합계에 들어갑니다.`,
  bossTodo: "이 목표는 보스 점수가 꼭 필요합니다. 「잡을 보스」에서 혼자 잡을 수 있는 보스를 체크해 보세요.",
  hildeTodo: `힐데 ${hildeModes.normal.name}은 ${hildeModes.normal.level}레벨부터 들어갈 수 있습니다.`,
  missed: count => "놓친 주간 미션 " + n(count) + "번을 패스로 채울 수 있습니다.",
  passes: count => "지금 패스로 채울 수 있는 횟수 " + count + "회",
  skip: name => name + " 목표라면 안 해도 되는 것",
  skipAll: "보스는 한 마리도 안 잡아도 됩니다.",
  ifLevel: (target, name) => position(target) + "까지 키우면 보스 없이도 " + name + "에 닿습니다.",
  diamond: diamondTarget ? `보스 없이 가려면 ${position(diamondTarget)}까지 키워야 합니다. 보스 점수를 더하면 필요한 레벨이 내려갑니다.` : "",
  checkOne: "레벨을 더 안 올리고 지금 점수로만 볼 때, 체크한 보스를 하나씩 빼 보면:",
  canSkip: "빼도 됩니다", cannotSkip: "빼면 지금 점수로는 모자랍니다",
  seasonNote: "시즌 미션은 코인만 주고 티어 점수는 올리지 않습니다.",
  now: (total, character) => "지금 " + points(total) + " (" + position(character) + ")",
  selected: "목표", soloLevel: target => "보스 없이 " + position(target),
  bossMinimum: value => "보스 최소 " + points(value),
  routeTitle: "잡을 보스 길",
  routeOrder: { easy: "점수 낮은 순", fewest: "횟수 적게" },
  routeNeed: (name, value) => "지금 레벨에서 " + name + " 목표까지 필요한 보스 점수는 " + points(value) + "입니다.",
  routeEasy: "공지의 보스 미션 점수가 낮은 순서로 보여 드립니다. 실제 난이도와 다를 수 있습니다.",
  routeLocked: level => level + "레벨부터 입장",
  routeNeedsLevel: (name, level, scoreOnly = false) =>
    (scoreOnly ? "점수 조건을 채워도 " : "지금 레벨로는 점수가 모자랍니다. ") + name + " 격파에 " + level + "레벨이 필요합니다.",
  routeHildeOnly: (mode, name) => "점수는 충분합니다. " + mode + " 힐데만 혼자 잡으면 " + name + "입니다.",
  routeExcluded: "필요한 힐데가 모두 제외됐습니다. 제외한 보스에서 힐데를 되돌려 주세요.",
  routeCap: "보스 미션 점수 상한을 올려 주세요.",
  routeLevel: "레벨 미션만으로 목표 점수를 채웠습니다.",
  routeDone: "체크한 보스까지 합쳐 목표를 달성했습니다.",
  routeTotal: value => "보스 누적 " + points(value),
  routeReached: name => "여기까지 잡으면 " + name + " 달성",
  routeScore: name => "여기까지 잡으면 " + name + " 목표 점수 달성",
  routeShort: value => "이 길을 모두 마쳐도 " + points(value) + "이 더 필요합니다.",
  routeSkip: "못 잡아요", routeSkipped: "제외한 보스", routeRestore: "되돌리기",
  bossHelp: "이미 잡았거나 이번 시즌에 혼자 잡을 수 있는 보스를 체크하면 점수에 더합니다.",
  bossRule: `${BOSS_PARTY_SIZE}인 파티로 잡아야 합니다. 연습 모드도 인정됩니다.`,
  lower: "높은 난이도를 잡으면 같은 보스의 낮은 난이도 점수와 코인도 함께 받습니다.",
  entry: "입장 레벨은 " + Object.entries(BOSS_ENTRY).map(([boss, level]) => bossNames[boss] + " " + level).join(" · ") +
    "이고, 힐데는 " + Object.values(hildeModes).map(({ name, level }) => name + " " + level).join(" · ") + "입니다.",
  entryLow: level => level + "레벨부터 입장 · 지금은 점수에서 뺍니다.",
  assumption: "계산 기준 보기", basis: `테스트 서버 공지 기준 (본 서버 공지는 ${shortDate(NOTICE_DATE)})`, noPrice: "상점 가격 미공개",
  coinTitle: "지금까지 받은 챌린저스 코인", sources: { level: "레벨", boss: "보스", season: "시즌", weekly: "주간" },
  coinHelp: "지금 레벨과 체크한 보스·미션 기준입니다. 상급 코인은 보스 미션에서만 받습니다.",
  advanced: count => "상급 코인 " + n(count) + "개",
  shop: "상점 가격이 공지에 없어서 합계만 보여 드립니다.",
  weeks: "주간 성장 미션", direct: "직접 완료", pass: "패스",
  weeksLocked: "시즌이 끝나서 기록을 바꿀 수 없습니다.",
  passHelp: `패스는 놓친 주간 성장 미션을 나중에 채우는 유료 아이템입니다(${n(WEEKLY.passPrice)} 메이플포인트, 시즌 동안 최대 ${WEEKLY.maxPasses}번). 지난주까지 놓친 주라면 어느 주에나 쓸 수 있고, 채울 수 있는 횟수가 0회일 때는 새로 체크할 수 없지만 이미 패스를 체크한 주는 풀 수 있습니다.`,
  season: "시즌 미션", mission: text => text.replace(/\d{4,}/g, digits => n(Number(digits))).replaceAll("· ", " · "),
  clear: "입력 지우기", confirm: "이 브라우저에 저장한 시즌5 입력과 체크를 모두 지울까요?",
  storageError: "저장소를 사용할 수 없습니다. 계산은 계속할 수 있습니다.",
};
