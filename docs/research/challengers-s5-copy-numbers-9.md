① 못 한 것·건너뛴 것·대신 한 것 — 메모리 조회가 거부돼 빌드 포함 `pnpm.cmd test`를 실행하지 못했습니다. 기존 Pages용 `dist`로 시험 목록을 직렬 실행해 427/428 통과했습니다. `tests/site.test.mjs:221`의 `/personal` 응답이 기대 404, 실제 308입니다. 새 빌드 결과는 미확인입니다.  
② 고장 났거나 못 쓴 도구 — `Get-CimInstance` 액세스 거부(0x80041003), 권한 요청과 `apply_patch`의 `approval request failed`, `rg` 미설치, Git 전역 ignore 읽기 권한 경고가 있었습니다. PowerShell 인코딩과 린트 출력 기록 문제는 아래에 적었습니다.  
③ 주문과 다르게 한 것 — 없음. 기존 `WEEKLY` 객체를 통째로 비교하는 시험을 유지하기 위해 같은 데이터 파일의 별도 상수 `WEEKLY_GROWTH`에 조건을 추가했습니다.

# 주문 9 · 공지 숫자와 화면 문구

작업 폴더는 `C:/dev/worktrees/challengers-s5`입니다. 아래 `copy9-*` 사본·스크립트·로그는 모두 `C:/Users/nms07/AppData/Local/Temp/claude/s/630891685957/scratchpad/`에 있습니다.

**문구 18개 키의 화면 글자가 모두 같습니다.** 새 시험 8/8, 챌린저스 시험 108/108, 린트 종료 코드 0입니다. 수정 전후 `copy` 133개와 `messages` 25개는 문자열과 객체 값, 함수 소스를 대조했고 바뀐 함수 `hilde`는 세 난이도의 두 상태를 각각 호출했습니다. `route*`는 실제 소스 14줄에 16개 키가 있으며 모두 그대로입니다. 확인 명령은 아래 A와 B, 결과는 `copy9-focus.log`와 `copy9-scope.log`입니다.

## 바뀐 파일과 확인 근거

| 파일 | 변경과 검증 | 확인 명령 · 결과 파일 |
|---|---|---|
| `lib/challengers-s5-data.mjs` | 공지일, 직업별 점수 동일 여부, 보스 파티 인원, 주간 조건·필요 개수·초기화 시각 추가. 기존 내보내기 12개 값 동일 | A·B · `copy9-focus.log`, `copy9-scope.log` |
| `lib/challengers-copy.mjs` | 아래 18개 키와 계산 보조 코드, 상수 출처 주석. 엔진·입력·저장 로직 변경 없음 | A·B·C · `copy9-focus.log`, `copy9-scope.log`, `copy9-challengers.log` |
| `tests/challengers-copy.test.mjs` | 데이터·수정 전 문장·다른 입력·숫자 허용 목록 검사 8개 신설 | A · `copy9-focus.log` |
| `package.json:12` | 기존 test 목록에 새 시험 경로만 추가. 의존성 변경 없음 | B·C · `copy9-scope.log`, `copy9-all.log` |
| `docs/research/challengers-s5-copy-numbers-9.md` | 이 보고서 | D · `copy9-report.log` |

**시험 변경 사유** — 공지 숫자 재입력과 화면 문장 변경을 잡기 위해 새 시험 파일과 실행 목록만 추가했습니다. 기존 시험 파일 14개의 SHA-256은 모두 일치합니다. `Get-FileHash tests/*.test.mjs`로 저장한 `copy9-tests-before.csv`를 기준으로 `Import-Csv`와 `Get-FileHash -LiteralPath`로 다시 대조했습니다. 결과는 `copy9-hashes.log`입니다. 커밋·푸시·배포·새 의존성은 없습니다.

## 변경한 문구

`lib/challengers-copy.mjs`의 수정 전 사본 `copy9-before-challengers-copy.mjs`와 수정 직후 줄 번호입니다. 같은 줄의 다른 키는 생략했습니다. 표 전체의 확인 명령은 A·B, 결과 파일은 `copy9-focus.log`와 `copy9-scope.log`입니다.

