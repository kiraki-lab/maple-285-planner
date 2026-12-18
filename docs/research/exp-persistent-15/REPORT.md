① 못 한 것·건너뛴 것·대신 한 것 — 메모리 조회가 거부돼 주문대로 `pnpm.cmd test`와 새 빌드를 생략했다. 빌드 없이 전체 시험을 직렬로 실행한 결과 519/520건이었다. 유일한 실패는 기존 `dist/server/index.js`의 `/personal` 응답 308과 `tests/site.test.mjs:221`의 기대 404 차이다. 화면은 현재 소스의 React 서버 렌더링과 입력 시험으로 확인했고 실제 브라우저의 배치는 미확인이다. 수치가 없는 D.Va·VIP 버프 등과 추정값은 아래에 구분했다.
② 고장 났거나 못 쓴 도구 — `Get-CimInstance` 접근 거부, Git 전역 제외 파일 경고, `rg`·`Get-Date -AsUTC`·한도 조회 미지원, 기본 문자 인코딩 문제, 다른 프로세스의 시작 시각 조회 거부가 있었다. 첫 lint는 중단했고, 처음 실패한 회귀 시험과 독립 계산의 오류는 해결했다. 아래에 원인과 재실행 결과를 적었다.
③ 주문과 다르게 한 것 — 없음. 1~5 순서를 지켰고 대표 표 작성 후 수정한 경계 사례를 다시 확인했다.

# 주문 15 · 285까지 경험치 계획

작업 위치는 `C:/dev/worktrees/challengers-s5`, 브랜치는 `claude/challengers-s5`다. 파일은 미커밋 상태다. 커밋·push·배포·설치·새 의존성·외부 전송·웹 접속은 각각 0건이다. 입력 자료는 주어진 로컬 사본과 기존 플래너뿐이다.

## 대표 질문

2026-12-17 한국 시간에 262레벨 0%에서 시작한다. 몬스터파크는 하루 7판, 사냥은 하루 2시간으로 30분간 2%가 오른다. 월드 효과·버닝 BEYOND MAX·EXP 패스를 켰다. 현재 패스 0레벨, 주 500점, 가방은 비어 있다. 사우나 구매가 0시간이어도 패스 이용권은 쓴다.

‘켬’은 그란디스 일퀘, 입장 가능한 최상위 에픽 던전 기본 보상, 사냥량에 따른 스노우 러시 결정, 무료 패스 VIP 부스터다. ‘끔’은 이 네 가지를 모두 뺀다. 익스트림 몬스터파크, 주간 보스, 화이트 아르크스, 워밍업, 러스티 튜닝, 함박눈은 네 조건 모두 선택하지 않았다.

| 조건 | 주간 사우나 구매 | 새 기본 원천 | 7일째 | 14일째 | 285 도달일 | 시작일 포함 | 같은 구매량 대비 |
|---|---:|---|---|---|---|---:|---|
| 가 | 0시간 | 끔 | 270 · 30.216% | 274 · 26.345% | 2027-02-26 | 72일 | 기준 |
| 가 | 0시간 | 켬 | 270 · 60.514% | 274 · 88.474% | 2027-02-07 | 53일 | 19일 단축 |
| 나 | 48시간 | 끔 | 276 · 89.335% | 280 · 91.563% | 2027-01-05 | 20일 | 기준 |
| 나 | 48시간 | 켬 | 278 · 2.771% | 282 · 4.011% | 2027-01-04 | 19일 | 1일 단축 |

**‘리조트를 쓰면 약 1주, 안 쓰면 약 2주’와의 비교**  주 48시간 구매는 19일로 7일보다 12일 길고, 구매가 없으면 53일로 14일보다 39일 길다. 비교에는 주문에서 정한 VIP 사우나 구매 시간을 썼다. MVP 리조트와 VIP 사우나의 단가가 같다고 확인한 것은 아니다.

