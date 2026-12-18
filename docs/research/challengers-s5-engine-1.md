① 못 한 것·건너뛴 것·대신 한 것 — `pnpm lint`와 빌드 포함 `pnpm test` 미실행. 새 시험과 지정한 빌드 전 기존 시험 275개만 통과했다. 전체 통과 판정은 보류한다.  
② 고장 났거나 못 쓴 도구 — PowerShell이 `pnpm -v`의 `pnpm.ps1`을 차단했다(`PSSecurityException / UnauthorizedAccess`). 메모리 조회가 `0x80041003`으로 거부됐고 권한 요청도 `Rejected("approval request failed")`로 실패했다. Git 전역 ignore 읽기 경고와 최초 한글 출력 인코딩 문제는 아래에 기록했다.  
③ 주문과 다르게 한 것 — 없음. 미실행 검사는 ①에 적었다.

# 챌린저스 월드 시즌 5 계산 엔진 1차

기준은 `C:\dev\worktrees\challengers-s5`의 `claude/challengers-s5`, `9d1f1f7`이다. 아래 경로와 명령은 이 폴더 기준이다. 본섭 대조 전 규칙은 `tw-1.2.209`다.

## 실행 결과와 변경 범위

| 결과 파일 | 검사 명령 | 결과 |
|---|---|---|
| `lib/challengers-s5-data.mjs`, `tests/challengers-data.test.mjs` | `node --test tests/challengers-data.test.mjs` | 4개 통과. 맨 아래 원문 대조 131/131 |
| `lib/challengers-score.mjs`, `tests/challengers-score.test.mjs` | `node --test tests/challengers-score.test.mjs` | 9개 통과 |
| `lib/challengers-calendar.mjs`, `tests/challengers-calendar.test.mjs` | `node --test tests/challengers-calendar.test.mjs` | 5개 통과 |
| `lib/challengers-growth.mjs`, `tests/challengers-growth.test.mjs` | `node --test tests/challengers-growth.test.mjs` | 9개 통과 |
| `lib/challengers-saved.mjs`, `tests/challengers-saved.test.mjs` | `node --test tests/challengers-saved.test.mjs` | 6개 통과 |
| `package.json` | `git diff -- package.json`, `git diff --numstat`, `git diff --check` | test 한 줄에 새 파일 5개 추가. 1줄 추가, 1줄 삭제 |
| `tests/main-planner.test.mjs`, `tests/exp-tables.test.mjs` | `node --test tests/main-planner.test.mjs tests/exp-tables.test.mjs` | 210개 통과 |
| `tests/site.test.mjs` | `node --test --test-skip-pattern='^서버 렌더 첫 화면\|^서버는 /personal' tests/site.test.mjs` | 32개 통과. 빌드 산출물 `dist/server/index.js`가 필요한 두 건 제외 |
| `docs/research/challengers-s5-engine-1.md` | `Get-Content -Encoding UTF8 docs/research/challengers-s5-engine-1.md`, `git status --short --branch`, `git rev-parse --short HEAD` | 보고서와 변경 목록, 기준 브랜치 확인 |

결과는 콘솔에서 확인했다. 별도 로그 파일을 만들지 않았다. 새 시험을 함께 실행한 명령은 다음과 같다.

```powershell
node --test tests/challengers-data.test.mjs tests/challengers-score.test.mjs tests/challengers-calendar.test.mjs tests/challengers-growth.test.mjs tests/challengers-saved.test.mjs
```

