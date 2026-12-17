# ON동네 frontend

실종경보 연동 시민 수색 PWA. 현재 단계: **프로토타입** (목 데이터로 화면만).

## 기준 문서

| 문서 | 위치 |
| --- | --- |
| 요구사항 | `../artifact/01_plan/requirements.md` |
| ERD | `../artifact/02_design/erd.md` |
| WBS | `../artifact/03_schedule/wbs.md` |
| 화면 시안 | `docs/prototype.html` |
| 화면 목록·진행 상태 | `docs/screens.md` |
| API 명세 | `../artifact/02_design/api.md` (예시는 노션 API 명세) |

`../artifact`는 별도 저장소. frontend와 같은 상위 폴더에 있어야 한다.

## 명령어

```
npm install
npm run dev
npm run build
npm run lint
npm run format
```

## 스택

Vue 3 (JS, `<script setup>`), Vite, Vue Router, Pinia, vite-plugin-pwa. 스타일은 순수 CSS + `src/styles/tokens.css` 변수.

## 구조

```
src/
├── api/          화면이 부르는 함수. client.js의 request()를 거친다
├── mocks/        ERD 모양의 목 데이터
├── views/        화면 1개 = 파일 1개
├── layouts/      MobileLayout(하단 탭), AdminLayout(PC)
├── components/   common/ alert/ search/ — 여러 화면에서 쓰는 것만
├── stores/       user(반경), search(현재 경보·수색 세션)
├── composables/  useTimer, useGeolocation
├── utils/        format.js (시간·인물 표기)
└── styles/       tokens.css(색·폰트), main.css(기본)
```

## 프로토타입 규칙

- 화면은 `docs/prototype.html`을 기준으로 만든다.
- 데이터는 `src/api` 함수로만 가져온다. view에서 mocks를 직접 import하지 않는다.
- 새 API가 필요하면 `src/api`에 함수와 mock을 추가하고 `../artifact/02_design/api.md`와 노션 API 명세에 함께 적는다.
- API JSON 필드는 camelCase, 이름은 ERD 컬럼을 따른다 (`last_seen_addr` → `lastSeenAddr`).
- 지도는 `KakaoMap`(키가 없거나 실패하면 `MapPlaceholder`로 대신), 3D는 `Figure3D`(Three.js, 상세 화면에서만 불러온다).
- 색은 tokens.css 변수만 쓴다. 카카오 지도·Three.js처럼 CSS 변수를 못 받는 곳만 tokens.css 값을 그대로 옮겨 쓴다.
- 화면 공통 클래스(.bar .ttl .sub .card .row .big)는 main.css에 있다. 새로 만들기 전에 먼저 쓴다.
- 360px 폭에서 깨지지 않아야 한다. 터치 영역은 최소 44px.
- 요구사항 필수 항목만 다룬다. 추가·심화는 요청할 때만.

## 완료 기준

1. `npm run build` 통과
2. 360px 폭에서 확인
3. `docs/screens.md` 상태 갱신

## Git

- master에서 작업하지 않는다. 작업 전 `git branch -a`로 비슷한 기능의 브랜치가 있는지 보고, 있으면 그 브랜치에서 작업한다. 없으면 `feature/<기능>`으로 만든다.
- 커밋은 사용자가 요청할 때만 한다.
- master 머지는 사용자가 요청할 때만 한다.
- 커밋 메시지: `type: 설명 (요구사항 ID)` — type은 feat, fix, style, refactor, docs, chore
