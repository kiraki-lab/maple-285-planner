// 경험치 표와 계산 보조 함수. 화면(app/)과 분리해 두어 테스트가 빌드 없이 바로 불러온다.
// 출처: 하루1소재(haru1sojae.kr) 경험치 효율표·몬스터 기본 경험치·퍼스널 보스 표, 메이플로드, 넥슨 공식 공지.
import { MOB_BASE_EXP } from "./personal-data.mjs";

export type CustomRewardType = "adv" | "mech" | "crimson" | "blue" | "sauna" | "potion269" | "potion279";
export type ItemConversionInventory = Record<CustomRewardType, number>;
export type ItemConversionResult = {
  startLevel: number;
  startExp: number;
  level: number;
  exp: number;
  totalRawExperience: number;
  used: ItemConversionInventory;
  remaining: ItemConversionInventory;
  reachedUpperLimit: boolean;
};

type PlusReward = { deferMech: boolean; crimson: number; adv: number; sauna: number; coupon4x: number; booster: number };

// 본섭 공지 819 (12/17) “캐릭터 레벨이 285레벨 이상인 경우, 284레벨과 동일한 양의 경험치를 획득합니다.”
// 추가 경험치 효과 없음. 하루1소재 12/17 변경 기록에 따라 260~269도 270 이상과 같은 마릿수 (260~269 대표 녹화 실측 대조 대기).
export const BLUEBERRY_MOBS = 712_800;
export const blueberryRawForLevel = (level: number) =>
  BLUEBERRY_MOBS * (MOB_BASE_EXP as Record<number, number>)[Math.min(level, 284)];

// 하루1소재 12/17 배포본 3tf0xb6d29n8v.js의 l (VIP 사우나 1시간). 공지 819의 약 2.2배를 곱하지 않고 정수 원표를 쓴다.
// 상급 EXP 1장은 10/25 배포본 22q2t3v1bf7hj.js의 c. 291~299는 공지 818의 증가분이 반영된 12/17 이후 배포본.
// 260~299 전부 몬스터 기본 경험치 × 225를 천 단위로 올림한 값과 같다.
const EXACT_ITEM_RAW: Record<number, { sauna: number; adv: number }> = {
  260: { sauna: 347_507_845_400, adv: 388_229_000 },
  261: { sauna: 352_508_406_000, adv: 393_816_000 },
  262: { sauna: 357_517_022_600, adv: 399_411_000 },
  263: { sauna: 362_560_884_200, adv: 405_046_000 },
  264: { sauna: 368_241_572_600, adv: 411_393_000 },
  265: { sauna: 414_274_563_600, adv: 462_820_000 },
  266: { sauna: 419_963_106_600, adv: 469_175_000 },
  267: { sauna: 425_673_400_800, adv: 475_554_000 },
  268: { sauna: 432_123_034_400, adv: 482_760_000 },
  269: { sauna: 437_898_783_600, adv: 489_212_000 },
  270: { sauna: 492_466_703_800, adv: 550_174_000 },
  271: { sauna: 499_741_271_800, adv: 558_301_000 },
  272: { sauna: 506_245_887_600, adv: 565_568_000 },
  273: { sauna: 512_794_408_600, adv: 572_884_000 },
  274: { sauna: 520_197_268_400, adv: 581_154_000 },
  275: { sauna: 584_669_033_600, adv: 653_181_000 },
  276: { sauna: 592_038_662_400, adv: 661_414_000 },
  277: { sauna: 600_375_414_000, adv: 670_728_000 },
  278: { sauna: 607_822_783_200, adv: 679_048_000 },
  279: { sauna: 616_226_802_400, adv: 688_437_000 },
  280: { sauna: 692_015_837_800, adv: 773_107_000 },
  281: { sauna: 701_458_879_600, adv: 783_656_000 },
  282: { sauna: 709_888_275_200, adv: 793_073_000 },
  283: { sauna: 719_402_814_000, adv: 803_703_000 },
  284: { sauna: 727_915_589_200, adv: 813_213_000 },
  285: { sauna: 818_281_151_000, adv: 914_168_000 },
  286: { sauna: 827_815_225_600, adv: 924_819_000 },
  287: { sauna: 838_579_451_400, adv: 936_844_000 },
  288: { sauna: 849_409_736_400, adv: 948_944_000 },
  289: { sauna: 859_069_484_600, adv: 959_736_000 },
  290: { sauna: 965_374_245_200, adv: 1_078_497_000 },
  291: { sauna: 976_188_216_800, adv: 1_090_578_000 },
  292: { sauna: 988_433_336_800, adv: 1_104_258_000 },
  293: { sauna: 1_000_751_967_800, adv: 1_118_020_000 },
  294: { sauna: 1_011_731_087_400, adv: 1_130_286_000 },
  295: { sauna: 1_136_544_508_000, adv: 1_269_725_000 },
  296: { sauna: 1_150_386_327_200, adv: 1_285_189_000 },
  297: { sauna: 1_164_309_512_000, adv: 1_300_743_000 },
  298: { sauna: 1_176_709_710_000, adv: 1_314_597_000 },
  299: { sauna: 1_190_714_260_400, adv: 1_330_242_000 },
};

const blueberryAndSaunaPercent = (level: number, required: number) => ({
  blue: blueberryRawForLevel(level) / required * 100,
  sauna: EXACT_ITEM_RAW[level].sauna / required * 100,
});