- 새 시험 33개와 기존 242개가 통과했다. 재실행은 합계에서 제외했다. `$env:TZ="America/Los_Angeles"`에서 `node --test tests/challengers-calendar.test.mjs tests/challengers-growth.test.mjs` 14개, `$env:TZ="Asia/Seoul"`에서 새 시험 전체 33개를 확인했다.
- `lib/challengers-score.mjs`의 소수 변환은 `node --input-type=module -e "import assert from 'node:assert/strict'; import {expUnits} from './lib/challengers-score.mjs';for(let i=0;i<100000;i++)assert.equal(expUnits(i/1000),i)"`로 100,000개를 확인했다.
- 시험 수정 — `tests/challengers-growth.test.mjs`의 초기 경계 사례에서 `999 !== 1000`이 나왔다. 현재 0.001%에서 하루 0.001%를 얻으면 1%까지는 999일이다. 1,000일과 1,001일을 검사하도록 목표를 1.001%와 1.002%로 바로잡았다. `([datetime]'2026-12-31').AddDays(1000)` 결과도 2029-09-26이다. **시험 입력 수치 변경 예, 엔진 결론 변경 아니오.**
- 회귀 시험 추가 — 실제 표 280·285·286·293레벨에서 하루 평균 반환값의 소수 오차를 발견했다. 예를 들어 280에서 33,647,601,750,165.004가 나왔다. 정수 몫과 나머지로 분리해 33,647,601,750,165로 바로잡고 260~298의 한 레벨 증가 전부를 검사했다. **반환 수치 변경 예, 도달일 변경 아니오.**
- 기존 시험과 기존 엔진, 화면, 라우트, 공개 자산은 수정하지 않았다. 커밋·push·배포·브랜치 전환·stash를 하지 않았다.

## 실행하지 못한 검사

- `pnpm -v`에서 `C:\Users\nms07\AppData\Roaming\npm\pnpm.ps1`이 차단됐다. `Get-Command pnpm.cmd`로 실행 파일의 존재만 확인했고 사용 여부를 요청했다. 실행 정책은 유지했다.
- `powershell -NoProfile -Command "[int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)"`가 액세스 거부로 실패했다. 오류와 함께 나온 0은 측정값으로 사용하지 않았다. 같은 명령의 권한 요청도 실패해 Node 메모리 조회 허용 여부를 요청했다. 빌드 전 4,000MB 기준을 확인하지 못했다. 전체 `pnpm test` 실행 횟수는 0회다. **검증 결론에 영향 예, 계산 수치 변경 아니오.**
- `git status`는 `C:\Users\nms07/.config/git/ignore: Permission denied` 경고와 함께 브랜치와 작업 파일 목록을 반환했다. 최초 `Get-Content`에서 한글이 깨져 `-Encoding UTF8`로 다시 읽었다. **계산 결론·수치 변경 아니오.**

## 계산 판단

