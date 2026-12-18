① 못 한 것·건너뛴 것·대신 한 것 — 요청한 수정과 시험 누락 없음. 실제 브라우저에서 저장·키보드 조작은 확인하지 않았다. 저장 왕복, 서버 렌더, 모의 포커스 호출로 검사했다. 파일은 허용된 작업 폴더에서 PowerShell과 Node로 썼다.  
② 고장 났거나 못 쓴 도구 — Git 전역 ignore 읽기 권한 경고, `rg` 미설치, 첫 보고서 읽기의 한글 깨짐, `pnpm lint` 실행 정책 차단, 첫 `pnpm.cmd lint` 오류 1건이 있었다. 아래에 대응과 재실행 결과를 적었다.  
③ 주문과 다르게 한 것 — 없음.

# 챌린저스 시즌5 3차 수정

작업 기준은 `C:\dev\worktrees\challengers-s5`의 `claude/challengers-s5`다. 아래 경로는 이 폴더 기준이다. 구현 담당이 확인한 결과이며 별도 독립 검증은 아니다.

## 최종 실행 결과

| 실행 명령 | 결과 | 결과 파일 또는 검사 대상 |
|---|---|---|
| `pnpm.cmd build` | 성공. 홈과 /challengers 정적 경로 생성 | `dist/server/index.js`, `dist/client/assets/challengers-planner-IV38bXtY.js` |
| `node --test tests/*.test.mjs` | 새 빌드에서 383개 통과, 실패 0, 건너뜀 0 | `tests/*.test.mjs`, `dist/server/index.js` |
| `node --test tests/challengers-*.test.mjs` | 59개 통과, 실패 0, 건너뜀 0. 기존 46개에 13개 추가 | `tests/challengers-*.test.mjs` 6개 파일 |
| `pnpm.cmd lint` | 수정 후 종료 코드 0 | `app/challengers/`, `lib/`, `tests/` 등 프로젝트 ESLint 대상 |
| `node --input-type=module -e`로 TypeScript의 `getSyntacticDiagnostics`와 `getSemanticDiagnostics` 실행 | 시즌5 화면 파일 3개 진단 0건. 프로젝트 전체 타입 검사 판정은 하지 않았다 | `app/challengers/challengers-planner.tsx`, `app/challengers/use-challengers-input.ts`, `app/challengers/page.tsx` |

아래 각 항목의 확인 명령은 `node --test tests/challengers-*.test.mjs`다. 시험 출력은 이 파일 `docs/research/challengers-s5-fix-3.md`에 요약했다. 별도 로그 파일은 만들지 않았다.

## 1. 힐데 입장 레벨

- 결과 파일은 `lib/challengers-s5-data.mjs`, `lib/challengers-score.mjs`, `lib/challengers-copy.mjs`, `app/challengers/challengers-planner.tsx`다. 입장 기준은 `HILDE_ENTRY` 한 곳에 두고 문구와 화면, 보상 계산이 함께 사용한다. 입장할 수 없는 체크는 최고 난이도를 고르기 전에 뺀다. 체크 자체는 남기고 보스 탭에서 해당 칸에 경고를 표시한다.
- `node --test tests/challengers-*.test.mjs` 통과. 하위 보상 포함, 해당 난이도만 체크한 경우 269→270은 보스 0→5,000점, 279→280은 0→14,000점, 284→285는 0→27,000점이다. 일반·상급 코인, 힐데 필수 조건, 제외 결과, 하드와 익스트림 동시 선택도 확인했다. 검증 보고의 284레벨 조합은 70,100점에서 43,100점으로 바뀌어 마스터 미달이다. **결론·수치 변경 예.**
- 새 시험은 `tests/challengers-score.test.mjs`의 세 경계와 제외 판정, `tests/challengers-site.test.mjs`의 공지 문구·경고 수·체크 유지, `tests/challengers-saved.test.mjs`의 재활성화다. 기존 시험 변경 없음.

## 2. 관측 기간 복원