export const efficiency: Record<number, Record<string, number>> = {
  280: { grandis: 0.3857, mp7: 2.2302, extreme: 2.604, epic: 3.0885, adv100: 0.22977, mech: 9.7053 },
  281: { grandis: 0.3507, mp7: 2.0272, extreme: 2.3996, epic: 2.8461, adv100: 0.21173, mech: 8.9434 },
  282: { grandis: 0.3188, mp7: 1.8431, extreme: 2.2077, epic: 2.6183, adv100: 0.19479, mech: 8.2281 },
  283: { grandis: 0.2898, mp7: 1.6758, extreme: 2.0339, epic: 2.412, adv100: 0.17946, mech: 7.5803 },
  284: { grandis: 0.2635, mp7: 1.5232, extreme: 1.8708, epic: 2.2187, adv100: 0.16507, mech: 6.9727 },
  285: { grandis: 0.176289, mp7: 1.097479, extreme: 1.041135, epic: 1.234826, adv100: 0.091865, mech: 5.1738 },
  286: { grandis: 0.160261, mp7: 0.997699, extreme: 0.957506, epic: 1.135514, adv100: 0.084485, mech: 4.758 },
  287: { grandis: 0.145693, mp7: 0.907005, extreme: 0.881783, epic: 1.045763, adv100: 0.077804, mech: 4.382 },
  288: { grandis: 0.132448, mp7: 0.824550, extreme: 0.811982, epic: 0.962927, adv100: 0.071645, mech: 4.035 },
  289: { grandis: 0.120408, mp7: 0.749593, extreme: 0.746554, epic: 0.885408, adv100: 0.065873, mech: 3.710 },
};

// 크림슨 메카베리 농장은 전 구간 동렙몹 1,478,400마리 고정이다 (하루1소재).
// 메카베리는 구간마다 마릿수가 달라 배율이 레벨에 따라 바뀐다: 280~284 1.5556 · 285~289 1.1667 · 290+ 1.0769.
export const CRIMSON_FARM_MOBS = 1_478_400;
export const mechFarmMobsForLevel = (level: number) => level >= 290 ? 1_372_800 : level >= 285 ? 1_267_200 : 950_400;
export const crimsonPercentForLevel = (mechPercent: number, level: number) =>
  mechPercent * CRIMSON_FARM_MOBS / mechFarmMobsForLevel(level);

