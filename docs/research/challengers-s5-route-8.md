① 못 한 것·건너뛴 것·대신 한 것 — 여유 메모리 조회가 거부돼 요청대로 빌드와 `pnpm.cmd test`를 건너뛰었습니다. 기존 `dist`로 같은 시험 목록을 직렬 실행해 420/420 통과했습니다. 새 빌드 결과는 미확인입니다.
② 고장 났거나 못 쓴 도구 — `Get-CimInstance` 액세스 거부(0x80041003), `rg` 명령 없음으로 `Select-String` 사용, `git status --short`에서 전역 ignore 읽기 권한 경고가 있었습니다.
③ 주문과 다르게 한 것 — 없음

# 주문 8 · 보스 길 시험 4건

작업 폴더는 `C:/dev/worktrees/challengers-s5`입니다. 아래 로그와 비교용 파일의 경로는 `C:/Users/nms07/AppData/Local/Temp/claude/s/630891685957/scratchpad/` 기준입니다.

## 고친 시험과 교체한 검사

네 건 모두 아래 명령 A로 수정 전 실패를 재현했고 수정 후 통과했습니다. 결과는 `route8-before.log`와 `route8-focus.log`에 있습니다. 시험 삭제는 없습니다.

| 시험과 결과 파일 | 바꾼 검사와 이유 |
|---|---|
| `bossRoute stops at the first exact or excess score and keeps Hilde separate` · `tests/challengers-score.test.mjs:160` | 기본값에서 스우 익스트림이 첫 줄이라는 전제를 빼고 `fewest`를 명시해 정확히 15,000점과 초과 달성 예시를 보존했습니다. 기본 `easy`에서도 15,900점에서 18,900점으로 넘어갈 때 멈추고 힐데 조건은 미달인지 확인합니다. |
| `bossRoute replays every prefix through bossScore under both assumptions and both orders` · `tests/challengers-score.test.mjs:179` | `entry`를 `easy`로 바꾸고 모든 줄에 입장 가능하다는 단정을 입장 가능 여부와 잠금·체크의 일치 검사로 교체했습니다. 잠긴 힐데도 매 구간의 ID에 남겨 점수·코인 증가 0, 누적 불변, `bossScore`와 `scoreGoal` 일치를 두 정렬·두 보상 가정·일곱 레벨에서 확인합니다. |
| `bossRoute uses notice ties, entry gates and point order without guessing levels` · `tests/challengers-score.test.mjs:221` | 기본값이 `entry`이고 힐데가 마지막이라는 기대를 기본값 `easy`의 첫 세 줄과 끝 네 줄로 바꿨습니다. 동점 공지 순서·284레벨 입장 제한·`fewest` 검사를 유지하고 두 정렬 모두 10,400점 부족인지 확인합니다. |
| `보스 탭 첫 카드에 체크, 누적, 남은 점수, 달성선과 제외 복구를 표시한다` · `tests/challengers-site.test.mjs:668` | 옛 버튼과 2줄·20,000점 기대를 현행 버튼 두 개와 12줄로 교체했습니다. 첫 체크, 윌 하드 16,900점·1,200점 남음, 더스크 카오스 19,400점·달성선 한 번, 제외와 복구를 확인하고 전체 줄의 잠금 표시 검사를 추가했습니다. |

## 실데이터와 힐데 잠금

- **난이도 순서 검사가 있습니다.** 주문 7의 `bossRoute orders actual missions by ascending points, then level and notice position`(`tests/challengers-score.test.mjs:269`)을 그대로 실행했습니다. 스우는 노멀 → 하드 → 익스트림, 세렌은 노멀 → 하드, 칼로스는 이지 → 노멀입니다. 노멀과 익스트림을 직접 비교할 수 있는 보스는 세 보스 중 스우뿐입니다. 세렌·칼로스에는 익스트림 행이 없습니다. 명령 A와 `Select-String -Path lib/challengers-s5-data.mjs -Pattern 'lotus|seren|kalos'`로 확인했습니다. 결과 파일은 `route8-focus.log`, `lib/challengers-s5-data.mjs`입니다.
- **힐데에만 잠금 문구가 붙습니다.** 259레벨 랭킹·하위 보상 포함 화면의 미션 37줄을 각각 읽어 문구와 체크 비활성 여부를 대조합니다. 잠금 목록 전체가 힐데 노멀 270, 하드 280, 익스트림 285레벨과 정확히 같아야 합니다. 다른 보스에 문구가 붙거나 잠금이 빠지면 실패합니다. 명령 A로 확인한 결과는 `tests/challengers-site.test.mjs:691`, `route8-focus.log`입니다.

