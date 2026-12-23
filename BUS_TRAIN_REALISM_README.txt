버스·철도차량 외형 리모델링 패치 / 2026-12-23
기준: 프로젝트 소스 gemu-main_1222.zip (버스 HQ3 / 철도 trains5)
적용: ZIP 내부 assets 폴더 및 bus.html, tester/trains.html을 GitHub 저장소 루트에 동일 경로로 덮어쓰기.
SQL, DB, 주행 방식, 노선, 교통 AI, 조작 UI, 보상 변경 없음.
일부 파일의 변경은 모듈 캐시 무효화용 버전 문자열뿐임.

버스: County / New Super Aero City / Elec City / Universe.
- 차량별 창문 모듈과 후면 램프, 차체 휠/도어 개구부, 돌출 렌즈, 실제 휠베이스 기준 바퀴 표시 위치, 스탬프형 휠, 객실 천장/벽·좌석 개선.
- AI 버스에도 경량 차종별 전면 텍스처와 후면 조명 적용.
- 기존 두 출입문 및 승객·주행 인터페이스 유지.

철도 도감: 기존 17종 전체 적용.
- 통근형의 넓고 둥근 전면과 ITX의 넓은 운전실, 고속철의 길게 흐르는 노즈 구분.
- 곡면 차체에 밀착하는 창문/도색, 도색 경계 선명화, 세대별 창문·몰딩, 동력차 측면 통풍구, 대차 및 하부 장비, ITX·고속 차량의 전방향 2+2 객실 좌석.
- ITX-새마을의 전기동차 팬터그래프 시각 사양 및 관련 설명 교정.
- 버스 맵의 지상·지하철도 차량 지붕, 대차, KTX형 앞코와 전등 배치 개선.
- 기존 축약 편성, 각 게임 좌표 및 조작·운행 로직 유지.

검증: 변경 JS 전체 node --check 통과. 실제 Three.js 객체 기반 Node 테스트에서 버스 4종·철도 17종 생성 및 애니메이션 업데이트, AI 버스 7대와 지상철도 4편성·지하철 4편성 생성, NaN/Infinity 지오메트리 및 변환 검사 통과. 캔버스는 테스트용 스텁이므로 실제 픽셀 렌더·모바일 FPS는 검증하지 못함.
정밀 제작도나 실차 3D 스캔을 사용하지 않았으므로 실제와 1:1 일치하지 않음. 기존 모형 치수와 축약 편성을 유지한 시각적 재현임.

참고: 현대자동차 공식 차량 카탈로그·갤러리, 코레일 공식 열차 소개와 보도자료.
https://www.hyundai.com/ccontents/carmng/CP00000010/elec-city-2026-catalog.pdf
https://www.hyundai.com/ccontents/carmng/CP00000009/new-super-aerocity-2026-catalog.pdf
https://www.hyundai.com/ccontents/carmng/CP00000007/county-2026-catalog.pdf
https://www.hyundai.com/ccontents/carmng/CP00000011/universe-2026-01-catalog.pdf
https://info.korail.com/info/contents.do?key=842
https://info.korail.com/info/contents.do?key=1510
