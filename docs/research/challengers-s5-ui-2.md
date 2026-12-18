① 못 한 것·건너뛴 것·대신 한 것 — 일반·Pages 빌드와 빌드 포함 `pnpm test`, 390px 실측, 브라우저의 저장·복원 및 하이드레이션 확인을 하지 못했다. Vite 서버 렌더와 빌드 전 시험을 순차 실행했다. 기존 빌드 시험 2개 제외, 새 산출물 시험 1개 건너뜀.  
② 고장 났거나 못 쓴 도구 — `Get-CimInstance`가 `0x80041003 액세스가 거부되었습니다`로 실패했다. 권한 요청은 `Rejected("approval request failed")`로 끝났다. 전체 TypeScript 검사에 기존 파일 오류 44건이 남았다. Git 전역 ignore 읽기 권한 경고도 있었다.  
③ 주문과 다르게 한 것 — 없음. 미실행 검사는 ①에 적었다.

# 챌린저스 시즌5 플래너 화면 2차

작업 위치는 `C:\dev\worktrees\challengers-s5`, 브랜치는 `claude/challengers-s5`, 기준 커밋은 `9d1f1f7`이다. 아래 경로는 작업 위치 기준이다. 결과는 콘솔에서 확인했으며 별도 로그를 쓰지 않았다. 이 기록은 구현 담당자의 자체 검사다.

## 변경한 파일과 검사

| 결과 파일 | 확인 명령 | 확인한 내용 |
|---|---|---|
| `app/challengers/page.tsx` | `node --test tests/challengers-site.test.mjs` | 정적 선언, 페이지 제목, Pages 기본 경로의 홈 링크 |
| `app/challengers/challengers-planner.tsx` | `node --test tests/challengers-site.test.mjs` | 이번 주·티어·보스·코인 화면, 하위 합산 가정, 힐데 조건, 속도와 일과 결과 |
| `app/challengers/use-challengers-input.ts` | `node --test tests/challengers-site.test.mjs` | 한국 날짜, 입력 경계, 첫 렌더 기본값. 저장소와 확인창은 코드만 확인 |
| `app/challengers/challengers.css` | `Get-Content -Encoding utf8 app/challengers/challengers.css`, `node --test tests/challengers-site.test.mjs` | 기존 변수, 44px 이상 터치 영역, 3열 입력·4열 탭, 800px부터 두 칸. Vite로 CSS를 가져오는 페이지 렌더 확인. 실측은 미확인 |
| `lib/challengers-copy.mjs` | `node --check lib/challengers-copy.mjs`, `node --test tests/challengers-site.test.mjs` | 코드별 문구, 보스·난이도·티어 이름, 금지어 및 문구 분리. 시즌 미션 이름은 기존 데이터에서 읽어 숫자에 쉼표를 붙임 |
| `tests/challengers-site.test.mjs` | `node --test tests/challengers-site.test.mjs` | 새 시험 12개 중 11개 통과, 산출물 검사 1개 건너뜀 |
| `package.json` | `git diff -- package.json`, `git diff --numstat`, `git diff --check` | 1차 시험 등록을 유지하고 test 한 줄에 새 파일 등록. 추적 파일 변경은 한 줄 추가·한 줄 삭제 |
| `docs/research/challengers-s5-ui-2.md` | `Get-Content -Encoding utf8 docs/research/challengers-s5-ui-2.md`, `git status --short --branch --untracked-files=all`, `git rev-parse --short HEAD` | 보고서, 작업 범위, 기준 브랜치와 커밋 |

기존 시험·검사 수정 없음. 새 시험에 Pages 기본 경로 렌더, 한국 날짜 경계, 입력 검증을 추가했다. 기존 `tests/site.test.mjs`의 챌섭 제거 검사가 읽는 파일은 `app/home.tsx`, `app/personal-planner.tsx`, `app/items-panel.tsx`, `app/reference-panel.tsx`, `lib/exp-tables.ts`, `app/use-main-input.ts`다. 이 검사는 통과했다. 기존 화면·계산 모듈·잠금 파일에 쓰지 않았다. 설치, 외부 호출, 커밋, push, 배포, 브랜치 전환, stash는 하지 않았다.

## 시험과 코드 검사

`package.json`에 등록된 파일을 다음 방식으로 한 번에 하나씩 실행했다. 전체 365개 중 기존 빌드 시험 2개를 이름으로 제외했다. 실행 목록 363개에서 **362개 통과, 실패 0개, 산출물 없음으로 1개 건너뜀**이다. 새 시험 11개 통과가 포함된 수다.

```powershell
$files = ((Get-Content -Raw -Encoding utf8 package.json | ConvertFrom-Json).scripts.test -split 'node --test ')[1] -split ' '
node --test --test-concurrency=1 --test-skip-pattern='^서버 렌더 첫 화면|^서버는 /personal' $files
```