- 공지 368행은 하위 난이도 완료를 인정한다. 보상도 주는지는 미확정이다. `lowerDifficulty` 기본값 `include`는 하위 보상을 포함하고 `highestOnly`는 보스마다 최고 한 행만 지급한다고 가정한다. 완료 ID와 보상 합계는 별도다. 직접 체크한 ID만 저장한다. 힐데 상위 난이도는 양쪽에서 하위 조건을 충족한다. 랭킹 진입까지만 판정한다.
- 두 가정의 전체 보스 보상은 각각 159,700점·51,000코인·상급 620개와 115,900점·38,200코인·상급 500개다. 278레벨 13,200점에서 하드 스우를 잡으면 각각 15,100점과 14,700점이다. **골드 판정·수치 변경 예.**
- 레벨은 51,900점·36,000코인, 시즌은 15,400코인, 주간은 최대 19,500코인이다. 하위 합산 가정의 전체 일반 코인은 121,900개다. 상점 구매와 점검 시각은 계산하지 않는다.
- 제외 판정은 매번 원래 체크 목록에서 한 행씩 뺀다. 여러 건을 함께 빼려면 목록을 갱신해 다시 호출한다. `allUnneededNow`는 현재 레벨로 충분한 경우다. `levelOnlyTarget`은 앞으로 레벨만으로 충족할 수 있는 최소 위치다. 기간 안에 닿는지는 성장 예측에서 따로 확인한다.
- 날짜는 KST 날짜 문자열이다. 패스는 보충한 주차에 표시한다. 직접 완료가 우선이며 같은 주의 중복은 한 번만 센다. 마지막 주는 이후에 보충할 기회가 없다. 시즌 전후 구매 가능 횟수는 0이다.
- 성장 입력은 표가 있는 260~299만 받는다. 점수 입력은 1~299다. 경험치 소수 넷째 자리부터 버리고 100%는 거절한다. 속도는 두 시점 사이 경험치를 레벨별로 더하고 관측 일수로 나눈다. 일별 도달 판정은 1/100,000 경험치 단위 정수와 관측 일수로 비교한다. 하루 평균 3레벨 이상은 경고만 한다. 현재 목표를 넘겼으면 0일, 1,000일을 초과하면 탐색 마지막 날짜를 돌려준다.
- 일과는 하루 시작 레벨과 같은 레벨 몬스터를 가정한다. `monsterParkRawForLevel`과 240리젠 × 40마리 × `MOB_BASE_EXP[level]` × `huntLevelFactor(0)`를 쓴다. 몬파는 기존 입력 범위 0~7판, 사냥은 하루 0~48개 반시간 단위다. 실측 속도와 합산하지 않는다. `noWorldMultiplier`, `noDoping`, `noWeeklyContent`, `noBurningBeyondMax`를 항상 반환한다. 270레벨 10%에서 280까지 몬파 7판과 사냥 1시간을 적용한 179일은 참고용 재현값이다. **누락 효과에 따라 예상일이 달라질 수 있음 예.**
- 저장 기본값은 260레벨 0%, 브론즈, 속도 모드, 전날 260레벨 0%, 일과와 체크 0건이다. 이전 규칙 버전의 유효한 입력은 살리고 현재 버전으로 갱신한다. 잘못된 값은 항목별로 복구한다. 절대 날짜가 유효하면 상대 일수보다 우선한다. 저장소 접근은 호출부에서 처리한다.

## 2차 공개 인터페이스

`lib/challengers-s5-data.mjs`의 상수는 `RULES_VERSION`, `LEVEL_MISSIONS`, `BOSS_MISSIONS`, `SEASON_MISSIONS`, `TIERS`, `WEEKLY`, `MISSION_START`, `MISSION_END`, `GROWTH_END`, `LEAPS`다. 보스 ID는 `lotus.hard`와 같은 `boss.difficulty` 형식이다. 목표 ID는 `bronze, silver, gold, platinum, emerald, sapphire, diamond, master, grandmaster, ranking`이다.

| 모듈 | 이름과 인자 | 반환 |
|---|---|---|
| score | `expUnits(exp)` | 0~99999 정수 또는 `null` |
| score | `levelScore(level, exp=0)` | `{points, coins}` |
| score | `bossScore(bossClears=[], {lowerDifficulty}={})` | `{points, coins, advCoins, completedIds, totals:{include,highestOnly}, assumptionMatters}` |
| score | `scoreGoal({character, goal, bossClears, lowerDifficulty})` | `{level, boss, total, remaining, hildeMet, status, assumptionMatters}`. 상태는 `reached`, `scoreOnly`, `needMore` |
| score | `levelTargets()` | 티어별 `{id, target, bossPoints}` 배열. 불가능하면 target은 null |
| score | `omissions(scoreGoal과 같은 입력)` | `{checks:[{id,total,margin,hildeMet,canSkip}], allUnneededNow, levelOnlyTarget, seasonPoints, weeklyPoints}` |
| score | `coinTotals({character, bossClears, lowerDifficulty, seasonDone, weeklyDone, passUsed})` | `{level,boss,season,weekly,total,advCoins}`. 주간 인자는 횟수 |
| calendar | `dayNumber(date)`, `addDays(date, days)` | UTC 정수 일수 또는 null, 이동한 날짜 문자열 |
| calendar | `weekOf(date)`, `weekRange(week)` | 시즌 전 0, 시즌 중 1~13, 종료 후 14. 범위는 `{start,end}` 또는 null |
| calendar | `weeklyRewards(weeklyDone, passUsed)` | `{completed,coins}` |
| calendar | `weeklyProgress(date, weeks={})` | `{week,weeklyDone,passUsed,missed,available,completed,coins}`. 두 횟수를 coinTotals에 전달 |
| growth | `predictSpeed({previous,current,target}, required?)` | `{dailyExp,warnings,date,days,unreachableBy}` 또는 `{error}` |
| growth | `predictRoutine({current,target,parkRuns,huntHalfHours}, required?)` | `{date,days,unreachableBy}` 또는 `{error}`에 항상 `{approximate:true,warnings}` 추가 |
| saved | `merge(saved?)`, `parse(text)` | `{character,goal,speed,routine,bossClears,seasonDone,weeks,rulesVersion}` |
| saved | `serialize(input)` | 정리한 입력 JSON 문자열. `SAVED_INPUT_KEY`는 `maple-challengers-s5-v1` |

