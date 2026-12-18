① 못 한 것·건너뛴 것·대신 한 것 — 요청한 17건과 A·B·C, 전체 시험·린트·빌드 누락 없음. 실기기 배치와 실제 키보드 조작은 확인하지 않았다. 탭 순서는 요청한 렌더 HTML 검사로 확인했다.  
② 고장 났거나 못 쓴 도구 — `git --no-optional-locks status --short --branch`에서 `warning: unable to access 'C:\Users\nms07/.config/git/ignore': Permission denied` 경고가 났다. 명령은 성공했고 브랜치와 변경 목록을 읽었다. 전역 설정을 바꾸거나 다른 방법으로 접근하지 않았다.  
③ 주문과 다르게 한 것 — 없음.

# 챌린저스 시즌5 4차 수정

**기본 가정이 바뀌었다.** 새 화면·저장 기본값은 끔(`highestOnly`)이다. 보스마다 가장 높은 난이도 하나만 점수·코인에 반영한다. 기존 저장 선택은 유지한다. 엔진의 `lowerDifficulty = "include"` 기본값은 그대로다. 278레벨에 하드 스우를 선택하면 합산 시 15,100점으로 골드에 도달하고, 새 기본값에서는 14,700점으로 300점이 남는다. **달성 결론·수치 변경 예.**

작업 경로는 `C:\dev\worktrees\challengers-s5`, 브랜치는 `claude/challengers-s5`다. 2026-12-13 구현 담당의 자체 확인 기록이다. 커밋·push·배포·브랜치 전환·stash·메모리 조회·의존성 추가는 하지 않았다. 보스 미션 반복 주기 문장은 추가하지 않았고 시즌 전에도 일과 예측을 제공한다.

## 실행 결과

