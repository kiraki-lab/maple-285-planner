① 못 한 것·건너뛴 것·대신 한 것 — 전체 통과 미달. 지정한 두 건 외의 기존 시험은 유지해 주문 6 시험 4건과 그 안의 이전 정렬값이 남았습니다. 메모리 확인이 막혀 `pnpm.cmd test`와 Pages 빌드는 실행하지 못했습니다. 기존 빌드로 전체 시험을 직렬 실행해 420건 중 416건 통과, 4건 실패했습니다.
② 고장 났거나 못 쓴 도구 — `Get-CimInstance` 액세스 거부(0x80041003), 권한 요청 2회 모두 `Rejected("approval request failed")`. `rg` 미설치, Git 전역 ignore 읽기 경고, 기존 정적 페이지 경로 부재, 로그 검색 정규식 오류와 독립 검증의 따옴표 오류도 아래에 기록했습니다.
③ 주문과 다르게 한 것 — “세 가지” 중 삭제를 지정한 정렬을 제외하고 규칙이 남은 `easy`와 `fewest` 두 가지만 구현했습니다. 빌드를 보류하고 개별 시험과 린트를 먼저 실행했습니다.

# 주문 7 · 잡을 보스 길

작업 폴더는 `C:/dev/worktrees/challengers-s5`입니다. 아래 상대 경로는 작업 폴더 기준이며 로그와 미적용 수정안의 폴더는 `C:/Users/nms07/AppData/Local/Temp/claude/s/630891685957/scratchpad/`입니다. 커밋·푸시·배포·의존성 추가는 하지 않았습니다.

## 검증 결과

| 항목 | 확인 명령 | 결과 파일 |
| --- | --- | --- |
| 정렬, 잠금, 누적, 레벨 안내, 저장 복구, 기존 기대값 수정 총 7건 통과 | 아래 명령 A | `lib/challengers-score.mjs`, `lib/challengers-copy.mjs`, `app/challengers/challengers-planner.tsx`, 아래 시험 파일 3개, `route7-focus.log` |
| 전체 시험 416/420, 건너뜀 0 | 아래 명령 B | `route7-serial-final.log`, 기존 `dist/server/index.js` |
| 린트 종료 코드 0 | `pnpm.cmd lint` | `route7-lint-final.log` 및 아래 변경 파일 |
| 충돌하는 4건에 대한 별도 수정안 적용 가능 여부만 확인 | `git apply --check 'C:/Users/nms07/AppData/Local/Temp/claude/s/630891685957/scratchpad/route7-proposed.patch'` | `route7-proposed.patch`는 임시 폴더에만 있습니다. 적용하거나 적용 후 시험을 실행하지 않았습니다. |
| 기존 수치·저장·입력 파일, 패키지 및 타 시험 파일의 SHA-256 전후 일치 | `Get-FileHash package.json,tests/site.test.mjs,lib/challengers-s5-data.mjs,lib/challengers-saved.mjs,app/challengers/use-challengers-input.ts` | 명령에 적은 파일 5개 |

**명령 A**는 지정한 기존 시험 2건과 새 시험 5건을 실행합니다.

```powershell
node --test --test-concurrency=1 --test-name-pattern="round trip stores|하위 보상 가정은|bossRoute orders actual|bossRoute leaves locked|bossRoute counts only|a checked lower clear|저장된 미등록" tests/challengers-score.test.mjs tests/challengers-saved.test.mjs tests/challengers-site.test.mjs
```

**명령 B**는 `package.json`의 시험 파일을 그대로 읽습니다. 이 실행에는 빌드가 포함되지 않습니다.

```powershell
$testList = ((Get-Content package.json -Raw | ConvertFrom-Json).scripts.test -split 'node --test ')[1] -split ' '
node --test --test-concurrency=1 @testList
```

첫 세 파일 실행은 `node --test --test-concurrency=1 tests/challengers-score.test.mjs tests/challengers-saved.test.mjs tests/challengers-site.test.mjs`로 77/81이었습니다(`route7-local.log`). 첫 전체 직렬 실행은 415/419였습니다(`route7-serial.log`). 이후 힐데 노멀 체크 뒤에도 상위 입장 안내를 유지하도록 고치고 회귀 시험 1건을 추가했습니다.

