#!/usr/bin/env python3
"""Build compact binary runtime data for the Busan real-map (busan8 optimization).

Input : busan-final-patch/assets/js/busan-realistic/{actual-roads,actual-surfaces,actual-buildings,terrain-data}.js
Output: gemu/assets/data/busan/{terrain.bin,roads.bin,buildings.bin,surfaces/index.json,surfaces/s_<ox>_<oz>.bin,minimap-roads.png}
"""
import base64, json, math, os, re, struct, sys
from PIL import Image, ImageDraw

SRC = '/workspace/work/busan-final-patch/assets/js/busan-realistic/'
OUT = '/workspace/work/gemu/assets/data/busan/'
os.makedirs(OUT + 'surfaces', exist_ok=True)


def js_array(text, marker):
    i = text.index(marker)
    i = text.index('[', i)
    # find matching ] by bracket depth aware of strings
    depth = 0; j = i; in_str = False; esc = False
    while j < len(text):
        c = text[j]
        if in_str:
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == '"': in_str = False
        else:
            if c == '"': in_str = True
            elif c == '[': depth += 1
            elif c == ']':
                depth -= 1
                if depth == 0: return json.loads(text[i:j + 1])
        j += 1
    raise ValueError('unterminated array')


# ---------------- terrain ----------------
t = open(SRC + 'terrain-data.js').read()
m = re.search(r'heightB64:"([^"]+)"', t); hb = base64.b64decode(m.group(1))
m = re.search(r'waterB64:"([^"]+)"', t); wb = base64.b64decode(m.group(1))
m = re.search(r'n:(\d+)', t); n = int(m.group(1))
m = re.search(r'step:(\d+)', t); step = int(m.group(1))
m = re.search(r'half:(\d+)', t); half = int(m.group(1))
m = re.search(r'scale:([\d.]+)', t); scale = float(m.group(1))
assert len(hb) == n * n * 2 and len(wb) == n * n, (len(hb), len(wb), n)
with open(OUT + 'terrain.bin', 'wb') as f:
    f.write(b'BTR1')
    f.write(struct.pack('<Ifffi', n, half, step, scale, 0))
    f.write(hb); f.write(wb)
print('terrain.bin', os.path.getsize(OUT + 'terrain.bin'), 'bytes, n=', n)

# ---------------- roads ----------------
t = open(SRC + 'actual-roads.js').read()
roads = js_array(t, 'ACTUAL_ROADS')
junc = js_array(t, 'ACTUAL_JUNCTIONS')

kinds = sorted({r['kind'] for r in roads}); kI = {k: i for i, k in enumerate(kinds)}
highs = sorted({r['highway'] for r in roads}); hI = {k: i for i, k in enumerate(highs)}
surfs = sorted({r['surface'] for r in roads}); sI = {k: i for i, k in enumerate(surfs)}
names = sorted({r['name'] for r in roads}); nI = {k: i for i, k in enumerate(names)}
assert len(names) < 65536 and len(kinds) < 256 and len(highs) < 256 and len(surfs) < 256

pt_all = []; cut_all = []; sig_all = []; recs = []
for r in roads:
    p0 = len(pt_all) // 2
    for x, z in r['points']:
        pt_all.extend((round(x, 2), round(z, 2)))
    c0 = len(cut_all) // 2
    for a, b in r.get('cuts', []):
        cut_all.extend((round(a, 2), round(b, 2)))
    g0 = len(sig_all)
    for d, dr, ax, gid in r.get('signals', []):
        sig_all.append((d, dr, ax, gid))
    flags = (1 if r.get('median') else 0) | (2 if r.get('oneway') else 0) | (4 if r.get('walkOnly') else 0) | (8 if r.get('bridge') else 0) | (16 if r.get('tunnel') else 0)
    recs.append((r['osmId'], nI[r['name']], kI[r['kind']], hI[r['highway']], r['lanes'], r['layer'], r['speed'], sI[r['surface']],
                 round(r['laneW'] * 100), round(r['sidewalk'] * 100), round(r['width'] * 100), flags, len(r.get('signals', [])),
                 p0, c0, len(r['points']), len(r.get('cuts', [])), g0, r['length']))

