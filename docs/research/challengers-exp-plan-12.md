① 못 한 것·건너뛴 것·대신 한 것 — 없음. 빌드는 주문대로 대표가 진행한다.<br>
② 고장 났거나 못 쓴 도구 — Git 전역 `C:/Users/nms07/.config/git/ignore` 읽기에서 `Permission denied` 경고가 났다. 작업 폴더의 상태와 diff는 확인했다. 신규 쿠폰 시험 첫 실행에서 1 EXP 차이로 31/32였다. 이틀 누적 기대값을 정수 분수로 바로잡은 뒤 32/32를 확인했다. 보고서 대조 첫 실행은 PowerShell의 `us-ascii` 파이프가 ‘가나다’를 `???`로 바꿔 `0 !== 3`으로 실패했다. 해당 명령만 UTF-8로 다시 실행해 3/3을 확인했다.<br>
③ 주문과 다르게 한 것 — 없음.

# 주문 12 · 실측 사냥 속도와 구매 사우나를 반영한 285 도달일

**262레벨 0%에서 하루 2시간 사냥하고 매주 사우나 48시간을 사면 2027년 1월 12일, 27일째에 285에 도달한다.** 구매하지 않으면 하루 4시간 사냥해도 시즌 종료 시 284레벨 96.545%다.

2026년 12월 17일을 1일째로 센다. 매일 몬스터파크 7판, 30분당 실측 2%, 버닝·챌린저스 보너스·EXP 패스 켬, 패스 레벨과 보유량 0, 첫날과 이후 목요일마다 500점이다. 추가 구매가 0시간이어도 패스에서 받은 사우나 이용권은 사용한다.

| 조건 | 하루 사냥 | 주 사우나 구매 | 7일째 12/23 | 14일째 12/30 | 285 도달일 | 3/18 종료 | 최다 기여 원천 |
|---|---:|---:|---|---|---|---|---|
| 가 | 2시간 | 0시간 | 270 · 30.216% | 274 · 26.345% | 시즌 내 미도달 | 284 · 43.799% | `park` |
| 나 | 2시간 | 48시간 | 276 · 89.335% | 280 · 91.563% | 2027-01-12 · 27일 | 289 · 7.544% | `saunaBought` |
| 다 | 4시간 | 0시간 | 270 · 57.359% | 274 · 78.855% | 시즌 내 미도달 | 284 · 96.545% | `park` |

**‘사용 시 약 1주, 미사용 시 약 2주’라는 체감과 맞지 않는다.** 나의 7일째는 276이고 가의 14일째는 274다. 나의 도달 전날인 1월 11일에는 284 · 96.222%였다.

262의 필요 경험치는 1,766,731,575,741이다. 주문 11의 EXP 패스 조건에서 30분 사냥은 `240 × 40 × 1,775,159 × 1.2 × 1.9 = 38,854,680,192`로 **2.199%**다. 이번 2%는 35,334,631,514.82로 출발부터 더 낮다. 또한 2%는 시작 레벨에서만 잰 수치다. 레벨이 오를수록 필요량이 몬스터 기본 경험치보다 빠르게 늘어 같은 30분이 채우는 게이지가 작아진다.

## 입력과 계산

`lib/challengers-exp-plan.mjs`의 `planExp`에서 시작 레벨을 S, 각 30분을 시작할 때의 레벨을 L, 필요 경험치를 R, 동레벨 몬스터 기본 경험치 `MOB_BASE_EXP`를 M으로 쓴다. B는 켜진 월드 50, 버닝 20, EXP 패스 20의 합이다. 모든 추가율의 단위는 %p다.

