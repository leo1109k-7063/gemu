// 🏇 경마 시뮬레이터 — 역대 실제 명마 50두 & 기수 풀
// 말 이름·기록은 실제 경마 자료를 바탕으로 정리했고, rating(35~130)·stats(65~99)는
// 본 테스트 시뮬레이터의 밸런스용 수치입니다.

export const STYLES = ['도주', '선행', '선입', '추입'];
export const TRACK_PREFS = ['양호', '다습', '불량', '만능'];
export const COATS = {
  '밤색': '#6b3d22',
  '적갈색': '#9c4f2c',
  '흑갈색': '#3a2418',
  '회색': '#9aa4ae',
  '백마': '#e9e8e2',
  '청모': '#3f4a56',
};
export const MANE_COLORS = {
  '#1b1310': '흑갈색',
  '#3a2618': '짙은 갈색',
  '#6a4426': '갈색',
  '#8a5a32': '밝은 갈색',
  '#d9c9a3': '플랙슨(금발)',
  '#d7d9dc': '회백색',
};
export const BLAZES = ['없음', '별', '유성', '유선'];
export const SOCKS = ['없음', '앞', '뒤', '앞뒤'];
export const BUILD_TYPES = {
  '슬림': { label: '슬림', length: 1.04, height: 0.98, depth: 0.93 },
  '균형': { label: '균형', length: 1.00, height: 1.00, depth: 1.00 },
  '근육질': { label: '근육질', length: 0.99, height: 1.02, depth: 1.09 },
  '장신': { label: '장신', length: 1.07, height: 1.03, depth: 0.96 },
  '왜소': { label: '왜소', length: 0.96, height: 0.94, depth: 0.93 },
  '당당': { label: '당당', length: 1.02, height: 1.06, depth: 1.04 },
};
export const SILK_PATTERNS = ['plain', 'stripes', 'hoops', 'sash', 'check', 'stars'];

export const DIST_BANDS = {
  '단거리': { label: '단거리', min: 1000, max: 1200 },
  '마일': { label: '마일', min: 1400, max: 1600 },
  '중거리': { label: '중거리', min: 1800, max: 2000 },
  '장거리': { label: '장거리', min: 2200, max: 2400 },
};

// 등급 구간: 5등급 35~59 / 4등급 60~74 / 3등급 75~89 / 2등급 90~104 / 1등급 105~119 / 오픈 120~130
// (경주 조건의 '오픈'은 실제 경마처럼 레이팅 110 이상이면 출주 가능)
export const GRADES = {
  g5: { key: 'g5', label: '5등급', min: 35, max: 59, maxWeight: 57 },
  g4: { key: 'g4', label: '4등급', min: 60, max: 74, maxWeight: 58 },
  g3: { key: 'g3', label: '3등급', min: 75, max: 89, maxWeight: 58 },
  g2: { key: 'g2', label: '2등급', min: 90, max: 104, maxWeight: 59 },
  g1: { key: 'g1', label: '1등급', min: 105, max: 119, maxWeight: 60 },
  open: { key: 'open', label: '오픈', min: 110, max: 130, maxWeight: 58 },
};

export function gradeOf(rating) {
  if (rating >= 120) return GRADES.open;
  if (rating >= 105) return GRADES.g1;
  if (rating >= 90) return GRADES.g2;
  if (rating >= 75) return GRADES.g3;
  if (rating >= 60) return GRADES.g4;
  return GRADES.g5;
}

const silk = (main, sub, pattern) => ({ main, sub, pattern });
const dist = (label) => ({ ...DIST_BANDS[label] });

