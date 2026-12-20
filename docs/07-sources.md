# 조사 근거와 버전 기록

**기준일은 2026년 12월 12일이다. 두 폴더의 현재 파일을 기준으로 삼고 변경 이력, 테스트에 적힌 의도, 당시 사용자 보고를 대조했다.** 이 자료는 과거 구현을 설명한다. 새 버전의 우선순위와 성능 목표는 설계 제안이다.

## 실제로 대조한 범위

두 폴더는 하나의 Git 저장소를 공유하는 별도 워크트리다. A와 B 모두 커밋하지 않은 변경이 있다. HEAD만 읽으면 A의 데몬과 리소스 패널, B의 분할 작업공간과 모바일 후속 변경 등을 놓친다.

- **A · anywhere_ai** — `implement-pty-terminal-mvp`의 HEAD는 `f4faa1557e853e153ceda3257fa5ddd58e6f32a7`이다. 현재 README와 src·docs·tests 아래 87개 파일의 내용은 B의 기준 커밋 `28abe2d6011f0506730838bc6255b6d6d68448e6`에 있는 같은 경로와 일치했다.
- **B · anywhere_ai-next** — `improve-session-remote`의 HEAD는 `df2e77c25aaec4649118ac66022b22b82b06ca2d`다. README와 src·docs·tests 아래 126개 파일을 목록·버전 대조 대상으로 삼았다. 후속 변경은 현재 파일에서 확인했다.
- **버전 지문** — 각 폴더에서 위 범위의 상대 경로를 바이트 순서로 정렬하고, 파일별 SHA-256과 경로를 담은 shasum 출력 전체를 다시 SHA-256으로 계산했다. A는 `3664d8093be8e72301d45db64b77b46c38de0c43db19f4088c13d35d7a06ddd4`, B는 `6891bb8868932d01029f60204ab0860c3c2bf2ed8d8469a1ff94632a94e50b9b`다. B의 별도 런처 파일의 SHA-256은 `75c3958fe854bbb2e8b681f5d99ba9385cd0225c752ed80b5447dc51d8966062`다.

이 숫자는 대조 범위의 파일 수다. 테스트 통과 건수나 모든 파일에 대한 품질 평가를 뜻하지 않는다. 사용자별 환경 파일, 인증값, 실제 대화 본문과 생성된 빌드는 새 프로젝트에 복사하지 않았다.

### 변경 순서

1. 6월 29일 `f4faa15`에서 PTY 기반 웹 터미널을 만들었다.
2. 11월 7일 `28abe2d`에 A의 추가 개발 상태를 담았다. 같은 날 `b40366c`에서 스크롤, SSH 작업공간과 첨부를 바꿨다.
3. 11월 8일 `4cf46e4`에서 상시 운영 경로를 문서화했다. `8152b90`에서 로그인 검증, `df2e77c`에서 UTF-8과 기존 SSH 세션의 파일 연결을 수정했다.
4. 11월 9~26일의 그룹, 스크롤, 모바일, 분할 창, 일반 창과 빈 기록 제거는 B의 작업 파일과 K1~K4를 함께 확인했다.

## 폴더별 근거 색인

아래 상대 링크는 기존 두 폴더와 새 폴더를 같은 상위 경로에 둔 경우에 열린다. 링크는 각 파일의 현재 내용을 가리킨다.

### A · 원본의 실행과 화면

