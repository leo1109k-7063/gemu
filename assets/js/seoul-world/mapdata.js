// 서울 500×500 타일 맵 로더 (newmap 2.2.2 SEO run 46780406182 AI_APPROVED)
// assets/data/seoul-map.json 의 RLE 문자열을 Uint8Array(250000)로 푼다.

export const MAP_SIZE = 500;
export const TILE = 4;          // 타일 1칸 = 월드 4 유닛
export const HALF = MAP_SIZE / 2;

export const TILE_CODES = {
  LAND: 0, WATER: 2, MOUNTAIN: 3, AIRPORT: 6, ROAD: 8, BRIDGE: 81, TUNNEL: 82, DOCK: 51,
};

const RLE_CODES = { A: 0, B: 2, C: 3, D: 6, E: 8, F: 81, G: 82 };

export function tileToWorld(tx, ty) {
  return [(tx - HALF + 0.5) * TILE, (ty - HALF + 0.5) * TILE];
}
export function worldToTile(wx, wz) {
  return [Math.floor(wx / TILE + HALF), Math.floor(wz / TILE + HALF)];
}

export async function loadSeoulMap(url = '../assets/data/seoul-map.json?v=20261217seoul16') {
  const res = await fetch(url, { cache: 'force-cache' });
  if (!res.ok) throw new Error(`서울 맵 데이터를 불러오지 못했습니다 (${res.status})`);
  const data = await res.json();
  const size = data.size || MAP_SIZE;
  const grid = new Uint8Array(size * size);
  const rle = data.rle || '';
  let pos = 0;
  let i = 0;
  while (i < rle.length) {
    const ch = rle[i++];
    const code = RLE_CODES[ch];
    if (code === undefined) throw new Error('서울 맵 RLE 코드 오류: ' + ch);
    let start = i;
    while (i < rle.length && /[0-9a-f]/.test(rle[i])) i++;
    const count = parseInt(rle.slice(start, i), 16);
    if (!count || pos + count > grid.length) throw new Error('서울 맵 RLE 길이 오류');
    grid.fill(code, pos, pos + count);
    pos += count;
  }
  if (pos !== grid.length) throw new Error(`서울 맵 타일 수 불일치 ${pos}/${grid.length}`);

  const at = (tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= size || ty >= size) return -1;
    return grid[ty * size + tx];
  };

  const map = {
    raw: data, size, grid, at,
    landmarks: data.landmarks || [],
    labels: data.labels || [],
    stats: data.stats || {},
    version: data.version,
    center: data.center,
    tileM: data.tileM || 50,
    landmarkById(id) { return this.landmarks.find((l) => l.id === id); },
  };

  // 주요 지점 주변은 건물을 비워 둔다 (도착 지점 확보)
  map.clearZones = map.landmarks.map((l) => ({ x: l.x, y: l.y, r: 2 }));

  return map;
}

// 결정적 해시 (건물·나무 배치에 사용)
export function hash2(x, y, salt = 0) {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}