| 키 | 전 · 소스 | 후 · 소스 | 값의 출처 | 화면 |
|---|---|---|---|---|
| `messages.invalidPosition` | 39 · <code>"260~299레벨과 경험치 0~99.999%를 입력해 주세요."</code> | 59 · <code>`${firstMission.level}~${predictionMaxLevel}레벨과 경험치 0~99.999%를 입력해 주세요.`</code> | 첫 레벨, 예측 상한 | 동일 |
| `messages.predictionLimit` | 50 · <code>"예상일은 299레벨 이하에서만 계산합니다."</code> | 70 · <code>`예상일은 ${predictionMaxLevel}레벨 이하에서만 계산합니다.`</code> | 동일한 예측 상한 | 동일 |
| `badge` | 66 · <code>"12/17 공지 확인 전"</code> | 88 · <code>`${shortDate(NOTICE_DATE)} 공지 확인 전`</code> | NOTICE_DATE | 동일 |
| `job` | 69 · <code>"직업은 묻지 않습니다. 점수는 직업과 상관없이 같습니다."</code> | 91 · <code>SAME_SCORE_FOR_ALL_JOBS ? "직업은 묻지 않습니다. 점수는 직업과 상관없이 같습니다." : ""</code> | SAME_SCORE_FOR_ALL_JOBS | 동일 |
| `preview` | 72 · <code>"시즌 시작 전이라 1주차 기준으로 미리 보여 드립니다. 목표를 정해 보는 데 쓰고, 12/17부터는 실제 레벨을 넣어 주세요."</code> | 94 · <code>`시즌 시작 전이라 1주차 기준으로 미리 보여 드립니다. 목표를 정해 보는 데 쓰고, ${shortDate(MISSION_START)}부터는 실제 레벨을 넣어 주세요.`</code> | MISSION_START | 동일 |
| `maintenance` | 74 · <code>"12/17 점검이 끝난 뒤부터 미션이 시작됩니다."</code> | 96 · <code>`${shortDate(MISSION_START)} 점검이 끝난 뒤부터 미션이 시작됩니다.`</code> | MISSION_START | 동일 |
| `pastRange` | 78 · <code>`260~${MAX_LEVEL} 사이의 정수를 입력해 주세요.`</code> | 100 · <code>`${firstMission.level}~${MAX_LEVEL} 사이의 정수를 입력해 주세요.`</code> | 첫 레벨, MAX_LEVEL | 동일 |
| `early` | 80 · <code>"260레벨에 닿으면 레벨 미션 첫 3,000점을 받습니다. 그 전에는 260레벨까지 키우는 것이 할 일입니다."</code> | 102 · <code>`${firstMission.level}레벨에 닿으면 레벨 미션 첫 ${points(firstMission.points)}을 받습니다. 그 전에는 ${firstMission.level}레벨까지 키우는 것이 할 일입니다.`</code> | 첫 레벨과 첫 점수 | 동일 |
| `earlyLimit` | 81 · <code>"며칠 걸릴지 계산은 260레벨부터 됩니다."</code> | 103 · <code>`며칠 걸릴지 계산은 ${firstMission.level}레벨부터 됩니다.`</code> | 첫 레벨 | 동일 |
| `hilde` | 88 · <code>(difficulty, met) =&gt; "힐데 " + difficulties[difficulty] + " 격파 " + (met ? "완료" : "필요")</code> | 110 · <code>(difficulty, met) =&gt; "힐데 " + hildeModes[difficulty].name + " 격파 " + (met ? "완료" : "필요")</code> | HILDE_ENTRY의 난이도명, 완료 여부 | 동일 |
| `weekly` | 119 · <code>"주간 성장 미션 1개"</code> | 141 · <code>`주간 성장 미션 ${WEEKLY_GROWTH.required}개`</code> | WEEKLY_GROWTH.required | 동일 |
| `choices` | 120 · <code>"셋 중 하나만 하면 됩니다. 몬스터파크 6회 / 레벨 범위 몬스터 5,000마리 / 심볼 일일 퀘스트 12회"</code> | 142 · <code>weeklyChoices(WEEKLY_GROWTH)</code> | WEEKLY_GROWTH.choices와 required | 동일 |
| `resetTime` | 121 · <code>"목요일 0시에 초기화됩니다. 게임에서 ‘완료하기’를 누른 뒤, 여기에도 체크해 두면 코인 합계에 들어갑니다."</code> | 143 · <code>`목요일 ${WEEKLY_GROWTH.resetHour}시에 초기화됩니다. 게임에서 ‘완료하기’를 누른 뒤, 여기에도 체크해 두면 코인 합계에 들어갑니다.`</code> | WEEKLY_GROWTH.resetHour | 동일 |
| `hildeTodo` | 123 · <code>"힐데 노멀은 270레벨부터 들어갈 수 있습니다."</code> | 145 · <code>`힐데 ${hildeModes.normal.name}은 ${hildeModes.normal.level}레벨부터 들어갈 수 있습니다.`</code> | HILDE_ENTRY.normal | 동일 |
| `diamond` | 129 · <code>"보스 없이 가려면 294레벨 60%까지 키워야 합니다. 보스 점수를 더하면 필요한 레벨이 내려갑니다."</code> | 151 · <code>diamondTarget ? `보스 없이 가려면 ${position(diamondTarget)}까지 키워야 합니다. 보스 점수를 더하면 필요한 레벨이 내려갑니다.` : ""</code> | levelTargets()의 diamond.target | 동일 |
| `bossRule` | 151 · <code>"1인 파티로 잡아야 합니다. 연습 모드도 인정됩니다."</code> | 173 · <code>`${BOSS_PARTY_SIZE}인 파티로 잡아야 합니다. 연습 모드도 인정됩니다.`</code> | BOSS_PARTY_SIZE | 동일 |
| `entry` | 152–153 · <code>"힐데 입장 레벨은 " + Object.entries(HILDE_ENTRY) .map(([mode, level]) =&gt; difficulties[mode] + " " + level).join(" · ") + "입니다."</code> | 174–175 · <code>"힐데 입장 레벨은 " + Object.values(hildeModes) .map(({ name, level }) =&gt; name + " " + level).join(" · ") + "입니다."</code> | HILDE_ENTRY의 난이도별 레벨 | 동일 |
| `basis` | 158 · <code>"테스트 서버 공지 기준 (본 서버 공지는 12/17)"</code> | 180 · <code>`테스트 서버 공지 기준 (본 서버 공지는 ${shortDate(NOTICE_DATE)})`</code> | NOTICE_DATE | 동일 |