- **A1** · [사용법과 세션 수명](../../anywhere_ai/README.md), [초기 구조 설명](../../anywhere_ai/docs/architecture.md), [사설망 운영](../../anywhere_ai/docs/tailscale.md), [실제 시작 경로](../../anywhere_ai/src/server/index.ts). direct 수명은 실제 진입점과 데몬 문서를 우선했다.
- **A2** · [세션 데몬 계획과 남은 과제](../../anywhere_ai/docs/session-daemon-development-plan.md), [실행 레지스트리](../../anywhere_ai/src/daemon/session-registry.ts), [웹 클라이언트 재연결 테스트](../../anywhere_ai/tests/server/session-daemon.test.ts). 10회 재시작과 크기 제어권 등 계획 문구를 현재 보장으로 해석하지 않았다.
- **A3** · [최근 터미널 캐시](../../anywhere_ai/src/client/terminal-session-cache.ts), [연결과 렌더링](../../anywhere_ai/src/client/TerminalPane.tsx), [입력·재생 규칙 테스트](../../anywhere_ai/tests/client/terminal-layout.test.ts).
- **A4** · [리소스 패널 계획](../../anywhere_ai/docs/superpowers/plans/2026-07-04-session-resources-panel.md), [리소스 인덱스](../../anywhere_ai/src/server/session-resources.ts), [미디어·다운로드 테스트](../../anywhere_ai/tests/server/http-ws.test.ts), [음성 입력 테스트](../../anywhere_ai/tests/client/speech-recognition.test.ts), [단축키](../../anywhere_ai/src/client/shortcuts.ts).

### B · Next에서 달라진 동작

- **B1** · [운영·SSH·검증 안내](../../anywhere_ai-next/docs/next-workspaces.md), [런처](../../anywhere_ai-next/scripts/run-next.mjs), [개별 프로세스 설정](../../anywhere_ai-next/src/server/config.ts), [PTY 환경](../../anywhere_ai-next/src/server/node-pty-adapter.ts), [tmux 한글 테스트](../../anywhere_ai-next/tests/server/tmux-unicode.test.ts).
- **B2** · [작업공간 안내](../../anywhere_ai-next/docs/web-cmux.md), [배치 관리](../../anywhere_ai-next/src/server/terminal-workspace-manager.ts), [실제 tmux 회귀 테스트](../../anywhere_ai-next/tests/server/terminal-workspace-tmux.test.ts), [여러 탭과 제거 테스트](../../anywhere_ai-next/tests/e2e/terminal-workspaces.pw.ts), [창 도우미 설명](../../anywhere_ai-next/src/browser-extension/normal-window/README.md).
- **B3** · [tmux 상태별 스크롤](../../anywhere_ai-next/src/server/tmux-scroll.ts), [실제 상태 조회와 재연결](../../anywhere_ai-next/src/server/tmux-pty-adapter.ts), [드래그·선택 검사](../../anywhere_ai-next/tests/e2e/terminal-drag.pw.ts), [앱 기록 검사](../../anywhere_ai-next/tests/e2e/terminal-application-scroll.pw.ts), [탐색 전용 검사](../../anywhere_ai-next/tests/e2e/terminal-live-session.pw.ts).
- **B4** · [모바일 개선 및 실기기 한계](../../anywhere_ai-next/docs/mobile-improvements.md), [키 입력과 전송 간격](../../anywhere_ai-next/src/client/terminal-layout.ts), [전송·파일·연결 처리](../../anywhere_ai-next/src/client/TerminalPane.tsx), [모바일 시나리오](../../anywhere_ai-next/tests/e2e/mobile-workspace.pw.ts), [탭별 선택](../../anywhere_ai-next/src/client/tab-session.ts), [그룹 이동 검사](../../anywhere_ai-next/tests/e2e/session-groups.pw.ts).
- **B5** · [세션 복원 및 종료](../../anywhere_ai-next/src/server/session-manager.ts), [데몬 재생 경계](../../anywhere_ai-next/src/server/daemon-pty-adapter.ts), [로컬 통신](../../anywhere_ai-next/src/daemon/server.ts), [서버 시작과 종료](../../anywhere_ai-next/src/server/index.ts).
- **B6** · [파일과 SSH](../../anywhere_ai-next/src/server/workspace-files.ts), [로컬 탐색 범위](../../anywhere_ai-next/src/server/session-resources.ts), [원격 연결과 원본 보존 검사](../../anywhere_ai-next/tests/server/workspace-http.test.ts), [WebSocket 대기열](../../anywhere_ai-next/src/server/websocket.ts), [SQLite 저장](../../anywhere_ai-next/src/server/sqlite-session-store.ts).
- **B7** · [로그인과 그룹 상태](../../anywhere_ai-next/src/client/App.tsx), [인증 처리](../../anywhere_ai-next/src/server/auth.ts), [파일 응답 정책](../../anywhere_ai-next/src/server/app.ts), [파일 화면](../../anywhere_ai-next/src/client/WorkspaceBrowser.tsx), [로그인 검사](../../anywhere_ai-next/tests/e2e/login.pw.ts).
- **B8** · [호스트에서 관리하는 AI 로그인](../../anywhere_ai-next/README.md), [시작 도구와 SSH 대상](../../anywhere_ai-next/src/shared/session-target.ts), [세션 생성 전 검사](../../anywhere_ai-next/src/server/app.ts), [원격 Python 의존 경로](../../anywhere_ai-next/src/server/workspace-files.ts). SSH 셸 우선 접속과 SFTP는 이 의존 관계를 줄이려는 신규 제안이다.
- **B9** · [그룹 초기화와 소속 재계산](../../anywhere_ai-next/src/client/session-groups.ts)의 60~96행, [탭별 저장과 목록 조회](../../anywhere_ai-next/src/client/App.tsx)의 218~286·349~352·457~486·759~765행, [그룹 저장 요청](../../anywhere_ai-next/src/server/app.ts)의 67~75행, [조회 중 배치 정리](../../anywhere_ai-next/src/server/terminal-workspace-manager.ts)의 31~50행. 위 버전 지문 기준이다.

