// Representative configurations for the displayed model years. These are
// showroom reference data, not homologation/certification specifications.
// PS, SAE hp and kW are kept in their source units.
const S=(kind,seats,engine,power,drive,gear,note='')=>({kind,seats,engine,power,drive,gear,note});
export const SPECS={
 huracan:S('미드십 쿠페','2','5.2 L V10 자연흡기','640 PS','AWD','7단 DCT','EVO AWD 기준'),
 battista:S('전기 하이퍼 GT','2','4개 전기 모터 · 120 kWh','1,900 hp (제조사 표기)','AWD','단일 감속기'),
 divo:S('미드십 하이퍼카','2','8.0 L W16 쿼드 터보','1,500 PS','AWD','7단 DCT'),
 senna:S('미드십 트랙 쿠페','2','4.0 L V8 트윈터보','800 PS','RWD','7단 DCT'),
 sf90:S('플러그인 하이브리드 쿠페','2','4.0 L V8 트윈터보 + 전기 모터 3개','1,000 PS (시스템)','AWD','8단 DCT'),
 viper:S('FR 쿠페','2','8.4 L V10 자연흡기','645 hp','RWD','6단 MT'),
 xe8:S('고성능 세단','4','5.0 L V8 슈퍼차저','600 PS','AWD','8단 AT','4인 일반 사양'),
 f812:S('FR 그랜드 투어러','2','6.5 L V12 자연흡기','800 PS','RWD','7단 DCT'),
 ctsv:S('고성능 세단','5','6.2 L V8 슈퍼차저','640 hp','RWD','8단 AT'),
 gtr35:S('고성능 쿠페','4','3.8 L V6 트윈터보','565 hp','AWD','6단 DCT','미국 Premium 기준'),
 r34:S('고성능 쿠페','4','2.6 L 직렬 6기통 트윈터보','280 PS (당시 공표치)','AWD','6단 MT'),
 mustang:S('FR 패스트백','4','5.0 L V8 자연흡기','480 hp','RWD','6단 MT / 10단 AT','미국 GT 기준'),
 hellcat:S('머슬 쿠페','5','6.2 L V8 슈퍼차저','717 hp','RWD','6단 MT / 8단 AT','2020 Hellcat 기준'),
 demon:S('드래그 특화 쿠페','1~5','6.2 L V8 슈퍼차저','1,025 hp (E85)','RWD','8단 AT','E10 연료에서는 900 hp; 좌석 옵션에 따라 다름'),
 camaro:S('FR 쿠페','4','6.2 L V8 슈퍼차저','650 hp','RWD','6단 MT / 10단 AT'),
 firebird:S('클래식 머슬 쿠페','4','6.6 L V8 (W72)','200 hp','RWD','4단 MT / 3단 AT','1977 W72 대표 사양'),
 charger:S('고성능 세단','5','6.2 L V8 슈퍼차저','707 hp','RWD','8단 AT','2020 Hellcat 기준'),
 urus:S('고성능 SUV','5','4.0 L V8 트윈터보','650 PS','AWD','8단 AT'),
 range:S('럭셔리 SUV','5','4.4 L V8 트윈터보 (P530)','530 PS','AWD','8단 AT','표준 휠베이스 P530'),
 raptor:S('대형 픽업','5','3.5 L V6 트윈터보','450 hp','4WD','10단 AT','Raptor 기본 엔진 기준'),
 wrangler:S('오프로드 SUV','5','3.6 L V6 자연흡기','285 hp','4WD','6단 MT / 8단 AT','4도어 Rubicon 미국 사양'),
 gladiator:S('오프로드 픽업','5','3.6 L V6 자연흡기','285 hp','4WD','6단 MT / 8단 AT','Rubicon 미국 사양'),
 gclass:S('럭셔리 오프로드 SUV','5','4.0 L V8 트윈터보','585 PS','AWD','9단 AT'),
 fleetwood:S('클래식 대형 세단','6','5.7 L V8 LT1','260 hp','RWD','4단 AT'),
 seville:S('대형 세단','5','4.6 L V8 Northstar','300 hp','FWD','4단 AT','STS 기준'),
 a6:S('중대형 세단','5','2.0 L 직렬 4기통 터보 (45 TFSI)','245 PS','AWD','7단 DCT','2020 유럽 45 TFSI quattro ultra 기준'),
 a8:S('대형 세단','5','3.0 L V6 터보 (55 TFSI)','340 PS','AWD','8단 AT'),
 ae86:S('FR 해치백','4','1.6 L 직렬 4기통 4A-GE','130 PS (일본 당시 공표치)','RWD','5단 MT','GT APEX 대표 사양'),
 modely:S('전기 크로스오버','5','듀얼 전기 모터 (Long Range)','시장·인증 방식별 상이','AWD','단일 감속기'),
 tucson:S('준중형 SUV','5','1.6 L 가솔린 터보','180 PS','FWD / AWD','7단 DCT'),
 avante:S('준중형 세단','5','1.6 L 가솔린','123 PS','FWD','IVT'),
 sportage:S('준중형 SUV','5','1.6 L 가솔린 터보','180 PS','FWD / AWD','7단 DCT'),
 sorento:S('중형 SUV','5~7','2.5 L 가솔린 터보','281 PS','FWD / AWD','8단 DCT'),
 seltos:S('소형 SUV','5','1.6 L 가솔린 터보','198 PS','FWD / AWD','8단 AT'),
 ray:S('경형 MPV','5','1.0 L 가솔린','76 PS','FWD','4단 AT','가솔린 대표 사양'),
 carnival:S('대형 MPV','7~9','3.5 L 가솔린 V6','294 PS','FWD','8단 AT'),
 sonata:S('중형 세단','5','2.0 L 가솔린','160 PS','FWD','6단 AT'),
 santafe:S('중형 SUV','5~7','2.5 L 가솔린 터보','281 PS','FWD / AWD','8단 DCT'),
 grandeur:S('준대형 세단','5','2.5 L 가솔린','198 PS','FWD','8단 AT')
};
export const SPEC_SOURCES={
 huracan:'https://www.lamborghini.com/history/huracan-evo',
 battista:'https://www.automobili-pininfarina.com/media-hub/press-releases/nick-heidfeld-reports-battista-development-ahead-deliveries-2022',
 divo:'https://bugatti.imgix.net/67ff9dbc99a675328475b65a/technical-specifications-divo-en.pdf',
 senna:'https://www.mclaren.com/cars/me_en/ultimate-models/mclaren-senna',
 xe8:'https://media.jlr.com/jaguar/news/2017/06/new-jaguar-xe-sv-project-8',
 ctsv:'https://media.gm.com/content/dam/Media/microsites/product/cts-v/2016_FF_Cadillac%20CTS-V.pdf',
 gtr35:'https://usa.nissannews.com/en-US/releases/2020-nissan-gt-r-press-kit',
 demon:'https://www.dodge.com/news/challenger-srt-demon-170-edition.html',
 raptor:'https://www.me.ford.com/en/are/ownersite/technical-specifications/',
 gladiator:'https://s3.amazonaws.com/chryslermedia.iconicweb.com/mediasite/specs/2023_JP_Gladiator_FA9tu7coucnre49qfqk2gptrvci7.pdf',
 tucson:'https://www.hyundai.com/content/dam/hyundai/wallan/en/data/marketing/brochure/product/tucson-2024/Tucson-Brochure-EN.pdf',
 santafe:'https://www.hyundai.com/kr/ko/brand/brandstory/model/santafe-history/2023-the-all-new-santafe',
 sonata:'https://autocatalogarchive.com/wp-content/uploads/2024/06/Hyundai-Sonata-2024-KR.pdf',
 grandeur:'https://autocatalogarchive.com/wp-content/uploads/2024/06/Hyundai-Grandeur-2024-KR.pdf'
};
export function getSpecs(d,bus){
 if(bus?.type){const t=bus.type;return {kind:t.short+' 버스',seats:t.capacity+' (시뮬레이션 정원)',engine:t.engine,power:'시뮬레이션 참고',drive:'후륜 기반',gear:'차종별 시뮬레이션 설정',note:'기존 버스 시뮬레이터 데이터'};}
 return SPECS[d.id]||null;
}