## 기존 시험 수정과 충돌

- **수정 1** · `tests/challengers-saved.test.mjs:53`의 왕복 기대 객체에 `bossSkips: []`만 추가했습니다. 직렬화와 복원에서 전체 객체를 계속 비교합니다.
- **수정 2** · `tests/challengers-site.test.mjs:143`에서 「잡을 보스」 제목이 있는 기존 section만 골라 체크박스 38개를 확인합니다. 길의 길이에 따라 달라지는 체크박스는 합산하지 않습니다.
- **새 시험** · `tests/challengers-score.test.mjs`에 실데이터 정렬과 동점, 두 정렬·두 보상 조건의 잠금, 잠금과 필수 조건 혼합, 노멀 체크 전후 하드 안내 4건을 추가했습니다. `tests/challengers-site.test.mjs`에 미등록 정렬 복구·체크 비활성·중복 안내 방지 1건을 추가했습니다.

다음 4건은 “이 두 시험 외의 기존 시험은 고치지 않는다”는 지시 때문에 원본을 그대로 뒀습니다. 이전 정렬값과 문구의 위치는 `Select-String -Encoding utf8 -Path tests/challengers*.mjs -Pattern '"entry"|들어갈 수 있는 레벨이 낮은 순'`으로 확인했습니다.

| 실패 위치 | 충돌 및 미적용 수정안 | 결론 변경 / 수치 변경 |
| --- | --- | --- |
| `tests/challengers-score.test.mjs:160` | 기본 정렬의 첫 줄을 스우 익스트림으로 고정합니다. 기존 정확·초과 점수 예시는 `fewest`를 명시하면 유지됩니다. | 예 / 예, 길의 누적 |
| `tests/challengers-score.test.mjs:172` | 이전 정렬값을 쓰고 모든 줄에 입장할 수 있다고 단정합니다. 두 현행 정렬에서 잠금과 입장 가능 여부가 반대인지, 잠긴 줄의 점수와 코인이 0인지 확인하는 안입니다. | 예 / 아니요, 잠금 보상 0 |
| `tests/challengers-score.test.mjs:209` | 삭제 대상 정렬값과 기존 첫 세 줄·마지막 줄을 요구합니다. 점수 오름차순의 처음과 끝으로 대조하는 안입니다. | 예 / 아니요, 최종 부족분 동일 |
| `tests/challengers-site.test.mjs:668` | 옛 버튼명과 2줄·20,000점을 요구합니다. 현재는 점수 낮은 순에서 12번째 더스크 카오스까지 19,400점입니다. | 예 / 예, 줄 수와 누적 |

## 구현 기준과 경계

- 이미 체크한 줄이 먼저입니다. 다음 후보는 공지 미션 점수 오름차순 또는 내림차순, 동점이면 입장 제한 없는 줄부터 입장 레벨 오름차순, 이후 공지 순서를 유지합니다. 정렬은 카드의 임시 상태입니다. 기존 저장 형식에 정렬 키는 없으며 미등록 값은 복원 시 버리고 기본 정렬을 사용합니다.
- 스우는 노멀·하드·익스트림, 세렌은 노멀·하드, 칼로스는 이지·노멀 순서를 실제 데이터로 확인했습니다. 세렌과 칼로스에는 익스트림 행이 없습니다.
- `highestOnly`는 체크한 난이도 우선, 미체크 시 현재 입장 가능한 최고 난이도 한 줄입니다. 전부 잠겼으면 필요한 입장 줄을 한 줄 표시합니다. 같은 보스에서 이미 점수를 받을 수 있으면 해당 줄을 유지하고 더 높은 난이도가 필요한 경우 길 끝에서 안내합니다. `include`에서는 각 잠긴 줄이 정렬 위치에 남습니다. 기존처럼 점수를 채우면 길을 끝냅니다.
- 잠긴 줄은 카드에서 체크를 막고 점수와 코인을 더하지 않습니다. 입장 레벨마다 현재 레벨 미션 점수를 고정하고 `bossScore`로 다시 계산해 점수와 필수 조건이 모두 충족되는 첫 관문만 `needsLevel`로 안내합니다. 269레벨 그랜드마스터는 누적 102,900점, 부족 1,400점, 힐데 하드 280레벨입니다. 이미 점수가 충분하면 기존 `hildeMet`으로 격파 조건을 구분합니다.
- 주문 범위 밖의 기존 `BossChecklist`는 입장 전에도 체크를 보존하고 점수에서는 제외합니다. 카드만 비활성화했습니다. 결론 변경 아니요, 수치 변경 아니요.