### 두 PC의 화면과 그룹 문제를 조사한 범위

2026년 12월 12일 사용자가 같은 세션을 두 PC에서 열었을 때의 화면·스크롤 문제와 그룹 불일치를 설명했다. 호스트 재부팅 후 유지 요구도 이때 추가됐다. [회고 10절](02-lessons.md#10-다른-pc에서-같은-작업을-열었을-때)에 사용자 관찰과 추정 원인을 구분했다.

B4의 TerminalPane 867~890·1094~1107·1182~1228행에서 크기 전송과 출력 처리를, B6의 websocket 75~113행에서 과거 출력 전달과 크기·스크롤 요청을 확인했다. B5의 session-manager 556~565·613~642·668~674행과 B3의 tmux-pty-adapter 87~106행에서 재시작 경로를 대조했다. 실제 PC 두 대의 접속·저장 순서나 당시 사용 빌드는 확인하지 못했다. [복원 설계](09-session-recovery.md)에는 xterm.js, tmux-resurrect, Apple 자료를 각각 적용 범위 옆에 연결했다.

## C · 기존 프로젝트 대화 기록

아래는 2026년 프로젝트 대화의 식별자다. 사용자 증상과 당시 진단을 구분하고 뒤에 정정한 내용이 있으면 정정본을 우선했다. 개인 작업명, 주소와 인증 정보는 생략했다.

- **C1** · 6월 28~29일. 상시 호스트, 독립 셸, 모바일·음성, 외부 주소와 개발 화면 문의  
  `019f0db6-9225-73c3-bbe9-dac42211fbb9` · `019f10c1-18bf-7ab2-b132-f27e912b2c06`
- **C2** · 6월 30일 시작. 첫 tmux 전환, 빈 화면, 화면 재생 응답이 섞인 사례, pager 환경  
  `019f189b-ad1d-7a91-bead-9392f118d503`
- **C3** · 7월 4일 시작. 최근 산출물, 홈 폴더 지연, WAV, 한글 편집, 긴 출력 탐색  
  `019f2b59-7b1e-72b3-beb4-31e1dd4ecf05`
- **C4** · 7월 28일 시작. 스크롤과 전환, 그룹 공유, 데몬 분리, 키 입력 지연 측정  
  `019fa450-d02e-7b22-98cd-d9260dbc2aea`
- **C5** · 8월 25일. 접속 장애와 복원 작업. 후속 정정에서 기존 Normal과 오래된 tmux 레코드를 구분했다.  
  `01a0369c-c9eb-73a3-8c97-07a85a596ace`
- **C6** · 9~10월 시작. 터널 중단과 사설망 재연결  
  `01a07aa8-8f92-79c1-bc1e-6185b374a512` · `01a14cc1-13e3-7ad3-81b8-17dd49a12a47`
- **C7** · 11월 7~8일. Next의 요청 배경, 상시 서비스, 로그인·UTF-8, 두 버전 비교  
  `01a1b670-641f-7402-80c3-ce6661761690`
- **C8** · 11월 9일 시작. 수동 SSH 이후 앱 스크롤, 드래그·중복 행, 그룹·모바일·분할 창, 빈 기록 제거  
  `01a1beed-e3bd-76f1-a453-b1d241486b00` · `01a1be12-049e-7df3-8377-a4007c55e78d`
- **C9** · 11월 29일. 기존 서비스와 외부 주소 충돌. 후속 요청은 중단 상태여서 결과를 단정하지 않았다.  
  `01a2251b-30e3-7b10-ba5e-fbbf2e71c305`

C7의 7,000줄·약 2,200줄, 메모리, SSH 조회 시간, 복수 첨부와 파일 응답 결과는 **당시 비교 보고의 요약**이다. 그 보고가 가리킨 원시 측정 파일과 HTML은 조사 시점의 테스트 결과 폴더에서 찾지 못했다. 현재 빌드에서 재현했다고 해석하지 않는다.

## K · 공유 지식 원문과 버전

네 자료는 모두 공유 색인에서 상태가 `unclassified`이며 추출 상태는 `ok`였다. 해당 날짜의 관찰을 기록한 보조 자료다. 같은 내용을 담은 로컬 문서와 별개의 독립 증거로 세지 않았다.

- **K1** · tmux 안에서 실행한 원격 앱의 스크롤 · 2026-11-10 색인  
- **K2** · 모바일 입력과 늦은 연결 종료 · 2026-11-11 색인  
- **K3** · 작업공간, 일반 창 도우미와 마지막 기록 제거 · 2026-11-26 색인  
- **K4** · 그룹 이동 메뉴 · 2026-11-09 색인  

K1 제목에는 원본 이름이 쓰였지만 관련 구현과 검사는 B에서 확인했다. K3는 11월 11일 팝업 설명보다 13일의 일반 창 수정과 26일의 마지막 기록 제거 내용을 우선했다.

## 외부 비교 자료와 적용 범위

[원격 서비스 비교](08-competitive-analysis.md)에 2026년 12월 12일 열람한 제품별 공식 문서와 저장소를 해당 설명 옆에 연결했다. 계정·원격 제어·SSH 조건은 접속 방식별로 구분한다. 특히 OpenAI의 [모바일 앱 연결 절차](https://learn.chatgpt.com/docs/remote-connections)와 [CLI의 실험 기능](https://learn.chatgpt.com/docs/cli/reference), Anthropic의 [Remote Control 구독 요건](https://code.claude.com/docs/en/remote-control)과 [Claude Code 자체 인증](https://code.claude.com/docs/en/authentication)은 적용 범위가 다르다.

각 제품의 공식 설명은 지원 범위의 근거로 사용했다. 미기재 기능을 미지원으로 판정하지 않았다. 과거 C7 비교 대상에 Termote, Termix, cmux와 SSH 기반 대안을 보탰다. 과거 비교의 성능 수치를 경쟁 제품의 결과로 사용하지 않았다. R13~R16과 T19~T23은 제안이며 제품 간 우열은 직접 측정하기 전이다.


## 확인한 범위와 남은 검증

B4의 11월 11일 모바일 기록은 단위·서버 검사 273개, Chromium 29개와 WebKit 13개를 보고한다. B2의 같은 날짜 후속 기록은 단위·서버 등 283개, 운영 화면에 모의 서버를 붙인 Chromium 34개와 WebKit 작업공간 5개, 별도 개발 화면 WebKit 18개를 보고한다. 범위와 시점이 달라 합산하지 않는다.

기존 두 버전은 문서와 로컬 파일을 대조했다. 두 서비스의 현재 가동 여부, 실제 단말·SSH·tmux 동작, 보안 상태를 새로 시험하지 않았다. [구조 설계](03-architecture.md)의 인증·파일 격리 제안에는 해당 절의 OWASP 지침을 함께 사용했다. [인수 테스트](06-acceptance.md)는 새 구현을 만든 뒤 실행할 계획이다.

[문서 목차로 돌아가기](README.md)
