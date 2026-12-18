① 못 한 것·건너뛴 것·대신 한 것 — 없음. 빌드는 주문대로 대표가 진행한다.<br>
② 고장 났거나 못 쓴 도구 — Git 전역 `C:/Users/nms07/.config/git/ignore` 읽기에서 `Permission denied` 경고가 났다. 상태와 diff 확인은 실행됐다. `Get-CimInstance Win32_OperatingSystem`은 액세스 거부(`HRESULT 0x80041003`), 권한 요청 재시도는 `Rejected("approval request failed")`로 가용 메모리를 확인하지 못했다. 대형 작업 없이 시험, 린트, 소규모 검산을 순차 실행했다. 독립 검산 세션의 시험 파일 출력은 잘린 구간을 `Get-Content`와 `Select-Object -Skip`으로 다시 읽었다. 검산 완료와 겹쳐 세션 목록 조회가 `aborted before dispatch`로 취소됐고, 검산 결과는 직접 수신했다.<br>
③ 주문과 다르게 한 것 — 없음.

# 주문 14 · 성장의 비약을 반영한 284·285 도달일

**주 48시간 사우나를 구매하고 하루 2시간 사냥하면 285 도달이 27일째에서 20일째로 7일 앞당겨진다.** 네 경우 모두 284에 닿는 순간 하이퍼 비약을 써서 같은 날 285에 도달한다. 284까지 걸리는 시간은 주문 12와 같다.

2026년 12월 17일을 1일째로 센다. 시작 262레벨 0%, 몬스터파크 하루 7판, 버닝·챌린저스 보너스·EXP 패스 켬, 주 500점, 패스 레벨 0, 보유품 없음이다. 주 0시간도 패스에서 받은 사우나 이용권은 쓴다. 일반 비약은 보유량을 입력할 때만 쓴다.

| 조건 | 사냥 30분 | 하루 사냥 | 주 사우나 구매 | 284 도달일 | 285 도달일 | 변경 전 285 |
|---|---|---:|---:|---|---|---|
| 가 | 2% | 2시간 | 0시간 | 2027-02-26 · 72일째 | 2027-02-26 · 72일째 | 시즌 내 미도달 |
| 나 | 2% | 2시간 | 48시간 | 2027-01-05 · 20일째 | 2027-01-05 · 20일째 | 27일째 |
| 다 | 2% | 4시간 | 0시간 | 2027-02-11 · 57일째 | 2027-02-11 · 57일째 | 시즌 내 미도달 |
| 라 | 기본값, 실측 생략 | 4시간 | 48시간 | 2027-01-04 · 19일째 | 2027-01-04 · 19일째 | 25일째 |

‘리조트를 쓰면 약 1주, 안 쓰면 약 2주’라는 체감보다 구매 시 12~13일, 미구매 시 43~58일 더 걸린다. 차이는 284에 도달하기 전부터 발생한다.

## 계산과 가정

`R(L) = itemConversionRequiredExperience(L)`로 둔다. `R(284) = 49,263,453,722,414` EXP다. 버닝 기간은 2027-03-17까지다. 3월 18일은 기존 `finalDayItemsOnlyBefore02`에 따라 오전 2시 전에 보유품만 쓰고, 그 이후 날짜에는 일과를 실행하지 않는다.

| 가정 키 | 계산과 범위 |
|---|---|
| `hyperPotionOnlyWhenReached284` | 버닝 중 레벨업 직후 레벨이 정확히 284일 때 한 번 지급한다. 284 이상 시작과 기존 283→285 점프에는 지급하지 않는다. `owned.hyperPotion284`는 이미 받은 0개 또는 1개다. 1이면 284 이상에서 바로 쓰며 284 미만에서 입력해도 중복 지급하지 않는다. 버닝을 끄면 자동 지급이 없다. |
| `hyperPotionGivesFullLevel284` | 284 진입 시 잔여량 E에 R(284) 전량을 더한다. 285 진입 후 `E + R(284) − R(284) = E`가 남는다. 285 이상에서 보유분을 써도 R(284)만 더한다. |
| `burningAppliesToPotionLevelUp` | 비약을 포함해 레벨업 직전 L이 284 미만이고 버닝이 유효하면 R(L)을 빼고 L+2, 그 밖에는 L+1로 이동한다. 공지의 일반 규칙과 하루1소재 번들에 따른 해석이다. |
| `potionsBeforeRoutine` | 사용 가능한 보유 하이퍼 비약, `owned.potion269`, `owned.potion279` 순으로 일과 전에 쓴다. 일반 비약은 상한이 낮은 종류부터 쓴다. 일과 도중 받은 하이퍼 비약은 다음 사냥·몬파·교환권·사우나 5초 등의 단가를 정하기 전에 쓴다. |