## 새 화면 문구 초안

`Select-String -Encoding utf8 -Path lib/challengers-copy.mjs -Pattern 'routeOrder|routeEasy|routeLocked|routeNeedsLevel|쉬운'`으로 확인했습니다. 중괄호 부분은 실제 표시값입니다.

- 점수 낮은 순
- 공지의 보스 미션 점수가 낮은 순서로 보여 드립니다. 실제 난이도와 다를 수 있습니다.
- {N}레벨부터 입장
- 지금 레벨로는 점수가 모자랍니다. {보스명} {난이도} 격파에 {N}레벨이 필요합니다.

## 독립 검증과 도구 오류

GPT-6.3 Astra high가 `Get-Content -Encoding UTF8`, `Select-String`, `node --input-type=module -e`로 `lib/challengers-score.mjs`, `lib/challengers-s5-data.mjs`, `lib/challengers-copy.mjs`, `app/challengers/challengers-planner.tsx`를 확인했습니다. 첫 검증 320조합 3,238행에서 정렬·체크·잠금·점수·코인·누적·힐데 조건 불일치 0건입니다. 결론 변경 아니요, 수치 변경 아니요.

마지막 변경 뒤 같은 모델이 `node --input-type=module -e`로 `lib/challengers-score.mjs`의 270레벨 경계 3건을 별도 대조했습니다. 힐데만 남긴 골드는 노멀 체크 전후 모두 5,000점, 부족 3,600점, 하드 280레벨로 일치했습니다. 체크 후 안내가 누락되던 문제를 고쳤습니다. 결론 변경 예, 수치 변경 아니요. 검은 마법사 하드를 제외한 그랜드마스터는 101,900점, 부족 1,700점, 하드 280레벨입니다. 노멀 한 줄을 유지하고 하드는 길 끝에서 안내합니다. 잠긴 상위 난이도까지 별도 행으로 보는 경우 표시 결론 변경 예, 수치 변경 아니요.

- `powershell -NoProfile -Command "[int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)"`는 액세스 거부로 실패했습니다. 오류 뒤의 0은 측정값으로 사용하지 않았습니다. 권한 요청 두 번 모두 전달에 실패해 대체 측정 승인 대기 중입니다. `pnpm.cmd test`와 `$env:GITHUB_PAGES='true'; pnpm.cmd run build`의 새 산출물은 없습니다.
- `Get-Item dist/server/index.js,dist/client/challengers/index.html`에서 기존 서버 파일은 확인됐고 정적 HTML 경로는 없었습니다. 이 상태로 Pages 빌드 성공 여부를 판단할 수 없습니다.
- `rg`는 `CommandNotFoundException`으로 실행되지 않아 PowerShell `Select-String`과 `Get-ChildItem`을 사용했습니다. Git 상태 조회는 전역 `C:/Users/nms07/.config/git/ignore` 읽기 경고와 함께 목록을 반환했습니다.
- 첫 로그 요약은 `Select-String`의 닫히지 않은 대괄호 오류로 실패해 원본 로그에서 다시 집계했습니다. 독립 검증의 첫 Node 명령은 PowerShell 따옴표 탈락으로 `SyntaxError: Unexpected token '.'`이 발생해 따옴표를 수정한 뒤 재실행했습니다.

## 변경 파일

`git status --short --untracked-files=all`로 확인했습니다. 기존 주문 6 파일이 이미 미추적 상태라 이번 편집 경로만 따로 적습니다.

```text
lib/challengers-score.mjs
lib/challengers-copy.mjs
app/challengers/challengers-planner.tsx
tests/challengers-score.test.mjs
tests/challengers-saved.test.mjs
tests/challengers-site.test.mjs
docs/research/challengers-s5-route-7.md
```