`character`와 `target`은 `{level,exp}`, `previous`와 `current`는 여기에 `date`를 더한다. `required(level)`의 기본값은 `itemConversionRequiredExperience`다. 성장 오류는 `swapped`, `noProgress`, `invalidPosition`, `invalidDate`, `invalidRoutine`이고 속도 경고는 `suspiciousSpeed`다. 잘못된 점수·주차 계산 입력은 RangeError가 날 수 있다. `bossClears`는 점수 계산 시 ID 또는 `{boss,difficulty}` 배열이며 저장 시 ID 배열이다.

## 원문 대조 재현

원문 파서의 파일 출력만 메모리로 받아서 제공된 JSON과 비교했다. 이어서 코드의 열을 원래 표 형식으로 되돌려 행 순서와 값을 대조했다. 일정은 공지 113행 이후, 티어와 주간 보상은 212행 이후를 사실표와 함께 읽었다.

```powershell
$notes='C:\Users\nms07\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\side-session-notes\local_a10ee10a-700b-48e1-b855-1d8cc8a6dfea'
$src='C:\Users\nms07\OneDrive\문서\New project\kiraki-youtube-team\projects\2026-12-12_testworld-1.2.209-release\source\tw-211.md'
[Console]::OutputEncoding=[System.Text.Encoding]::UTF8
$PSDefaultParameterValues['Get-Content:Encoding']='utf8'
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
@'
import fs from "node:fs";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {LEVEL_MISSIONS as levels,BOSS_MISSIONS as bosses,SEASON_MISSIONS as season} from "./lib/challengers-s5-data.mjs";
const [notes,source] = process.argv.slice(2);
const json = JSON.parse(fs.readFileSync(notes+"/season5-missions-tw211.json","utf8"));
const write = fs.writeFileSync;
let parsed;
fs.writeFileSync=(_,text)=>{parsed=JSON.parse(text)};
process.argv[2]=source;
await import(pathToFileURL(notes+"/season5-parse-tw211.mjs"));
fs.writeFileSync=write;
assert.deepEqual(parsed,json);
const names=[...new Set(json.boss.map(row=>row.boss))];
const ids="zakum magnus vellum papulatus lotus damien slime lucid will dusk verusHilla darknell blackMage seren kalos adversary kaling bellona brilliantOmen mayrin hilde".split(" ");
const diff={easy:"이지",normal:"노멀",hard:"하드",chaos:"카오스",extreme:"익스트림"};
assert.deepEqual(levels.map(({level,exp,points,coins})=>({
  label:String(level)+(exp?" (경험치 "+exp+"%)":""),points,coins
})),json.level);
assert.deepEqual(bosses.map(({boss,difficulty,points,coins,advCoins})=>({
  boss:names[ids.indexOf(boss)],difficulty:diff[difficulty],points,coins,advCoins
})),json.boss);
assert.deepEqual(season.map(({category,mission,coins})=>({category,mission,coins})),json.season);
console.log("notice -> JSON -> module: 131/131");
'@ | node --input-type=module - "$notes" "$src"
```
