# ON동네 frontend

> 실종경보가 뜨면 내 주변 시민이 함께 찾는 수색 서비스 — 모바일 웹앱(PWA)

현재 단계는 **프로토타입**이다. 서버 없이 목 데이터로 화면 8개가 동작한다.

## 실행

Node.js 22.18 이상이 필요하다.

```bash
cp .env.example .env
npm install
npm run dev
```

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run build` | 배포용 빌드 (`dist/`) |
| `npm run preview` | 빌드 결과 미리보기 |
| `npm run lint` | 코드 검사 (oxlint + eslint) |
| `npm run format` | 코드 정렬 (prettier) |

## 환경 변수

| 이름 | 기본값 | 설명 |
| --- | --- | --- |
| `VITE_USE_MOCK` | `true` | `true`면 `src/mocks` 데이터 사용, `false`면 서버 호출 |
| `VITE_API_BASE_URL` | `/api` | 백엔드 API 주소 |
| `VITE_KAKAO_JS_KEY` | 없음 | 카카오 지도 JavaScript 키. 없으면 회색 지도로 대신 보인다 |

## 화면

| 화면 | 주소 | 내용 |
| --- | --- | --- |
| 시작 | `/onboard` | 위치 권한 안내, 알림 반경 선택, 카카오 로그인 |
| 홈 | `/` | 반경 안의 진행 중인 실종경보 |
| 실종자 상세 | `/alerts/:id` | 3D 인상착의, 인상착의 칩, 경보 원문 |
| 수색 지도 | `/alerts/:id/zones` | 구역별 수색 인원, 구역 참여 |
| 수색 중 | `/alerts/:id/searching` | 경과 시간, 112 신고, 제보, 수색 종료 |
| 제보하기 | `/alerts/:id/report` | 사진·위치·설명으로 목격 제보 |
| 마이페이지 | `/my` | 수색 기록, 알림 반경 변경 |
| 관리자 | `/admin` | 현황 요약, 제보 처리 |

화면 디자인 기준은 [`docs/prototype.html`](docs/prototype.html)이다. 진행 상태는 [`docs/screens.md`](docs/screens.md)에 있다.

## 기술 스택

| 구분 | 사용 |
| --- | --- |
| 프레임워크 | Vue 3 (JavaScript, `<script setup>`) |
| 빌드 | Vite |
| 라우팅·상태 | Vue Router, Pinia |
| PWA | vite-plugin-pwa |
| 스타일 | CSS (`src/styles/tokens.css`의 색·폰트 변수) |
| 지도 | 카카오 지도 JavaScript SDK (`KakaoMap`) |

카카오 키가 없거나 지도를 못 불러오면 회색 지도로 대신 보인다. 키에 등록된 도메인은 `http://localhost:5173`뿐이라 다른 주소에서는 지도가 뜨지 않는다. 3D(Three.js)는 아직 연동하지 않았다. `Figure3DPlaceholder` 컴포넌트를 교체하면 된다.

## 폴더 구조

```
src/
├── api/          서버 호출 함수. 모든 호출은 client.js의 request()를 거친다
├── mocks/        목 데이터 (ERD 구조)
├── views/        화면 (1화면 = 1파일)
├── layouts/      MobileLayout(하단 탭), AdminLayout(PC)
├── components/   common/ alert/ search/
├── stores/       user(알림 반경), search(현재 경보·수색 세션)
├── composables/  useTimer, useGeolocation
├── utils/        시간·인물 표기
└── styles/       tokens.css, main.css
docs/
├── prototype.html  화면 시안
├── screens.md      화면 목록과 진행 상태
└── api-draft.md    API 초안
```

## 백엔드 연동

1. 프론트가 부르는 API 목록은 [`docs/api-draft.md`](docs/api-draft.md)에 있다. 응답 예시는 `src/mocks`를 참고한다.
2. 응답 필드 이름은 ERD 컬럼명을 camelCase로 바꾼 것이다 (`last_seen_addr` → `lastSeenAddr`).
3. 백엔드가 준비되면 `.env`에서 `VITE_USE_MOCK=false`로 바꾼다. 화면 코드는 고치지 않는다.

## 관련 저장소

- 기획·설계 산출물: `../artifact` (요구사항, 유스케이스, ERD, WBS)
- 백엔드: `../backend` (Spring Boot)

## 브랜치

`master`에서 직접 작업하지 않고 `feature/<기능>` 브랜치에서 작업한다. 비슷한 기능의 브랜치가 있으면 그 브랜치를 이어서 쓴다.