| routine 입력 | 적용 방식 |
|---|---|
| `huntPctPer30` | 선택, 0 초과 유한수. 30분당 `R(S) × huntPctPer30 / 100 × M(L) / M(S)`. 실측값에 B와 `extraExpPct`를 다시 더하지 않는다. 같은 날 레벨이 바뀌어도 다음 30분부터 새 비율을 쓴다. 원 EXP로 반올림하고 소수 오차를 다음 회차로 이월한다. |
| `measuredBonusPct` | 0 이상 유한수, 기본 B. 실측 사냥에 보유 4배 쿠폰을 쓰는 30분만 위 값에 `(100 + measuredBonusPct + 300) / (100 + measuredBonusPct)`를 곱한다. B가 90이면 490/190이다. 기본 추가율을 모르면 켜진 세 효과만 포함한 추정치다. |
| `extraExpPct` | 0~1000, 기본 0. 실측값이 없을 때만 `240 × 40 × M(하루 시작 레벨) × 1.2 × (100 + B + extraExpPct + 쿠폰분) / 100`. 보유 4배 쿠폰 1장당 첫 30분부터 +300%p, 나머지는 0이다. 다른 원천에 직접 곱하지 않는다. |
| `saunaHoursPerWeek` | 0~48, 기본 0. 한 주 지급 횟수 T는 `floor(시간 × 720)`. 목요일을 1일째로 두고 k일째에 `floor(kT/7) − floor((k−1)T/7)`회 사용한다. 5초마다 당시 레벨의 사우나 시간당 원표를 720으로 나눠 지급한다. |

**가정과 한계**

- 새 키 `measuredHuntIncludesBonuses`는 실측치에 현재의 사냥 보너스가 포함돼 있음을 뜻한다. 보유 4배 쿠폰을 별도로 넣을 때는 그 쿠폰을 쓰지 않은 상태에서 잰 속도를 전제한다. 현재 EXP 패스가 없고 앞으로 구입하는 식의 중간 변경은 지원하지 않는다.
- 새 키 `measuredHuntScalesWithMobExp`는 사냥 효율과 추가율을 고정하고 동렙 몬스터 기본 경험치 비율만 반영한다. 실측값을 생략하면 기존 `sameLevelHuntAtDayStart`를 유지한다.
- 새 키 `saunaSeparateFromHunt`는 구매 사우나를 사냥과 겹치지 않는 별도 시간에 쓴다는 뜻이다. 일과 간 충돌이나 하루 24시간 초과 여부, 메이플포인트 금액은 계산하지 않는다. 기존 `saunaNormalSpeed`로 1배속을 유지한다.
- 매주 목요일에 충전한다. 주중 시작은 지난 날짜 몫을 이미 사용했다고 가정해 남은 일정분만 첫 원장에 잡는다. 주 48시간이면 목~화 하루 4,937회, 수 4,938회로 합계 34,560회다. 구매 일과는 3/17까지이고 3/18에는 기존 `finalDayItemsOnlyBefore02`에 따라 보유 물품만 쓴다.
- 패스·보유권 `sauna`를 먼저 사용한다. 구매가 활성화되면 `received.saunaBought`, `used.saunaBought`, `remaining.saunaBought`는 5초 횟수, `sources.saunaBought`와 `totals.saunaBought`는 원 EXP다. 구매가 없거나 `toggles.sauna`가 꺼져 있으면 기존 원장 모양을 유지한다.
- `reachBy285`는 목표 목록과 무관하게 첫 도달일과 소요일 `{ date, days }`을 반환한다. 이미 285 이상이면 시작일과 0일, 미도달이면 `null`이다. `bottleneck`은 전체 원장 `totals` 중 EXP가 가장 큰 원천 키다. 동률이면 원천 순서상 첫 항목, 모두 0이면 `null`이다.

## 근거 대조

작업 루트는 `C:/dev/worktrees/challengers-s5`다. 아래 `$s`는 `C:/Users/nms07/AppData/Local/Temp/claude/s/630891685957/scratchpad`, `$n`은 `$s/notice-819-main.txt`, `$h`는 `$s/haru/3tf0xb6d29n8v.js`다.