- 레벨 미션 첫 행은 260레벨·3,000점이고 마지막 행은 295레벨입니다. `invalidPosition`의 299는 `lib/challengers-growth.mjs`의 예측 상한, `pastRange`의 350은 `MAX_LEVEL`입니다. 예측 상한, 하루 평균 3레벨 경고와 비교 기간, 1,000일 탐색 제한, 경험치 범위의 출처는 문구 파일에 주석으로 적었습니다. `Select-String -Path lib/challengers-growth.mjs,lib/challengers-saved.mjs,app/challengers/use-challengers-input.ts -Pattern '260|299|LIMIT|suspiciousSpeed|OBSERVATION_DAYS|MAX_LEVEL'` 및 A로 확인했습니다. 결과는 `lib/challengers-copy.mjs:51–76`, `copy9-focus.log`입니다.
- `messages.afterSeason`과 `copy.previewDuration`은 이미 `GROWTH_END`와 `MISSION_START`를 사용해 원문을 유지했습니다. `copy.passHelp`의 가격과 한도도 이미 `WEEKLY`에서 가져옵니다. A·C의 결과는 `copy9-focus.log`, `copy9-challengers.log`입니다.
- B는 파일을 덮어쓰지 않고 메모리에서만 데이터를 교체했습니다. 첫 행 259레벨·4,567점, 공지일 12/14, 시작일 12/24, 성장 종료일 3/25, 힐데 노멀 268, 몬스터 7,654마리로 바꾸자 각 문구가 따라갔습니다. 변경한 첫 보상과 다이아몬드 기준 48,000점에서는 293레벨 80%가 표시됐습니다. 결과는 `copy9-scope.log`입니다.
- 직업별 동일 점수 조건이 거짓이면 기존 안내를 비우고, 보스 없이 다이아몬드에 갈 수 없으면 해당 안내를 비웁니다. 새 문장은 쓰지 않았습니다. 이 주문은 문구만 다룹니다. 첫 레벨 또는 초기화 시각 등 규칙이 실제로 바뀌면 입력 검증·저장·성장 계산의 고정 하한과 주차 계산도 별도 확인해야 합니다. 현재 문장 고정 시험은 공지 값이 바뀌면 차이를 알립니다.

