# 드론 계산기 몬스터파크 Lv.200~259 경험치

2026-12-08 KST에 [메이플로드 몬스터파크 경험치 계산기](https://mapleroad.kr/utils/monster_park)의 지역별 평일 1판 정수 경험치를 읽었다. 레벨마다 그 레벨에서 입장할 수 있는 가장 높은 지역을 적용한다.

[레벨별 계산 응답(Lv.200)](https://mapleroad.kr/lib/exp_calculator?level=200&exp=0&flag_arcane=0&flag_grandis=0&flag_monster_park=1&flag_epic_dungeon=0&flag_add_exp=0)의 `data.current.daily.monster_park.yeoro`는 16.3077%로 반올림된 값이다. 정확한 정수는 같은 사이트의 [몬스터파크 계산 요청](https://mapleroad.kr/lib/calculator/monster_park)에서 읽었다. 요청마다 `level`과 `region`을 아래 표대로 지정하고, `exp=0`, `flag=0`, `count=1`을 사용했다. `data.results.normal.gain_exp_full`을 정수로 옮겼다. 지역별 요청은 한 번에 하나씩 보냈고 나머지 9개 지역 조회에는 2초 간격을 뒀다.

| 적용 레벨 | 지역 요청값 | 평일 1판 원문 | 경험치 |
| --- | --- | --- | ---: |
| 200~209 | `yeoro` | 3억 5991만 5080 | 359,915,080 |
| 210~219 | `chewchew` | 12억 8507만 8680 | 1,285,078,680 |
| 220~224 | `lacheln` | 32억 1766만 990 | 3,217,660,990 |
| 225~229 | `arcana` | 47억 757만 3370 | 4,707,573,370 |
| 230~234 | `morass` | 59억 9351만 1040 | 5,993,511,040 |
| 235~239 | `esfera` | 69억 1966만 7370 | 6,919,667,370 |
| 240~244 | `sellas` | 87억 1281만 4920 | 8,712,814,920 |
| 245~249 | `moonbridge` | 117억 1661만 6500 | 11,716,616,500 |
| 250~254 | `maze` | 140억 5890만 1000 | 14,058,901,000 |
| 255~259 | `limen` | 155억 5255만 7400 | 15,552,557,400 |

Lv.260~299는 저장소의 `createMainContext()` 경험치 값을 사용했다.
