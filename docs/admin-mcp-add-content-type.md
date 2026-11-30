# 관리자 MCP에 새 데이터 종류 추가하는 법

관리자 MCP(PACE-333)에 강사, 워크숍 같은 새 데이터를 추가할 때의 순서와 완료 기준이다.
메인 비주얼(`MainVisual`)이 기준 구현이다. 막히면 아래 파일을 그대로 따라 만든다.

전체 구조와 보안 결정은 `docs/admin-local-db-mcp-poc-decisions.md`, 운영 현황은 `.agent/admin-mcp-production-checklist.md`를 본다.

## 먼저 정할 것

- **읽기와 수정은 티켓을 나눈다.** 읽기를 먼저 내보내고, 수정은 별도 티켓과 별도 PR로 한다.
- **개인정보와 금전 데이터(주문, 사용자)는 읽기 전용만 검토한다.** 이름·이메일 가림 처리를 먼저 정한다. 수정 기능은 만들지 않는다.
- **권한 범위 이름은 `mcp:<대상>:read`, `mcp:<대상>:write`로 한다.** 예: `mcp:instructor:read`.
- **MCP는 데이터베이스에 직접 붙지 않는다.** 항상 Pacemaker API(`src/app/api/mcp/...`)를 거친다.

## 파일 구성

메인 비주얼 기준으로 새 종류마다 아래 파일이 생긴다.

| 위치                                    | 하는 일                                    | 메인 비주얼 예시                             |
| --------------------------------------- | ------------------------------------------ | -------------------------------------------- |
| `src/app/api/mcp/<대상>/route.ts`       | 서버: 목록 조회                            | `src/app/api/mcp/main-visual/route.ts`       |
| `src/app/api/mcp/<대상>/[id]/route.ts`  | 서버: 한 건 조회와 수정 제안               | `src/app/api/mcp/main-visual/[id]/route.ts`  |
| `src/app/api/mcp/<대상>/apply/route.ts` | 서버: 수정 적용                            | `src/app/api/mcp/main-visual/apply/route.ts` |
| `src/lib/mcp-<대상>-*.ts`               | 서버: 수정 가능 항목, 입력 검증, 변경 토큰 | `src/lib/mcp-main-visual-change.ts`          |
| `mcp/src/tools/<대상>.ts`               | MCP 프로그램: 도구 등록                    | `mcp/src/tools/main-visual.ts`               |
| `mcp/src/api.ts`                        | MCP 프로그램: 서버 호출 함수               | `listMainVisuals` 등                         |
| `mcp/mcpb/manifest.json`                | 확장 파일의 도구 목록                      | 도구 6개                                     |

공통으로 쓰는 것은 새로 만들지 않는다.

- `authorizeMcpRequest` (`src/lib/mcp-request-auth.ts`): 토큰, 권한 범위, 현재 관리자 역할을 한 번에 확인한다. 모든 경로의 첫 줄에서 부른다.
- `mcpErrorResponse`, `MCP_NO_STORE_HEADERS`: 오류 응답 형식과 캐시 금지 헤더.
- `textResult`, `errorResult` (`mcp/src/tools/shared.ts`): 도구 응답 형식.
- `sign_in`, `sign_out`은 `mcp/src/tools/session.ts`에 한 번만 있다. 종류마다 만들지 않는다.

## 순서

1. **서버 경로를 만든다.** 첫 줄은 `authorizeMcpRequest(request, <권한 범위>)`다. 입력은 서버에서 검증한다(길이, 형식, 허용 항목). 응답에는 필요한 항목만 `select`로 고른다.
2. **권한 범위를 코드에 추가한다.** 서버는 `src/lib/mcp-api-token.ts`, MCP 프로그램은 `mcp/src/config.ts`에 상수를 둔다.
3. **MCP 도구를 만든다.** `mcp/src/tools/<대상>.ts`에 `register<대상>Tools(server, deps)`를 만들고 `mcp/src/tools.ts`의 `registerTools` 목록에 한 줄 추가한다. `sign_in` 그룹은 마지막에 둔다.
4. **설정 파일의 도구 목록을 갱신한다.** `mcp/mcpb/manifest.json`에 도구 이름과 설명을 추가한다. 안 맞으면 `mcp/src/manifest.test.ts`가 실패한다.
5. **수정 기능이면 미리보기, 확인, 적용 순서를 지킨다.** 제안 도구는 아무것도 쓰지 않고, 적용 도구는 사용자가 확인한 뒤에만 부른다. 적용은 미리보기 때의 행 상태가 그대로일 때만 되게 하고, 변경 기록(`McpAuditLog`)을 남긴다.
6. **테스트를 쓴다.** 서버 경로(권한 없음 401, 범위 없음 403, 일반 사용자 403, 잘못된 입력 거부)와 MCP 도구를 모두 시험한다.
7. **문서를 갱신한다.** `mcp/README.md`의 도구 목록과 운영 점검표.

## Clerk 권한 범위 만들기 (운영 반영 전, 한 사람이 맡는다)

- 권한 범위 생성은 Clerk 대시보드(OAuth applications → Scopes)에서만 된다.
- 개발과 운영 인스턴스에 각각 만들고, MCP OAuth 앱에 할당한다. 운영 설정 변경이므로 담당자 승인을 받는다.
- 새 권한 범위가 필요한 도구는 기존에 로그인한 관리자가 다시 로그인해야 쓸 수 있을 가능성이 있다. 이 동작은 아직 시험하지 않았으니 첫 기능에서 확인하고 이 문서에 적는다.

## 완료 기준 (티켓마다 확인)

- [ ] 서버 경로가 `authorizeMcpRequest`로 시작하고, 권한 범위가 읽기와 쓰기로 나뉘어 있다.
- [ ] 서버에서 입력을 검증하고, 응답에 불필요한 항목(개인정보 포함)이 없다.
- [ ] 수정 기능은 미리보기, 사용자 확인, 변경 기록을 갖췄다.
- [ ] `mcp/` 테스트, 루트 테스트, 타입 검사, 린트, 빌드가 통과한다.
- [ ] `mcp/mcpb/manifest.json` 도구 목록이 서버 등록과 같다.
- [ ] 운영 Clerk에 권한 범위를 만들고 할당했다 (운영에 켤 때).
- [ ] 새 확장 파일(`.mcpb`)이 필요하다. 도구가 늘면 버전을 올려 관리자에게 다시 전달한다. 도구 티켓마다 배포하지 말고 여러 개를 모아 한 번에 낸다.

## 알려진 한계

- 변경 기록 테이블(`McpAuditLog`)에는 어떤 종류의 데이터인지 구분하는 열이 없다. 다른 종류의 데이터를 수정하는 기능이 생기기 전에 `entityType` 열을 추가할지 정해야 한다. (데이터베이스 변경이라 별도 PR)
- 서버 경로의 공통 뼈대는 아직 정리하지 않았다. 지금은 메인 비주얼 경로를 보고 같은 순서로 만든다.

## 함께 보면 좋은 문서

- `docs/admin-local-db-mcp-poc-decisions.md`: 설계 근거와 남은 위험.
- `mcp/README.md`: MCP 프로그램의 구조와 실행 방법.
- `docs/admin-mcp-desktop-extension-guide.md`: 관리자용 확장 파일 설치 안내.
- `.agent/admin-mcp-production-checklist.md`: 운영 적용 현황과 남은 확인 항목.