export const REQUIRED_EXP: Record<number, bigint> = {
  280: 33_647_601_750_165n,
  281: 37_012_361_925_181n,
  282: 40_713_598_117_699n,
  283: 44_784_957_929_468n,
  284: 49_263_453_722_414n,
  285: 99_512_176_519_276n,
  286: 109_463_394_171_203n,
  287: 120_409_733_588_323n,
  288: 132_450_706_947_155n,
  289: 145_695_777_641_870n,
  290: 294_305_470_836_577n,
  291: 323_736_017_920_234n,
  292: 356_109_619_712_257n,
  293: 391_720_581_683_482n,
  294: 430_892_639_851_830n,
  295: 870_403_132_500_696n,
  // 정본: 하루1소재 22q2t3v1bf7hj.js eo (대표 결정 2026-10-25).
  // 297~299는 하루1소재 12/17 이후 배포본. 앞 레벨 × 1.1의 소수 버림과 1 단위까지 같다.
  // 299는 본섭 공지 818 “299레벨의 레벨업 필요 경험치가 감소합니다.”로 298의 1.5배에서 1.1배가 됐다.
  296: 957_443_445_750_765n,
  297: 1_053_187_790_325_841n,
  298: 1_158_506_569_358_425n,
  299: 1_274_357_226_294_267n,
};
const GRANDIS_DAILY_BASE = 129_794_096_544;
const GRANDIS_DAILY_CARCION = 45_635_222_880;
const GRANDIS_DAILY_TALLAHART = 89_700_000_000;
const GRANDIS_DAILY_GEARDRAK = 105_300_000_000;
const ARTERIA_MONSTER_PARK_PER_RUN = 107_204_032_000;
const CARCION_MONSTER_PARK_PER_RUN = 156_017_856_000;
const TALLAHART_MONSTER_PARK_PER_RUN = 218_575_316_000;
const GEARDRAK_MONSTER_PARK_PER_RUN = 316_934_208_200;
// 295~299 기어드락 몬파: 하루1소재 3pbsp2-ukxvfz.js의 지역 표(10/25 22q2t3v1bf7hj.js d표로 재확인). 일퀘는 기존 295 값과 메이플로드
// https://mapleroad.kr/lib/exp_calculator?level=299&exp=0&flag_arcane=0&flag_grandis=0&flag_monster_park=0&flag_epic_dungeon=0&flag_add_exp=0
// (각 레벨로 조회). 일퀘 전 지역 합계 370,429,319,424; API는 %만 공개하므로 정수 정밀도를 증명하지 않는다.
export const WEEKLY_CONTENT_RAW: Record<number, { extreme: number; epic: number; sauna: number; adv1000: number }> = {
  285: { extreme: 1_036_056_075_000, epic: 1_228_800_000_000, sauna: EXACT_ITEM_RAW[285].sauna, adv1000: 914_168_000_000 },
  286: { extreme: 1_048_127_520_000, epic: 1_243_000_000_000, sauna: EXACT_ITEM_RAW[286].sauna, adv1000: 924_819_000_000 },
  287: { extreme: 1_061_756_505_000, epic: 1_259_200_000_000, sauna: EXACT_ITEM_RAW[287].sauna, adv1000: 936_844_000_000 },
  288: { extreme: 1_075_469_130_000, epic: 1_275_400_000_000, sauna: EXACT_ITEM_RAW[288].sauna, adv1000: 948_944_000_000 },
  289: { extreme: 1_087_699_695_000, epic: 1_290_000_000_000, sauna: EXACT_ITEM_RAW[289].sauna, adv1000: 959_736_000_000 },
  290: { extreme: 1_222_296_090_000, epic: 2_174_400_000_000, sauna: EXACT_ITEM_RAW[290].sauna, adv1000: 1_078_497_000_000 },
};
// 에픽 던전 1배 기준 경험치(하루1소재 에픽던전 표 stage0, 하이마운틴 환산).
// 최선 던전 배수: 260~269 ×1, 270~279 ×1.5, 280~289 ×2, 290~299 ×3.
// 290레벨부터는 아우룸 레기스가 최선이라 악몽선경 값에 1.5배가 붙는다(하루1소재 zone multiplier 2→3, b표 = 이 표 ×3). 보상 배수 5(= EXP 1단계, 기본 + 400% 추가)는 입력으로 곱한다.
const EPIC_DUNGEON_BASE_RAW: Record<number, number> = {
  260: 260_900_000_000,
  261: 264_700_000_000,
  262: 268_500_000_000,
  263: 272_200_000_000,
  264: 276_500_000_000,
  265: 311_100_000_000,
  266: 315_300_000_000,
  267: 319_600_000_000,
  268: 324_500_000_000,
  269: 328_800_000_000,
  270: 369_800_000_000,
  271: 375_200_000_000,
  272: 380_100_000_000,
  273: 385_000_000_000,
  274: 390_600_000_000,
  275: 439_000_000_000,
  276: 444_500_000_000,
  277: 450_800_000_000,
  278: 456_400_000_000,
  279: 462_700_000_000,
  280: 519_600_000_000,
  281: 526_700_000_000,
  282: 533_000_000_000,
  283: 540_100_000_000,
  284: 546_500_000_000,
  285: 614_400_000_000,
  286: 621_500_000_000,
  287: 629_600_000_000,
  288: 637_700_000_000,
  289: 645_000_000_000,
  290: 724_800_000_000,
  291: 732_900_000_000,
  292: 742_100_000_000,
  293: 751_400_000_000,
  294: 759_600_000_000,
  295: 853_300_000_000,
  // 하루1소재 3pbsp2-ukxvfz.js의 h[레벨].stage0. 아우룸 레기스 b[레벨].stage0은 이 값의 ×3.
  296: 863_700_000_000,
  297: 874_100_000_000,
  298: 883_500_000_000,
  299: 894_000_000_000,
};
export const epicDungeonBaseRaw = (level: number) => EPIC_DUNGEON_BASE_RAW[level] * (level >= 290 ? 3 : level >= 280 ? 2 : level >= 270 ? 1.5 : 1);
export const monsterParkRawForLevel = (level: number, carcionActive = true, tallahartActive = true) =>
  level >= 295 && tallahartActive ? GEARDRAK_MONSTER_PARK_PER_RUN : level >= 290 && tallahartActive ? TALLAHART_MONSTER_PARK_PER_RUN : level >= 285 && carcionActive ? CARCION_MONSTER_PARK_PER_RUN : level >= 280 ? ARTERIA_MONSTER_PARK_PER_RUN : pre280MonsterParkRawPerRun(level);
export const grandisDailyRawForLevel = (level: number, carcionActive = true) => GRANDIS_DAILY_BASE
  + (level >= 285 && carcionActive ? GRANDIS_DAILY_CARCION : 0)
  + (level >= 290 ? GRANDIS_DAILY_TALLAHART : 0)
  + (level >= 295 ? GRANDIS_DAILY_GEARDRAK : 0);
