① 못 한 것·건너뛴 것·대신 한 것 — 5건과 요청한 시험·린트·빌드 누락 없음. 지정 메모 폴더에 마지막 독립 검증 전문이 없어 지시대로 `docs/research/challengers-s5-fix-4.md`와 요청 요약을 사용했다. 화면 확인은 React 렌더 HTML과 입력 훅으로 했다.  
② 고장 났거나 못 쓴 도구 — `rg` 미인식, 지침 경로 조회 오타, Git 전역 ignore 읽기 권한 경고가 있었다. 빌드 전 전체 시험은 `/personal`에서 `308 !== 404`로 1개 실패했다. 새 빌드에서 같은 시험을 포함해 410개가 통과했다. 아래에 처리 내역을 적었다.  
③ 주문과 다르게 한 것 — 없음.

# 챌린저스 시즌5 5차 수정

2026-12-13 구현 담당 자체 확인 기록이다. 모든 상대 경로의 기준은 `C:\dev\worktrees\challengers-s5`다. 결과는 이 파일 `docs/research/challengers-s5-fix-5.md`에 기록했다. 별도 실행 로그는 만들지 않았다.

## 항목별 결과

공통 시험 파일은 `tests/challengers-site.test.mjs`다. 아래 각 행의 명령으로 다섯 시험을 묶어 실행했다. 제품 코드 수정 전에는 다섯 건이 각각 해당 증상에서 실패했고 수정 뒤에는 5개 통과, 실패·건너뜀 0개였다. 결론은 사용자에게 보이는 판단이나 예측 결과가 달라지는지, 수치는 같은 입력의 계산값이 바뀌는지를 뜻한다.

| 항목 | 고친 파일 | 확인 명령 | 확인 결과 | 결론 변경 | 수치 변경 |
|---|---|---|---|---|---|
| ① 힐데 격파 조건 | `app/challengers/challengers-planner.tsx` | `node --test --test-name-pattern="5차" tests/challengers-site.test.mjs` | 295레벨 마스터에서 스우 익스트림·칼로스 노멀·힐데 노멀을 체크했다. 힐데 제외 시 76,900점, 여유 6,900점, `hildeMet=false`다. 힐데 줄에는 기존 `messages.scoreOnly`가 나오고 스우 줄은 점수 부족, 칼로스 줄은 생략 가능으로 나온다. | 예, 미달 사유 정정 | 아니오 |
| ② 과거 레벨 지우기 | `app/challengers/use-challengers-input.ts`, `app/challengers/challengers-planner.tsx` | `node --test --test-name-pattern="5차" tests/challengers-site.test.mjs` | 현재 266, 과거 300, 저장 모드 `routine`을 복원하면 과거 레벨 제한에 맞춰 `speed`로 연다. 과거 레벨을 지운 직후에도 빈칸이 남고, 265를 넣으면 기록 기반 하루 평균이 뜬다. 다음 저장에서도 기록 모드와 기존 일과 설정 7판·사냥 2칸을 유지했다. | 예, 자동 전환 방지 | 아니오 |
| ③ 달성 안내와 입력 오류 | `app/challengers/challengers-planner.tsx` | `node --test --test-name-pattern="5차" tests/challengers-site.test.mjs` | 브론즈 현재 267레벨 0%에서 어제 268레벨 0%면 역전 설명과 교환 버튼이 함께 나온다. 어제 267레벨 0%면 정체 설명이 나오고 교환 버튼은 없다. 어제 266레벨 0%면 오류 없이 목표 점수 달성 안내가 나온다. | 예, 오류 안내 우선 | 아니오 |
| ④ 스위치와 코인 | `lib/challengers-copy.mjs`, `app/challengers/challengers-planner.tsx` | `node --test --test-name-pattern="5차" tests/challengers-site.test.mjs` | 「잡을 보스」의 스위치 켬·끔 양쪽에서 기존 설명 바로 다음 문단이 제공 문장과 정확히 일치한다. | 아니오 | 아니오 |
| ⑤ 패스 설명 | `lib/challengers-copy.mjs`, `app/challengers/challengers-planner.tsx` | `node --test --test-name-pattern="5차" tests/challengers-site.test.mjs` | 「코인·시즌 미션」의 「주간 성장 미션」 제목 바로 아래에서 첫 주 0회, 사용 가능 1회, 사용 후 0회 모두 제공 문장과 정확히 일치한다. 가격·한도는 계속 `WEEKLY`에서 읽는다. | 예, 사용·해제 가능 범위 정정 | 아니오 |

①에 새 문장은 필요 없다. 「이번 주」의 힐데 노멀 줄에 `lib/challengers-copy.mjs`의 기존 「점수는 채웠습니다. 힐데 격파가 남았습니다.」를 재사용했다. 점수가 부족할 때는 기존 「빼면 지금 점수로는 모자랍니다」가 나온다.

## 바꾼 기존 시험과 이유

