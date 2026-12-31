# 부산 실측 기반 맵 패치 — gemu-main_1230 기준
기존 저장소 루트에 ZIP의 assets/, tester/, docs/ 경로를 그대로 덮어씁니다.
이전 부산 도로 패치가 설치되어 있어도 이 ZIP 하나로 교체됩니다. SQL 설치 없음.
접속: tester/busan-realistic.html (기존 Tester/Developer 권한 유지).

## 데이터와 구현
- Geofabrik South Korea public OSM PBF: https://download.geofabrik.de/asia/south-korea/
- Source PBF downloaded 2026-12-31 (KST), 284 MB. Map origin 129.102E, 35.135N, bounds x/z ±10,500 m.
- Source features in map: 27,099 OSM ways after clipping (not every street in all administrative Busan); includes residential, service, living_street, track, steps, footway, path, cycleway.
- OSM original centerline, original shared node/layer topology, width/lanes/oneway/bridge/tunnel/speed tags retained where present; missing widths/heights/speeds inferred according to classes.
- 22,635 shared-node at-grade or grade-separated junction groups; at-grade road polygons GIS union per 600m tile, pedestrian/sidewalk polygons subtract motor surfaces. Adjacent tiles share the same triangulated DEM. Junction marking cut intervals are from road widths.
- Actual terrain: Copernicus GLO-30 DSM and water body mask tiles N35E128/N35E129. Sampling 30m, 701×701; isolated DSM spikes filtered, ocean lowered for rendering. Not a survey-grade road elevation dataset; tunnel/bridge deck height inferred from OSM layer and terrain. Narrow retaining walls, steps and steep alley gradients cannot be resolved exactly at 30m.
- Official Busan signal inventory SHP: https://www.data.go.kr/data/15084253/fileData.do . Combined with OSM traffic_signals. 627 signal candidate junction groups after matching and size filter (331 official matched groups); final visibility depends on clearance. Signal cycle simulated, not official timing or live signals. Some official locations unmatched by conservative distance/size criteria.
- 25,101 OSM building placements, rectangular footprint constrained; geometric clearance against road buffers and other buildings tested offline. Missing height estimated. Old decorative landmarks are retained only if conservative placement clearance succeeds; otherwise real OSM buildings replace them.
- Ground heights shared in rendering/collision, collision filtering for street fixtures/trees/buildings, one-way NPC traffic, signals and winding roads. Large area geometry is heavier than previous map; road tiles streamed and building chunks frustum-culled. Full City road inventory accuracy is limited by source coverage, especially unmapped alleys/paths and clipped disconnected border geometry.
- Node CPU-side world initialization smoke test: all 27,099 roads, 25,101 buildings, 491,401 DEM vertices, 1,474 visible signal heads, no non-finite mesh vertices. JS syntax checks passed. GPU and mobile visual driving/road-view comparison not performed.

## Attribution
© OpenStreetMap contributors, https://www.openstreetmap.org/copyright
OSM-derived geographic data (actual-roads.js, actual-surfaces.js, actual-buildings.js and legacy geo-data.js) under Open Database License (ODbL), https://opendatacommons.org/licenses/odbl/1-0/. Data files are provided in this archive; original user game code retains existing licensing.
Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
https://doi.org/10.5270/ESA-c5d3d65
Data source for traffic signal locations: 부산광역시, 공공데이터포털, 부산광역시_신호등 현황(SHP), 이용허락범위 제한 없음.


## busan8 최적화 변환 (2026-12-31)
원본 패치의 31.5MB JS 데이터(`actual-roads.js` 14.4MB · `actual-surfaces.js` 11.8MB · `actual-buildings.js` 3.3MB · `terrain-data.js` 2.0MB)는 저장소에 싣지 않고, `build_compact.py`로 컴팩트 바이너리로 변환해 `assets/data/busan/`에 둔다.

- `terrain.bin(.gz)` — Int16 DEM 701×701 + Uint8 수마스크 (1.47MB / gz 0.48MB)
- `roads.bin(.gz)` — 27,099 도로 40바이트 레코드 + Float32 좌표 197,066점 + 컷 49,528 + 신호 1,514 + 교차로 22,635 + 문자열 테이블 (3.38MB / gz 2.04MB)
- `buildings.bin(.gz)` — 25,101 건물 30바이트 레코드 (0.75MB / gz 0.52MB)
- `surfaces/index.json` + `surfaces/s_<ox>_<oz>.bin` — 807개 600m 표면 타일(GIS 도로·보도 삼각형 Uint16 cm), 총 8.8MB. 런타임에 플레이어 반경 타일만 on-demand fetch
- `minimap-roads.png` — 27,099 도로 미니맵 레이어(235KB). 부팅 시 캔버스 27k 스트로크 생략용

부팅 시 `.bin.gz`를 `DecompressionStream('gzip')`으로 풀어 읽고(미지원 시 비압축 `.bin` 폴백), 표면 타일은 `buildRoads.streamTiles`가 반경 안에서만 fetch해 메시를 만들고 멀리서 dispose한다.