for (let level = 280; level <= 284; level++) {
  Object.assign(efficiency[level], blueberryAndSaunaPercent(level, Number(REQUIRED_EXP[level])));
}
[285, 286, 287, 288, 289].forEach(level => {
  const required = Number(REQUIRED_EXP[level]);
  Object.assign(efficiency[level], {
    grandis: grandisDailyRawForLevel(level) / required * 100,
    mp7: CARCION_MONSTER_PARK_PER_RUN * 7 / required * 100,
    extreme: WEEKLY_CONTENT_RAW[level].extreme / required * 100,
    epic: WEEKLY_CONTENT_RAW[level].epic / required * 100,
    adv100: WEEKLY_CONTENT_RAW[level].adv1000 / 10 / required * 100,
    sauna: WEEKLY_CONTENT_RAW[level].sauna / required * 100,
    blue: blueberryRawForLevel(level) / required * 100,
  });
});
efficiency[290] = {
  grandis: grandisDailyRawForLevel(290) / Number(REQUIRED_EXP[290]) * 100,
  mp7: TALLAHART_MONSTER_PARK_PER_RUN * 7 / Number(REQUIRED_EXP[290]) * 100,
  extreme: WEEKLY_CONTENT_RAW[290].extreme / Number(REQUIRED_EXP[290]) * 100,
  epic: WEEKLY_CONTENT_RAW[290].epic / Number(REQUIRED_EXP[290]) * 100,
  adv100: WEEKLY_CONTENT_RAW[290].adv1000 / 10 / Number(REQUIRED_EXP[290]) * 100,
  sauna: WEEKLY_CONTENT_RAW[290].sauna / Number(REQUIRED_EXP[290]) * 100,
  blue: blueberryRawForLevel(290) / Number(REQUIRED_EXP[290]) * 100,
  mech: 2.2359,
};
export const POST_290_EFFICIENCY_RAW: Record<number, { sauna: number; adv100: number; blue: number; mech: number; epic: number; extreme: number; monsterParkPerRun: number }> = {
  291: { sauna: EXACT_ITEM_RAW[291].sauna, adv100: EXACT_ITEM_RAW[291].adv * 100, blue: blueberryRawForLevel(291), mech: 6_653_978_073_600, epic: 2_198_700_000_000, extreme: 1_236_000_000_000, monsterParkPerRun: 218_575_316_000 },
  292: { sauna: EXACT_ITEM_RAW[292].sauna, adv100: EXACT_ITEM_RAW[292].adv * 100, blue: blueberryRawForLevel(292), mech: 6_737_444_313_600, epic: 2_226_300_000_000, extreme: 1_251_400_000_000, monsterParkPerRun: 218_575_316_000 },
  293: { sauna: EXACT_ITEM_RAW[293].sauna, adv100: EXACT_ITEM_RAW[293].adv * 100, blue: blueberryRawForLevel(293), mech: 6_821_411_625_600, epic: 2_254_200_000_000, extreme: 1_267_200_000_000, monsterParkPerRun: 218_575_316_000 },
  294: { sauna: EXACT_ITEM_RAW[294].sauna, adv100: EXACT_ITEM_RAW[294].adv * 100, blue: blueberryRawForLevel(294), mech: 6_896_248_444_800, epic: 2_278_800_000_000, extreme: 1_281_100_000_000, monsterParkPerRun: 218_575_316_000 },
  295: { sauna: EXACT_ITEM_RAW[295].sauna, adv100: EXACT_ITEM_RAW[295].adv * 100, blue: blueberryRawForLevel(295), mech: 7_747_012_416_000, epic: 2_559_900_000_000, extreme: 1_281_100_000_000, monsterParkPerRun: 316_934_208_200 },
  // 296~299: https://haru1sojae.kr/_next/static/chunks/3pbsp2-ukxvfz.js (2026-10-10)
  // adv100=c×100, mech=eY, epic=b.stage0, monsterParkPerRun=d.Geardrak.
  // 익몬 정수 원본은 공개 청크에서 찾지 못했다. 기존 295 정수값을 유지하며 메이플로드 각 레벨 API의
  // 주간 익몬 % 0.1338/0.1216/0.1106/0.0737와 소수 넷째 자리까지 일치함을 별도로 확인했다.
  296: { sauna: EXACT_ITEM_RAW[296].sauna, adv100: EXACT_ITEM_RAW[296].adv * 100, blue: blueberryRawForLevel(296), mech: 7_841_362_214_400, epic: 2_591_100_000_000, extreme: 1_281_100_000_000, monsterParkPerRun: 316_934_208_200 },
  297: { sauna: EXACT_ITEM_RAW[297].sauna, adv100: EXACT_ITEM_RAW[297].adv * 100, blue: blueberryRawForLevel(297), mech: 7_936_266_624_000, epic: 2_622_300_000_000, extreme: 1_281_100_000_000, monsterParkPerRun: 316_934_208_200 },
  298: { sauna: EXACT_ITEM_RAW[298].sauna, adv100: EXACT_ITEM_RAW[298].adv * 100, blue: blueberryRawForLevel(298), mech: 8_020_789_920_000, epic: 2_650_500_000_000, extreme: 1_281_100_000_000, monsterParkPerRun: 316_934_208_200 },
  299: { sauna: EXACT_ITEM_RAW[299].sauna, adv100: EXACT_ITEM_RAW[299].adv * 100, blue: blueberryRawForLevel(299), mech: 8_116_248_940_800, epic: 2_682_000_000_000, extreme: 1_281_100_000_000, monsterParkPerRun: 316_934_208_200 },
};
Object.entries(POST_290_EFFICIENCY_RAW).forEach(([levelValue, raw]) => {
  const level = Number(levelValue);
  const required = Number(REQUIRED_EXP[level]);
  efficiency[level] = {
    mp7: raw.monsterParkPerRun * 7 / required * 100,
    epic: raw.epic / required * 100,
    adv100: raw.adv100 / required * 100,
    sauna: raw.sauna / required * 100,
    blue: raw.blue / required * 100,
    mech: raw.mech / required * 100,
  };
});

export const MOMENTUM_MAX_LEVEL = 10;

