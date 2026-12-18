① 못 한 것·건너뛴 것·대신 한 것 — `pnpm.cmd test`와 `GITHUB_PAGES=true pnpm.cmd run build`는 빌드 전 여유 메모리 확인이 막혀 실행하지 못했습니다. 기존 dist에서 전체 시험을 직렬 실행해 415건 중 412건 통과, 3건 실패했습니다. 375px은 CSS와 문구를 코드로 확인했습니다.
② 고장 났거나 못 쓴 도구 — `Get-CimInstance`가 `0x80041003`으로 거부됐고 권한 요청 두 번 모두 `Rejected("approval request failed")`였습니다. Git 전역 ignore 읽기 경고, 추가 타입 검사 오류, 독립 검증 중 PowerShell 경로 오류는 아래에 적었습니다.
③ 주문과 다르게 한 것 — 빌드가 보류되어 개별 시험과 린트를 먼저 실행했습니다. 점수만 채우고 힐데 조건이 남으면 달성선에 ‘목표 점수 달성’이라고 구분했습니다.

# 주문 6 · 잡을 보스 길

작업 위치는 `C:/dev/worktrees/challengers-s5`, 브랜치는 `claude/challengers-s5`입니다. 아래 경로는 이 폴더 기준입니다. 제안서에서 안 ①만 읽었습니다. 원본·사냥 표·기존 시험 기대값·데이터 수치는 건드리지 않았고 설치·커밋·푸시·배포도 하지 않았습니다.

## 막힌 확인과 실패한 시험

- `powershell -NoProfile -Command "[int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)"`에서 ‘액세스가 거부되었습니다’가 나온 뒤 출력된 0은 측정값으로 쓰지 않았습니다. AGENTS.md의 4,000MB 조건을 확인할 수 없어 일반 빌드와 Pages 빌드를 보류했습니다. Node 메모리 조회로 대체하는 안은 승인 대기 중입니다. 새 빌드 산출물은 없습니다.
- 전체 실행 명령은 아래와 같습니다. `Get-Item dist/server/index.js,dist/client/index.html,dist/client/challengers/index.html`로 확인한 기존 산출물 날짜는 2026-12-13입니다. 이 결과로 새 빌드의 성공 여부를 판단할 수 없습니다.

```powershell
$testList = ((Get-Content package.json -Raw | ConvertFrom-Json).scripts.test -split 'node --test ')[1] -split ' '
node --test --test-concurrency=1 @testList
```

| 실패한 기존 시험 | 확인한 차이 | 기능 결론·수치에 미친 영향 |
|---|---|---|
| `tests/challengers-saved.test.mjs:62` · round trip stores inputs only and preserves a fixed previous date | 객체 전체 비교에서 실제 저장값에 `bossSkips: []`가 추가됐습니다. | 저장 형식 변경 예, 점수 변경 아니요 |
| `tests/challengers-site.test.mjs:153` · 하위 보상 가정은 총점과 목표 달성을 함께 바꾸며 두 값이 모두 보인다 | 278레벨 골드에서 기존 38개에 새 카드 체크 두 개가 더해져 40개입니다. | 체크박스 수 변경 예, 점수 변경 아니요 |
| `tests/site.test.mjs:221` · 서버는 /personal과 /personal/을 제공하지 않고 보관한 화면은 고정 날짜로 렌더된다 | `node --test --test-name-pattern="/personal" tests/site.test.mjs`에서 기존 서버의 /personal 응답이 기대 404, 실제 308입니다. | 상태 코드 차이 예, 새 빌드 영향은 미확인 |

추가 검사로 `node`에서 TypeScript의 `createProgram`과 `getPreEmitDiagnostics`를 실행했습니다. 대상은 `app/challengers/challengers-planner.tsx`와 `app/challengers/use-challengers-input.ts`, 설정은 `tsconfig.json`입니다. 처음 나온 TS2339 두 건은 빈 길에서 `shortBy` 필드 유무를 확인하도록 수정해 재검사에서 사라졌습니다. 의존 파일 `lib/exp-tables.ts`의 BigInt 리터럴은 ES2017에서 TS2737이 21건 남습니다. 해당 파일과 설정은 변경하지 않았습니다.

