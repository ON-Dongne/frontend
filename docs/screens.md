# 화면 목록

상태: ⬜ 예정, ⏳ 진행 중, ✅ 완료

| # | 화면 | 라우트 | 파일 | 요구사항 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 1 | 홈 (지도 + 경보 카드) | `/` | `HomeView.vue` | MIS-02 | ✅ |
| 2 | 실종자 상세 (사진, 원문, 착의 칩, 3D) | `/alerts/:id` | `AlertDetailView.vue` | MIS-01, AI-02, NTF-02 | ✅ |
| 3 | 수색 현황 | `/status` | `StatusView.vue` | SRC-01, SRC-02, SRC-03 | ✅ |
| 4 | 수색 중 (경과, 거리, 112, 종료) | `/alerts/:id/searching` | `SearchingView.vue` | SRC-04, RPT-02, PRV-02 | ✅ |
| 5 | 제보하기 | `/alerts/:id/report` | `ReportView.vue` | RPT-01, RPT-02 | ✅ |
| 6 | 마이페이지 | `/my` | `MyView.vue` | MEM-02, MEM-04 | ✅ |
| 7 | 관리자 대시보드 | `/admin` | `admin/AdminDashboardView.vue` | ADM-01, ADM-02 | ✅ |
| 8 | 관리자 모의 경보 | `/admin/mock` | `admin/MockAlertView.vue` | ALT-03, ALT-04 | ✅ |
| 9 | 카카오 로그인 콜백 | `/auth/kakao/callback` | `KakaoCallbackView.vue` | MEM-01 | ✅ |
| 10 | 권한 안내 | `/forbidden` | `ForbiddenView.vue` | MEM-01 | ✅ |

## 화면 흐름

홈 (`/`) -> 실종자 상세 (`/alerts/:id`) -> 수색 현황 (`/status`) 또는 수색 중 (`/alerts/:id/searching`) -> 제보 (`/alerts/:id/report`) / 112 / 종료 -> 마이 (`/my`)

관리자: 대시보드 (`/admin`) -> 모의 경보 발령 (`/admin/mock`)

## 지도 및 3D (001 기준)

| 화면 | 내용 | 상태 |
| --- | --- | --- |
| 홈 (`/`) | 카카오 지도. 내 위치, 알림 반경 원, 경보 위치 핀(클릭 시 상세 이동) | ✅ |
| 실종자 상세 (`/alerts/:id`) | Three.js 3D 참고용 착의 모델(얼굴 비재현). 서버 `colorKey`, 키, 체형 단계 반영, 앞/옆/뒤 버튼과 드래그 회전 | ✅ |

카카오 키가 없거나 지도를 못 불러오면 회색 지도로 대신 보이고, 홈 카드 목록과 상세 이동은 그대로 동작한다.

## 001 정책 반영

- 해제되거나 없는 경보는 홈 목록, 상세, 사진 조회에서 노출되지 않고 상세는 "종료되었거나 없는 경보입니다" 안내만 표시한다.
- 모의 경보 발령(`/admin/mock`)은 관리자 전용이며 착의 결과는 수정 입력란 없이 읽기 전용으로 표시한다.

## 공통

- 하단 3탭(`홈`, `수색 현황`, `마이`): `meta.tab`이 설정된 홈, 수색 현황, 마이 화면에만 표시
- `MockAlertView`, `AlertDetailView`, `HomeView`는 360px 폭 기준 가로 스크롤 없이 동작하며 터치 영역 44px 이상을 유지한다.
