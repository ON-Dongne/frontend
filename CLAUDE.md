# ON동네 frontend

실종경보 연동 시민 수색 PWA. 지금 코드는 목 데이터로 만든 프로토타입이다. 화면과 `client.js`, `tokens.css`는 새로 설계해도 된다(헌법 IV). 정한 뒤에는 두 사람이 같은 것을 쓴다.

## 기준 문서

| 문서 | 위치 |
| --- | --- |
| 작업 절차 | `../artifact/SDD.md` |
| 헌법 | `../artifact/.specify/memory/constitution.md` |
| 기능 명세 | `../artifact/specs/<번호-이름>/`의 spec.md, plan.md, contracts/, tasks.md |
| 화면 시나리오 | 노션 스토리보드 확정본 v2 |
| 브랜드 컬러·마스코트 기준 | `../artifact/02_design/brand-mascot.md`, `../artifact/assets/mascot-master.png` |
| 기능 분담과 공통 항목 | `../artifact/01_plan/feature-split.md` |

`../artifact`는 별도 저장소. frontend와 같은 상위 폴더에 있어야 한다.

아래 문서는 기준이 아니다. 폐기된 격자 구역 수색과 4탭 구성이 남아 있어서 참고만 하고, 명세나 스토리보드 v2와 다르면 명세와 스토리보드를 따른다.

- `../artifact/01_plan/requirements.md`, `usecase.md`, `../artifact/02_design/api.md`, `erd.md`, `../artifact/03_schedule/wbs.md`
- `docs/prototype.html`, `docs/screens.md`
- `src/mocks/zones.js`, `src/api/zones.js`, 수색 지도 화면(`ZoneMapView`)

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
├── mocks/        목 데이터. zones.js는 격자 시절 것
├── views/        화면 1개 = 파일 1개
├── layouts/      MobileLayout(하단 탭), AdminLayout(PC)
├── components/   common/ alert/ search/ — 여러 화면에서 쓰는 것만
├── stores/       user(반경), search(현재 경보·수색 세션)
├── composables/  useTimer, useGeolocation
├── utils/        format.js (시간·인물 표기)
└── styles/       tokens.css(색·폰트), main.css(기본)
```

## 작업 규칙

- 구현은 해당 명세의 tasks.md 순서를 따른다. 명세에 없는 화면과 기능은 만들지 않는다. 추가·심화 기능은 요청할 때만 한다.
- 데이터는 `src/api` 함수로만 가져온다. view에서 mocks를 직접 import하지 않는다.
- API 모양은 해당 명세의 `contracts/`를 따른다. 새 API가 필요하면 그 명세의 `contracts/`에 먼저 적는다.
- 상대 기능을 기다리는 동안 쓰는 목은 상대 명세·plan, 스토리보드 v2, 지금 `src/mocks` 순서로 근거를 찾아 만든다(기능 분담 4장).
- API JSON 필드는 camelCase, 이름은 명세의 data-model을 따른다.
- 지도는 `KakaoMap`(키가 없거나 실패하면 `MapPlaceholder`로 대신), 3D는 `Figure3D`(Three.js, 상세 화면에서만 불러온다).
- 색은 tokens.css 변수만 쓴다. 카카오 지도·Three.js처럼 CSS 변수를 못 받는 곳만 tokens.css 값을 그대로 옮겨 쓴다.
- 화면 공통 클래스(.bar .ttl .sub .card .row .big)는 main.css에 있다. 새로 만들기 전에 먼저 쓴다.
- 360px 폭에서 깨지지 않아야 한다. 터치 영역은 최소 44px.

## 완료 기준

1. `npm run build` 통과
2. 360px 폭에서 확인
3. artifact `tasks.md`에서 끝난 작업 체크, MR 템플릿의 점검 항목 확인

## Git

- master에서 작업하지 않는다. 브랜치 이름은 `../artifact/SDD.md`의 "이슈·브랜치·MR"을 따른다. 공통 작업은 `feature/<번호>-base`, 사용자 스토리는 `feature/<번호>-us<n>`, 문서는 `docs/<내용>`이다. 남의 브랜치에 이어서 작업하지 않는다.
- 커밋은 사용자가 요청할 때만 한다.
- master 머지는 사용자가 요청할 때만 한다. 상대가 MR의 확인 방법을 재현한 뒤 작성자가 병합한다.
- 커밋 메시지: `type: 설명`. type은 feat, fix, style, refactor, docs, chore. 이슈 번호는 커밋이 아니라 MR에 적는다.
