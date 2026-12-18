① 못 한 것·건너뛴 것·대신 한 것 — `priorPassLevelsClaimed` 문장이 없어 주문대로 `(문구 필요)`로 표시했다. 관련 시험 158건 중 이 키를 검출한 1건이 실패했다. 빌드와 브라우저 확인은 대표가 맡으므로 실행하지 않았다. 375px 실제 폭은 미측정이며 CSS와 서버 HTML만 대조했다.<br>
② 고장 났거나 못 쓴 도구 — 추가 실행한 전체 타입 검사에서 대상 밖 5개 파일 오류 44건이 남았다. Git 전역 ignore 읽기는 Permission denied였다. 독립 검증에서 rg 미설치로 Select-String을 사용했다. 수정 전 실패와 재실행 결과는 아래에 적었다.<br>
③ 주문과 다르게 한 것 — 수정 허용 목록에 `lib/challengers-s5-data.mjs`가 없어 D.Va 종료일과 입력 기준 상수를 `lib/challengers-saved.mjs`에 뒀다. 미도달 문구는 예시대로 미션 종료일 3월 17일과 그날의 수치를 썼다. 성장 종료일 3월 18일은 새벽 아이템 사용과 도달일 판정에 포함했다.

# 주문 13 · 285까지 화면과 저장

**확정 문구가 필요한 키는 `priorPassLevelsClaimed` 하나다.** 입력한 패스 레벨까지 보상을 이미 수령한 것으로 처리하는 가정이다. `lib/challengers-copy.mjs`에 임의 문장을 넣지 않았다. 계산 결과와 수치에는 영향이 없다.

## 화면과 입력

- 공용 레벨·경험치와 사냥 시간·몬스터파크를 읽는다. 사냥 속도 입력을 열면 추가 경험치 칸을 숨기며 빈칸으로 나가거나 기본 속도로 전환하면 다시 보인다. 나머지 입력은 기존 키 `maple-challengers-s5-v1`의 `expPlan`에만 저장한다.
- 옛 입력을 그대로 저장할 때 기존 키 목록을 보존하기 위해 `expPlan`이 없던 객체의 기본값은 비열거 속성으로 제공한다. 편집기는 이 값을 명시적으로 복사한다. 보유량을 직접 바꾸고 직렬화해도 값이 유지된다. 계산 결과는 저장하지 않는다.
- 오늘 도달은 엔진에서 1일째이므로 화면에는 ‘오늘’로 쓴다. 주문 14의 262레벨 0%, 하루 2시간·몬파 7판, 30분에 2%, EXP 패스 켬, 주 사우나 48시간은 2026년 12월 17일부터 20일째인 **1월 5일(화) · 19일 뒤**에 284와 285에 닿는다. 주수는 엔진의 오늘 포함 주수다.
- 260 미만은 안내만 보인다. 300~350은 엔진 상한 299를 넘으므로 이미 달성한 안내와 여섯 목표를 표시하고 계산을 호출하지 않는다. 예외 시에는 지정한 오류 한 줄만 보인다.
- 막대와 최다 원천은 시즌 전체 원 EXP를 기준으로 한다. 구매 사우나와 이용권은 합치고 일반·하이퍼 성장의 비약도 합쳐 여섯 색으로 표시한다. 하루별 합과 원천별 %는 모두 그날 시작 레벨의 필요 EXP로 나눈다. 종료 게이지와 분모가 다를 수 있어 표에 기준을 적었다. 블루베리 계속 사용을 켜면 ‘284레벨까지 쓰는 것으로 계산했습니다’ 문장을 숨긴다.

## 변경 파일과 검증

루트는 `C:/dev/worktrees/challengers-s5`다. 아래 `$s`는 `C:/Users/nms07/AppData/Local/Temp/claude/s/630891685957/scratchpad`다. 시험 명령 T는 다음과 같다.

```powershell
node --test --test-concurrency=1 tests/challengers-calendar.test.mjs tests/challengers-copy.test.mjs tests/challengers-data.test.mjs tests/challengers-exp-plan.test.mjs tests/challengers-growth.test.mjs tests/challengers-saved.test.mjs tests/challengers-score.test.mjs tests/challengers-site.test.mjs
```