| 확인 명령 | 결과 | 결과 파일·검사 대상 |
|---|---|---|
| `pnpm.cmd build` | 성공. 홈과 /challengers 정적 경로 생성 | `dist/server/index.js`, `dist/client/assets/challengers-planner-DxCKoG3J.js` |
| `node --test tests/*.test.mjs` | 새 빌드에서 406개 통과, 실패·건너뜀 0 | `tests/*.test.mjs`, `dist/server/index.js` |
| `pnpm.cmd lint` | 종료 코드 0 | 프로젝트 ESLint 대상, 이번 수정은 `app/challengers/`, `lib/`, `tests/` |
| `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | 53개 통과, 실패·건너뜀 0. 화면 21개·저장 2개 추가 | `tests/challengers-site.test.mjs`, `tests/challengers-saved.test.mjs` |
| `node --input-type=module -e`로 TypeScript `getSyntacticDiagnostics`, `getSemanticDiagnostics` 실행 | 화면 3개 파일 진단 0건 | `app/challengers/challengers-planner.tsx`, `app/challengers/use-challengers-input.ts`, `app/challengers/page.tsx` |
| `Get-Content -Encoding utf8 docs/research/challengers-s5-notice-crosscheck.md \| Select-String 'highestOnly\|합산하지'` | 1번 행의 지금 값과 이에 맞춘 대조 방법 3번 확인 | `docs/research/challengers-s5-notice-crosscheck.md` |
| `Get-Content -Encoding utf8 app/challengers/challengers.css \| Select-String 'order: 1;\|position: sticky\|bottom: 0;'` | 탭의 하단 배치 규칙 확인 | `app/challengers/challengers.css` |
| `Get-FileHash app/page.tsx,lib/challengers-s5-data.mjs,lib/challengers-growth.mjs,lib/challengers-score.mjs,lib/challengers-calendar.mjs,package.json,tests/site.test.mjs` | 명령에 적은 7개 파일의 SHA-256이 수정 전과 일치. 작업 시작 전에 변경돼 있던 마지막 두 파일도 유지 | 명령의 파일 7개 |

출력은 이 보고서 `docs/research/challengers-s5-fix-4.md`에 요약했다. 별도 실행 로그는 만들지 않았다.

## 항목별 결과와 인용문 위치

아래 표의 파일명은 다음 경로를 가리킨다. 각 행의 시험 명령은 위에서 함께 실행한 두 파일 중 해당 검사를 포함한 명령이다. 마지막 열은 계산 수치나 사용자에게 제시하는 예측 결론이 바뀌는지를 뜻한다.

| 파일명 | 결과 경로 |
|---|---|
| 문구 | `lib/challengers-copy.mjs` |
| 화면 | `app/challengers/challengers-planner.tsx` |
| 입력 | `app/challengers/use-challengers-input.ts` |
| 저장 | `lib/challengers-saved.mjs` |
| 스타일 | `app/challengers/challengers.css` |
| 대조표 | `docs/research/challengers-s5-notice-crosscheck.md` |

| 항목 | 결과 파일 | 확인 명령 | 통과한 내용과 문구 위치 | 결론·수치 변경 |
|---|---|---|---|---|
| 1 | 문구·화면·입력·저장·스타일 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `placeholder`, `pastHelp`를 과거 두 칸과 결과 자리에 넣었다. 날짜만 고르거나 한 칸만 채우면 결과가 없다. `0%` 입력 후 삭제·재복원도 빈칸이다. | 예 |
| 2 | 문구·화면·입력 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `chooseDate`를 날짜 버튼 아래에 두었다. 처음에는 오류가 없고 미래 날짜에는 재선택 오류가 뜬다. | 아니오 |
| 3 | 문구·화면·스타일 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `routine`, `backToSpeed`, `park`, `hunt`, `chooseRoutine`, `routineNote`, `routineExtra`를 일과 전환과 결과에 썼다. 전환하면 기록 입력과 결과가 접힌다. 0판·0시간은 안내만 나오고 늦는 일과 결과에는 회색 덧붙임이 나온다. | 예 |
| 4 | 문구·화면·입력·저장·대조표 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `include`, `includeHelp`를 스위치와 그 아래에, `assumption`, `include`, `comparison`을 하단에 썼다. 스우 노멀·하드를 체크한 260레벨에서 기본 총점 4,500점, 보스 400코인이다. 합산을 켜면 4,900점, 600코인이다. 기존 별도 키와 본문 선택을 모두 검사했다. | 예 |
| 5 | 문구·화면·입력·스타일 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `intro`, `tierHelp`는 제목 아래, `job`은 입력 아래, `example`은 카드 위다. 260·0·브론즈를 유지했다. 첫 입력 뒤 예시 안내가 사라진다. `tierOption`은 10개 전부 필요 점수를 표시한다. 긴 목표 이름을 위해 선택 칸을 한 줄로 분리했다. | 아니오 |
| 6 | 문구·화면 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `ifLevel`, `diamond`, `checkOne`, `canSkip`, `cannotSkip`을 생략 가능 목록에 썼다. 골드 280레벨과 다이아몬드 294레벨 60% 조건, 현재 레벨에서 보스를 뺐을 때의 두 결과를 확인했다. | 아니오 |
| 7 | 문구·화면·스타일 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `bossTodo` 버튼과 `hildeTodo`를 이번 주 할 일에 넣었다. 마스터 이상에서만 나온다. 버튼 핸들러를 호출해 잡을 보스 탭 선택과 해당 탭 포커스 요청을 확인했다. | 아니오 |
| 8 | 문구·화면 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `passHelp`와 `passLocked`를 코인 탭에 썼다. 가격과 최대 횟수는 `WEEKLY`에서 읽는다. 이용 가능한 패스가 있을 때는 잠금 문장을 뺀다. 이번 주 카드의 `missed`는 0번이면 숨기고 1번·2번이면 계산값이 나온다. | 아니오 |
| 9 | 문구·화면 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `early`, `earlyLimit`을 결과 카드에 썼다. 230레벨에서 다음 할 일과 예측 시작 레벨이 나온다. 259레벨 보스 보상과 예측 잠금도 유지된다. | 아니오 |
| 10 | 문구·화면 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `previewDuration`과 `messages.afterSeason`을 두 예측의 결과에 썼다. 미리보기에서 예상일을 숨기고 소요일과 종료 전 도달 여부를 표시한다. 하루 평균 경험치는 작은 글씨로 내렸다. | 예 |
| 11 | 문구·화면 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `bossHelp`를 보스 탭 첫 줄에, `entryLow`를 입장 레벨 미달 줄에 썼다. 체크는 남고 입장 전 보상 제외가 표시된다. | 아니오 |
| 12 | 문구·화면 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `remaining`을 티어별 오른쪽에, `ranking`을 하단에 썼다. 262레벨 브론즈에서 `1,400점 남음`을 확인했다. | 아니오 |
| 13 | 문구·화면 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `coinTitle`, `coinHelp`를 코인 카드 제목과 바로 아래에 썼다. 집계 기준과 상급 코인 출처가 나온다. | 아니오 |
| 14 | 문구·화면·스타일 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `difference`를 접힌 하단 버튼에 넣었다. 400점 차이에서도 처음에는 접혀 있고, 상세 영역에는 5,500점과 5,100점이 나온다. 차이가 없으면 `assumption`을 쓴다. | 아니오 |
| 15 | 문구·화면 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `resetTime`을 이번 주 주간 성장 미션 체크칸 설명에 썼다. 게임에서 완료한 뒤 여기에도 체크하는 순서가 나온다. | 아니오 |
| 16 | 문구·화면 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `basis`는 펼친 계산 기준에, 챌린저스 월드 표기는 `routineNote`에 썼다. 네 탭과 두 예측의 렌더 텍스트·레이블·예시에서 금지어와 영어 코드명이 없었다. 공지 표기 HEXA, 스탯의 로마 숫자, n%는 구분했다. | 아니오 |
| 17 | 문구·화면 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | `preview`, `previewNote`를 위쪽 공통 영역에 썼다. 12/16의 네 탭에서 보이고 12/17부터 사라진다. `-preview` 키는 실제 시즌의 주간 기록에 쓰이지 않는다. 저장 키 자체를 삭제하는 변경은 없다. | 아니오 |
| A | 화면·문구 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | 미리보기에서는 `addDays(MISSION_START, days)`가 `GROWTH_END`인 3/18 이상인지 검사한다. 12/13 브론즈 266레벨 0%, 전날 265레벨 98.9%와 262레벨 0%, 하루 0판·2.5시간 일과는 각각 92일이다. 두 경우 모두 12/17부터 계산한 3/19 기준으로 경고가 뜬다. 예측 함수가 반환하는 3/15은 화면에 나오지 않는다. | 예 |
| B | 화면·문구 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | 작성자 제공 문장 `maintenance`는 한국 날짜 12/17이면서 1주차일 때만 나온다. 한국 자정 전후 양쪽 경계 네 시점을 검사했다. 점검 종료 시각은 넣지 않았다. | 아니오 |
| C | 화면·스타일 | `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs` | 탭 목록을 본문 바로 앞으로 옮겼다. 선택 탭과 연결된 패널만 각각 `tabIndex={0}`이다. 네 탭의 렌더 HTML에서 다음 포커스 대상을 확인했다. CSS의 `order`와 `sticky`로 하단 배치를 유지했다. | 아니오 |

## 문장 출처와 대조

- 목록 원문은 `docs/research/challengers-s5-newbie-review.md`의 항목별 ④다. 아래 명령으로 `lib/challengers-copy.mjs`의 출력과 대조해 인용문 **33개**, 예시·버튼·칸 이름 등 **11개**가 일치했다. 원문의 ○에는 시험값 2를 넣었다. 비교 점수와 소요일은 원문 사례의 값을 함수에 넣었다.
- **사용자가 별도로 작성한 B 한 줄**은 「12/17 점검이 끝난 뒤부터 미션이 시작됩니다.」다. `lib/challengers-copy.mjs`의 `copy.maintenance`이며 목록 인용문 수에는 넣지 않았다.
- 패스 잠금 안내는 잠겨 있을 때만 원문의 두 번째 문장을 이어 붙인다. 하단 계산 기준을 펼치면 스위치 문구와 현재 상태(켬·끔)를 함께 표시한다.

```powershell
node --input-type=module -e "import {readFileSync} from 'node:fs'; import {copy as c,messages as m} from './lib/challengers-copy.mjs';import assert from 'node:assert/strict';const review=readFileSync('docs/research/challengers-s5-newbie-review.md','utf8');const expected=review.split(/\r?\n/).filter(s=>s.trimStart().startsWith('> ')).map(s=>s.trim().slice(2).replace('○','2'));const actual=[c.pastHelp,c.chooseDate,c.chooseRoutine,c.routineNote,c.routineExtra,c.include,c.includeHelp,c.comparison(5500,5100),c.assumption,c.intro,c.tierHelp,c.job,c.example,c.ifLevel({level:280,exp:0},'골드'),c.checkOne,c.diamond,c.bossTodo,c.hildeTodo,c.passHelp+' '+c.passLocked,c.missed(2),c.early,c.earlyLimit,c.previewDuration(82,false),m.afterSeason,c.bossHelp,c.entryLow,c.ranking,c.coinTitle,c.coinHelp,c.difference(400),c.resetTime,c.preview,c.previewNote];assert.deepEqual(actual,expected);console.log('quotes identical',expected.length);const inline=[c.placeholder.level,c.placeholder.exp,c.routine,c.backToSpeed,c.park,c.hunt,c.tierOption({id:'gold',points:15000}),c.canSkip,c.cannotSkip,c.remaining(1400),c.basis];for(const s of inline)assert.ok(review.includes(String.fromCharCode(96)+s+String.fromCharCode(96)),s);console.log('inline identical',inline.length);"
```

## 바꾼 기존 시험과 이유

확인 명령은 각 파일에 대해 `node --test tests/challengers-site.test.mjs tests/challengers-saved.test.mjs`이며 모두 통과했다. 기존 시험을 삭제하거나 건너뛰지 않았다.

### `tests/challengers-site.test.mjs`

- 공통 화면 도우미 `screen`은 강제로 켜던 합산을 없애고 실제 복원 함수를 사용한다. 과거 기록의 null은 빈 문자열로, 예시 여부는 입력 유무로 표시한다.
- 「서버 첫 화면」은 4·16·17번에 맞춰 미리보기와 하단 버튼·기준 문장을 바꿨다.
- 「한국 시간 목요일 0시」는 8번에 맞춰 0번 숨김과 1번 문장을 검사한다.
- 「260 미만도 보스 보상」은 9번 문장으로 바꾸고 기존 1,900점·600코인 검증에 합산을 명시했다.
- 「티어 사다리의 10개 목표」는 점수만 채운 힐데 사례를 유지하도록 합산을 명시하고 14번의 차이 문장을 검사한다.
- 「하위 보상 가정」은 합산을 명시하고 4·6·14번의 비교 문구, 생략 문구, 기본 접힘을 검사한다. 두 가정의 총점 검사는 유지했다.
- 「속도 예측과 대략적인 일과 예측」은 이전 경험치 0%를 명시하고 두 모드를 따로 렌더한다. 3·10번의 주의 문장과 0/0 안내로 바꿨다. 179일과 누락 항목 검사는 유지했다.
- 「힐데 입장 문구와 세 경계」는 11번의 입장 불가 문구로 교체했다. 경계별 개수와 체크 유지 검사는 그대로다.
- 「복원할 수 없는 기간」은 2번에 맞춰 날짜가 비면 회색 안내를 기대한다. 이틀 기록의 평균은 그대로 검사한다.
- 「시작 전에는 속도와 일과 모두」는 1·3·10번에 따라 이전 경험치 0%를 넣고 모드별로 시작 전 소요일 한 개와 시작 후 예상일을 검사한다.
- 「날짜 역전」은 1번에 따라 교환 대상 두 사례에서 누락된 과거 레벨 또는 경험치를 채웠다. 날짜 역전 때 교환 금지는 유지했다.
- 「300·350레벨」은 1번에 따라 마지막 299레벨 도달 사례에 이전 기록과 날짜를 넣었다. 300·350레벨 차단 검사는 그대로다.

### `tests/challengers-saved.test.mjs`

- `old rules keep valid direct checks once and refresh the version`은 저장 기본 변경에 따라 4,500점을 검사하고 합산 4,900점도 따로 유지한다.
- `round trip stores inputs only and preserves a fixed previous date`는 저장 본문에도 포함되는 `lowerDifficulty`를 왕복 대상에 넣었다.
- `saved Hilde checks revive at entry and 300 and 350 retain both level fields`는 입장 후 최고 난이도 13,000점과 기존 합산 27,000점을 모두 검사한다.