// 모멘텀 패스 PLUS. 챌섭 8/20~9/16 판과 본섭 9/17~10/21 판은 같은 사양이다.
// 본섭 공지 update-813의 레벨별 표를 옮겼다(2026-10-03 대조). 프리미엄 상급 EXP 1,500은 4·7·10레벨이다.
// 세 등급의 보상은 누적되며, 프라임은 프리미엄 선구매가 필수다.
export const MOMENTUM_PLUS_FREE: Record<number, { crimson?: number; adv?: number; sauna?: number }> = {
  1: { crimson: 1 }, 2: { sauna: 0.5 }, 4: { adv: 100 }, 5: { sauna: 0.5 }, 7: { adv: 100 }, 8: { sauna: 0.5 }, 10: { adv: 300 },
};
// 공식 813 표: 프리미엄 1·6레벨 VIP 부스터 10개, 3·9레벨 경험치 4배 쿠폰 2개.
export const MOMENTUM_PLUS_PREMIUM: Record<number, { crimson?: number; adv?: number; coupon4x?: number; booster?: number }> = {
  1: { booster: 10 }, 2: { crimson: 1 }, 3: { coupon4x: 2 }, 4: { adv: 1500 }, 5: { crimson: 2 }, 6: { booster: 10 }, 7: { adv: 1500 }, 8: { crimson: 2 }, 9: { coupon4x: 2 }, 10: { adv: 1500 },
};
// 공식 813 표: 프라임 1·4·7레벨 경험치 4배 쿠폰 2개, 9레벨 VIP 부스터 20개.
export const MOMENTUM_PLUS_PRIME: Record<number, { crimson?: number; adv?: number; coupon4x?: number; booster?: number }> = {
  1: { coupon4x: 2 }, 2: { adv: 3000 }, 3: { crimson: 3 }, 4: { coupon4x: 2 }, 5: { adv: 3000 }, 6: { crimson: 4 }, 7: { coupon4x: 2 }, 8: { adv: 3000 }, 9: { booster: 20 }, 10: { crimson: 4 },
};
export type MomentumTier = "free" | "premium" | "prime";
export const MOMENTUM_PLUS_PREMIUM_CASH = 29_800;
export const MOMENTUM_PLUS_PRIME_CASH = 39_800;
// 750포인트마다 1레벨, 주간 최대 2,500포인트 → 3주차에 만렙.
const MOMENTUM_PLUS_POINTS_PER_LEVEL = 750;
const MOMENTUM_PLUS_WEEKLY_POINTS = 2_500;
export const momentumPlusUnlockedLevel = (elapsedWeeks: number) => elapsedWeeks < 0 ? 0
  : Math.min(MOMENTUM_MAX_LEVEL, Math.floor(MOMENTUM_PLUS_WEEKLY_POINTS * (elapsedWeeks + 1) / MOMENTUM_PLUS_POINTS_PER_LEVEL));
export const momentumPlusRewardForLevel = (level: number, tier: MomentumTier, deferMech: boolean): PlusReward => {
  const tables = [MOMENTUM_PLUS_FREE as Record<number, Record<string, number>>];
  if (tier !== "free") tables.push(MOMENTUM_PLUS_PREMIUM as Record<number, Record<string, number>>);
  if (tier === "prime") tables.push(MOMENTUM_PLUS_PRIME as Record<number, Record<string, number>>);
  const total = { crimson: 0, adv: 0, sauna: 0, coupon4x: 0, booster: 0 };
  tables.forEach(table => Object.entries(table[level] || {}).forEach(([key, value]) => { total[key as keyof typeof total] += value; }));
  return { deferMech, crimson: total.crimson, adv: total.adv, sauna: total.sauna, coupon4x: total.coupon4x, booster: total.booster };
};


// 모멘텀 패스 PLUS에서 이미 받은 레벨의 보상. 1차와 달리 크림슨 메카베리로 나온다.
export const momentumPlusClaimedRewards = (level: number, tier: MomentumTier) => {
  const claimed = { crimson: 0, adv: 0, sauna: 0 };
  for (let passLevel = 1; passLevel <= Math.max(0, Math.min(MOMENTUM_MAX_LEVEL, Math.floor(level))); passLevel += 1) {
    const reward = momentumPlusRewardForLevel(passLevel, tier, false);
    claimed.crimson += Number(reward.crimson || 0);
    claimed.adv += Number(reward.adv || 0);
    claimed.sauna += Number(reward.sauna || 0);
  }
  return claimed;
};


const pre280Row = (level: number, required: number, adv1000: number) => ({
  required, adv1000, ...blueberryAndSaunaPercent(level, required),
});
const pre280Data: Record<number, ReturnType<typeof pre280Row>> = {
  260: pre280Row(260, 1_731_919_984_062, 22.416),
  261: pre280Row(261, 1_749_239_183_902, 22.514),
  262: pre280Row(262, 1_766_731_575_741, 22.607),
  263: pre280Row(263, 1_784_398_891_498, 22.699),
  264: pre280Row(264, 1_802_242_880_412, 22.827),
  265: pre280Row(265, 2_342_915_744_535, 19.754),
  266: pre280Row(266, 2_366_344_901_980, 19.827),
  267: pre280Row(267, 2_390_008_350_999, 19.898),
  268: pre280Row(268, 2_413_908_434_508, 19.999),
  269: pre280Row(269, 2_438_047_518_853, 20.066),
  270: pre280Row(270, 5_412_465_491_853, 10.165),
  271: pre280Row(271, 5_466_590_146_771, 10.213),
  272: pre280Row(272, 5_521_256_048_238, 10.243),
  273: pre280Row(273, 5_576_468_608_720, 10.273),
  274: pre280Row(274, 5_632_233_294_807, 10.318),
  275: pre280Row(275, 11_377_111_255_510, 5.741),
  276: pre280Row(276, 12_514_822_381_061, 5.285),
  277: pre280Row(277, 13_766_304_619_167, 4.872),
  278: pre280Row(278, 15_142_935_081_083, 4.484),
  279: pre280Row(279, 16_657_228_589_191, 4.133),
  280: pre280Row(280, 33_647_601_750_165, 2.298),
};