[넥슨 공지 819](https://maplestory.nexon.com/News/Update/819) 사본 `$n` 14467~14477행은 메이플포인트 충전 주 48시간 상한, 이용권 30분, 5초 지급을 각각 명시한다. 635~639행은 순위 경쟁 마감 전 2배속 제한, 9249행은 블루베리 농장 추가 경험치 미적용 근거다. 목요일 경계와 균등 분배는 주문에서 정한 계산 방식이다.

하루1소재 번들 `$h`의 SHA-256은 `44C9BD0FDE405E6920E033F2569208C7EB23BF2F70DB8DD32234C1C52E636277`이다. 아래 위치는 UTF-8로 읽은 JS 문자열의 0 기준 오프셋이다.

| 원천 | 번들 위치와 원문 조각 | 사냥 추가율 적용 |
|---|---|---|
| 사냥 | 12027, 14359~14596, 39573~40190, 40577의 `pct:(e-1)*100`, `t+=s.pct`, `t+=r`, `240*X(e.charLevel,q(e))`, `1+(e.expBonus??0)/100` | 예. 쿠폰은 +300%p로 합산 |
| 몬스터파크 | 167050~167700의 `e.key===an?t.epic:t.mp`, `Math.round(w[t]*(1+(r+(ab[a]-1)*100)/100))` | 아니오. 몬파 전용 r은 0이며 일반 일요일만 +50% |
| 블루베리 | 164477~164918의 `t8("blueberry"`와 표 i, 41229 부근 `(i[e.charLevel]??0)*24` | 아니오. 레벨업 초과량은 주문 11 녹화 기준으로 절대량 이월 |
| 상급 EXP 교환권 | 같은 구간 `t8("expcoupon"`과 표 o, `(o[e.charLevel]??0)*6e3` | 아니오. 장당 원표 사용 |
| 사우나 이용권·구매분 | 같은 구간 `t9("divemap"`과 표 l, `unitsPerInput:720,expDivisor:720`, `(l[e.charLevel]??0)/2*12` | 아니오. 두 종류 모두 같은 시간당 원표 사용 |

## 검산과 시험 변경

- 260에서 하루 30분 2%씩이면 `1,731,919,984,062 × 0.02 × 50`으로 2027-02-04에 262 · 0%가 된다. 260 · 99%에서 두 번 사냥하면 `34,638,399,681.24 × (1 + 1,775,159 / 1,725,461)`을 반올림해 70,274,480,091 EXP다.
- 262 · 0%, 주 0점, 사냥·몬파 없이 구매 사우나만 주 48시간 쓰는 시험은 `tests/fixtures/haru-exp-2026-12-17.json`의 시간당 표를 5초마다 더한다. 285까지 196,910회가 필요하다. 39일 누적 192,548회, 40일 누적 197,485회라서 **2027-01-25, 40일째**다.
- 독립 검산은 `gpt-6.3-astra` high로 실행했다. 번들에서 262~289의 표 6개를 추출해 168칸을 비교했다. 사냥은 정수 분수로 누적하고 사우나는 5초마다 재계산했다. 위 세 조건과 사우나 단독 조건의 날짜·레벨·원 EXP·게이지·사용량·원천별 EXP가 총 368행에서 일치했다.

**시험 변경** — `tests/challengers-exp-plan.test.mjs` 끝에 9건을 추가했다. 기존 23건의 13,165바이트 SHA-256은 변경 전후 `B6B36DC7F17360FED1284E849FF7ABA2DDD8AD8AA1D30D2EF013C0F6B6DE27F3`으로 같다.

**신규 시험 기대값 수정** — 첫 쿠폰 시험은 각 날짜 값을 따로 반올림했다. 추가율 20일 때 두 날짜를 따로 더한 229,675,104,847과 이틀 누적 분수 `1,378,050,629,077,980 / 6,000`을 반올림한 229,675,104,846이 달랐다. 이월 규칙에 맞춰 정수 분수로 첫날·이틀 누적량과 둘째 날 차액을 모두 엄격하게 비교한다. 엔진 계산과 허용 오차는 바꾸지 않았다.

| 발견 | 대표 결론 변경 | 숫자 변경 |
|---|---|---|
| 실측 2%는 주문 11 출발 속도 2.199%보다 낮음 | 아니오. 구매 없는 2시간 조건은 여전히 미도달 | 예. 종료 게이지 48.805% → 43.799% |
| 주 48시간 구매 반영 | 예. 2시간 조건에서 285 도달 | 예. 27일째 |
| 5초 경계에서 부동소수점 오차 보정 | 아니오 | 예. 13/720시간은 12회에서 13회로 보정. 대표 조건은 변화 없음 |
| 신규 쿠폰 시험의 일별 반올림 수정 | 아니오 | 예. 시험 기대값만 1 EXP 차이 |
| 독립 검산 168칸과 368행 대조 | 아니오 | 아니오 |

## 확인 명령과 결과 파일

| 확인 항목 | 실행 명령 | 결과 경로 |
|---|---|---|
| 공지와 원천별 추가율 | `Get-FileHash $n,$h`, `Get-Content -Encoding UTF8 $n`, `node -e`로 `readFileSync` 후 위 위치 `slice` | `$n`, `$h`, `docs/research/challengers-exp-plan-12.md` 근거 표 |
| 엔진 입력·요약·손계산·경계 | `node --test tests/challengers-exp-plan.test.mjs` | `lib/challengers-exp-plan.mjs`, `tests/challengers-exp-plan.test.mjs`, `$s/exp12-first-test.log` 31/32, `$s/exp12-test.log` 32/32 |
| 공지 30행 직접 대조 | `$env:NOTICE_819=$n` 설정 후 같은 시험 | `$s/exp12-notice-test.log` 32/32 |
| 세 조건과 독립 검산 | 아래 재현 명령, 독립 세션은 `node --input-type=module`로 번들·기존 표와 원장 대조 | `$s/exp12-example.jsonl`, `lib/exp-tables.ts`, `lib/personal-data.mjs`, 독립 검산 콘솔 결과는 이 문서 검산 절에 기록 |
| 린트 | `pnpm.cmd lint` 후 `$LASTEXITCODE` | `$s/exp12-lint.log` 종료 코드 0 |
| 변경 범위·기존 시험 | `git status --short`, `git diff --check`, `Get-FileHash`, Node `createHash('sha256')`로 기존 시험 구간과 보호 파일 대조 | `$s/exp12-hash.log`, 위 엔진·시험과 `docs/research/challengers-exp-plan-12.md` |
| 보고 수치 | `$OutputEncoding = [System.Text.UTF8Encoding]::new($false)` 설정 후 `node --input-type=module`로 시나리오 재실행, 표의 세 행과 비교 | `docs/research/challengers-exp-plan-12.md`, `$s/exp12-report.log` |

```powershell
$s='C:/Users/nms07/AppData/Local/Temp/claude/s/630891685957/scratchpad'
node --input-type=module -e "import {planExp} from './lib/challengers-exp-plan.mjs'; for (const [huntHalfHours,saunaHoursPerWeek] of [[4,0],[4,48],[8,0]]) {const routine={huntPctPer30:2,huntHalfHours,parkRuns:7,saunaHoursPerWeek}; const r=planExp({current:{level:262,exp:0,date:'2026-12-17'},routine,pass:{expPass:true,pointsPerWeek:500},burning:true}); const {reachBy285,bottleneck,totals,ledger}=r; console.log(JSON.stringify({routine,reachBy285,bottleneck,totals,checkpoints:[7,14,reachBy285?.days-1,reachBy285?.days,ledger.length].map(i=>ledger[i-1]).filter(Boolean).map(({date,level,percent,exp})=>({date,level,percent,exp}))}))}" | Set-Content -Encoding utf8 "$s/exp12-example.jsonl"
```

`app/`, `lib/main-planner.mjs`, `lib/exp-tables.ts`, 의존성은 수정하지 않았다. 커밋·push·배포는 하지 않았다.