- `node node_modules/eslint/bin/eslint.js app/challengers lib/challengers-copy.mjs tests/challengers-site.test.mjs`가 종료 코드 0으로 끝났다.
- `node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false`는 종료 코드 2다. 초기에는 새 파일에도 JS 배열·저장 형태 추론, 주차 범위의 null, 코인 입력 형식 오류가 있었다. 코인 타입을 줄이는 과정에서 TS2352와 TS2322가 다시 발생했다. 1차 함수의 빈 배열 기본값이 never[]로 추론되어 화면 쪽에서 입력 타입을 명시한 뒤 새 파일 진단은 0건이다. 기존 파일의 진단은 `app/exp-efficiency-panel.tsx` 14건, `app/personal-planner.tsx` 6건, `lib/exp-tables.ts` 21건(ES2017과 BigInt), `db/index.ts` 1건과 `worker/index.ts` 2건(Cloudflare 타입)이다. **전체 검사 결론 영향 예, 계산 수치 변경 아니오.**
- `git status`에서 `C:\Users\nms07/.config/git/ignore: Permission denied`가 나왔으나 브랜치와 작업 목록을 반환했다. **결론·수치 변경 아니오.**

## 빌드와 미확인 사항

`powershell -NoProfile -Command "[int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)"`가 권한 오류로 끝나 출력된 0을 측정값으로 쓰지 않았다. 동일 명령의 권한 요청도 실패했다. 다른 API 사용 가능 여부를 요청했으나 답을 받기 전이라 4,000MB 이상을 확인하지 못했다. `Get-ExecutionPolicy`는 Restricted, `pnpm.cmd --version`은 11.9.0이었다. pnpm.cmd 자체가 차단된 것은 아니다.

| 명령 | 실행 결과 | 산출물 |
|---|---|---|
| `pnpm.cmd build` | 메모리 확인 불가로 미실행 | `Test-Path dist/server/index.js` 결과 False. 일반 서버 응답과 자산 경로 미확인 |
| `$env:GITHUB_PAGES='true'; pnpm.cmd build` | 같은 이유로 미실행 | `Test-Path dist/client/challengers/index.html` 결과 False. 실제 `/maple-285-planner/assets/` 접두사 미확인 |

`tests/challengers-site.test.mjs`는 빌드가 있으면 일반 서버의 `/challengers` 응답 또는 Pages의 `dist/client/challengers/index.html`과 자산 주소를 검사한다. Vite 서버 렌더에서는 기본 경로별 홈 링크 `/`와 `/maple-285-planner/`를 확인했다. 정적 내보내기 성공 판정은 보류한다. **검증 결론 영향 예, 계산 수치 변경 아니오.**

## 그림 v2와 다른 부분 및 한계

- 그림의 262레벨 40% 예시 대신 1차 저장 기본값인 260레벨 0%와 브론즈로 시작한다. 최초 진행은 3,000 / 5,000점, 2,000점 남음이다. **예시 대비 수치 변경 예, 계산 규칙 변경 아니오.**
- 다음 레벨 미션은 레벨·경험치에서 자동으로 정해진다. 임의로 점수를 더할 수 있는 체크를 두지 않았다. 주간 미션은 직접 체크한다. 가정과 입력 지우기는 탭 바로 위에 뒀다. **계산 결론·수치 변경 아니오.**
- 시즌 시작 전에는 1주차를 미리 본다. 주간 체크는 실제 시즌과 분리해 저장한다. 기본 입력은 `SAVED_INPUT_KEY`로 읽고 쓰며 1차 직렬화 대상에 없는 가정과 미리보기 체크는 각각 `-lower`, `-preview`를 붙인 키로 관리한다. 입력 지우기는 확인 한 번 뒤 세 키만 지운다. **실제 시즌의 주간 코인에 미리보기 값이 섞이지 않으므로 합계 영향 예.**
- 10번째 선택은 랭킹 진입까지만 판단한다. 챌린저와 슈퍼챌린저의 순위는 예측하지 않는다. 278레벨 하드 스우는 하위 보상 포함 시 15,100점, 최고만 계산하면 14,700점이다. 두 총점과 400점 차이를 표시한다. **목표 달성 결론·수치 영향 예.**
- 속도·일과는 체크한 보스 점수를 유지할 때 필요한 레벨까지 계산한다. 점수가 모자라면 마지막 레벨 미션인 295레벨까지의 예측이라고 밝힌다. 힐데 날짜는 추정하지 않는다. 일과의 4가지 누락 효과와 대략 배지를 함께 표시한다. **예측 대상·도달일 영향 예.**
- 12/17 본섭 공지와 대조 전이다. 상점 가격, 점검 종료 시각, 경험치 배율은 추정하지 않았다. 실기기에서 키보드·포커스·첫 화면 높이와 저장소 차단 시 조작은 확인하지 못했다. **검증 결론 영향 예, 계산 수치 변경 아니오.**