- 네 조건 모두 282에서 버닝으로 284에 도달한 날 하이퍼 성장의 비약을 한 번 써서 285에 닿는다. 날짜에는 시작일을 포함한다. 화면에서 ‘며칠 뒤’로 읽는 수는 여기서 하루를 뺀 값이다.
- 285에 닿을 때까지 ‘켬’ 조건의 0시간은 얼어붙은 결정 80개, 혹한의 결정 8개, VIP 부스터 30개를 쓴다. 48시간은 각각 30개, 3개, 15개다. 48시간 조건은 세 번째 지도 기간에 끝난다.
- 입력, 7·14일째, 직전일, 도달일, 아이템 수, 도달일까지의 원천 합계는 [CASES.json](CASES.json)에 있다. `bottleneck`은 기존 방식대로 전체 계산 기간에 가장 많은 EXP를 준 원천이다. 구매 0시간은 몬스터파크, 48시간은 사우나 구매분이다.

## 계산과 입력

- `routine.daily.grandis`는 받기 직전 레벨을 쓴다. 에픽 던전은 260 하이마운틴, 270 앵글러 컴퍼니, 280 악몽선경 순으로 바뀐다. `routine.weekly`에 `epicDungeon`, `extremePark`, `bosses`, `skipWeek`를 둔다. 주간 콘텐츠는 첫날과 목요일에 한 번씩 처리한다. 보스는 지난 퍼스널 미션의 난이도 37개에서 보스별 하나씩 최대 12마리를 고른다. 다른 탭의 격파 기록과 분리했다.
- `owned.frozenCrystal`, `owned.frigidCrystal`, `owned.booster`는 현재 보유분이다. `events.snowRush`는 자동으로 사냥 30분당 9,600마리를 가정한다. 지도별로 누적 2만 마리에서 상자 10개, 3만 마리에서 금고 1개를 추가로 연다. 발굴 성공과 주간 의뢰 수령을 가정한다. 지도별 직접 수량과 이미 받은 지도도 설정할 수 있다. 2월 4~17일은 지도 하나다.
- 결정은 받는 날부터 한 번에 하나씩 100초 간격으로 쓴다. 2월 18일은 한국 시각 02:00 전에 소환을 시작한 경우만 센다. 혹한은 추가 경험치를 붙이지 않는다. 일반 사냥 쿠폰과 결정·부스터의 시간은 따로 잡는다. `current.time`은 기한 당일의 시작 시각이며 생략하면 00:00이다. 화면은 한국 시각을 읽는다.
- `events.whiteArcus`는 누적·이번 주 횟수에서 이어 주 5회와 총 40회를 지킨다. 관측 쿠폰은 별도 선택이다. `events.warmup`은 새 캐릭터가 이미 완료하고 미수령한 미션만 첫날 반영한다. `events.passBoosters`는 아직 받지 않은 무료 패스 부스터, `events.steamEngine`은 콘텐츠별 튜닝을 뜻한다. `routine.daily.desertSnowHours`는 별도 접속 시간이다. 주간 미션 점수는 입력한 만큼만 쓰고 같은 행동으로 점수를 또 주지 않는다.
- 새 계획은 일퀘·에픽·스노우 러시·무료 부스터를 켠다. 새 키가 없는 기존 `expPlan`은 기존 날짜를 보존하도록 네 선택을 꺼서 복원한다. 저장에는 입력만 남긴다. 작은 원천은 막대에서만 ‘그 밖’으로 묶어 8색 안에 표시하고, 하루별 표에는 각 원천을 따로 쓴다.

## 근거의 한계

[조사표 36행](SOURCES.md)에 수치별 적용 구간과 공지 문자 위치, 번들 오프셋, 재사용한 함수를 적었다.

- 260~279 그란디스는 과거 플래너의 일퀘 합계 비율로 환산한 추정치다. 다른 지역 일퀘가 섞였을 수 있다. 279의 약 1,372억에서 280의 그란디스 정수 합 약 1,298억으로 낮아진다. 익스트림 몬스터파크도 285 전에는 비율 환산이다.
- 얼어붙은 결정은 번들이 VIP 부스터와 같은 양으로 취급한 가정을 쓴다. 대표 녹화 지도에는 결정 사용 전후 경험치가 없다. 혹한은 번들의 동레벨 몬스터 기본량 × 800 × 190을 쓰고 다른 보너스를 더하지 않는다.
- 주간 보스는 이번 시즌 지급 근거가 없어 지난 퍼스널 보스 미션의 솔로 보상으로 비교할 때만 선택한다. 러스티 튜닝은 가능한 날 즉시 적용하고 2월 17일에 끝난다고 보았다.
- D.Va 가동·자폭의 1회 EXP와 VIP 버프의 수치·지속 시간은 사본에 없다. 특별 썬데이 날짜와 저금통 고배율 등도 자동으로 넣지 않았다. [NEXT.md](NEXT.md)에 후속 확인 사항만 정리했다.