일반 비약은 음이 아닌 안전한 정수 개수를 받는다. 각 병의 지급량은 `lib/exp-tables.ts` 392~401행의 `itemConversionRawExperience(key, L)`에서 읽는다. 상한 C가 269 또는 279일 때 `L ≤ C`이면 R(L), 초과하면 `GROWTH_POTION_RAW[key]`로 고정되므로 기다리지 않는다. 관측 보상 일정을 자동으로 넣지 않는다.

원장의 `received`, `used`, `remaining`은 개수다. 하이퍼 비약 수량은 `hyperPotion284`, `sources`와 `totals`의 EXP는 `hyperPotion`으로 구분한다. 일반 비약은 각각 `potion269`, `potion279`다. 해당 항목이 없는 경우는 0으로 읽는다. 즉시 사용한 하이퍼 비약 EXP는 레벨을 올린 원천과 별개로 한 번만 더한다.

## 공지와 번들 대조

작업 루트는 `C:/dev/worktrees/challengers-s5`다. 아래 경로 변수는 PowerShell 기준이다.

```powershell
$s='C:/Users/nms07/AppData/Local/Temp/claude/s/630891685957/scratchpad'
$n="$s/notice-819-main.txt"
$h="$s/haru/3tf0xb6d29n8v.js"
```

