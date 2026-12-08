// 드론 계산기 추천 사냥터(순수 자료·함수). 화면은 app/drone-panel.tsx, 계산은 lib/drone-planner.mjs.
// 지역마다 「몬스터 레벨이 가장 높은 일반 사냥터」 하나. entry 는 맵의 입장 레벨, mobLevel 은 그 맵 몬스터 중 가장 높은 레벨,
// force 는 그 맵에 적힌 필요 포스(arc = 아케인포스, aut = 어센틱포스, 없으면 null). 모두 게임 데이터의 맵 정보 값 그대로다.
// 숨겨진 사냥터는 넣지 않는다. 고를 때는 입장 레벨만 따지고 퀘스트·포스는 따지지 않는다(포스는 화면에 보여 주기만 한다).
import { DRONE_LEVEL_MAX, DRONE_LEVEL_MIN, DRONE_LEVEL_RANGE } from "./drone-data.mjs";

const arc = value => Object.freeze({ kind: "arc", value });
const aut = value => Object.freeze({ kind: "aut", value });
const region = (name, entry, label, mobLevel, force = null) => Object.freeze({ region: name, entry, fields: Object.freeze([Object.freeze({ label, mobLevel, force })]) });

export const DRONE_FIELD_REGIONS = Object.freeze([
  region("블랙헤븐", 190, "블랙헤븐 내부 미로7", 219),
  region("소멸의 여로", 200, "소멸의 여로 세 갈래길1", 207, arc(60)),
  region("리버스 시티", 205, "리버스 시티 M타워2", 209, arc(60)),
  region("츄츄 아일랜드", 210, "츄츄 아일랜드 거대한 꼬리", 219, arc(160)),
  region("얌얌 아일랜드", 215, "얌얌 아일랜드 펑고스 숲1", 219, arc(160)),
  region("레헬른", 220, "레헬른 악몽의 시계탑 4층", 228, arc(240)),
  region("아르카나", 225, "아르카나 정령의 나무 밑 동굴", 240, arc(360)),
  region("모라스", 230, "모라스 그날의 트뤼에페4", 245, arc(520)),
  region("에스페라", 235, "에스페라 거울에 비친 빛의 신전4", 249, arc(640)),
  region("셀라스", 240, "셀라스 별이 삼켜진 심해 4", 251, arc(670)),
  region("문브릿지", 245, "문브릿지 공허의 파도3", 254, arc(730)),
  region("고통의 미궁", 250, "고통의 미궁 최심부1", 259, arc(820)),
  region("리멘", 255, "리멘 세계가 끝나는 곳 2-5", 264, arc(880)),
  region("세르니움", 260, "세르니움 왕립 도서관 제6구역", 261, aut(30)),
  region("불타는 세르니움", 260, "불타는 왕립 도서관 제6구역", 264, aut(50)),
  region("호텔 아르크스", 265, "호텔 아르크스 종착지 없는 횡단열차 6", 269, aut(100)),
  region("오디움", 270, "오디움 잠긴 문 뒤 실험실 4", 274, aut(200)),
  region("도원경", 275, "도원경 참혹한 흔적의 겨울 5", 279, aut(300)),
  region("아르테리아", 280, "아르테리아 최상층 통로 8", 284, aut(400)),
  region("카르시온", 285, "카르시온 숨이 멎어드는 동굴 4", 289, aut(500)),
  region("탈라하트", 290, "탈라하트 밤의 길 4", 294, aut(700)),
  region("기어드락", 295, "기어드락 고브의 작업실 8", 299, aut(810)),
]);

// 필요 포스 글자. 없으면 빈 글자.
export const forceText = force => !force ? "" : `${force.kind === "aut" ? "어센틱포스" : "아케인포스"} ${force.value}`;

// 캐릭터 레벨 L 의 추천 사냥터.
// - 입장 레벨이 L 이하인 지역만 본다.
// - 지역 안에서는 몬스터 레벨이 L-20 ~ L+20(299 까지) 안인 사냥터 중 가장 높은 것(맨 위 사냥터가 L+20 을 넘으면 그 아래 사냥터).
// - 지역끼리는 몬스터 레벨이 가장 높은 것. 같으면 옮기지 않는다: 앞 지역(입장 레벨이 낮은 쪽, 같으면 표에서 앞)을 고른다.
//   넘겨받은 표가 입장 레벨 순이 아니어도 이 규칙대로 고른다(표 순서는 입장 레벨까지 같을 때만 쓴다, 12회차).
// 맞는 사냥터가 없으면 null(계산은 내 레벨 사냥터로 한다).
export function recommendDroneField(level, regions = DRONE_FIELD_REGIONS) {
  const lv = Math.floor(Number(level));
  if (!Number.isFinite(lv)) return null;
  // 200 미만은 10레벨마다 이동한다고 가정한다. 이 구간에서는 맵 이름을 추천하지 않는다.
  if (lv >= DRONE_LEVEL_MIN && lv < 200 && regions === DRONE_FIELD_REGIONS) {
    return { label: null, mobLevel: Math.min(199, Math.floor(lv / 10) * 10 + DRONE_LEVEL_RANGE), force: null };
  }
  const low = lv - DRONE_LEVEL_RANGE;
  const high = Math.min(DRONE_LEVEL_MAX, lv + DRONE_LEVEL_RANGE);
  let best = null;
  for (const r of regions) {
    if (!(r.entry <= lv)) continue;
    for (const f of r.fields) {
      if (f.mobLevel < low || f.mobLevel > high) continue;
      // 표에서 앞에 나온 것을 먼저 보므로, 몬스터·입장 레벨이 모두 같으면 바꾸지 않아 앞의 것이 남는다.
      const better = best === null || f.mobLevel > best.mobLevel || (f.mobLevel === best.mobLevel && r.entry < best.entry);
      if (better) best = { region: r.region, entry: r.entry, label: f.label, mobLevel: f.mobLevel, force: f.force ?? null };
    }
  }
  return best;
}