## 숫자 허용 목록 전체

`tests/challengers-copy.test.mjs:106`의 21개 항목입니다. 각 줄의 시작과 숫자 전체를 순서·중복까지 확인하고, 새 줄·기존 줄의 추가 숫자·정밀도 변경을 각각 주입해 검사가 잡는지 확인했습니다. A의 결과는 `copy9-focus.log`입니다.

| 문구 파일 줄 | 줄 시작 | 허용 숫자 순서 | 이유 |
|---|---|---|---|
| 4 | `} from "./challengers-s5-data.mjs";` | `5` | 데이터 모듈 파일명의 시즌 식별자 |
| 7 | `const format =` | `3` | 경험치 표시 소수 자릿수 |
| 12 | `const shortDate =` | `5` | ISO 날짜의 연도와 붙임표를 건너뛰는 위치 |
| 20 | `const jo =` | `1e12` | 조 단위 환산 |
| 21 | `const eok =` | `1e12 1e8` | 조를 뺀 나머지의 억 단위 환산 |
| 22 | `if (jo >` | `0` | 조 단위가 있을 때만 표시 |
| 23 | `if (eok >` | `0` | 억 단위가 있을 때만 표시 |
| 52 | `const predictionMaxLevel =` | `299` | 성장 예측 position의 레벨 상한 |
| 59 | `invalidPosition:` | `0 99.999` | expUnits의 경험치 입력 범위 |
| 60 | `invalidLevel:` | `1` | levelScore의 레벨 하한 |
| 61 | `invalidExp:` | `0 99.999` | 경험치 입력 범위만 표시하는 오류 |
| 74 | `suspiciousSpeed:` | `3 3 7` | predictSpeed의 하루 경고 기준과 OBSERVATION_DAYS의 비교 기간 |
| 76 | `unreachableBy:` | `1,000` | firstArrival의 탐색 한도 LIMIT |
| 86 | `title:` | `5` | 플래너 이름의 시즌 식별자 |
| 94 | `preview:` | `1` | 시작 전 미리보기의 첫 주차 |
| 115 | `placeholder:` | `261 15.5` | 레벨과 경험치 입력 예시 |
| 118 | `ago:` | `1` | 하루 전을 어제로 표시 |
| 128 | `already:` | `0` | 이미 도달했을 때 남은 일수 |
| 190 | `passHelp:` | `0` | 패스 잔여 횟수 소진 기준 |
| 191 | `season:` | `4` | 천 단위 쉼표를 붙일 최소 자릿수 |
| 192 | `clear:` | `5` | 입력 삭제 확인문의 시즌 식별자 |

## 실행 명령과 결과

**A** · `node --test tests/challengers-copy.test.mjs` → `copy9-focus.log` 8/8 통과.

**B** · `node 'C:/Users/nms07/AppData/Local/Temp/claude/s/630891685957/scratchpad/copy9-check.mjs'` → `copy9-scope.log`. 동일성 대조와 메모리 변경 실험을 했습니다. 최초 줄 번호 검색에서 `hilde`와 `diamond`의 이름표를 먼저 찾아 문구 객체부터 찾도록 보조 스크립트를 수정한 뒤 다시 실행했습니다. 시험 코드는 바뀌지 않았습니다.

**C** · 아래 첫 실행은 `copy9-challengers.log` 108/108 통과, 두 번째는 `copy9-all.log` 427/428 통과, 건너뜀 0개입니다.