- [공지 819](https://maplestory.nexon.com/News/Update/819) 사본 `$n` 9816~9834행과 9856행에 지정 대상·기간·레벨업 추가 혜택이 있다. 10014~10030행에 284 보상, 지정 이후 달성 조건, 사용 레벨·지급량·기한이 있다. 10553~10561행과 10753~10761행은 관측 20회와 40회에 각각 일반 비약 1개를 명시한다.
- 하루1소재 `$h`의 SHA-256은 `44C9BD0FDE405E6920E033F2569208C7EB23BF2F70DB8DD32234C1C52E636277`이다. 아래 위치는 UTF-8로 읽은 JS 문자열의 0 기준 오프셋이다.

| 위치 | 확인한 처리 |
|---|---|
| 107448·107579, 108071·108221·108511 | `tN`은 필요량, `tz`는 `tN(Math.min(t,e))`다. 일반 비약은 `tw(tz(269))`와 `tw(tz(279))`, 하이퍼는 `tw(tC(tN(284)))`다. |
| 165568~165610, 166397 | `ac="growth"`가 비약 표를 선택하고 `t8(...,t.table,"carry")`로 원 EXP를 이월한다. |
| 190446~190520, 187440, 186703~186867, 123684~123818 | 버닝 BEYOND MAX 선택값 d가 계산 인수 s로 전달된다. `e.lv+tZ(e.lv,s)`와 `e.absExp=i*a-l`로 처리하고 `tW`가 추가 레벨업을 확인한다. `tZ(e,t)`는 `t&&e<284?2:1`이다. |

## 시험과 검산

- **기존 시험 변경 1** — 사우나 단독 주 48시간 시험은 비약 없는 비교값 196,910회·40일을 유지했다. 새 규칙에서는 148,182번째 5초에 284와 285에 닿는다. 2027-01-16, 31일째에 남은 시간은 285 단가로 계산해 5,534,163,816,659 EXP까지 대조했다.
- **기존 시험 변경 2** — 대표 조건 세 건의 285 기대값을 수정 전 엔진에서 확인한 284 날짜로 갱신했다. 두 레벨의 날짜·소요일·주수와 하이퍼 비약 합계를 확인하고 (라)를 추가했다. 최다 기여 원천 비교도 유지했다.
- **신규 시험 8건** — 소급 지급과 보유분, 282 사냥 이월, 비버닝과 283 점프, 276 비약과 몬파 순서, 두 상한과 사용 순서, 일반 비약을 통한 284 도달과 중복 방지, 기한, 수량 검증이다. 기존 32건을 포함해 40건 모두 통과했다.
- 282레벨 99.9%에서 기본 사냥 30분은 69,029,056,512 EXP다. 282에서 부족한 40,713,598,118을 빼면 285에 28,315,458,394 EXP가 남는다. 하이퍼 비약 수령·사용은 각각 1개다.

독립 검산은 `gpt-6.3-astra` high 세션에서 `lib/exp-tables.ts` 원량으로 별도 계산했다. 네 조건의 도달일까지 날짜·레벨·잔여 EXP가 일치했다. 일반 비약 순서·원량·버닝·하이퍼 보유 여부·일과 전 사용을 대조한 864개 조합도 불일치 0건이었다.

| 조건 | 285 진입 직후 이월 EXP | 같은 날 일과 종료 원장 EXP |
|---|---:|---:|
| 가 | 82,041,825,208 + 400/720 | 1,018,148,961,208 |
| 나 | 33,748,134 + 560/720 | 1,366,108,669,665 |
| 다 | 66,376,753,947 + 400/720 | 846,466,033,947 |
| 라 | 742,428,454 + 240/720 | 1,929,385,641,297 |

| 발견 | 결론 변경 | 수치 변경 |
|---|---|---|
| 284 달성 보상 즉시 사용 | 예. 가·다도 시즌 안에 285 도달 | 예. 나 27→20일, 라 25→19일 |
| 번들의 비약 버닝 및 원량 이월 | 아니오. 주문의 가정과 일치 | 아니오 |
| 독립 검산 결과 | 아니오 | 아니오 |

## 확인 명령과 결과 경로

| 확인 | 실행 명령 | 결과 경로 |
|---|---|---|
| 공지·번들·기존 비약 식 | `Get-Content -Encoding UTF8 $n`, `Get-FileHash $n,$h`, `node -e`로 `readFileSync` 후 위 위치 `indexOf`·`slice`, `Select-String -Path lib/exp-tables.ts -Pattern 'potion269\|potion279'` | `$n`, `$h`, `lib/exp-tables.ts`, 이 문서의 근거 표 |
| 원장·보유량·합계·경계 | `node --test tests/challengers-exp-plan.test.mjs` 수정 전 32/32, 수정 후 40/40. `$env:NOTICE_819=$n` 설정 후 같은 시험도 40/40 | `lib/challengers-exp-plan.mjs`, `tests/challengers-exp-plan.test.mjs`, `tests/fixtures/haru-exp-2026-12-17.json` |
| 도달일·독립 검산 | 아래 재현 명령과 별도 세션의 `node --input-type=module` 인라인 원량 대조 | `docs/research/challengers-exp-plan-14.md`의 도달일 표와 이월량 표 |
| 린트 | `pnpm.cmd lint` 종료 코드 0 | `lib/challengers-exp-plan.mjs`, `tests/challengers-exp-plan.test.mjs` |
| 변경 범위·보호 파일 | `git status --short`, `git diff --check`, `Get-FileHash lib/exp-tables.ts,lib/main-planner.mjs` 전후 일치 | `lib/exp-tables.ts`, `lib/main-planner.mjs`. 수정 대상은 엔진·시험과 `docs/research/challengers-exp-plan-14.md`뿐이다. |

검사 결과는 콘솔에서 확인하고 이 문서에 기록했다. `app/`과 의존성은 수정하지 않았고 커밋·push·배포는 하지 않았다.

```powershell
node --input-type=module -e "import {planExp} from './lib/challengers-exp-plan.mjs'; for(const [huntHalfHours,saunaHoursPerWeek,huntPctPer30] of [[4,0,2],[4,48,2],[8,0,2],[8,48]]) {const routine={huntHalfHours,saunaHoursPerWeek,huntPctPer30,parkRuns:7}; const r=planExp({current:{date:'2026-12-17',level:262,exp:0},pass:{expPass:true,pointsPerWeek:500},burning:true,routine,milestones:[284,285]}); console.log(JSON.stringify({routine,milestones:r.milestones,bottleneck:r.bottleneck,totals:r.totals,day:r.ledger[r.milestones[0].days-1]}))}"
```