## 구현과 확인

| 확인한 내용 | 실행 명령 | 결과 파일 |
|---|---|---|
| 점수 16/16. 매 줄의 보스 누적·코인, 목표에서 중단, 입장·제외, 두 정렬·가정, 체크, 빈 길, 부족분 | `node --test tests/challengers-score.test.mjs` | `lib/challengers-score.mjs`, `tests/challengers-score.test.mjs` |
| 저장 11/12. 새 ID 왕복, 중복·미등록 ID 제거, 구버전 기본값, 충돌 정리 통과 | `node --test tests/challengers-saved.test.mjs` 및 아래 합동 시험 | `lib/challengers-saved.mjs`, `tests/challengers-saved.test.mjs` |
| 화면 48/49. 카드 위치·체크·달성선·배지·제외 복구·금지어·첫 탭 연결 확인 | `node --test tests/challengers-site.test.mjs` 및 아래 합동 시험 | `app/challengers/challengers-planner.tsx`, `app/challengers/use-challengers-input.ts`, `lib/challengers-copy.mjs`, `tests/challengers-site.test.mjs` |
| 세 파일 합계 75/77, 추가 시험 9/9 | `node --test --test-concurrency=1 tests/challengers-score.test.mjs tests/challengers-saved.test.mjs tests/challengers-site.test.mjs` | 위 시험 파일 3개 |
| 린트 통과, 마지막 실행 종료 코드 0 | `pnpm.cmd lint` | 위 구현·시험 파일, 별도 로그 파일 없음 |
| 375px 정적 폭 확인 | `node --input-type=module`에서 CSS를 `readFileSync`로 읽고 전체 보스·난이도 및 동작 문구 길이를 `assert`로 비교 | `app/challengers/challengers.css`, `lib/challengers-copy.mjs` |

**시험 변경** — `tests/challengers-score.test.mjs`에 길 계산 5건, `tests/challengers-saved.test.mjs`에 저장 1건, `tests/challengers-site.test.mjs`에 화면과 상태 전환 3건을 추가했습니다. 기존 시험 및 기대값은 수정하지 않았습니다.

**375px 폭** — `app/globals.css`의 border-box 기준으로 375 − 본문 좌우 28 − 카드 좌우 28 − 테두리 2 = 317px입니다. 글자마다 1em으로 계산하면 체크 22 + 간격 7 + 최장 이름 182 + 열 간격 8 + 동작 버튼 60 = 279px입니다. 긴 정렬 버튼은 243px입니다. 이름 열의 `minmax(0, 1fr)`, 정렬·누적 영역의 `flex-wrap: wrap`, 본문의 `overflow-wrap: anywhere`도 확인했습니다. 실제 폰트 렌더링이나 브라우저의 scrollWidth는 측정하지 않았습니다.

## 계산과 저장에서 정한 기준

- `scoreGoal`의 현재 레벨·경험치 점수를 뺀 값이 보스 목표입니다. 260레벨 마스터는 67,000점, 295레벨 마스터는 18,100점입니다. 줄의 누적은 보스 점수만 셉니다. 힐데가 남았으면 점수와 티어 달성을 구분합니다.
- 입장 레벨 데이터는 힐데에만 있습니다. 기본 정렬은 입장 제한 값이 없는 보스를 한 그룹으로 먼저 놓고 점수 내림차순, 동점은 공지 순서를 유지합니다. 횟수 적게는 공지 점수 내림차순을 우선합니다. 가상 입장 레벨이나 난이도 순위를 만들지 않았습니다.
- 최고 하나만 셀 때는 체크한 보스의 최고 체크만 남기고, 나머지 보스는 입장·제외 조건을 통과한 최고 난이도 하나만 후보로 둡니다. 합산은 매 단계 `bossScore`의 차이만 표시합니다. 이미 자동 합산된 난이도를 다시 제안하지 않습니다.
- 정렬은 탭 안의 임시 선택입니다. `bossSkips`만 기존 `maple-challengers-s5-v1`에 추가했습니다. 체크한 줄을 제외하면 체크가 해제됩니다. 되돌리면 후보로 돌아가며 기존 목록에서 다시 체크하면 제외가 풀립니다.
- `lib/challengers-copy.mjs`에 기존 ‘본섭 확인 전’ 문자열이 없어 요청한 글자를 그대로 추가했습니다. 기존 상단 ‘12/17 공지 확인 전’ 문구는 유지했습니다.