- 결과 파일은 `lib/challengers-saved.mjs`, `lib/challengers-copy.mjs`, `app/challengers/use-challengers-input.ts`, `app/challengers/challengers-planner.tsx`다. 칩과 종전 상대 날짜는 `OBSERVATION_DAYS`의 1·3·7만 허용한다. 날짜가 있으면 우선하며 칩 선택일 또는 옛 기록을 처음 복원한 한국 날짜를 기준으로 고정한다. 날짜를 알 수 없으면 선택을 비운다.
- `node --test tests/challengers-*.test.mjs` 통과. `daysAgo: 2`만 있으면 재선택 안내가 뜬다. 12월 30일에 12월 28일 날짜가 있으면 이틀간 기록으로 계산한다. 다음 날에도 고정 날짜를 유지한다. **결론·수치 변경 예.**
- 새 시험은 `tests/challengers-saved.test.mjs`의 날짜 변환·왕복과 `tests/challengers-site.test.mjs`의 선택 해제·이틀 평균이다.
- 기존 시험 변경 — `tests/challengers-saved.test.mjs`의 상대 날짜·직접 완료 우선 시험은 7일 전을 고정 날짜로 기대하도록 바꿨다. 저장 형태가 바뀌었기 때문이다.
- 기존 시험 변경 — `tests/challengers-site.test.mjs`의 속도·일과 예측 시험은 두 사례에 이전 날짜를 명시했다. 날짜가 없을 때 어제로 간주하던 전제를 없애고 기존 예상값과 교환 버튼 검사는 유지했다.

## 3. 260 미만 보스

- 결과 파일은 `app/challengers/challengers-planner.tsx`, `lib/challengers-copy.mjs`다. 보스 체크를 비우던 처리를 제거하고 260 미만 안내와 예측 잠금은 유지했다.
- `node --test tests/challengers-*.test.mjs` 통과. 259레벨 카오스 자쿰은 100점·100코인, 하드 스우는 하위 포함 1,900점·600코인이다. **결론·수치 변경 예.**
- 기존 시험 변경 — `tests/challengers-site.test.mjs`의 260 미만 0점 시험은 보스 보상을 인정하는 명세에 맞게 바꿨다. 자쿰과 코인·티어 화면 검사를 추가하고 두 예측이 열리지 않는지 확인했다.

## 4. 시작 전 예상일

- 결과 파일은 `app/challengers/challengers-planner.tsx`, `lib/challengers-copy.mjs`다. 속도와 일과가 같은 표시 분기를 쓴다.
- `node --test tests/challengers-*.test.mjs` 통과. 12월 13일 두 결과에 소요일과 12/17 점검 후 시작 안내만 나오며 12월 17일에는 예상 날짜가 다시 나온다. **예상 날짜 표시 변경 예, 소요일 수치 변경 아니오.**
- 새 시험은 `tests/challengers-site.test.mjs`의 시작 전·후 두 예측 비교다. 기존 시험 변경 없음.

## 5. 미래 주차 저장값

- 결과 파일은 `lib/challengers-saved.mjs`, `app/challengers/use-challengers-input.ts`다. 한국 날짜의 현재 주차까지만 직접 완료를 허용하고 패스는 지난 주차만 남긴다. 복원 중 버린 체크는 다음 주 재접속 때 되살아나지 않도록 저장소에도 반영한다. 0주차 실제 주간 기록은 비우고 미리보기는 기존 별도 키만 쓴다.
- `node --test tests/challengers-*.test.mjs` 통과. 첫 주에 저장된 1주차 패스와 2주차 직접 완료가 다음 주에도 0코인이다. 실제 과거 기록과 현재 직접 완료는 유지된다. **결론·수치 변경 예.**
- 새 시험은 `tests/challengers-saved.test.mjs`의 재복원과 `tests/challengers-site.test.mjs`의 미리보기·첫 주 체크 상태다.
- 기존 시험 변경 — `tests/challengers-saved.test.mjs`의 고정 날짜 왕복, 상대 날짜·직접 완료 우선 시험에 각각 2주차와 4주차 기준일을 넣었다. 복원 허용 범위가 실행일에 따라 달라지기 때문이다. `tests/challengers-site.test.mjs`의 화면 도우미도 화면과 같은 날짜로 복원한다.

## 6. 종료 후 패스와 주간 기록

- 결과 파일은 `app/challengers/use-challengers-input.ts`, `app/challengers/challengers-planner.tsx`, `lib/challengers-copy.mjs`다. 화면과 변경 함수가 같은 허용 조건을 쓴다. 주간 직접 완료와 패스는 종료 후 모두 잠근다.
- `node --test tests/challengers-*.test.mjs` 통과. 시즌 중 과거 정정과 패스 해제는 가능하다. 잔여 0회에서 새 패스는 막히며 마지막 주 12회 사용과 종료 후 13주 전체 잠금을 확인했다. **변경 가능 여부·코인 수치 영향 예.**
- 새 시험은 `tests/challengers-site.test.mjs`의 과거 정정·횟수 소진·종료 잠금이다. 기존 시험 변경 없음.