export const HORSES = [
  // ───────────────────────── 한국 역대 명마 15두 ─────────────────────────
  {
    id: 'kr-misterpark', name: '미스터파크', engName: 'Mr. Park', country: '한국', era: '2009~2012',
    coat: '갈색', silk: silk('#e53935', '#ffffff', 'stripes'), rating: 72,
    stats: { speed: 82, stamina: 80, guts: 88, start: 78, power: 78 },
    style: '선행', bestDist: dist('중거리'), trackPref: '만능',
    bio: '2009~2012년 22전 19승, 한국 공식 최다 17연승 및 2010년 그랑프리 우승.',
  },
  {
    id: 'kr-dangdaebulpae', name: '당대불패', engName: 'Dangdae Bulpae', country: '한국', era: '2009~2013',
    coat: '밤색', silk: silk('#1e88e5', '#ffffff', 'hoops'), rating: 71,
    stats: { speed: 80, stamina: 82, guts: 86, start: 76, power: 74 },
    style: '도주', bestDist: dist('중거리'), trackPref: '양호',
    bio: '2009~2013년 32전 19승, 대통령배 3연속 우승(2010~2012) 포함 대상경주 10승.',
  },
  {
    id: 'kr-gyeongbudaero', name: '경부대로', engName: 'Gyeongbudaero', country: '한국', era: '2011~2015',
    coat: '갈색', silk: silk('#43a047', '#fff59d', 'sash'), rating: 66,
    stats: { speed: 76, stamina: 79, guts: 75, start: 72, power: 78 },
    style: '선행', bestDist: dist('중거리'), trackPref: '양호',
    bio: '2014년 대통령배·그랑프리 동시 석권, 연도대표마·최우수 국산마.',
  },
  {
    id: 'kr-triplenine', name: '트리플나인', engName: 'Triple Nine', country: '한국', era: '2014~2019',
    coat: '밤색', silk: silk('#8e24aa', '#ffffff', 'check'), rating: 73,
    stats: { speed: 78, stamina: 82, guts: 85, start: 70, power: 76 },
    style: '추입', bestDist: dist('중거리'), trackPref: '양호',
    bio: '대통령배 4연속 우승(2015~2018)·2018 그랑프리, 통산 수득상금 약 42억 원 역대 최고.',
  },
  {
    id: 'kr-powerblade', name: '파워블레이드', engName: 'Power Blade', country: '한국', era: '2015~2018',
    coat: '갈색', silk: silk('#fb8c00', '#212121', 'stars'), rating: 64,
    stats: { speed: 77, stamina: 83, guts: 79, start: 72, power: 80 },
    style: '선입', bestDist: dist('중거리'), trackPref: '양호',
    bio: '2016년 한국 최초 통합 삼관마(1600·1800·2000m), 2017년 그랑프리 우승·두바이 월드컵 입상.',
  },
  {
    id: 'kr-cheongdamdokki', name: '청담도끼', engName: 'Cheongdam Dokki', country: '한국', era: '2016~2022',
    coat: '갈색', silk: silk('#00897b', '#ffffff', 'sash'), rating: 70,
    stats: { speed: 79, stamina: 75, guts: 86, start: 68, power: 74 },
    style: '추입', bestDist: dist('중거리'), trackPref: '양호',
    bio: '데뷔 2전째 문화일보배를 23.5배 이변으로 제패, KRA컵 클래식 2연패·통산 39전 18승·대상경주 9승.',
  },
  {
    id: 'kr-winnersman', name: '위너스맨', engName: 'Winners Man', country: '한국', era: '2021~2024',
    coat: '밤색', silk: silk('#e53935', '#212121', 'check'), rating: 88,
    stats: { speed: 82, stamina: 86, guts: 84, start: 74, power: 80 },
    style: '선입', bestDist: dist('장거리'), trackPref: '양호',
    bio: '2021년 코리안더비 우승, 2022~2023년 그랑프리 2연패·2023년 대통령배 우승.',
  },
  {
    id: 'kr-globalhit', name: '글로벌히트', engName: 'Global Hit', country: '한국', era: '2023~2025',
    coat: '갈색', silk: silk('#3949ab', '#ffd54f', 'stripes'), rating: 84,
    stats: { speed: 83, stamina: 85, guts: 83, start: 76, power: 82 },
    style: '선입', bestDist: dist('장거리'), trackPref: '양호',
    bio: '2024년 대통령배·그랑프리 동시 석권, 김혜선 기수와 사상 첫 여성 그랑프리 우승.',
  },
  {
    id: 'kr-dolkong', name: '돌콩', engName: 'Dolkong', country: '한국', era: '2016~2022',
    coat: '밤색', silk: silk('#546e7a', '#ffffff', 'hoops'), rating: 68,
    stats: { speed: 78, stamina: 78, guts: 84, start: 68, power: 77 },
    style: '추입', bestDist: dist('중거리'), trackPref: '다습',
    bio: '2019년 KRA컵 클래식·부산광역시장배 우승, 한국 경주마 최초로 두바이 월드컵 본선 진출.',
  },
  {
    id: 'kr-silverwolf', name: '실버울프', engName: 'Silver Wolf', country: '한국', era: '2015~2021',
    coat: '갈색', silk: silk('#c0ca33', '#212121', 'stars'), rating: 94,
    stats: { speed: 84, stamina: 83, guts: 89, start: 74, power: 80 },
    style: '추입', bestDist: dist('마일'), trackPref: '다습',
    bio: '2015~2021년 37전 17승, 2019년 대상경주 5연승·한국 최다 대상경주 우승, 2017·2019 퀸즈투어 제패.',
  },
  {
    id: 'kr-baekgwang', name: '백광', engName: 'Baekgwang', country: '한국', era: '2005~2011',
    coat: '회색', silk: silk('#eceff1', '#607d8b', 'plain'), rating: 48,
    stats: { speed: 70, stamina: 68, guts: 78, start: 65, power: 70 },
    style: '추입', bestDist: dist('중거리'), trackPref: '양호',
    bio: "'은빛가속도'로 불린 추입 명마, 2006년 대상경주 3연속 우승과 줄기세포 치료 후 재기로 유명.",
  },
  {
    id: 'kr-dongbanui', name: '동반의강자', engName: 'Dongbanui Gangja', country: '한국', era: '2007~2011',
    coat: '밤색', silk: silk('#6d4c41', '#ffe082', 'stripes'), rating: 59,
    stats: { speed: 74, stamina: 78, guts: 80, start: 68, power: 74 },
    style: '선입', bestDist: dist('장거리'), trackPref: '양호',
    bio: '그랑프리 2연패(2008·2009), 1군 승군 후 12연승, 2009년 서울 연도대표마.',
  },
  {
    id: 'kr-saegangja', name: '새강자', engName: 'Sae Gangja', country: '한국', era: '1998~2005',
    coat: '갈색', silk: silk('#d81b60', '#ffffff', 'check'), rating: 54,
    stats: { speed: 72, stamina: 82, guts: 76, start: 66, power: 74 },
    style: '추입', bestDist: dist('장거리'), trackPref: '양호',
    bio: '1999년 그랑프리에서 국산마 최초 우승, 통산 58전 33승·15연승, 두 차례 연도대표마.',
  },
  {
    id: 'kr-pogyeongseon', name: '포경선', engName: 'Pogyeongseon', country: '한국', era: '1984~1988',
    coat: '밤색', silk: silk('#283593', '#ffffff', 'hoops'), rating: 50,
    stats: { speed: 74, stamina: 78, guts: 80, start: 66, power: 78 },
    style: '도주', bestDist: dist('장거리'), trackPref: '양호',
    bio: '1985·1986년 그랑프리 2연패, 1987년 15연승과 68kg 핸디캡 우승으로 전설이 된 국산 최고마.',
  },
  {
    id: 'kr-gasokdo', name: '가속도', engName: 'Gasokdo', country: '한국', era: '1989~1992',
    coat: '갈색', silk: silk('#ff7043', '#212121', 'plain'), rating: 42,
    stats: { speed: 68, stamina: 70, guts: 84, start: 65, power: 66 },
    style: '추입', bestDist: dist('중거리'), trackPref: '양호',
    bio: '1990·1991년 그랑프리 2연패, 상대가 없어 강제 은퇴할 만큼 독보적이었던 암말 명마.',
  },

  // ───────────────────────── 세계 역대 명마 35두 ─────────────────────────
  {
    id: 'us-secretariat', name: '시크릿태리어트', engName: 'Secretariat', country: '미국', era: '1970~1973',
    coat: '밤색', silk: silk('#1565c0', '#ffffff', 'check'), rating: 129,
    stats: { speed: 97, stamina: 93, guts: 95, start: 95, power: 89 },
    style: '도주', bestDist: dist('장거리'), trackPref: '만능',
    bio: '1973년 미국 삼관마, 벨몬트 스테이크스 31마신 차 우승·2:24의 트랙 레코드.',
  },
  {
    id: 'us-manowar', name: '맨오워', engName: "Man o' War", country: '미국', era: '1919~1920',
    coat: '밤색', silk: silk('#c62828', '#ffd54f', 'sash'), rating: 126,
    stats: { speed: 95, stamina: 92, guts: 94, start: 93, power: 91 },
    style: '도주', bestDist: dist('장거리'), trackPref: '만능',
    bio: "1919~1920년 21전 20승(유일한 패배는 업셋전), 미국 경마사 최고의 경주마 중 한 두.",
  },
  {
    id: 'us-seabiscuit', name: '씨비스킷', engName: 'Seabiscuit', country: '미국', era: '1933~1940',
    coat: '갈색', silk: silk('#f9a825', '#212121', 'stripes'), rating: 74,
    stats: { speed: 80, stamina: 80, guts: 88, start: 70, power: 76 },
    style: '추입', bestDist: dist('중거리'), trackPref: '만능',
    bio: '대공황 시대의 국민적 영웅, 1938년 워애드미럴과의 매치레이스 승리와 1940년 산타아니타 핸디캡 우승.',
  },
  {
    id: 'jp-deepimpact', name: '딥임팩트', engName: 'Deep Impact', country: '일본', era: '2004~2006',
    coat: '밤색', silk: silk('#1e88e5', '#ffeb3b', 'plain'), rating: 125,
    stats: { speed: 95, stamina: 93, guts: 93, start: 89, power: 87 },
    style: '선행', bestDist: dist('장거리'), trackPref: '양호',
    bio: '2005년 일본 삼관마, 텐노쇼 봄·재팬컵·아리마 기념 등 G1 7승, 일본 경마의 전설적 씨수말.',
  },
  {
    id: 'jp-equinox', name: '이퀴녹스', engName: 'Equinox', country: '일본', era: '2022~2023',
    coat: '갈색', silk: silk('#111111', '#e53935', 'sash'), rating: 128,
    stats: { speed: 96, stamina: 94, guts: 95, start: 89, power: 89 },
    style: '선입', bestDist: dist('장거리'), trackPref: '양호',
    bio: '2022~2023년 텐노쇼 가을·아리마 기념·두바이 셰마 클래식·재팬컵을 석권한 일본 최강 중장거리마.',
  },
  {
    id: 'gb-frankel', name: '프랭클', engName: 'Frankel', country: '영국', era: '2010~2012',
    coat: '밤색', silk: silk('#6a1b9a', '#ffd54f', 'check'), rating: 130,
    stats: { speed: 98, stamina: 92, guts: 96, start: 94, power: 89 },
    style: '선행', bestDist: dist('마일'), trackPref: '만능',
    bio: '14전 14승 무패, 2000기니·더비·챔피언 스테이크스 등 G1 10승, 역대 최고 평가를 받은 영국 명마.',
  },
  {
    id: 'au-winx', name: '윙크스', engName: 'Winx', country: '호주', era: '2014~2019',
    coat: '밤색', silk: silk('#00695c', '#ffffff', 'stars'), rating: 127,
    stats: { speed: 94, stamina: 92, guts: 98, start: 84, power: 86 },
    style: '추입', bestDist: dist('중거리'), trackPref: '만능',
    bio: '호주 암말, 43전 37승·G1 25승·33연승 및 코스 플레이트 4연패.',
  },
  {
    id: 'au-blackcaviar', name: '블랙캐비어', engName: 'Black Caviar', country: '호주', era: '2009~2013',
    coat: '밤색', silk: silk('#e91e63', '#ffffff', 'hoops'), rating: 113,
    stats: { speed: 93, stamina: 82, guts: 89, start: 94, power: 84 },
    style: '도주', bestDist: dist('단거리'), trackPref: '양호',
    bio: '호주 암말, 25전 25승 무패·G1 15승, 2012년 로열 애스콧 다이아몬드 주빌리 스테이크스 우승.',
  },
  {
    id: 'hu-kincsem', name: '킨첨', engName: 'Kincsem', country: '헝가리', era: '1876~1879',
    coat: '밤색', silk: silk('#2e7d32', '#ffffff', 'plain'), rating: 119,
    stats: { speed: 91, stamina: 93, guts: 96, start: 82, power: 84 },
    style: '추입', bestDist: dist('장거리'), trackPref: '만능',
    bio: '헝가리 암말, 54전 54승 무패 — 세계 경마사에 남은 불패 기록.',
  },
  {
    id: 'fr-seabird', name: '씨버드', engName: 'Sea-Bird', country: '프랑스', era: '1964~1965',
    coat: '갈색', silk: silk('#0277bd', '#ffffff', 'sash'), rating: 116,
    stats: { speed: 93, stamina: 90, guts: 93, start: 86, power: 86 },
    style: '선입', bestDist: dist('장거리'), trackPref: '양호',
    bio: '1965년 엡섬 더비와 개선문상 우승, 8전 7승의 프랑스 명마.',
  },
  {
    id: 'jp-orfevre', name: '오르페브르', engName: 'Orfevre', country: '일본', era: '2011~2013',
    coat: '밤색', silk: silk('#ff8f00', '#212121', 'stripes'), rating: 96,
    stats: { speed: 88, stamina: 85, guts: 91, start: 78, power: 81 },
    style: '추입', bestDist: dist('장거리'), trackPref: '양호',
    bio: '2011년 일본 삼관마, 2011·2013년 아리마 기념 우승, 개선문상 2년 연속 2착.',
  },
  {
    id: 'jp-goldship', name: '골드십', engName: 'Gold Ship', country: '일본', era: '2012~2015',
    coat: '회색', silk: silk('#5d4037', '#ffca28', 'check'), rating: 82,
    stats: { speed: 83, stamina: 87, guts: 85, start: 68, power: 81 },
    style: '선행', bestDist: dist('장거리'), trackPref: '양호',
    bio: '2012년 사쓰키상·국화상·아리마 기념과 다카라즈카 기념 등을 석권한 개성파 스테이어(G1 6승).',
  },
  {
    id: 'jp-kitasanblack', name: '키타산블랙', engName: 'Kitasan Black', country: '일본', era: '2015~2017',
    coat: '밤색', silk: silk('#212121', '#ffffff', 'plain'), rating: 95,
    stats: { speed: 86, stamina: 89, guts: 87, start: 80, power: 83 },
    style: '선행', bestDist: dist('장거리'), trackPref: '양호',
    bio: '2015년 국화상, 2016·2017년 일본 연도대표마, 텐노쇼(봄) 연패·재팬컵·아리마 기념 등 G1 7승.',
  },
  {
    id: 'jp-almondeye', name: '아몬드아이', engName: 'Almond Eye', country: '일본', era: '2018~2020',
    coat: '밤색', silk: silk('#8e24aa', '#ffeb3b', 'sash'), rating: 114,
    stats: { speed: 91, stamina: 88, guts: 94, start: 82, power: 83 },
    style: '선입', bestDist: dist('중거리'), trackPref: '양호',
    bio: '2018년 일본 암말 삼관, 두바이 터프·텐노쇼(가을)·재팬컵 등을 제패한 G1 9승마.',
  },
  {
    id: 'jp-symbolirudolf', name: '심볼리루돌프', engName: 'Symboli Rudolf', country: '일본', era: '1984~1985',
    coat: '밤색', silk: silk('#1a237e', '#ffd54f', 'check'), rating: 89,
    stats: { speed: 85, stamina: 87, guts: 85, start: 82, power: 83 },
    style: '선행', bestDist: dist('장거리'), trackPref: '양호',
    bio: "1984년 일본 삼관마, 16전 13승, 텐노쇼 봄·재팬컵·아리마 기념을 석권한 '황제'.",
  },
  {
    id: 'jp-oguricap', name: '오구리캡', engName: 'Oguri Cap', country: '일본', era: '1988~1990',
    coat: '회색', silk: silk('#78909c', '#ffffff', 'stars'), rating: 81,
    stats: { speed: 84, stamina: 85, guts: 90, start: 70, power: 79 },
    style: '추입', bestDist: dist('중거리'), trackPref: '양호',
    bio: "지방 경마에서 중앙 무대로 올라와 '회색 괴물'이라 불린 명마, 32전 22승·아리마 기념 2회 우승.",
  },
  {
    id: 'jp-tmoperao', name: '티엠오페라오', engName: 'T.M. Opera O', country: '일본', era: '1998~2001',
    coat: '밤색', silk: silk('#ad1457', '#ffffff', 'stripes'), rating: 87,
    stats: { speed: 86, stamina: 87, guts: 89, start: 78, power: 82 },
    style: '선입', bestDist: dist('장거리'), trackPref: '양호',
    bio: '2000년 8전 전승(다카라즈카 기념·텐노쇼 가을·재팬컵·아리마 기념)과 2001년 텐노쇼 봄 우승.',
  },
  {
    id: 'jp-lordkanaloa', name: '로드카나로아', engName: 'Lord Kanaloa', country: '일본', era: '2012~2013',
    coat: '밤색', silk: silk('#00838f', '#ffeb3b', 'hoops'), rating: 85,
    stats: { speed: 88, stamina: 78, guts: 85, start: 90, power: 79 },
    style: '도주', bestDist: dist('단거리'), trackPref: '양호',
    bio: '홍콩 스프린트 2연패·야스다 기념·스프린터즈 스테이크스 등을 석권한 일본 최고의 단거리마.',
  },
  {
    id: 'jp-vodka', name: '보드카', engName: 'Vodka', country: '일본', era: '2006~2009',
    coat: '밤색', silk: silk('#d84315', '#ffffff', 'plain'), rating: 83,
    stats: { speed: 84, stamina: 83, guts: 88, start: 78, power: 80 },
    style: '추입', bestDist: dist('마일'), trackPref: '양호',
    bio: '2007년 64년 만에 일본 더비를 제패한 암말, 이후 텐노쇼 가을·야스다 기념 등 G1 석권.',
  },
  {
    id: 'us-americanpharoah', name: '아메리칸파라오', engName: 'American Pharoah', country: '미국', era: '2014~2015',
    coat: '밤색', silk: silk('#1565c0', '#ffd54f', 'stars'), rating: 102,
    stats: { speed: 89, stamina: 86, guts: 87, start: 85, power: 84 },
    style: '선행', bestDist: dist('중거리'), trackPref: '양호',
    bio: '2015년 37년 만의 미국 삼관마, 브리더스컵 클래식까지 석권하고 연도대표마 등극.',
  },
  {
    id: 'us-justify', name: '저스티파이', engName: 'Justify', country: '미국', era: '2018',
    coat: '밤색', silk: silk('#bf360c', '#ffffff', 'stripes'), rating: 101,
    stats: { speed: 88, stamina: 86, guts: 89, start: 85, power: 84 },
    style: '선행', bestDist: dist('중거리'), trackPref: '다습',
    bio: '2018년 미국 삼관마, 6전 6승 무패로 은퇴.',
  },
  {
    id: 'us-californiachrome', name: '캘리포니아크롬', engName: 'California Chrome', country: '미국', era: '2014~2016',
    coat: '갈색', silk: silk('#fdd835', '#6d4c41', 'check'), rating: 100,
    stats: { speed: 87, stamina: 85, guts: 87, start: 82, power: 81 },
    style: '선입', bestDist: dist('중거리'), trackPref: '만능',
    bio: '2014년 켄터키 더비·프리크니스, 2016년 두바이 월드컵 우승, 두 차례 미국 연도대표마.',
  },
  {
    id: 'us-arrogate', name: '아로게이트', engName: 'Arrogate', country: '미국', era: '2016~2017',
    coat: '회색', silk: silk('#37474f', '#ffca28', 'sash'), rating: 104,
    stats: { speed: 89, stamina: 88, guts: 90, start: 78, power: 84 },
    style: '추입', bestDist: dist('중거리'), trackPref: '양호',
    bio: '2016년 트래버스·브리더스컵 클래식, 2017년 페가수스 월드컵·두바이 월드컵을 석권한 미국 명마.',
  },
  {
    id: 'us-flightline', name: '플라이트라인', engName: 'Flightline', country: '미국', era: '2021~2022',
    coat: '밤색', silk: silk('#e0e0e0', '#212121', 'hoops'), rating: 124,
    stats: { speed: 96, stamina: 88, guts: 94, start: 92, power: 86 },
    style: '선입', bestDist: dist('마일'), trackPref: '양호',
    bio: '6전 6승 무패, 2022년 브리더스컵 클래식 19¼마신 차 우승.',
  },
  {
    id: 'gb-enable', name: '이네이블', engName: 'Enable', country: '영국', era: '2017~2020',
    coat: '밤색', silk: silk('#006064', '#ffffff', 'sash'), rating: 99,
    stats: { speed: 87, stamina: 87, guts: 90, start: 80, power: 81 },
    style: '선입', bestDist: dist('장거리'), trackPref: '양호',
    bio: '개선문상 2회(2017·2018)·킹조지 3회 등 G1 11승, 19전 15승의 영국 명마.',
  },
  {
    id: 'fr-treve', name: '트레브', engName: 'Treve', country: '프랑스', era: '2013~2015',
    coat: '밤색', silk: silk('#4a148c', '#ffeb3b', 'plain'), rating: 98,
    stats: { speed: 86, stamina: 85, guts: 90, start: 78, power: 80 },
    style: '추입', bestDist: dist('장거리'), trackPref: '양호',
    bio: '개선문상 2연패(2013·2014)·프리 드 디안 우승, 13전 9승의 프랑스 명마.',
  },
  {
    id: 'us-sundaysilence', name: '선데이사일런스', engName: 'Sunday Silence', country: '미국', era: '1989',
    coat: '밤색', silk: silk('#1b5e20', '#ffd54f', 'check'), rating: 112,
    stats: { speed: 90, stamina: 88, guts: 92, start: 82, power: 84 },
    style: '추입', bestDist: dist('중거리'), trackPref: '만능',
    bio: '1989년 켄터키 더비·프리크니스·브리더스컵 클래식 석권 및 미국 연도대표마, 일본 경마를 바꾼 위대한 씨수말.',
  },
  {
    id: 'ca-northerndancer', name: '노던댄서', engName: 'Northern Dancer', country: '캐나다', era: '1963~1964',
    coat: '밤색', silk: silk('#004d40', '#ffffff', 'hoops'), rating: 111,
    stats: { speed: 95, stamina: 84, guts: 90, start: 94, power: 82 },
    style: '도주', bestDist: dist('마일'), trackPref: '양호',
    bio: '1964년 켄터키 더비·프리크니스 우승, 현대 경마 혈통의 거목이 된 캐나다 명마.',
  },
  {
    id: 'gb-redrum', name: '레드럼', engName: 'Red Rum', country: '영국', era: '1973~1977',
    coat: '밤색', silk: silk('#8d6e63', '#ffffff', 'plain'), rating: 56,
    stats: { speed: 74, stamina: 84, guts: 86, start: 68, power: 74 },
    style: '추입', bestDist: dist('장거리'), trackPref: '다습',
    bio: '영국 그랜드 내셔널 3회 우승(1973·1974·1977) 및 2회 준우승 — 장애물 경마의 전설.',
  },
  {
    id: 'gb-desertorchid', name: '데저트오키드', engName: 'Desert Orchid', country: '영국', era: '1980~1991',
    coat: '회색', silk: silk('#f5f5f5', '#b71c1c', 'sash'), rating: 58,
    stats: { speed: 78, stamina: 82, guts: 85, start: 72, power: 76 },
    style: '선행', bestDist: dist('장거리'), trackPref: '불량',
    bio: '킹 조지 6세 체이스 4회 우승·1989년 첼트넘 골드컵 우승, 악천후에 강했던 영국 장애물 명마.',
  },
  {
    id: 'gb-brigadiergerard', name: '브리개디어제라드', engName: 'Brigadier Gerard', country: '영국', era: '1970~1972',
    coat: '밤색', silk: silk('#283593', '#ffca28', 'stripes'), rating: 118,
    stats: { speed: 94, stamina: 89, guts: 94, start: 86, power: 86 },
    style: '선행', bestDist: dist('마일'), trackPref: '양호',
    bio: '18전 17승, 세인트제임스 팰리스·서식스·킹조지 등 우승, 1마일 안팎 최강의 영국 명마.',
  },
  {
    id: 'gb-nijinsky', name: '니진스키', engName: 'Nijinsky', country: '캐나다', era: '1969~1970',
    coat: '밤색', silk: silk('#4527a0', '#ffffff', 'check'), rating: 115,
    stats: { speed: 94, stamina: 90, guts: 92, start: 88, power: 84 },
    style: '선행', bestDist: dist('장거리'), trackPref: '양호',
    bio: '1970년 영국 삼관마(2000기니·더비·세인트레저), 13전 11승의 전설.',
  },
  {
    id: 'gb-shergar', name: '셰거', engName: 'Shergar', country: '아일랜드', era: '1981',
    coat: '밤색', silk: silk('#c62828', '#ffffff', 'plain'), rating: 86,
    stats: { speed: 86, stamina: 82, guts: 84, start: 82, power: 82 },
    style: '선행', bestDist: dist('장거리'), trackPref: '양호',
    bio: '1981년 엡섬 더비를 10마신 차로 우승하고 아이리시 더비·킹조지를 석권한 영국 명마.',
  },
  {
    id: 'nz-pharlap', name: '파랩', engName: 'Phar Lap', country: '뉴질랜드', era: '1929~1932',
    coat: '밤색', silk: silk('#b71c1c', '#ffd54f', 'sash'), rating: 117,
    stats: { speed: 93, stamina: 92, guts: 95, start: 82, power: 86 },
    style: '선행', bestDist: dist('장거리'), trackPref: '양호',
    bio: '호주·뉴질랜드의 전설, 51전 37승·1930년 멜버른 컵 우승, 대공황 시기의 국민적 영웅.',
  },
  {
    id: 'gb-eclipse', name: '이클립스', engName: 'Eclipse', country: '영국', era: '1769~1770',
    coat: '밤색', silk: silk('#ef6c00', '#212121', 'plain'), rating: 57,
    stats: { speed: 78, stamina: 80, guts: 85, start: 70, power: 76 },
    style: '도주', bestDist: dist('마일'), trackPref: '양호',
    bio: '18전 18승 무패, 18세기 영국 경마의 전설이자 현대 서러브레드의 기초 혈통.',
  },
];