with open(OUT + 'roads.bin', 'wb') as f:
    f.write(b'BRD1')
    f.write(struct.pack('<IIIIII', len(roads), len(junc), len(names), len(pt_all) // 2, len(cut_all) // 2, len(sig_all)))
    for arr in (kinds, highs, surfs):
        f.write(struct.pack('<H', len(arr)))
        for s in arr:
            b = s.encode('utf-8'); f.write(struct.pack('<H', len(b))); f.write(b)
    f.write(struct.pack('<I', len(names)))
    for s in names:
        b = s.encode('utf-8'); f.write(struct.pack('<H', len(b))); f.write(b)
    # points (Float32 pairs)
    f.write(struct.pack('<%df' % len(pt_all), *pt_all))
    f.write(struct.pack('<%df' % len(cut_all), *cut_all))
    for d, dr, ax, gid in sig_all:
        f.write(struct.pack('<fbBH', d, dr, ax, gid))
    for j in junc:
        jf = (1 if j['signal'] else 0) | (2 if j['official'] else 0)
        f.write(struct.pack('<ffbB', j['x'], j['z'], j['layer'], jf))
    for rec in recs:
        f.write(struct.pack('<IHBBBbBBBBHHHIIHHIf', rec[0], rec[1], rec[2], rec[3], rec[4], rec[5], rec[6], rec[7], rec[11], rec[12], rec[8], rec[9], rec[10], rec[13], rec[14], rec[15], rec[16], rec[17], rec[18]))
print('roads.bin', os.path.getsize(OUT + 'roads.bin'), 'bytes; roads', len(roads), 'pts', len(pt_all) // 2, 'cuts', len(cut_all) // 2, 'sig', len(sig_all), 'junc', len(junc))

# ---------------- buildings ----------------
t = open(SRC + 'actual-buildings.js').read()
bl = js_array(t, 'ACTUAL_BUILDINGS')
fams = sorted({b['family'] for b in bl}); fI = {k: i for i, k in enumerate(fams)}
zones = sorted({b['zone'] for b in bl}); zI = {k: i for i, k in enumerate(zones)}
with open(OUT + 'buildings.bin', 'wb') as f:
    f.write(b'BBL1'); f.write(struct.pack('<I', len(bl)))
    f.write(struct.pack('<H', len(fams)))
    for s in fams:
        b = s.encode(); f.write(struct.pack('<H', len(b))); f.write(b)
    f.write(struct.pack('<H', len(zones)))
    for s in zones:
        b = s.encode(); f.write(struct.pack('<H', len(b))); f.write(b)
    for b in bl:
        f.write(struct.pack('<ffffffIBB', b['x'], b['z'], b['w'], b['d'], b['yaw'], b['h'], b['osmId'], fI[b['family']], zI[b['zone']]))
print('buildings.bin', os.path.getsize(OUT + 'buildings.bin'), 'bytes;', len(bl))

# ---------------- surfaces ----------------
t = open(SRC + 'actual-surfaces.js').read()
i = t.index('[', t.index('SURFACE_TILES'))
tiles = json.loads(t[i:t.index('];', i) + 1])
idx = []
tot = 0
for ox, oz, a, s in tiles:
    ab = base64.b64decode(a) if a else b''
    sb = base64.b64decode(s) if s else b''
    name = 's_%d_%d.bin' % (ox, oz)
    with open(OUT + 'surfaces/' + name, 'wb') as f:
        f.write(struct.pack('<II', len(ab), len(sb))); f.write(ab); f.write(sb)
    tot += 8 + len(ab) + len(sb)
    idx.append([ox, oz, len(ab), len(sb)])
with open(OUT + 'surfaces/index.json', 'w') as f:
    json.dump({'v': 20261231, 'asphaltColor': 'd3d4d3', 'tiles': idx}, f, separators=(',', ':'))
print('surfaces:', len(tiles), 'tiles,', tot, 'bytes total; index', os.path.getsize(OUT + 'surfaces/index.json'))

# ---------------- minimap roads overlay (transparent PNG 1200x1200) ----------------
S = 1200; SPAN = 10500
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
k = S / (SPAN * 2)
def xy(x, z): return ((x + SPAN) * k, (z + SPAN) * k)
def draw_road(r, color, extra):
    w = max(0.22 if r['kind'] == 'alley' else 0.45, r['width'] * k + extra)
    pts = [xy(x, z) for x, z in r['points']]
    if len(pts) < 2: return
    d.line(pts, fill=color, width=max(1, int(round(w))), joint='curve')
for r in roads: draw_road(r, (12, 20, 28, 190), 0.05 if r['kind'] == 'alley' else 0.35)
for r in roads:
    kd = r['kind']
    c = {'expressway': '#f5cd72', 'bridge': '#a9dcff', 'alley': '#8f9eaa', 'street': '#c8d6e4'}.get(kd, '#f2f6fa')
    rgb = tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))
    draw_road(r, rgb + (255,), 0)
img.save(OUT + 'minimap-roads.png', optimize=True)
print('minimap-roads.png', os.path.getsize(OUT + 'minimap-roads.png'), 'bytes')