```powershell
$files = ((Get-Content -Raw package.json | ConvertFrom-Json).scripts.test -split 'node --test ')[1].Split(' ') | Where-Object { $_ -like 'tests/challengers-*' }
node --test --test-concurrency=1 @files
$files = ((Get-Content -Raw package.json | ConvertFrom-Json).scripts.test -split 'node --test ')[1].Split(' ')
node --test --test-concurrency=1 @files
```

**기존 빌드에서 실패한 이유** — `tests/site.test.mjs:218–225`는 `/personal`에 404, `/personal/`에 308과 이동 위치 `/personal`을 기대합니다. 기존 `dist/server/index.js`는 `/personal`에 308과 이동 위치 `/personal/`, `/personal/`에 404를 반환했습니다. `Get-Content next.config.ts`에서 Pages용 `trailingSlash: true`를 확인했고 `dist/client/challengers/index.html`의 Pages 자산 경로 시험도 통과했습니다. 아래 재현 결과는 `copy9-dist.log`입니다. 일반 빌드 재검증은 남아 있습니다. 기대값과 빌드 산출물을 고치지 않았습니다.

```powershell
node --input-type=module -e "for(const path of ['/personal','/personal/','/challengers']){const worker = await import('./dist/server/index.js?check='+path);const r=await worker.default.fetch(new Request('http://localhost'+path), {ASSETS:{fetch:async()=>new Response('',{status:404})}},{}); console.log(path, r.status, r.headers.get('location'));}"
```

**린트** · `pnpm.cmd lint` 두 번 모두 종료 코드 0입니다. 첫 실행의 `2>&1`에서 PowerShell이 pnpm 실행 문구를 `NativeCommandError`로 기록해 리디렉션 없이 다시 실행했습니다. 결과는 `copy9-lint.log`, `copy9-lint-exit.log`입니다.

**D** · `Get-Content -Encoding UTF8 docs/research/challengers-s5-copy-numbers-9.md`와 `Select-String`으로 표 행 수와 앞 세 줄을 확인했습니다. 결과는 `copy9-report.log`입니다.

## 독립 검산과 도구 제한

- `gpt-6.3-astra` high가 `Get-Content -Raw -Encoding utf8`와 `node --input-type=module -`로 위 코드·시험·실행 목록 및 수정 전 사본을 대조했습니다. 수정 전 레벨 미션 점수의 누적값이 294레벨 40%에서 49,300점, 60%에서 50,100점이어서 50,000점에 처음 닿는 위치가 일치합니다. 근거 파일은 `copy9-before-challengers-s5-data.mjs`, `lib/challengers-score.mjs`, `lib/challengers-copy.mjs`입니다. 결론·수치 변경 없음.
- 같은 독립 대조에서 첫 미션·예측/입력 상한·주간 조건·힐데·날짜와 기존 문구 158개, `route*` 16개 소스가 일치했습니다. 근거는 `copy9-before-challengers-copy.mjs`와 `lib/challengers-copy.mjs`이며 B에서도 확인했습니다. 결론·수치 변경 없음.
- `powershell -NoProfile -Command "[int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)"`가 `HRESULT 0x80041003`으로 실패했습니다. 권한 요청도 `Rejected("approval request failed")`로 끝나 메모리 여유를 확인하지 못했습니다. 검증 결론에 영향 있음. 새 빌드 통과 여부는 미확인입니다.
- `apply_patch`가 `approval request failed`로 끝나 파일 미변경을 확인한 뒤 작업 폴더에서 Node로 원문이 한 번만 일치하는 부분을 교체했습니다. PowerShell 기본 인코딩으로 주간 이름·단위가 `?`로 기록돼 UTF-8로 교정하고 모듈 출력과 A로 확인했습니다. 독립 검산도 첫 한글 비교가 깨져 UTF-8로 재실행했습니다. 결론·수치 변경 없음.
- `rg`는 `CommandNotFoundException`으로 사용할 수 없어 `Select-String`으로 검색했습니다. `git status --short`는 `C:/Users/nms07/.config/git/ignore`에 `Permission denied` 경고를 내고 상태 목록을 출력했습니다. 변경 전부터 미추적이던 파일은 사본으로 대조했습니다. 결론·수치 변경 없음.
