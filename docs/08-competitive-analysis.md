# Codex·Claude의 원격 기능과 웹 터미널 사이에서 우리가 풀 문제

**AI 계정 없이도 내 컴퓨터의 셸과 파일에 접근하고, 특정 CLI가 멈춰도 다른 도구로 작업을 이어가는 것**을 2027v1의 첫 번째 목표로 삼는다. 예를 들어 휴대폰에서 Codex 인증이 만료된 것을 확인한 뒤, 옆 셸에서 계속 돌던 테스트 결과를 읽고, 실패한 두 줄만 골라 Claude Code의 초안으로 옮길 수 있어야 한다. 원래 셸을 재시작하거나 전체 대화를 다른 회사에 보낼 이유가 없다.

2026년 12월 12일 기준 공식 문서·프로젝트 저장소를 비교했다. 지원 여부는 아래에 적은 접속 방식에 한정한다. 2027v1은 설계 단계다. 비교 제품을 설치해 속도나 안정성을 측정하지 않았다.

## 1. 어디에서 선택이 갈리는가

- **같은 AI의 대화를 이어 보고 변경을 승인하려면** Codex나 Claude Code의 공식 원격 기능부터 검토한다. 대화, 도구 요청, 승인, 작업 완료를 제품이 직접 다룬다. 일반 터미널 출력만으로 이를 정확히 판별하기는 어렵다.
- **여러 AI를 휴대폰에서 조작하려면** HAPI, Happier, Happy가 이미 후보에 든다. 셸과 파일까지 포함하면 Termote가 가까운 비교 대상이다. 여러 모델을 보여 주는 것만으로는 선택할 이유가 약하다.
- **서버 한 대에서 셸을 유지하려면** SSH와 tmux를 먼저 비교한다. 브라우저와 파일 관리가 필요하면 Termix도 검토한다. 이들 역시 AI 회사와 관계없이 쓸 수 있는 경로다.
- **2027v1을 선택할 이유로 검증할 상황**은 서로 다른 도구·머신·계정을 한 화면에서 쓰다가 인증, 연결, 입력 대상이 바뀔 때다. 사용자가 어떤 실행이 남았고 어떤 자료를 어디로 보낼지 확인한 뒤 다음 행동을 고를 수 있어야 한다.

### 원격 머신에서 요구하는 조건 비교

아래는 같은 서버에서 셸과 파일을 쓰려 할 때 먼저 확인할 조건이다. 각 행은 명시한 경로에 한정한다. 원격 셸에 직접 접속해 도구를 실행하는 방법도 별도로 있을 수 있다.