// 개체별 외형: 모색(coat) · 갈기/꼬리(mane) · 이마 무늬(blaze) · 흰 양말(socks) · 체격 비율(build)
const LOOKS = {
  'kr-misterpark': { coat: '밤색', mane: '#1b1310', blaze: '유성', socks: '앞', build: '근육질' },
  'kr-dangdaebulpae': { coat: '밤색', mane: '#1b1310', blaze: '별', socks: '없음', build: '당당' },
  'kr-gyeongbudaero': { coat: '밤색', mane: '#3a2618', blaze: '없음', socks: '앞뒤', build: '장신' },
  'kr-triplenine': { coat: '밤색', mane: '#1b1310', blaze: '유선', socks: '뒤', build: '근육질' },
  'kr-powerblade': { coat: '적갈색', mane: '#3a2618', blaze: '별', socks: '앞', build: '당당' },
  'kr-cheongdamdokki': { coat: '청모', mane: '#1b1310', blaze: '유성', socks: '앞뒤', build: '슬림' },
  'kr-winnersman': { coat: '밤색', mane: '#1b1310', blaze: '없음', socks: '앞', build: '근육질' },
  'kr-globalhit': { coat: '적갈색', mane: '#6a4426', blaze: '별', socks: '뒤', build: '균형' },
  'kr-dolkong': { coat: '밤색', mane: '#3a2618', blaze: '유선', socks: '없음', build: '슬림' },
  'kr-silverwolf': { coat: '회색', mane: '#d7d9dc', blaze: '유선', socks: '앞뒤', build: '장신' },
  'kr-baekgwang': { coat: '백마', mane: '#d7d9dc', blaze: '없음', socks: '앞뒤', build: '균형' },
  'kr-dongbanui': { coat: '밤색', mane: '#1b1310', blaze: '유성', socks: '뒤', build: '당당' },
  'kr-saegangja': { coat: '적갈색', mane: '#3a2618', blaze: '별', socks: '앞', build: '균형' },
  'kr-pogyeongseon': { coat: '흑갈색', mane: '#1b1310', blaze: '없음', socks: '없음', build: '근육질' },
  'kr-gasokdo': { coat: '적갈색', mane: '#d9c9a3', blaze: '유성', socks: '앞뒤', build: '슬림' },

  'us-secretariat': { coat: '적갈색', mane: '#d9c9a3', blaze: '유선', socks: '앞뒤', build: '당당' },
  'us-manowar': { coat: '적갈색', mane: '#6a4426', blaze: '별', socks: '앞', build: '당당' },
  'us-seabiscuit': { coat: '밤색', mane: '#1b1310', blaze: '별', socks: '뒤', build: '왜소' },
  'jp-deepimpact': { coat: '밤색', mane: '#1b1310', blaze: '없음', socks: '앞', build: '균형' },
  'jp-equinox': { coat: '흑갈색', mane: '#1b1310', blaze: '유성', socks: '없음', build: '장신' },
  'gb-frankel': { coat: '밤색', mane: '#1b1310', blaze: '없음', socks: '앞뒤', build: '근육질' },
  'au-winx': { coat: '적갈색', mane: '#3a2618', blaze: '별', socks: '앞', build: '근육질' },
  'au-blackcaviar': { coat: '흑갈색', mane: '#1b1310', blaze: '없음', socks: '없음', build: '근육질' },
  'hu-kincsem': { coat: '밤색', mane: '#1b1310', blaze: '유성', socks: '뒤', build: '장신' },
  'fr-seabird': { coat: '밤색', mane: '#1b1310', blaze: '없음', socks: '앞', build: '균형' },
  'jp-orfevre': { coat: '밤색', mane: '#1b1310', blaze: '없음', socks: '앞', build: '장신' },
  'jp-goldship': { coat: '회색', mane: '#d7d9dc', blaze: '없음', socks: '앞뒤', build: '당당' },
  'jp-kitasanblack': { coat: '적갈색', mane: '#3a2618', blaze: '별', socks: '앞', build: '근육질' },
  'jp-almondeye': { coat: '밤색', mane: '#1b1310', blaze: '유성', socks: '없음', build: '슬림' },
  'jp-symbolirudolf': { coat: '밤색', mane: '#1b1310', blaze: '별', socks: '앞', build: '당당' },
  'jp-oguricap': { coat: '회색', mane: '#d7d9dc', blaze: '없음', socks: '앞뒤', build: '장신' },
  'jp-tmoperao': { coat: '적갈색', mane: '#6a4426', blaze: '유선', socks: '앞', build: '균형' },
  'jp-lordkanaloa': { coat: '흑갈색', mane: '#1b1310', blaze: '별', socks: '없음', build: '근육질' },
  'jp-vodka': { coat: '밤색', mane: '#1b1310', blaze: '별', socks: '앞', build: '슬림' },
  'us-americanpharoah': { coat: '적갈색', mane: '#3a2618', blaze: '유선', socks: '앞뒤', build: '균형' },
  'us-justify': { coat: '적갈색', mane: '#d9c9a3', blaze: '유성', socks: '앞뒤', build: '당당' },
  'us-californiachrome': { coat: '적갈색', mane: '#d9c9a3', blaze: '유선', socks: '앞뒤', build: '근육질' },
  'us-arrogate': { coat: '회색', mane: '#d7d9dc', blaze: '없음', socks: '앞', build: '장신' },
  'us-flightline': { coat: '밤색', mane: '#1b1310', blaze: '별', socks: '없음', build: '근육질' },
  'gb-enable': { coat: '밤색', mane: '#1b1310', blaze: '없음', socks: '앞', build: '균형' },
  'fr-treve': { coat: '밤색', mane: '#1b1310', blaze: '별', socks: '뒤', build: '슬림' },
  'us-sundaysilence': { coat: '흑갈색', mane: '#1b1310', blaze: '유성', socks: '앞', build: '당당' },
  'ca-northerndancer': { coat: '밤색', mane: '#1b1310', blaze: '별', socks: '앞', build: '왜소' },
  'gb-redrum': { coat: '밤색', mane: '#3a2618', blaze: '없음', socks: '뒤', build: '균형' },
  'gb-desertorchid': { coat: '회색', mane: '#d7d9dc', blaze: '없음', socks: '앞뒤', build: '당당' },
  'gb-brigadiergerard': { coat: '적갈색', mane: '#3a2618', blaze: '유선', socks: '앞뒤', build: '근육질' },
  'gb-nijinsky': { coat: '밤색', mane: '#1b1310', blaze: '없음', socks: '앞', build: '균형' },
  'gb-shergar': { coat: '밤색', mane: '#1b1310', blaze: '별', socks: '앞', build: '장신' },
  'nz-pharlap': { coat: '적갈색', mane: '#3a2618', blaze: '유선', socks: '앞뒤', build: '당당' },
  'gb-eclipse': { coat: '밤색', mane: '#1b1310', blaze: '별', socks: '앞', build: '근육질' },
};