## 독립 검증

GPT-6.3 Astra high가 `Get-Content -Encoding UTF8`로 위 시험 두 파일과 수정 전 사본을 대조하고 `node --input-type=module`로 `lib/challengers-s5-data.mjs`에서 독립 계산해 `lib/challengers-score.mjs` 결과와 비교했습니다. 화면 수치는 데이터에서 계산했고 실제 렌더링은 아래 명령 A에서 확인했습니다.

- 목표에 처음 도달하는 줄은 정렬에 따라 달라집니다. 힐데 별도 판정 변경 아니요, 도달 시점의 누적 변경 예.
- 285레벨 랭킹의 기본 순서 변경 예, 부족분 변경 아니요.
- 28개 조합 655줄 중 잠긴 20줄 모두 미체크·무보상이며 누적·잔여·코인이 일치합니다. 잠금 표시 변경 예, 지급액 변경 아니요.
- 힐데 노멀을 체크한 마스터 화면의 달성 판정 변경 아니요, 줄 수와 최종 누적 변경 예.

## 실행 기록

| 확인 | 명령 | 결과 파일 |
|---|---|---|
| 수정한 네 건과 기존 실데이터 정렬 한 건, 수정 전 1/5 → 수정 후 5/5 | A | `route8-before.log`, `route8-focus.log` |
| 빌드 전 메모리 확인 거부. 오류 직후 출력된 0은 측정값에서 제외 | `powershell -NoProfile -Command "[int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)"` | `route8-memory.log` |
| 기존 빌드에서 전체 420건 통과, 실패·건너뜀 0 | B | `route8-serial.log`, 기존 `dist/server/index.js` |
| 린트 두 번 모두 종료 코드 0. 첫 로그에서 PowerShell이 pnpm의 실행 문구를 `NativeCommandError`로 표시해 리디렉션 없이 재확인 | `pnpm.cmd lint` | `route8-lint.log`, `route8-lint-exit.log` |
| 시험 파일별 SHA-256과 변경된 두 파일의 시험별 본문 비교. 지정한 네 건만 변경, 주문 7 수정 두 건도 그대로 유지 | `Get-ChildItem -Path tests -File \| Get-FileHash`와 `route8-scope.ps1`의 `Compare-Object` 및 본문 비교 | `route8-before.csv`, `route8-before-score.mjs`, `route8-before-site.mjs`, `route8-scope.log` |

**명령 A**

```powershell
node --test --test-concurrency=1 --test-name-pattern="bossRoute stops at|bossRoute replays|bossRoute uses notice|보스 탭 첫 카드에|bossRoute orders actual" tests/challengers-score.test.mjs tests/challengers-site.test.mjs
```

**명령 B**

```powershell
$testList = ((Get-Content package.json -Raw | ConvertFrom-Json).scripts.test -split 'node --test ')[1] -split ' '
node --test --test-concurrency=1 @testList
```

`git status --short`는 `C:/Users/nms07/.config/git/ignore`에 대한 `Permission denied` 경고와 함께 상태 목록을 출력했습니다. 두 시험 파일은 작업 전부터 미추적 상태였으므로 수정 전 사본으로 비교했습니다. `rg`는 `CommandNotFoundException`으로 실행되지 않아 `Select-String`으로 시험 위치를 확인했습니다. 구현·데이터·의존성은 변경하지 않았고 커밋·푸시·배포도 하지 않았습니다.