type Pre280Content = { daily: number; extreme: number; epic: number; arcaneWeekly: number };
const pre280Content: Record<number, Pre280Content> = {
  260: { daily: 3.6049, extreme: 15.3125, epic: 15.0642, arcaneWeekly: 0.2709 },
  261: { daily: 3.5692, extreme: 15.2192, epic: 15.1323, arcaneWeekly: 0.2682 },
  262: { daily: 3.5338, extreme: 15.1262, epic: 15.1976, arcaneWeekly: 0.2656 },
  263: { daily: 3.4989, extreme: 15.0336, epic: 15.2544, arcaneWeekly: 0.2629 },
  264: { daily: 3.4643, extreme: 14.9414, epic: 15.3420, arcaneWeekly: 0.2603 },
  265: { daily: 3.4916, extreme: 14.9980, epic: 13.2741, arcaneWeekly: 0.2002 },
  266: { daily: 3.4570, extreme: 14.9055, epic: 13.3243, arcaneWeekly: 0.1983 },
  267: { daily: 3.4229, extreme: 14.8134, epic: 13.3723, arcaneWeekly: 0.1963 },
  268: { daily: 3.3889, extreme: 14.7217, epic: 13.4429, arcaneWeekly: 0.1944 },
  269: { daily: 3.3554, extreme: 14.6303, epic: 13.4862, arcaneWeekly: 0.1924 },
  270: { daily: 1.9409, extreme: 10.4758, epic: 10.2486, arcaneWeekly: 0.0867 },
  271: { daily: 1.9217, extreme: 10.4105, epic: 10.2953, arcaneWeekly: 0.0858 },
  272: { daily: 1.9026, extreme: 10.3455, epic: 10.3265, arcaneWeekly: 0.0850 },
  273: { daily: 1.8838, extreme: 10.2807, epic: 10.3560, arcaneWeekly: 0.0841 },
  274: { daily: 1.8651, extreme: 10.2162, epic: 10.4026, arcaneWeekly: 0.0833 },
  275: { daily: 1.2057, extreme: 6.5067, epic: 5.7879, arcaneWeekly: 0.0412 },
  276: { daily: 1.0961, extreme: 5.9897, epic: 5.3277, arcaneWeekly: 0.0375 },
  277: { daily: 0.9965, extreme: 5.5219, epic: 4.9120, arcaneWeekly: 0.0341 },
  278: { daily: 0.9059, extreme: 5.0822, epic: 4.5209, arcaneWeekly: 0.0310 },
  279: { daily: 0.8235, extreme: 4.6840, epic: 4.1667, arcaneWeekly: 0.0282 },
};

// 2026-10-25 하루1소재 22q2t3v1bf7hj.js d 정수 원본. % 반올림을 역산하지 않는다.
// 200~259는 메이플로드의 지역별 평일 1판 정수 응답. docs/research/drone-contents-2026-12-08.md
const arcaneMonsterParkRawPerRun = [
  [255, 15_552_557_400],
  [250, 14_058_901_000],
  [245, 11_716_616_500],
  [240, 8_712_814_920],
  [235, 6_919_667_370],
  [230, 5_993_511_040],
  [225, 4_707_573_370],
  [220, 3_217_660_990],
  [210, 1_285_078_680],
  [200, 359_915_080],
] as const;

const pre280MonsterParkRawPerRun = (level: number) => {
  if (level < 260) return arcaneMonsterParkRawPerRun.find(([minLevel]) => level >= minLevel)?.[1] ?? 0;
  if (level >= 275) return 76_639_838_000;
  if (level >= 270) return 52_818_835_200;
  if (level >= 265) return 44_435_446_300;
  return 37_474_604_460;
};

Object.keys(pre280Content).map(Number).forEach(level => {
  const data = pre280Data[level];
  const content = pre280Content[level];
  efficiency[level] = {
    grandis: content.daily,
    mp7: pre280MonsterParkRawPerRun(level) * 7 / data.required * 100,
    extreme: content.extreme,
    epic: content.epic,
    adv100: data.adv1000 / 10,
    sauna: data.sauna,
    blue: data.blue,
    mech: 0,
  };
});

const ITEM_CONVERSION_LEVEL_MIN = 260;
const ITEM_CONVERSION_LEVEL_MAX = 299;
const ITEM_CONVERSION_UPPER_BOUND = ITEM_CONVERSION_LEVEL_MAX + 1;
// 범위를 넘어서 쓰는 성장의 비약은 범위 마지막 레벨의 필요 경험치를 준다.
// 메이플로드 https://mapleroad.kr/utils/elixir 효율 표(269/279 이전 100%, 이후 고정 경험치) 및
// 필요 경험치 표와 대조: 269 = 2,438,047,518,853 / 279 = 16,657,228,589,191.
// 공식 813은 지급 수량·기한만 명시하고, 하루1소재 공개 번들에서는 비약 식을 찾지 못했다.
export const GROWTH_POTION_RAW = Object.freeze({ potion269: 2_438_047_518_853, potion279: 16_657_228_589_191 });
export const itemConversionOrder: CustomRewardType[] = ["blue", "mech", "crimson", "sauna", "potion269", "potion279", "adv"];
const emptyItemConversionInventory = (): ItemConversionInventory => ({ adv: 0, mech: 0, crimson: 0, blue: 0, sauna: 0, potion269: 0, potion279: 0 });

