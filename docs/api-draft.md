# API 초안

프론트 목 데이터 기준. 코드는 `src/api`, 응답 예시는 `src/mocks`.
JSON 필드는 camelCase, 이름은 ERD 컬럼을 따른다.

| 메서드 | 경로 | 함수 | 화면 | 요구사항 |
| --- | --- | --- | --- | --- |
| GET | `/alerts?lat&lng&radius` | getAlerts | 홈 | MIS-02 |
| GET | `/alerts/{alertId}` | getAlert | 상세 | MIS-01 |
| GET | `/alerts/{alertId}/zones` | getZones | 수색 지도 | SRC-01, SRC-03 |
| POST | `/zones/{zoneId}/join` | joinZone | 수색 지도 | SRC-02 |
| POST | `/searches/{sessionId}/track` | sendTrack | 수색 중 | PRV-02 |
| PATCH | `/searches/{sessionId}/finish` | finishSearch | 수색 중 | SRC-04 |
| POST | `/alerts/{alertId}/reports` | createReport | 제보 | RPT-01 |
| GET | `/users/me` | getMe | 공통 | MEM-01 |
| PUT | `/users/me/radius` | updateRadius | 시작, 마이 | MEM-02 |
| GET | `/users/me/searches` | getMySearches | 마이 | MEM-04 |
| GET | `/admin/summary` | getAdminSummary | 관리자 | ADM-01 |
| GET | `/admin/reports` | getAdminReports | 관리자 | ADM-02 |
| PATCH | `/admin/reports/{reportId}` | updateReportStatus | 관리자 | ADM-02 |
| WS | `/ws/alerts/{alertId}` | — | 수색 지도 | SRC-03 |

## 응답에 ERD 외 필드

| 응답 | 필드 | 설명 |
| --- | --- | --- |
| getAlerts, getAlert | `distanceKm` | 내 위치에서 실종 지점까지 거리 |
| getAlerts, getAlert | `searcherCount` | 수색 중인 인원 |
| getAlert | `missingPerson`, `appearance` | MISSING_PERSONS, APPEARANCES를 포함 |
| getZones | `name`, `searcherCount` | 구역 이름(A-1), `ended_at IS NULL` 세션 수 |

## 미정

- 카카오 로그인 흐름 (리다이렉트 URL, JWT 전달 방식)
- WebSocket 메시지 형식
- 제보 사진 업로드 방식