## 확인 명령과 결과 파일

모든 상대 경로는 작업 폴더 기준이다. 아래 확인은 새 빌드를 포함하지 않는다.

| 완료 항목 | 확인한 명령 | 결과와 경로 |
|---|---|---|
| 1. 조사표 | `Get-FileHash -LiteralPath $notice,$bundle,$map`, `Get-Content -Encoding utf8 -LiteralPath $map`, `node --input-type=module`에서 원문 문자열 대조 | `docs/research/exp-persistent-15/SOURCES.md` 36행. 번들 4개 표 × 40레벨 불일치 0건 |
| 2. 엔진 | `node --input-type=module`로 레벨 12개 × 버닝 2종 × 날짜 5개에서 EXP·재고·총합·최대 기여 원천 확인 | `lib/challengers-exp-plan.mjs`, `lib/challengers-exp-sources.mjs` 120개 조건 5,400일 일치 |
| 3. 엔진 시험 | `node --test tests/challengers-exp-plan.test.mjs tests/challengers-saved.test.mjs tests/challengers-copy.test.mjs` | `tests/challengers-exp-plan.test.mjs` 63건, `tests/challengers-saved.test.mjs` 22건, `tests/challengers-copy.test.mjs` 12건. 총 97/97, 종료 0 |
| 4. 화면·저장·문구 | 아래 원문 대조 명령, `node --max-old-space-size=384 --input-type=module`에서 TypeScript API로 두 TS 파일의 문법·의미 진단, `pnpm.cmd lint` | 사이트 60건 및 원문 2건 추가로 159/159. TS 진단 0건, lint 종료 0. `app/challengers/challengers-planner.tsx`, `app/challengers/use-challengers-input.ts`, `app/challengers/challengers.css`, `lib/challengers-saved.mjs`, `lib/challengers-copy.mjs`, `tests/challengers-site.test.mjs` |
| 5. 대표 질문 | `node --input-type=module`로 네 입력을 재계산해 `assert.deepEqual` 대조. 날짜·7일·14일·직전일·도달일 원량·재고·누계 확인 | `docs/research/exp-persistent-15/CASES.json` 4/4 일치, 화면 표시 2/2 일치 |
| 6. 다음 일·작업 범위 | `git branch --show-current`, `git status --short`, `git diff --check`, `node -e`의 SHA-256 전후 비교 | `docs/research/exp-persistent-15/PROGRESS.md`, `docs/research/exp-persistent-15/NEXT.md`, `docs/research/exp-persistent-15/REPORT.md`. 공백 검사 종료 0, 보호한 9개 파일 변경 0건 |

두 사본을 읽는 조건부 시험은 다음 환경 변수를 지정한다. 외부 접속 없이 문자열과 표만 읽는다.

```powershell
$sourceRoot = 'C:/Users/nms07/AppData/Local/Temp/claude/s/630891685957/scratchpad'
$env:NOTICE_819 = Join-Path $sourceRoot 'notice-819-main.txt'
$env:HARU_15 = Join-Path $sourceRoot 'haru/3tf0xb6d29n8v.js'
node --test tests/challengers-exp-plan.test.mjs tests/challengers-saved.test.mjs tests/challengers-copy.test.mjs tests/challengers-site.test.mjs
```

새 PowerShell에서 네 대표 행을 재현하는 명령이다.

```powershell
@'
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planExp } from "./lib/challengers-exp-plan.mjs";
const cases = JSON.parse(readFileSync("docs/research/exp-persistent-15/CASES.json", "utf8"));
for (const c of cases) {
  const r = planExp(c.input);
  assert.deepEqual(r.reachBy285, c.reachBy285);
  const rows = r.ledger.slice(0, r.reachBy285.days);
  for (const [expected, day] of [[c.day7, rows[6]], [c.day14, rows[13]],
    [c.previous, rows.at(-2)], [c.arrival, rows.at(-1)]]) {
    assert.deepEqual([day.date, day.level, day.exp, Number(day.percent.toFixed(3))],
      [expected.date, expected.level, expected.exp, expected.percent]);
  }
  for (const [key, value] of Object.entries(c.itemCountsToArrival))
    assert.equal(rows.reduce((n, row) => n + (row.used[key] ?? 0), 0), value);
  for (const [key, value] of Object.entries(c.totalsToArrival))
    assert.equal(rows.reduce((n, row) => n + row.sources[key], 0), value);
  assert.equal(r.bottleneck, c.bottleneck);
  console.log(c.input.routine.saunaHoursPerWeek, c.enabled, r.reachBy285);
}
'@ | node --input-type=module
```