export const itemConversionRequiredExperience = (level: number) => {
  if (level >= 280) return Number(REQUIRED_EXP[level] || 0n);
  return pre280Data[level]?.required || 0;
};

export const itemConversionRawExperience = (type: CustomRewardType, level: number) => {
  const required = itemConversionRequiredExperience(level);
  if (!required || !efficiency[level]) return 0;
  if (type === "potion269") return level <= 269 ? required : GROWTH_POTION_RAW.potion269;
  if (type === "potion279") return level <= 279 ? required : GROWTH_POTION_RAW.potion279;
  if (type === "blue") return blueberryRawForLevel(level);
  if (type === "adv" || type === "sauna") return EXACT_ITEM_RAW[level][type];
  if (type === "crimson") return level < 280 ? 0 : (MOB_BASE_EXP as Record<number, number>)[level] * CRIMSON_FARM_MOBS;
  if (type === "mech") return level < 280 ? 0 : (MOB_BASE_EXP as Record<number, number>)[level] * mechFarmMobsForLevel(level);
  return 0;
};

export const itemConversionPercent = (type: CustomRewardType, level: number, amount = 1) => {
  const required = itemConversionRequiredExperience(level);
  return required ? itemConversionRawExperience(type, level) * Math.max(0, amount) / required * 100 : 0;
};

export function simulateItemInventoryConversion({ level, exp, inventory }: { level: number; exp: number; inventory: Partial<ItemConversionInventory> }): ItemConversionResult {
  const startLevel = Math.max(ITEM_CONVERSION_LEVEL_MIN, Math.min(ITEM_CONVERSION_LEVEL_MAX, Math.floor(level)));
  const startExp = Math.max(0, Math.min(99.999, Number(exp) || 0));
  let currentLevel = startLevel;
  let rawExperience = itemConversionRequiredExperience(currentLevel) * startExp / 100;
  let totalRawExperience = 0;
  const used = emptyItemConversionInventory();
  const remaining = emptyItemConversionInventory();
  itemConversionOrder.forEach(type => {
    const requested = Math.max(0, Number(inventory[type]) || 0);
    remaining[type] = type === "sauna" ? requested : Math.floor(requested);
  });

  const applyRawExperience = (amount: number) => {
    let rest = Math.max(0, amount);
    const requested = rest;
    while (rest > 1e-6 && currentLevel < ITEM_CONVERSION_UPPER_BOUND) {
      const required = itemConversionRequiredExperience(currentLevel);
      if (!required) break;
      const needed = Math.max(0, required - rawExperience);
      if (rest + 1e-6 < needed) {
        rawExperience += rest;
        rest = 0;
      } else {
        rest -= needed;
        currentLevel += 1;
        rawExperience = 0;
      }
    }
    totalRawExperience += requested - rest;
  };

  // 메카베리·크림슨은 280 미만에서 0이라 건너뛴다. 뒤 아이템(비약 등)으로 280을 넘기면 남은 것을 다시 쓴다.
  for (let pass = 0, progressed = true; progressed && pass < itemConversionOrder.length; pass += 1) {
    progressed = false;
    itemConversionOrder.forEach(type => {
      let quantity = remaining[type];
      const before = quantity;
      let guard = 0;
      while (quantity > 1e-9 && currentLevel < ITEM_CONVERSION_UPPER_BOUND && guard < 64) {
        guard += 1;
        const rawPerUnit = itemConversionRawExperience(type, currentLevel);
        if (rawPerUnit <= 0) break;
        const required = itemConversionRequiredExperience(currentLevel);
        const needed = Math.max(0, required - rawExperience);
        if (type === "sauna") {
          const amount = Math.min(quantity, needed > 1e-6 ? needed / rawPerUnit : quantity);
          applyRawExperience(rawPerUnit * amount);
          quantity -= amount;
          used[type] += amount;
        } else {
          const count = Math.min(Math.floor(quantity), Math.max(1, Math.ceil(needed / rawPerUnit - 1e-12)));
          if (count <= 0) break;
          applyRawExperience(rawPerUnit * count);
          quantity -= count;
          used[type] += count;
        }
      }
      remaining[type] = Math.max(0, quantity);
      if (remaining[type] < before) progressed = true;
    });
  }

  const required = itemConversionRequiredExperience(currentLevel);
  return {
    startLevel,
    startExp,
    level: currentLevel,
    exp: required ? rawExperience / required * 100 : 0,
    totalRawExperience,
    used,
    remaining,
    reachedUpperLimit: currentLevel >= ITEM_CONVERSION_UPPER_BOUND,
  };
}

export const formatItemConversionExperience = (raw: number) => {
  if (raw >= 1_000_000_000_000) return `${(raw / 1_000_000_000_000).toLocaleString("ko-KR", { maximumFractionDigits: 2 })}조 EXP`;
  return `${(raw / 100_000_000).toLocaleString("ko-KR", { maximumFractionDigits: 2 })}억 EXP`;
};