- `tests/challengers-site.test.mjs`의 「8. 패스 가격·한도와 잠금은 상태에 맞고 이번 주에는 놓친 횟수만 보인다」 1건을 「8·5차 ⑤ 패스 가격·한도와 사용·해제 조건을 함께 보여 주고 이번 주에는 놓친 횟수만 보인다」로 변경했다. ⑤의 명세가 바뀌어 0회일 때 예전 잠금 문장을 요구하던 검사를 새 문장 전체와 이전 잠금 문장의 부재를 확인하는 검사로 바꿨다. 이번 주의 놓친 횟수 검사는 유지했다. 위 5차 시험 명령으로 통과했다.
- 같은 파일에 ①~④ 시험 4개를 추가했다. 기존 시험을 삭제하거나 건너뛰지 않았다. `tests/site.test.mjs`는 수정하지 않았다.

## 실행 결과와 결과 파일

| 확인 명령 | 결과 | 결과 파일 또는 검사 대상 |
|---|---|---|
| `node --test tests/*.test.mjs` | 빌드 전 409개 통과·1개 실패. 새 빌드 후 410개 통과, 실패·취소·건너뜀 0개 | `tests/*.test.mjs`, `dist/server/index.js` |
| `pnpm.cmd lint` | 종료 코드 0 | `app/challengers/challengers-planner.tsx`, `app/challengers/use-challengers-input.ts`, `lib/challengers-copy.mjs`, `tests/challengers-site.test.mjs` 포함 프로젝트 ESLint 대상 |
| `pnpm.cmd build` | 성공. `/`와 `/challengers` 정적 경로 생성 | `dist/server/index.js`, `dist/client/assets/challengers-planner-DOW3wWe9.js` |
| 아래 TypeScript 진단 명령 | 구문·의미 진단 각 파일 0건 | `app/challengers/challengers-planner.tsx`, `app/challengers/use-challengers-input.ts` |
| 아래 원문 대조 명령 | ④⑤ 모두 일치 | `docs/research/challengers-s5-newbie-review.md` 끝 「추가 2건」, `lib/challengers-copy.mjs` |
| 아래 `Get-FileHash` 명령 | 작업 전후 SHA-256 8개 일치 | 명령에 쓴 홈·데이터·성장·점수·주차·저장·패키지·기존 사이트 시험 파일 |

```powershell
node --input-type=module -e "import ts from 'typescript'; const config=ts.readConfigFile('tsconfig.json',ts.sys.readFile); const {options}=ts.parseJsonConfigFileContent(config.config,ts.sys,process.cwd()); const files=['app/challengers/challengers-planner.tsx','app/challengers/use-challengers-input.ts']; const p=ts.createProgram(files,options); for(const f of files){const src=p.getSourceFile(f);if(!src)throw Error(f);const d=[...p.getSyntacticDiagnostics(src),...p.getSemanticDiagnostics(src)];console.log(f,d.length);for(const e of d)console.log(src.getLineAndCharacterOfPosition(e.start).line+1,ts.flattenDiagnosticMessageText(e.messageText,' '));if(d.length)process.exitCode=1;}"
node --input-type=module -e "import {readFileSync} from 'node:fs'; import assert from 'node:assert/strict'; import {copy} from './lib/challengers-copy.mjs'; const doc=readFileSync('docs/research/challengers-s5-newbie-review.md','utf8'); const lines=doc.split('## 추가 2건').at(-1).split(/\r?\n/).filter(s=>s.trimStart().startsWith('> ')).map(s=>s.trim().slice(2)); assert.deepEqual([copy.includeCoinHelp,copy.passHelp],lines);console.log('exact matches',lines.length);"
Get-FileHash app/page.tsx,lib/challengers-s5-data.mjs,lib/challengers-growth.mjs,lib/challengers-score.mjs,lib/challengers-calendar.mjs,lib/challengers-saved.mjs,package.json,tests/site.test.mjs | Format-List Path,Hash
```

## 실행 중 오류와 재확인

- `rg --files`는 PowerShell에서 `CommandNotFoundException`으로 실행되지 않았다. `Get-ChildItem`, `Select-String`으로 관련 파일과 문구를 확인했다.
- 추가 지침 조회 중 `app` 앞에 백틱이 잘못 들어가 `Get-ChildItem`에서 「경로에 잘못된 문자가 있습니다」와 경로 없음 오류가 났다. `Get-ChildItem -LiteralPath '.','app','app/challengers','lib','tests','docs','docs/research' -Filter AGENTS.md -Force`로 다시 확인했다. 해당 경로에 추가 파일은 없었다.
- `git status --short`는 `warning: unable to access 'C:\Users\nms07/.config/git/ignore': Permission denied` 경고와 함께 작업 목록을 반환했다. 전역 설정은 변경하지 않았다.
- 빌드 전 `node --test --test-name-pattern="서버는 /personal" tests/site.test.mjs`로 `tests/site.test.mjs:221`의 `308 !== 404`를 재현했다. `pnpm.cmd build` 후 `node --test tests/*.test.mjs`에서 해당 시험도 통과했다. 기존 빌드가 308을 반환한 원인은 별도로 확정하지 않았다.

커밋·push·배포·브랜치 전환·stash·메모리 조회·의존성 추가는 하지 않았다.
