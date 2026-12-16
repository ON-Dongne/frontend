# 화면 목록

상태: ⬜ 예정 · ⏳ 진행 중 · ✅ 완료

| # | 화면 | 라우트 | 파일 | 요구사항 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 1 | 시작 (위치 권한·반경·카카오 로그인) | `/onboard` | OnboardView | MEM-01, MEM-02, MEM-03 | ✅ |
| 2 | 홈 (지도 + 경보 카드) | `/` | HomeView | MIS-02 | ✅ |
| 3 | 실종자 상세 (3D·칩·원문) | `/alerts/:id` | AlertDetailView | MIS-01, AI-02, NTF-02 | ✅ |
| 4 | 수색 지도 (격자·인원·바텀시트) | `/alerts/:id/zones` | ZoneMapView | SRC-01, SRC-02, SRC-03 | ✅ |
| 5 | 수색 중 (경과·거리·112·종료) | `/alerts/:id/searching` | SearchingView | SRC-04, RPT-02, PRV-02 | ✅ |
| 6 | 제보하기 | `/alerts/:id/report` | ReportView | RPT-01, RPT-02 | ✅ |
| 7 | 마이페이지 | `/my` | MyView | MEM-02, MEM-04 | ✅ |
| 8 | 관리자 대시보드 | `/admin` | AdminView | ALT-03, ADM-01, ADM-02 | ✅ |

## 화면 흐름

시작 → 홈 → 실종자 상세 → 수색 지도 → 수색 중 → (제보 / 112 / 종료 → 마이)

## 시안과 다른 점

- 해제된 경보 카드: 실종자 이름 대신 장소만 표시 (PRV-01)
- 관리자: 제보 처리 상태를 선택 박스로 변경. 테스트 경보 등록(ALT-03) 폼은 시안에 없어 미구현
- 수색 중: 이동 거리는 고정값 (SRC-05 전)

## 공통

- 하단 탭(홈·수색·제보·마이): 홈, 수색 지도, 제보, 마이에만 표시
- 수색·제보 탭은 `search` store의 `alertId`로 이동
- 구역 색: 0명 `--card` · 1~2명 `--go` · 3명 이상 `--ok`