## 7. 날짜 역전

- 결과 파일은 `app/challengers/challengers-planner.tsx`, `lib/challengers-copy.mjs`다. 날짜가 미래면 날짜 재선택 문장과 칩을 표시하고 교환 버튼은 레벨·경험치 역전에만 표시한다.
- `node --test tests/challengers-*.test.mjs` 통과. 12월 30일에 31일 기록과 더 높은 레벨이 함께 있어도 날짜를 먼저 고르게 한다. **조작 변경 예, 계산 수치 변경 아니오.**
- 새 시험은 `tests/challengers-site.test.mjs`의 날짜·레벨·경험치 역전 세 경우다. 기존 시험 변경은 2번의 날짜 명시와 같다.

## 8. 300~350레벨

- 결과 파일은 `lib/challengers-s5-data.mjs`, `lib/challengers-score.mjs`, `lib/challengers-saved.mjs`, `lib/challengers-copy.mjs`, `app/challengers/use-challengers-input.ts`, `app/challengers/challengers-planner.tsx`다. 입력 범위 안내는 260~350이며 현재 레벨은 260 미만도 받는다. 현재 또는 이전 레벨이 299를 넘으면 두 예측을 막는다.
- `node --test tests/challengers-*.test.mjs` 통과. 300~350 전체에서 레벨 보상은 295와 같은 51,900점·36,000코인이다. 300과 350은 현재·이전 레벨 모두 왕복 후 유지된다. **복원 결과·수치 변경 예.**
- 새 시험은 `tests/challengers-score.test.mjs`의 최종 보상, `tests/challengers-saved.test.mjs`의 두 레벨 왕복, `tests/challengers-site.test.mjs`의 입력 범위와 두 예측 차단이다.
- 기존 시험 변경 — `tests/challengers-score.test.mjs`의 레벨 경계, `tests/challengers-saved.test.mjs`의 잘못된 범위 복원, `tests/challengers-site.test.mjs`의 잘못된 입력 시험에서 범위 밖 사례를 300에서 351로 옮겼다. 300은 이제 정상 입력이다.

## 9. 초기화 포커스

- 결과 파일은 `app/challengers/challengers-planner.tsx`다. 초기화 확인 뒤 현재 레벨 입력으로 포커스를 옮기고 탭 순서는 유지했다.
- `node --test tests/challengers-*.test.mjs` 통과. 취소 시 호출 0회, 확인 시 실제 렌더에 존재하는 `ch-level` 대상으로 모의 포커스 호출 1회를 확인했다. **계산 결론·수치 변경 아니오.**
- 새 시험은 `tests/challengers-site.test.mjs`의 초기화 확인·취소 처리다. 기존 시험 변경 없음.

## 도구 문제와 보존 확인

- `git status --short --branch --untracked-files=all`에서 `C:\Users\nms07/.config/git/ignore` 읽기 경고 `Permission denied`가 났다. 브랜치와 작업 목록은 출력됐다. `rg`는 `CommandNotFoundException`으로 실행되지 않아 `Get-ChildItem`과 `Select-String`을 사용했다. 검증 보고서 첫 읽기에서 한글이 깨져 `Get-Content -Encoding utf8`로 전문을 다시 읽었다.
- `pnpm lint`는 `pnpm.ps1` 실행 정책으로 `PSSecurityException / UnauthorizedAccess`가 났다. `pnpm.cmd lint` 첫 실행에서 `app/challengers/use-challengers-input.ts:89`의 동기 `setDate(day)`에 `react-hooks/set-state-in-effect`가 발생했다. 복원을 마운트 후 마이크로태스크에서 처리하고 해제된 경우 실행하지 않게 고쳤다. 재실행 성공 후 빌드·전체 시험도 다시 통과했다. 린트 규칙 변경 없음.
- `Get-FileHash app/page.tsx,tests/site.test.mjs,package.json,lib/challengers-calendar.mjs,lib/challengers-growth.mjs`의 작업 전후 SHA-256이 모두 같다. `Select-String -Path lib/challengers-copy.mjs,app/challengers/challengers-planner.tsx -Pattern 'bigNumber|fullDate|goalReached'`로 기존 문구 함수와 달성 분기를 확인했다. 데이터 표와 점수식, 달력, 기존 계산기, 의존성은 변경하지 않았다. 커밋·push·배포·브랜치 전환·stash·메모리 조회 없이 진행했다.