| 확인 대상 | 확인 명령 | 변경 파일과 결과 경로 |
|---|---|---|
| 탭 순서, 다섯 패널, 키보드 이동, 예외, 여섯 목표, 금지어, 접힘과 하루 표 | T | `app/challengers/challengers-planner.tsx`, `app/challengers/challengers.css`, `tests/challengers-site.test.mjs`, `$s/exp13-verified.log` 통과 |
| 공용 입력과 소수 속도 편집, 옛 저장, 범위와 일곱 아이템, 결과 제외 | T와 `node --test --test-isolation=none tests/challengers-saved.test.mjs` | `app/challengers/use-challengers-input.ts`, `lib/challengers-saved.mjs`, `tests/challengers-saved.test.mjs`, `tests/challengers-site.test.mjs`, `$s/exp13-verified.log` 통과 |
| 날짜와 문구, 숫자 리터럴, 가정 키 | T | `lib/challengers-copy.mjs`, `tests/challengers-copy.test.mjs`, `$s/exp13-verified.log` 숫자 규칙과 날짜 통과, 가정 키 한 건 실패 |
| 전체 관련 시험 | T | `$s/exp13-verified.log` 157 통과, 1 실패, 건너뜀 0, 종료 코드 1 |
| 린트 | `pnpm.cmd lint` | `$s/exp13-lint-final.log` 종료 코드 0 |
| 추가 타입 검사 | `node_modules/.bin/tsc.cmd --noEmit --incremental false` | `$s/exp13-types-verified.log` 종료 코드 2. 이번 수정 파일 진단 0건 |
| 엔진 보존 | `Get-FileHash lib/challengers-exp-plan.mjs` | `lib/challengers-exp-plan.mjs` 전후 SHA-256 `E3F8C55BC665AE1EF6CA79E99C2D6475B4DDEB74C861BACA58761B5E13B8C6D7` 일치 |
| 보고 및 범위 | `Get-Content -Encoding utf8 docs/research/challengers-exp-screen-13.md -TotalCount 3`, `git status --short --untracked-files=all`, `git diff --check` | `docs/research/challengers-exp-screen-13.md`와 위 여덟 파일. 시작부터 미추적이던 파일은 Git diff 대상이 아니므로 실제 파일과 시험으로 확인했다. |

## 기존 시험 변경 전후

- `tests/challengers-site.test.mjs` 첫 화면 시험 제목의 탭 네 개 → 다섯 개. 기대 순서 ‘이번 주 · 티어 보기 · 잡을 보스 · 코인·시즌 미션’ 끝에 선택되지 않은 ‘285까지’를 추가했다. 패널 수 4 → 5.
- 같은 파일의 C 키보드 시험에서 대상 인덱스 [0, 1, 2, 3] → [0, 1, 2, 3, 4], 비활성 탭 수 3 → 4.
- 기존 저장·문구 시험과 숫자 허용 목록은 변경하지 않았다. 새 시험은 사이트 5건, 저장 3건, 문구 2건이다. 기존 네 탭의 영문 제한 검사는 유지하고 새 탭에는 주문 문구의 EXP·BEYOND MAX·VIP·D.Va를 쓰면서 `tests/site.test.mjs`의 금지어 정규식을 적용했다.
- 신규 편집 시험 첫 실행은 아이템 목록이 중첩 배열이라 `TypeError: Cannot read properties of undefined (reading 'props')`가 났다. 새 시험의 탐색만 `flat()`에서 `flat(Infinity)`로 바꿨다. `$s/exp13-tests-final.log`와 재실행 `$s/exp13-verified.log`에 기록했다.

## 독립 검증과 남은 진단

`gpt-6.3-astra` high가 저장 시험과 `node --input-type=module -e`로 엔진·문구를 대조하고 입력 코드를 읽었다. 최종 수정 후 편집과 극단값은 T에서 다시 확인했다.

| 발견과 처리 | 결론 변경 | 수치 변경 |
|---|---|---|
| 옛 입력을 두 번 정리하면 기본 키가 추가돼 최초 저장 시험 14/15. 기존 키 보존 수정 후 독립 재실행 15/15 | 예 | 아니오 |
| 속도를 0.5로 바꿀 때 첫 0에서 입력이 닫혔다. 편집 중 칸을 유지하고 2 → 0 → 0.5와 저장 복원을 확인했다 | 예 | 예 |
| 최대 안전 정수만큼 가진 입장권에 패스 보상이 더해지면 invalidCount. 무료·EXP 보상을 모두 더할 수 있는 상한으로 입력과 복원을 제한했다 | 예 | 아니오. 정상 입력은 유지 |
| 284에서 보유 하이퍼 사용 시 오늘 100%, 260에서 사우나·비약 혼합 첫날 233.903%, 미도달 3월 17일 대조 | 아니오 | 아니오 |
| 미제공 문구 한 건 | 아니오 | 아니오 |

최초 타입 검사의 `use-challengers-input.ts` TS2339는 복원 객체에 `expPlan`을 먼저 선언해 해결했다. `$s/exp13-types.log`와 최종 로그를 비교했다. 남은 오류는 `app/exp-efficiency-panel.tsx` 14건, `app/personal-planner.tsx` 6건, `db/index.ts`의 cloudflare:workers 1건, `lib/exp-tables.ts`의 ES2017 대상 BigInt 21건, `worker/index.ts`의 Fetcher·D1Database 2건이다. Git 전역 `C:/Users/nms07/.config/git/ignore` 권한 경고에도 작업 폴더 목록은 출력됐다. 새 의존성, 커밋, push, 배포는 없었다.
