POKE JOURNAL v1.25 — GitHub 전용 배포 (GitHub Pages + 비공개 Gist 저장)

배포
1. 이 저장소 Settings > Pages > Source: "Deploy from a branch", Branch: main / (root) 선택 후 Save.
2. 1~2분 뒤 https://labi0718.github.io/poke-journal/ 에서 열립니다.
3. config.js의 PJ_SERVER는 비워 두세요. 비어 있으면 Gist 저장 모드로 동작합니다.

로그인 (트레이너 인증 코드 = GitHub 토큰)
1. 로그인 화면의 "트레이너 인증코드 발급받기" 버튼 → 안내창 → GitHub에서 발급.
   (https://github.com/settings/tokens/new?scopes=gist 로 열리며 gist 권한만 체크됨. Expiration: No expiration 권장)
2. 트레이너 이름(표시용) + 발급받은 코드(ghp_…)로 로그인.
3. 처음 로그인하면 사용자 본인 GitHub 계정에 "Poke Journal data (do not edit)" 비공개(secret) Gist가 만들어지고,
   같은 코드로 다른 기기에서 로그인하면 같은 기록을 불러옵니다. 사용자마다 각자 GitHub 계정이 필요합니다.

주의
- 토큰은 브라우저 localStorage에 저장됩니다(로그인 유지 해제 시 sessionStorage). 본인 기기에서만 쓰세요.
- 토큰을 절대 저장소 파일(config.js 등)에 넣지 마세요. 공개 저장소라 누구나 볼 수 있습니다.
- secret Gist는 검색에 나오지 않지만 주소를 아는 사람은 볼 수 있습니다.
- 두 기기에서 동시에 수정하면 나중에 저장한 쪽이 이깁니다. 다른 기기에서 쓴 뒤에는 새로고침하세요.
- 저장은 수정 후 약 1.5초 뒤 한꺼번에 전송됩니다. GitHub API 한도(시간당 5,000회) 안에서 충분합니다.

스캐너 (선택)
build-scanner.html을 배포된 사이트에서 열고 Build → 받은 scanner-data.json을 index.html 옆에 커밋.