| 접속 경로 | 해당 경로에서 먼저 준비할 것 |
|---|---|
| [Codex 모바일 연결](https://learn.chatgpt.com/docs/remote-connections) | 동일한 ChatGPT 계정·워크스페이스와 호스트 페어링 |
| [Codex 데스크톱 SSH](https://learn.chatgpt.com/docs/remote-connections) | SSH 대상의 Codex 실행 환경 |
| [Claude Code Remote Control](https://code.claude.com/docs/en/remote-control) | 지원되는 구독·로그인과 실행 중인 Claude Code |
| [Claude Desktop SSH](https://code.claude.com/docs/en/desktop) | SSH 접근과 대상에 Claude Code를 설치할 수 있는 환경 |
| [Termote Machines](https://termote.ohnice.app/usage/machines/) | 대상에서도 실행 중인 Termote와 SSH |
| [일반 SSH와 tmux](https://github.com/tmux/tmux/wiki/Getting-Started) | SSH 계정과 재연결할 tmux 세션 |
| 2027v1 제안 | 접속을 중계할 개인 호스트와 원격 SSH 셸. 파일은 별도 확인 |

웹 서버와 데몬은 사용자가 관리하는 Mac에 설치한다. ‘전용 프로그램을 설치하지 않는다’는 조건은 이 Mac에서 SSH로 들어가는 두 번째 머신에 적용한다. 그곳에서 AI 도구를 직접 실행하려면 해당 도구가 필요하다.

## 2. 계정에 묶이지 않는다는 말의 범위

**접속 권한**은 사용자가 운영하는 anywhere_ai와 사설망에서 결정한다. OpenAI·Anthropic 로그인, API 키, 전용 모바일 앱, AI 중계 서비스가 없어도 허용된 호스트의 셸·파일·기존 작업 목록을 연다. 사설망과 호스트가 모두 끊겨도 원격 작업이 된다는 뜻은 아니다.

**머신 권한**은 로컬 OS 사용자와 SSH 계정이 정한다. 같은 OS 사용자로 터미널 두 개를 열면 설정 파일과 자격 증명을 공유할 수 있다. 두 창이 독립된 가상 터미널(PTY)을 사용해도 개인·업무 계정은 별도로 분리해야 한다.

**AI 이용 권한**은 각 CLI가 관리한다. 허용된 계정, 사용량, 결제, 조직 정책은 그대로 적용된다. 사용자는 다른 도구를 선택할 수 있지만 기존 서비스의 대화 기억·승인·구독이 함께 넘어가지는 않는다. CLI가 보내는 요청은 그 서비스의 정책을 따른다.

## 3. Codex와 Claude Code는 접속 방식별로 비교한다

### Codex

**모바일에서 연결된 컴퓨터 제어.** 호스트의 작업을 열고 지시, 승인, 차이 확인, 터미널 출력 검토와 알림을 처리한다. 데스크톱 앱과 휴대폰을 연결하는 안내는 같은 ChatGPT 계정과 워크스페이스, 기기 페어링을 요구한다. 로그아웃하면 원격 제어가 꺼진다. [OpenAI 원격 연결 안내](https://learn.chatgpt.com/docs/remote-connections)

**데스크톱의 SSH 프로젝트와 통합 터미널.** SSH 대상에서 Codex 앱 서버를 시작하며 원격 파일과 셸을 쓴다. 일치하는 Git 프로젝트 사이에 채팅과 Git 상태를 넘길 수 있다. 진행 중인 응답은 옮기기 전에 중단된다. 데스크톱은 프로젝트별 터미널도 지원한다. 따라서 ‘SSH나 터미널이 있다’는 공통점이다. [SSH와 작업 인계](https://learn.chatgpt.com/docs/remote-connections) · [통합 터미널](https://learn.chatgpt.com/docs/integrated-terminal)

**CLI에서 원격 접속.** 원격 앱 서버에 터미널 UI를 연결하는 `--remote`와 로컬 앱 서버의 원격 제어를 관리하는 실험 기능 `codex remote-control`은 목적이 다르다. CLI 쪽에는 기기 페어링 코드 경로도 있다. 모바일 앱의 설정 조건을 CLI 전체에 적용하지 않는다. 로컬 Codex는 API 키 로그인도 지원한다. [CLI 참조](https://learn.chatgpt.com/docs/cli/reference) · [CLI 원격 제어 메뉴 변경](https://github.com/openai/codex/pull/62121) · [인증 방식](https://learn.chatgpt.com/docs/auth?surface=cli)

**우리가 다른 선택을 할 지점.** Codex가 없는 Linux 머신에서도 셸부터 열고 로그를 확인한다. Git 저장소가 없는 작업 폴더에서도 계속 작업한다. 한 CLI의 인증이 끝나도 웹 접속과 다른 터미널은 유지한다. 반면 Codex 대화와 Git 상태를 다른 컴퓨터로 옮기는 일이 목적이면 공식 인계 기능이 더 직접적이다.

### Claude Code

**Remote Control.** 사용자의 머신에서 실행 중인 Claude Code 대화를 웹·휴대폰과 동기화한다. 사진과 파일 첨부, 승인, 재연결을 지원한다. 서버 모드에서는 여러 세션과 별도 Git 작업 트리도 지원한다. 이 경로에는 지원되는 구독과 claude.ai 로그인이 필요하며 API 키만으로는 쓸 수 없다. 일부 외부 모델 제공 경로와 조직 정책에도 제한이 있다. 대화형 프로세스가 종료되면 세션을 재개한 뒤 다시 연결한다. [Claude Code Remote Control](https://code.claude.com/docs/en/remote-control)

**Desktop의 SSH와 통합 터미널.** 원격 머신에 Claude Code를 설치하고 그곳에서 실행한다. 작업 폴더에서 일반 명령도 실행할 수 있다. 지원 버전의 원격 도우미는 SSH가 끊겨도 일정 조건에서 작업을 계속한다. 인증 만료나 사용자 응답 대기 등 중단 조건은 별도로 확인해야 한다. [Claude Code Desktop](https://code.claude.com/docs/en/desktop)

**CLI 자체의 계정 선택.** Claude Code는 구성 디렉터리를 분리해 여러 계정을 쓰는 방법과 별도 인증 방식도 안내한다. Remote Control의 구독 조건을 모든 Claude Code 실행에 적용하거나 다중 계정을 우리만의 장점으로 쓰지 않는다. [Claude Code 인증](https://code.claude.com/docs/en/authentication)

**우리가 다른 선택을 할 지점.** 승인된 SSH 계정이 있으면 Claude Code 설치 여부와 무관하게 해당 셸을 연다. Claude Code 자체를 쓸 수 있는 환경이라면 그 CLI의 인증 방식을 그대로 따른다. 원격 제어 이용이 조직에서 제한된 환경에서는 별도로 허용된 접속 범위를 지킨다.

두 제품의 클라우드 작업은 별도 실행 환경에서 돌아간다. 내 Mac의 실행 중인 PTY에 다시 붙는 문제와 구분한다. [Codex 실행 환경](https://learn.chatgpt.com/docs/environments/modes) · [Claude Code 클라우드 세션](https://code.claude.com/docs/en/claude-code-on-the-web)

## 4. 실제 대안에서 이미 되는 일과 배울 점

### 먼저 비교할 네 가지

**Termote**는 가장 가까운 웹 터미널 대안이다. 직접 운영하는 웹 앱(PWA)에서 tmux 등으로 일반 셸과 여러 AI 도구를 다루며 채팅 보기, 이미지 첨부, 파일과 Git 변경 확인을 지원한다. 여러 머신을 통합하는 Machines 기능은 대상에도 Termote가 설치돼 실행 중이어야 한다. 2027v1은 SSH만 허용된 대상에서 어디까지 작업할 수 있는지 비교한다. [기능 목록](https://github.com/lamngockhuong/termote) · [Machines의 전제 조건](https://termote.ohnice.app/usage/machines/) · [파일 패널의 기준 폴더](https://termote.ohnice.app/usage/files/)

**HAPI**는 여러 AI 도구, 웹·PWA, 승인, 원격 셸과 허용한 폴더의 탐색을 지원한다. 호환되는 Codex에서는 터미널과 모바일이 같은 앱 서버를 사용해 양쪽에서 응답할 수 있다. 2027v1은 동일 PTY에 한 창만 입력하도록 제안한다. 전환이 한 번 더 필요한 비용과 두 기기에서 동시에 입력할 위험을 함께 비교한다. [HAPI 프로젝트](https://github.com/tiann/hapi) · [원격 셸](https://hapi.run/docs/guide/faq) · [Codex 세션 공유](https://hapi.run/docs/guide/codex-shared-sessions)

**Happier**는 사용자가 운영하는 머신의 여러 에이전트를 기기 간에 연결한다. 기본 암호화 동기화, 자체 서버 운영과 내장 셸을 지원하며 새로고침 뒤 같은 터미널에 다시 연결하는 동작도 설명한다. 문서의 개발 중 기능은 출시된 것으로 세지 않는다. 2027v1에서는 연결 복구 시 실행·기록·입력 상태를 각각 설명할 수 있는지 비교한다. [Happier 개요](https://docs.happier.dev/) · [내장 터미널](https://docs.happier.dev/extras/embedded-terminal)

**SSH와 tmux**는 AI 계정과 무관하게 원래 실행을 다시 여는 비교 기준이다. Tailscale SSH Console 베타는 관리 화면에서 브라우저 접속도 지원한다. 셸 하나만 이어 쓸 때 이 조합이 더 단순하다면, 2027v1의 가치는 여러 작업을 찾고 터미널별 초안과 파일 대상을 관리하는 과정에서 입증해야 한다. [tmux 세션과 재연결](https://github.com/tmux/tmux/wiki/Getting-Started) · [Tailscale SSH Console](https://tailscale.com/docs/features/tailscale-ssh/tailscale-ssh-console)

### 기능별로 참고할 제품

- [Happy](https://github.com/slopus/happy)는 기존 AI 구독과 도구별 로그인을 사용하고 여러 에이전트의 작업을 모바일에서도 다룬다. 도구를 바꿀 때 원래 도구의 로그인과 비용 귀속이 유지되는 점을 참고한다.
- [Termix](https://docs.termix.site/plugins/ssh-terminal/)는 SSH 탭, 분할, 재연결, 파일 전송과 여러 터미널로의 동시 입력을 지원한다. 우리 첫 버전에서는 한 곳에만 보내고 대상 변경을 명시적으로 확인한다.
- [cmux Remote tmux](https://cmux.com/docs/remote-tmux)는 베타 기능으로 원격 tmux의 세션·창·분할을 화면에 대응시키고 이미지·파일을 전달한다. 원격 앱이 실제로 첨부를 인식하는지까지 검사하는 기준으로 쓴다.
- [Wave Terminal](https://github.com/wavetermdev/waveterm)은 여러 모델과 로컬 모델, SSH 재연결, 원격 편집과 미리보기를 지원한다. AI 서비스 선택의 자유와 머신별 파일 위치 표시를 함께 비교한다.
- [VS Code Remote SSH](https://code.visualstudio.com/docs/remote/ssh)와 [Remote Tunnels](https://code.visualstudio.com/docs/remote/tunnels)는 원격 VS Code Server를 이용한다. [code-server](https://github.com/coder/code-server)는 브라우저에서 VS Code를 쓴다. 편집·디버깅이 주목적이면 이 경로를 먼저 검토한다. 첫 출시에서 IDE 전체를 구현하지 않는다.
- [ttyd](https://github.com/tsl0922/ttyd)는 웹 터미널과 한중일 문자·입력기 지원의 비교 기준이다. ‘한글을 지원한다’는 설명보다 실제 휴대폰의 조합, 중간 수정, 전송 중 단절을 같은 문장으로 시험한다.

## 5. 비교 결과를 제품 결정으로 바꾸기

### 가장 먼저 증명할 차이

1. **AI 로그인이 끊겨도 개발 환경을 유지한다.** AI 도구가 하나도 설치되지 않은 호스트에서 로그인·셸·파일을 먼저 시험한다. 다음으로 특정 CLI 인증이 끊긴 동안 옆 셸의 테스트가 계속되는지 확인한다. R13, T19~T20
2. **서로 다른 도구를 같은 작업공간에서 사용한다.** 일반 셸, Codex, Claude Code, 사용자가 고른 다른 CLI를 독립된 창에 둔다. 제품에 등록되지 않은 도구도 셸에서 시작할 수 있다. 계정과 실행 위치가 모호하면 임의로 추정하지 않는다. R14, T21
3. **원격 대상의 설치 요구를 줄인다.** 대상에 제품 전용 상주 프로그램을 설치하지 않고 기존 SSH로 셸을 연다. 파일 기능은 대상에서 허용한 수단을 확인한다. 사용할 수 없으면 셸만 유지한다. R15, T22
4. **다른 도구에 넘길 내용을 사용자가 결정한다.** 테스트 실패 두 줄과 다음 작업을 직접 골라 새 도구의 초안에서 확인한다. 이전 대화, 인증값, 첨부, 실행 권한을 자동 이전하지 않는다. R16, T23
5. **기기 전환과 호스트 재부팅을 따로 검증한다.** 같은 호스트를 두 PC에서 번갈아 쓰는 경우와 그 호스트를 재부팅한 경우를 구분한다. 화면·그룹·실행을 각각 확인한다. [R17~R19와 T24~T29](09-session-recovery.md)

### 같은 조건에서 우위를 판정하는 방법

같은 Mac과 시험용 Linux, 같은 사설망, 같은 휴대폰과 파일로 비교한다. 제품이 요구하는 공식 접속 방법을 사용한다. 준비에 필요한 계정과 설치는 1회 비용으로, 매번 필요한 단계와 시간은 반복 비용으로 따로 기록한다.

- **첫 접속**은 해당 제품의 접속 화면을 연 시점부터 일반 셸의 첫 출력까지 잰다. 필요한 서비스 로그인 수와 대상 머신에 추가한 프로그램도 적는다.
- **작업 복귀**는 네트워크를 복구한 시점부터 원래 실행에 안전하게 입력할 때까지 잰다. 같은 실행, 읽던 위치, 초안, 미확인 전송이 각각 어떻게 복원됐는지 적는다.
- **다른 PC에서 열기**는 두 PC에서 같은 터미널을 볼 수 있는 제품을 대상으로 한다. 160열과 90열에서 첫 화면까지 걸린 시간, 지나간 과거 화면 수, 첫 PC의 줄바꿈·스크롤 변화, 마지막으로 저장한 그룹의 일치 여부를 기록한다.
- **호스트 재부팅**은 로그인 뒤 같은 작업 위치에 도달하기까지의 조작 수와 시간을 잰다. 그룹·이름·배치, 새 셸, 도구 자체의 대화 재개, 실제 프로세스 생존을 구분한다. 클라우드에서 계속 돌던 작업은 별도 항목으로 남긴다.
- **도구 전환**은 한 도구가 멈춘 시점부터 다른 도구의 초안에 선택한 두 줄이 나타날 때까지 잰다. 원치 않은 내용의 이동과 자동 제출은 각각 0건이어야 한다.
- **원격 첨부**는 두 파일 선택부터 목표 머신에서 두 파일이 개별 인식되기까지 잰다. 추가 설치, 실패 후 다시 올린 파일 수와 대상 오류를 기록한다.

같은 작업을 수행할 수 있는 제품끼리 각 5회 반복하고 중앙값과 최악값, 실패 횟수를 함께 남긴다. 문서상 제약, 설정 문제, 미실험을 구분한다. 지원 범위가 다른 기능은 속도 순위에서 제외한다. 직접 시험 전에는 ‘더 빠르다’, ‘유일하다’, ‘더 안전하다’는 결론을 쓰지 않는다.

[제품 요구사항](01-prd.md) · [개발 계획](05-delivery.md) · [인수 테스트](06-acceptance.md) · [문서 목차](README.md)