### 기존 시험 전후

- `tests/challengers-exp-plan.test.mjs`의 기존 40건은 이전에 `planExp(input)`을 바로 호출했다. 지금은 기존 사례에만 공통 입력으로 그란디스·에픽·스노우 러시·무료 부스터를 끈다. 기존 40건의 날짜·수량·원량 기대값 변경 0건이다. 새 기본값은 별도 시험으로 확인한다. 일반 23건, 사본이 있을 때 2건을 추가했다.
- `tests/challengers-site.test.mjs`의 285 패널 `<details>` 개수는 3개에서 5개로 바꿨다. 주간 보스와 이벤트 보상 목록이 하나씩 늘었다. 새 시험은 5건이다.
- `tests/challengers-saved.test.mjs`에는 7건을 추가했다. 기존 시험 변경은 없다.
- `tests/challengers-copy.test.mjs`에는 2건을 추가했다. 기존 문장·숫자 검사는 그대로다.
- `tests/site.test.mjs`의 404 기대값과 ESLint 설정은 수정하지 않았다.

### 독립 검산과 수정

검증 모델은 `gpt-6.3-astra` high, 구현과 별도 세션이다. 로컬 `node --input-type=module`로 공지·번들 해시와 번들 원표, `lib/exp-tables.ts`의 280 미만 비율을 읽고 독립 계산한 값과 `CASES.json`을 대조했다. 수정 후에는 바뀐 부분만 재확인했다. 아래의 ‘변경’은 해당 사례의 결론과 수치에 미친 영향이다.

| 확인한 사례 | 결과 | 결론 변경 | 수치 변경 |
|---|---|---|---|
| 대표 네 조건 | 날짜·원 EXP·수량·누계 불일치 0건. 일퀘 91회, 주간 13회, 스노우 러시 8지도, 관측 40회 확인 | 아니오 | 아니오 |
| 3/18 01:55, 284에서 120억 부족, VIP 부스터 1개 | 버닝·패스 만료분을 빼서 13,047,543,580 EXP·도달 → 10,300,692,300 EXP·미달. 02:00부터 0개. 날짜와 보너스 96조합 재확인 | 예 | 예 |
| 미래 2주 차 완료가 잘못 저장된 사례 | 12/23 복원 시 미래 표시만 영구 정리. 12/24 재개하면 2/8 → 2/6 도달. 누적 5회와 미지정 필드 보존. 정상·옛 저장 변화 없음 | 예 | 예 |
| 주차·기한 표시 | 2/11 일반 주간만 초기화, 마지막 지도 유지, 관측 36회. 2/18 겨울 행사 가정 문구 제거 | 아니오 | 아니오 |
| 기존 빌드의 /personal 방향 | 전체 시험 성공 판정 불가. 경험치 표 영향 없음 | 예 | 아니오 |

두 결함의 회귀 시험과 관측 주차 누락 시험은 수정 전 0/3건이었다. 수정 후 `node --test --test-name-pattern='3/18 새벽|미래 일과|관측 횟수만' tests/challengers-exp-plan.test.mjs tests/challengers-saved.test.mjs`에서 3/3건 통과했다.

## 도구·검사에서 막힌 부분