## 독립 검증

GPT-6.3 Astra high가 `Get-Content`, `Select-String`으로 구현·시험 파일과 `lib/challengers-s5-data.mjs`를 읽고 `node --input-type=module -e`로 640개 조합, 3,199행을 대조했습니다. PowerShell 중괄호 경로 표현이 `MissingArgument`로 실패한 뒤 파일 3개를 명시해 읽었습니다.

- 정상 입력에서 추가 발견 없음. 결론 변경 아니요, 수치 변경 아니요.
- 같은 ID가 체크와 제외 양쪽에 복원될 때 상단과 길이 달랐습니다. 결론 변경 예, 수치 변경 예. `lib/challengers-saved.mjs`에서 제외를 우선하도록 정리했습니다. 수정 후 `node --input-type=module -e`로 259레벨 골드에서 스우 익스트림을 두 배열에 넣고 `parse(serialize(input))`을 검사해 현재 0점, 잔여 15,000점, 찬란한 흉성 노멀 15,000점 제안을 확인했습니다. `tests/challengers-saved.test.mjs`에 충돌 재현 검사를 포함했습니다.

## 새 문구 초안

`Get-Content -Encoding utf8 lib/challengers-copy.mjs | Select-String 'route[A-Z]'`로 확인했습니다. 중괄호는 표시할 값입니다.

- 잡을 보스 길
- 들어갈 수 있는 레벨이 낮은 순
- 횟수 적게
- 지금 레벨에서 {티어} 목표까지 필요한 보스 점수는 {점수}점입니다.
- 입장 레벨이 적혀 있지 않은 보스는 점수가 큰 순서로 먼저 보여 드립니다.
- 레벨 미션만으로 목표 점수를 채웠습니다.
- 체크한 보스까지 합쳐 목표를 달성했습니다.
- 보스 누적 {점수}점
- 여기까지 잡으면 {티어} 달성
- 여기까지 잡으면 {티어} 목표 점수 달성
- 이 길을 모두 마쳐도 {점수}점이 더 필요합니다.
- 본섭 확인 전
- 못 잡아요
- 제외한 보스
- 되돌리기

## 작업 트리

`git status --short --branch --untracked-files=all` 기준입니다. Git이 `C:\Users\nms07/.config/git/ignore`를 읽지 못해 `Permission denied` 경고를 냈지만 상태 목록은 출력됐습니다. 시작 전부터 이 작업의 소스와 시험이 미추적 상태라 아래에서 이번에 편집한 경로를 따로 구분했습니다. `Get-FileHash package.json,tests/site.test.mjs,lib/challengers-s5-data.mjs`의 SHA-256은 작업 전후 동일했습니다.

이번에 편집하거나 만든 경로는 다음 10개입니다.

```text
?? app/challengers/challengers-planner.tsx
?? app/challengers/challengers.css
?? app/challengers/use-challengers-input.ts
?? docs/research/challengers-s5-route-6.md
?? lib/challengers-copy.mjs
?? lib/challengers-saved.mjs
?? lib/challengers-score.mjs
?? tests/challengers-saved.test.mjs
?? tests/challengers-score.test.mjs
?? tests/challengers-site.test.mjs
```

기존 상태에서 그대로 둔 경로입니다.

```text
 M package.json
 M tests/site.test.mjs
?? app/challengers/page.tsx
?? docs/research/challengers-s5-engine-1.md
?? docs/research/challengers-s5-fix-3.md
?? docs/research/challengers-s5-fix-4.md
?? docs/research/challengers-s5-fix-5.md
?? docs/research/challengers-s5-newbie-review.md
?? docs/research/challengers-s5-notice-crosscheck.md
?? docs/research/challengers-s5-ui-2.md
?? lib/challengers-calendar.mjs
?? lib/challengers-growth.mjs
?? lib/challengers-s5-data.mjs
?? tests/challengers-calendar.test.mjs
?? tests/challengers-data.test.mjs
?? tests/challengers-growth.test.mjs
```
