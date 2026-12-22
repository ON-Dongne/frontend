<p align="center">
  <img src="https://raw.githubusercontent.com/ON-Dongne/artifact/master/assets/logo-horizontal.png" alt="ON동네 로고" width="300" />
</p>

<h1 align="center">ON동네 — 프론트엔드 (frontend)</h1>

<p align="center">
  <b>실종경보 연동 시민 모바일 수색 웹앱(PWA) 및 관리자 통합 관제 웹</b><br />
  운영 서비스: <a href="https://ondongne.site"><b>https://ondongne.site</b></a> |
  명세 저장소: <a href="https://github.com/ON-Dongne/artifact"><b>ON-Dongne/artifact</b></a> |
  백엔드: <a href="https://github.com/ON-Dongne/backend"><b>ON-Dongne/backend</b></a>
</p>

<p align="center">
  <a href="https://github.com/ON-Dongne/frontend/actions/workflows/ci.yml"><img src="https://github.com/ON-Dongne/frontend/actions/workflows/ci.yml/badge.svg" alt="Frontend CI" /></a>
  <a href="https://github.com/ON-Dongne/frontend/actions/workflows/cd.yml"><img src="https://github.com/ON-Dongne/frontend/actions/workflows/cd.yml/badge.svg" alt="Production CD" /></a>
</p>

---

## 주요 화면 구성

시민용 화면은 **`360px` 이상 모바일 폭**과 **최소 `44px` 터치 타깃(`var(--tap)`)** 기준으로 설계되었으며, 로그인 없이 열 수 있는 조회 화면과 인증 후 1회 동작 복귀가 적용되는 참여 화면으로 나뉩니다.

| 영역 | 경로 | 인증 | 주요 기능 |
| :--- | :--- | :--- | :--- |
| 홈 | `/` | 불필요 | 내 주변 반경(`1`/`2`/`3`/`5km`) 또는 전체 진행 중 실종경보 지도 및 카드 목록 |
| 실종자 상세 | `/alerts/:id` | 불필요 | 얼굴 비재현 참고용 Three.js 3D 착의 모델(앞/옆/뒤 및 회전), 착의 칩, 문자 원문, 주변 발길 밀집도 미니 지도, 수색/제보/112 연결 |
| 수색 현황 | `/status` | 불필요 | 진행 중 경보별 합산 Geohash-8 4단계 발길 밀집도 지도 및 실시간 WebSocket 갱신 |
| 실시간 수색 | `/alerts/:id/searching` | 필요 | 위치 동의 기반 내 이동 경로 표시, 오프라인 위치 버퍼링 및 묶음 재전송, 화면 꺼짐 방지(Wake Lock), 해제 즉시 수집 중단 및 버퍼 비움 |
| 목격 제보 | `/alerts/:id/report` | 필요 | 직접 접근 금지 안전 안내, 1회성 위치 지정, 사진 압축 첨부 및 목격 메모 전송 |
| 마이페이지 | `/my` | 필요 | 내 누적 수색 참여 기록 및 기본 조회 반경 설정 |
| 카카오 콜백 | `/auth/kakao/callback` | 불필요 | 카카오 OAuth 인가 코드 교환 및 로그인 직전 선택 동작 1회 복귀 |
| 통합 관제 | `/admin` | 관리자 | KPI 요약, 공공 수집 상태 및 수동 수집, 관제 지도, 5개 관제 탭(검증 대기 / 확인 필요 / 사건 연결 / 제보 피드 / 해제 이력), 시연용 합성 참여자 경로 투입, 경보 공식 해제 및 파기 재시도 |
| 모의 경보 | `/admin/mock` | 관리자 | 시연 및 리허설용 `TEST` 모의 경보 발령과 시드 경보 재생성 |

---

## 기술 스택 및 디자인 토큰 가드