for (const h of HORSES) {
  const look = LOOKS[h.id] || { coat: '밤색', mane: '#1b1310', blaze: '없음', socks: '없음', build: '균형' };
  h.coat = look.coat;
  h.mane = look.mane;
  h.blaze = look.blaze;
  h.socks = look.socks;
  h.build = { ...(BUILD_TYPES[look.build] || BUILD_TYPES['균형']) };
}

export const HORSE_BY_ID = Object.fromEntries(HORSES.map((h) => [h.id, h]));

// 대표 기수 스타일 프로필 (실제 개인 실명이 아닌 기수 유형 프로필)
export const JOCKEYS = [
  { id: 'j-veteran', name: '베테랑 지휘관', skill: 92, calm: 90, fallRisk: 0.55, note: '경험이 많은 안정형. 낙마 위험이 낮고 큰 무대에 강하다.' },
  { id: 'j-classic', name: '클래식 마스터', skill: 88, calm: 86, fallRisk: 0.70, note: '장거리 운영과 페이스 조절이 뛰어난 기수형.' },
  { id: 'j-sprint', name: '단거리 번개', skill: 86, calm: 72, fallRisk: 0.90, note: '초반 스타트와 순간 가속에 강하지만 다소 공격적.' },
  { id: 'j-gate', name: '게이트 장인', skill: 84, calm: 84, fallRisk: 0.65, note: '출발 반응이 좋아 늦발이 적은 기수형.' },
  { id: 'j-closer', name: '추입의 귀재', skill: 87, calm: 88, fallRisk: 0.70, note: '후반 승부와 직선 추월에 능한 기수형.' },
  { id: 'j-finisher', name: '침착한 마무리꾼', skill: 85, calm: 92, fallRisk: 0.60, note: '흥분하지 않고 끝까지 말을 달래는 침착형.' },
  { id: 'j-ace', name: '여성 기수 에이스', skill: 86, calm: 85, fallRisk: 0.68, note: '균형 잡힌 기량과 안정적인 주행을 보인다.' },
  { id: 'j-rookie', name: '신예 돌풍', skill: 78, calm: 68, fallRisk: 1.15, note: '패기 넘치는 신진 기수형. 변수 창출이 잦다.' },
  { id: 'j-risk', name: '모험가', skill: 83, calm: 66, fallRisk: 1.35, note: '과감한 승부로 이변을 노리지만 낙마 위험이 높다.' },
  { id: 'j-veteran2', name: '관록의 베테랑', skill: 82, calm: 88, fallRisk: 0.72, note: '무리하지 않는 노련한 경주 운영.' },
  { id: 'j-speed', name: '스피드 지휘관', skill: 84, calm: 74, fallRisk: 0.95, note: '선행·도주마와 호흡이 잘 맞는 기수형.' },
  { id: 'j-balanced', name: '균형형 조련사', skill: 80, calm: 80, fallRisk: 0.80, note: '어떤 각질에도 무난한 기본기형.' },
  { id: 'j-closer2', name: '외곽의 승부사', skill: 85, calm: 80, fallRisk: 0.85, note: '직선 외곽 추월을 즐기는 승부형.' },
  { id: 'j-steady', name: '안정제', skill: 81, calm: 94, fallRisk: 0.58, note: '사고 없이 말의 리듬을 지키는 안정형.' },
];

export const JOCKEY_BY_ID = Object.fromEntries(JOCKEYS.map((j) => [j.id, j]));