- `powershell -NoProfile -Command "[int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)"`가 접근 거부 `0x80041003`로 실패했다. 뒤따른 0은 유효한 여유 메모리 값으로 쓰지 않았다. 주문에 따라 `pnpm.cmd test`·빌드·대량 화면 캡처를 하지 않았다.
- 새 빌드 없이 `package.json`의 시험 파일 16개를 아래처럼 직렬 실행했다. 520건 중 519건 통과, 1건 실패, 종료 1이다. `tests/site.test.mjs:221`에서 `308 !== 404`가 발생했다. 작업 시작 전인 2026-12-17 14:51 UTC의 `dist/server/index.js`를 `node --input-type=module`로 불러 메모리 안의 `Request`와 가짜 ASSETS 응답으로 확인했다. `/personal` 308 → `/personal/` 404, `/challengers` 308 → `/challengers/` 200이었다. 실제 네트워크 요청은 없었다. `next.config.ts`의 내보내기 빌드는 `trailingSlash: true`다. 새 일반 빌드에서도 같은 문제가 생기는지는 미확인이다.
- 첫 `pnpm.cmd lint`는 약 5분 50초 동안 끝나지 않아 해당 실행만 중단했다. React 훅으로 읽힐 만한 내부 함수명 `useFieldItem`을 `spendFieldItem`으로 고쳤다. 지연의 원인으로 단정하지 않는다. 검사 설정은 그대로 두고 재실행해 종료 0을 확인했다.
- 처음 추가한 화면에 금칙어 ‘엔진’과 TSX 한글 주석이 있어 사이트 시험 54/55건이었다. 문구를 ‘러스티 튜닝 보너스 받기’로 고치고 TSX의 주석을 정리해 통과했다. 새 문장 종결 시험에서 기존 `saunaNormalSpeed`의 괄호가 걸려 문구 시험이 11/12건이었다. 두 문장으로 고쳐 12/12건 통과했다. 두 검사를 완화하지 않았다.
- `rg`가 없어 `Select-String`과 Node의 문자열 검색을 사용했다. 기본 PowerShell 인코딩에서 한글이 깨져 `Get-Content -Encoding utf8`로 다시 읽었다. `Get-Date -AsUTC`는 `NamedParameterNotFound`여서 세션 시계의 UTC와 한국 시각을 사용했다. 다른 Node 프로세스의 `StartTime` 조회는 일부 `Access is denied`였으며 실행한 lint 세션만 확인했다.
- Git은 `warning: unable to access 'C:\Users\nms07/.config/git/ignore': Permission denied`를 두 번 출력했지만 상태 명령은 0으로 끝났다. 전역 설정을 건드리지 않았다. 이 세션에는 `account/rateLimits/read`가 없고 웹 금지에 따라 코로드 사용량 조회도 하지 않았다.
- 검증 세션의 첫 별도 계산에서 표의 끝을 잘못 잡아 `TypeError: Cannot mix BigInt and other types`가 발생했다. 각 표의 끝을 구분해 다시 대조했다. 이후 독립 검산에서는 4개 사례가 모두 일치했다.

```powershell
$files = ((Get-Content -Raw -Encoding utf8 -LiteralPath 'package.json' | ConvertFrom-Json).scripts.test -split 'node --test ')[1].Split(' ')
node --test --test-concurrency=1 $files
```

## Claude가 다듬을 문구 초안

`lib/challengers-copy.mjs`에서 `node --input-type=module`로 `Object.keys(copy)`와 `Object.keys(expAssumptions)`를 확인했다. 새 `copy` 최상위 키는 45개, 새 `expAssumptions` 키는 21개다. 기존 `copy.expNoRoutine`, `copy.expPctHelp`, `copy.expExtraHelp`, `expAssumptions.saunaNormalSpeed`도 다듬었다. `copy.expShort`에는 아래 8개 키를 추가했다.