| 구분 | 사용 기술 |
| :--- | :--- |
| 프레임워크 및 빌드 | Vue 3 (`<script setup>`, JavaScript), Vite 8, Vue Router 5, Pinia 4 |
| PWA | `vite-plugin-pwa` (Workbox 정적 프리캐시, `/api/` 및 `/ws/` 네트워크 우회) |
| 지도 및 3D 시각화 | Kakao Maps JavaScript SDK (`KakaoMap`, 미설정/오프라인 시 `MapPlaceholder` 폴백), Three.js (`Figure3D`, 상세 화면 지연 로드) |
| 스타일 및 디자인 린트 | 순수 CSS + `src/styles/tokens.css` 디자인 토큰, Canvas/WebGL 전용 `src/styles/canvasTokens.js` 브리지 |
| 3단계 정적 검사 | `oxlint` + `eslint` + 커스텀 디자인 규칙 검사기(`scripts/lint-design.mjs` — 하드코딩 색상, 임의 z-index 등 차단) |

---

## 로컬 실행 방법

Node.js `22.18.0` 이상(또는 `24.12.0` 이상)이 필요합니다.

```bash
cp .env.example .env.local
npm install
npm run dev
```

| 명령어 | 설명 |
| :--- | :--- |
| `npm run dev` | 로컬 개발 서버 실행 (기본 `http://localhost:5173`, `/api` 및 `/ws`는 `localhost:8080` 프록시) |
| `npm run lint` | 3단계 코드 및 디자인 토큰 검사 (`oxlint` + `eslint` + `lint:design`) |
| `npm run build` | 프로덕션 정적 번들 및 PWA 서비스 워커 빌드 (`dist/`) |
| `npm run preview` | 빌드 결과물 로컬 미리보기 |
| `npm run format` | Prettier 코드 포매팅 |

### 환경 변수 (`.env.local` / `.env.production.local`)

| 변수명 | 기본값 | 설명 |
| :--- | :--- | :--- |
| `VITE_USE_MOCK` | `true` | `false`로 설정하면 실제 Spring Boot 서버(`/api`, `/ws`)와 통신하며, `true`면 `src/mocks` 데이터를 사용합니다 |
| `VITE_API_BASE_URL` | `/api` | 백엔드 REST API 기본 경로 |
| `VITE_KAKAO_JS_KEY` | 없음 | 카카오 지도 JavaScript 앱 키 (키가 없거나 도메인이 등록되지 않은 경우 `MapPlaceholder`로 안전하게 대체 표시) |

---

## 디렉터리 구조

```text
src/
├── api/            # 도메인별 API 모듈 (모든 요청은 client.js의 request() 공통 계층 경유)
├── components/
│   ├── admin/      # 관제 지도, KPI, 동기화 패널, 사건 연결, 제보 피드, 공식 해제 및 이력 패널
│   ├── alert/      # 경보 카드, Three.js 3D 착의 모델, 대략 위치 원, 출처/TEST 배지, 112 안전 시트
│   ├── common/     # 공통 버튼, 태그, 모달 시트, 로그인 시트, 토스트, 카카오 지도 래퍼
│   └── search/     # Geohash-8 발길 밀집도 레이어, 내 이동 경로 레이어, 수색 참여 액션, 위치 권한 시트
├── composables/    # 실시간 WebSocket(useRealtime), 수색 추적기(useSearchTracker), 경보 최신성, Wake Lock
├── layouts/        # 시민 모바일 레이아웃(MobileLayout), 단독 화면(SoloLayout), 관제 레이아웃(AdminLayout)
├── mocks/          # 오프라인/단독 화면 개발용 목 데이터
├── router/         # public, alert, search, admin 라우트 분리 및 권한/복귀 가드
├── stores/         # 사용자 인증/반경(user), 진행 중 수색 세션(search), 전역 토스트(toast)
├── styles/         # 디자인 토큰(tokens.css), Canvas 토큰 브리지(canvasTokens.js), 공통 스타일(main.css)
├── utils/          # Geohash 디코더, 3D 착의 매핑, 카카오 지도 로더, 좌표 정밀도, 포매터
└── views/          # 화면 단위 Vue 컴포넌트 (시민 7개 + 관리자 2개 + 인증/권한 보조 화면)
```