// 사냥 모형 상수(하루1소재). 한 번에 잡는 마릿수는 285레벨 이상 사냥터 대부분이 40(일부 36)이라 40으로 둔다.
export const HUNT_SPAWNS_PER_30MIN = 240;
export const HUNT_MOBS_PER_SPAWN = 40;
export const VIP_BOOSTER_KILLS = 190;
export const VIP_BOOSTER_MULTIPLE = 10;
// 캐릭터 레벨 − 몬스터 레벨에 따른 경험치 배율(하루1소재 사냥 식 그대로).
export const huntLevelFactor = (gap: number) => (gap >= 40 ? 0.7 : gap >= 21 ? (110 - gap) / 100 : gap >= 19 ? 0.95 : gap >= 17 ? 0.96 : gap >= 15 ? 0.97 : gap >= 13 ? 0.98 : gap >= 11 ? 0.99
  : gap === 10 ? 1 : gap >= 5 ? 1.05 : gap >= 2 ? 1.1 : gap >= -1 ? 1.2 : gap >= -4 ? 1.1 : gap >= -9 ? 1.05 : gap >= -20 ? (110 + gap) / 100 : gap >= -35 ? (4 * gap + 154) / 100 : gap >= -39 ? 0.1 : 0);

// 본섭 퍼스널 버닝 계산용 경험치 표 어댑터. 엔진(lib/main-planner.mjs)은 표를 모르고 이 함수로만 받는다.
// 일과·아이템 값은 챌섭 계산기에서 검증한 표를 그대로 쓰되, 챌섭 전용 보너스(에테리온 코어 %)는 넣지 않는다.
export const createMainContext = () => ({
  levelCap: 300,
  reqRaw: (level: number) => itemConversionRequiredExperience(level),
  // 몬스터파크 추가 경험치(하루1소재의 「보약」, 아르고호의 가호 등)는 썬데이 보너스와 더해진다: 기본 × (1 + 썬데이 + 추가%).
  routineRaw: ({ level, runs, sundayKind, grandis, monsterParkBonusPct = 0 }: { level: number; runs: number; sundayKind: "none" | "normal" | "special"; grandis: boolean; monsterParkBonusPct?: number }) => {
    const sundayBonus = sundayKind === "special" ? 3 : sundayKind === "normal" ? 0.5 : 0;
    const required = itemConversionRequiredExperience(level);
    const monsterPark = monsterParkRawForLevel(level, true, true) * runs * (1 + sundayBonus + monsterParkBonusPct / 100);
    const grandisRaw = !grandis ? 0 : level >= 285 ? grandisDailyRawForLevel(level, true) : required * efficiency[level].grandis / 100;
    return { monsterPark, grandis: grandisRaw };
  },
  weeklyRaw: ({ level, epicMult }: { level: number; epicMult: number }) => {
    if (level >= 291) return { extreme: POST_290_EFFICIENCY_RAW[level].extreme, epic: epicDungeonBaseRaw(level) * epicMult };
    if (level >= 285) return { extreme: WEEKLY_CONTENT_RAW[level].extreme, epic: epicDungeonBaseRaw(level) * epicMult };
    const required = itemConversionRequiredExperience(level);
    return { extreme: required * efficiency[level].extreme / 100, epic: epicDungeonBaseRaw(level) * epicMult };
  },
  itemRaw: (type: string, level: number) => itemConversionRawExperience(type as CustomRewardType, level),
  plusReward: (level: number, tier: MomentumTier) => {
    const reward = momentumPlusRewardForLevel(level, tier, false);
    return { crimson: Number(reward.crimson || 0), adv: Number(reward.adv || 0), sauna: Number(reward.sauna || 0), coupon4x: Number(reward.coupon4x || 0), booster: Number(reward.booster || 0) };
  },
  // 사냥 30분의 순수 경험치(버프·쿠폰 없음): 7.5초 리젠 240번 × 한 번에 잡는 마릿수 × 몬스터 기본 경험치 × 레벨 차 보정. 하루1소재 사냥 식.
  huntRaw: ({ level, fieldLevel, mobsPerSpawn = HUNT_MOBS_PER_SPAWN }: { level: number; fieldLevel: number; mobsPerSpawn?: number }) =>
    HUNT_SPAWNS_PER_30MIN * mobsPerSpawn * ((MOB_BASE_EXP as Record<number, number>)[fieldLevel] ?? 0) * huntLevelFactor(level - fieldLevel),
  huntLevelFactor,
  // VIP 부스터 기본량. 엔진에서 추가 경험치만 곱하며 레벨 차 보정은 적용하지 않는다.
  // 근거: docs/research/magnifier-live-check-2026-10-23.md C절.
  // 하루1소재 29m80xfm160xd.js byte 19490: 10*k(e)*190*(1+(e.expBonus??0)/100).
  boosterRaw: (fieldLevel: number) => VIP_BOOSTER_MULTIPLE * VIP_BOOSTER_KILLS * ((MOB_BASE_EXP as Record<number, number>)[fieldLevel] ?? 0),
  huntKillsPer30Min: HUNT_SPAWNS_PER_30MIN * HUNT_MOBS_PER_SPAWN,
  boosterKills: VIP_BOOSTER_KILLS,
  // 테섭 WZ 2639826: 100초 지속. 한 사냥 30분에 최대 18개를 사용한다.
  boosterUsesPer30Min: 18,
});