| 묶음 | 키 |
|---|---|
| 일퀘·주간과 패스 안내 | `expPointHelp`, `expRoutines`, `expGrandis`, `expEpic`, `expExtreme`, `expRegion`, `expDungeon`, `expWeeklyDone`, `expBosses`, `expBossHelp`, `expBossEstimate`, `expBossTotal` |
| 이벤트와 스노우 러시 | `expEvents`, `expPassBoosters`, `expEventCount`, `expSnowRush`, `expSnowAuto`, `expLastMap`, `expSnowManual`, `expSnowDone`, `expWeeklyFrozen`, `expWeeklyFrigid`, `expSnowEstimate`, `expSteam`, `expSteamHelp` |
| 관측·워밍업·함박눈 | `expWhite`, `expWhiteHelp`, `expObservations`, `expObservationsWeek`, `expWhiteCoupons`, `expWarmup`, `expWarmupReward`, `expWarmupHelp`, `expWarmupMissions`, `expDesertSnow`, `expWinterEnded` |
| 가방과 원천 표시 | `expStockHelp`, `expCrystalHelp`, `expCrystalExpired`, `expFieldItems`, `expAddedNames`, `expOther`, `expOtherDetails`, `expObservation`, `expEventMissing` |
| `copy.expFieldItems` 하위 | `frozenCrystal`, `frigidCrystal`, `booster` |
| `copy.expWarmupMissions` 하위 | `created`, `fifth`, `level250`, `sixth`, `vellum`, `lucid` |
| `copy.expAddedNames` 및 기존 `copy.expShort`에 추가한 하위 키 | `grandis`, `epicDungeon`, `extremePark`, `bosses`, `frozenCrystal`, `frigidCrystal`, `booster`, `desertSnow` |
| `expAssumptions` 일퀘·주간 | `dailyAndWeeklyOrder`, `earlyGrandisEstimate`, `weeklyOnFirstDayThenThursday`, `weeklyAlreadyDone`, `highestFreeDungeon`, `earlyExtremeEstimate`, `personalBossEstimate` |
| `expAssumptions` 결정·부스터 | `separateFieldItems`, `frozenLikeBooster`, `frigidNoBonuses`, `crystalExpiry`, `freePassBoosters`, `manualSnowRush`, `automaticSnowRush`, `lastSnowMap`, `snowAlreadyDone` |
| `expAssumptions` 이벤트 | `steamTuning`, `whiteArcusProgress`, `observationCoupons`, `warmupSelected`, `desertSnowSeparate` |

## 작업 파일과 기존 변경 구분

기존 10개 파일 수정, 계산 보조 모듈 1개와 문서 폴더의 5개 파일을 추가했다. 실제 작업 파일은 위 확인표에 모두 적었다. 작업 전후 SHA-256이 같은 9개는 `lib/exp-tables.ts`, `lib/main-planner.mjs`, `lib/personal-data.mjs`, `app/personal-planner.tsx`, `app/daily-experience.tsx`, `app/items-panel.tsx`, `lib/challengers-s5-data.mjs`, `package.json`, `pnpm-lock.yaml`이다.

아래는 `git status --short`의 표준 출력 그대로다. 이 주문 이전부터 있던 수정과 미추적 파일도 함께 보인다. 상태 목록에 새로 나타난 경로는 `docs/research/exp-persistent-15/`와 `lib/challengers-exp-sources.mjs`다.

```text
 M lib/exp-tables.ts
 M package.json
 M tests/booster-zero-fixture.json
 M tests/detective-legacy-fixture.json
 M tests/exp-tables.test.mjs
 M tests/late-buy-fixture.json
 M tests/main-planner.test.mjs
 M tests/no-booster-magnifier-fixture.json
 M tests/pre-october-fixture.json
 M tests/site.test.mjs
?? app/challengers/
?? docs/research/challengers-exp-plan-11.md
?? docs/research/challengers-exp-plan-12.md
?? docs/research/challengers-exp-plan-14.md
?? docs/research/challengers-exp-screen-13.md
?? docs/research/challengers-s5-copy-numbers-9.md
?? docs/research/challengers-s5-engine-1.md
?? docs/research/challengers-s5-fix-3.md
?? docs/research/challengers-s5-fix-4.md
?? docs/research/challengers-s5-fix-5.md
?? docs/research/challengers-s5-newbie-review.md
?? docs/research/challengers-s5-notice-crosscheck.md
?? docs/research/challengers-s5-route-6.md
?? docs/research/challengers-s5-route-7.md
?? docs/research/challengers-s5-route-8.md
?? docs/research/challengers-s5-ui-2.md
?? docs/research/exp-1217-blueberry-sauna-10.md
?? docs/research/exp-persistent-15/
?? lib/challengers-calendar.mjs
?? lib/challengers-copy.mjs
?? lib/challengers-exp-plan.mjs
?? lib/challengers-exp-sources.mjs
?? lib/challengers-growth.mjs
?? lib/challengers-s5-data.mjs
?? lib/challengers-saved.mjs
?? lib/challengers-score.mjs
?? tests/challengers-calendar.test.mjs
?? tests/challengers-copy.test.mjs
?? tests/challengers-data.test.mjs
?? tests/challengers-exp-plan.test.mjs
?? tests/challengers-growth.test.mjs
?? tests/challengers-saved.test.mjs
?? tests/challengers-score.test.mjs
?? tests/challengers-site.test.mjs
?? tests/exp-blueberry.test.mjs
?? tests/fixtures/haru-exp-2026-12-17.json
```
