import json, math, re, collections, base64, time
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates,median_filter
from scipy.spatial import cKDTree
import rasterio, shapely
from shapely.geometry import LineString,Polygon,Point,box
from shapely import STRtree,union_all,constrained_delaunay_triangles
from shapely.ops import unary_union
P=Path('work/gemu-main/assets/js/busan-realistic')
D=json.load(open('realdata/extracted.json')); SX=91200;SZ=110940;LON=129.102;LAT=35.135;HALF=10500;STEP=30;N=701
def xy(lon,lat):return [round((lon-LON)*SX,2),round((LAT-lat)*SZ,2)]
def dump(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def b64(a):return base64.b64encode(a.tobytes()).decode()
# Actual Copernicus GLO-30 elevation, WBM masks; map uses full-scale meters.
xs=np.linspace(-HALF,HALF,N);zs=np.linspace(-HALF,HALF,N);XX,ZZ=np.meshgrid(xs,zs);lons=LON+XX/SX;lats=LAT-ZZ/SZ
H=np.zeros_like(XX);W=np.zeros_like(XX,dtype=np.uint8)
for lon in [128,129]:
 mask=(lons>=lon)&(lons<lon+1)
 with rasterio.open(f'realdata/dem{lon}.tif') as ds:
  a=ds.read(1);inv=~ds.transform; cc,rr=inv*(lons[mask],lats[mask]); H[mask]=map_coordinates(a,[rr-.5,cc-.5],order=1,mode='nearest')
 with rasterio.open(f'realdata/wbm{lon}.tif') as ds:
  a=ds.read(1);inv=~ds.transform;cc,rr=inv*(lons[mask],lats[mask]);W[mask]=map_coordinates(a,[rr-.5,cc-.5],order=0,mode='nearest')
H=np.nan_to_num(H,nan=0,posinf=0,neginf=0);med=median_filter(H,size=3);# reduce isolated DSM roof spikes, preserve broad elevation trends
H=np.where((H-med)>12,med+4,H);H=np.where(W==1,-3.5,H);H=np.where(W==3,np.minimum(H,-.5),H)
H=np.maximum(H,-8)
(P/'terrain-data.js').write_text('// Copernicus DEM GLO-30 + WBM. See attribution and scale in README.\nexport const TERRAIN={half:10500,step:30,n:701,scale:0.1,heightB64:"'+b64(np.round(H*10).astype('<i2'))+'",waterB64:"'+b64(W)+'"};\n')
print('DEM:',H.min(),H.max(),'WBM',collections.Counter(W.ravel()),flush=True)
extent=box(-HALF,-HALF,HALF,HALF);roads=[];lines=[];outer=[];inner=[];grade=[];nodearms=collections.defaultdict(list);nodepos={}
paths={'footway','path','steps','pedestrian','cycleway'}
def num(t,d=0):
 try:return float(re.search(r'[0-9]+(?:\.[0-9]+)?',str(t)).group())
 except:return d
for wid,t,pts in D['roads']:
 h=t['highway']; ispath=h in paths; on=t.get('oneway') in ('yes','1','true','-1') or t.get('junction')=='roundabout' or h in ('motorway','motorway_link')
 reverse=t.get('oneway')=='-1'
 if reverse:pts=pts[::-1]
 points=[xy(p[1],p[2]) for p in pts]; L=LineString(points)
 if L.length<.7 or not L.intersects(extent):continue
 if not extent.covers(L):
  cut=L.intersection(extent)
  if cut.geom_type=='LineString':L=cut
  elif cut.geom_type=='MultiLineString':L=max(cut.geoms,key=lambda g:g.length)
  else:continue
  if L.length<.7:continue
 arr=[list(p) for p in L.coords]
 # class and physical widths. Separate OSM carriageways remain separate.
 main=h.replace('_link','')
 kind='alley' if ispath or h in ('service','living_street','track') else 'arterial' if main in ('motorway','trunk','primary','secondary') else 'street'
 default=1 if on else 2
 if ispath or h in ('service','living_street','track'):default=1
 lanes=int(max(1,min(12,num(t.get('lanes'),default))))
 if ispath:lanes=1
 if not on and lanes<2 and kind!='alley':lanes=2
 if t.get('width'):width=max(1,min(60,num(t['width'],lanes*3.1)))
 elif ispath:width=1.7 if h in ('footway','steps','path') else 2.4
 elif h=='service':width=3.5
 elif h in ('living_street','track'):width=4.4
 else:width=lanes*(3.5 if main in ('motorway','trunk') else 3.25 if kind=='arterial' else 2.75)
 sw=0 if ispath or h in ('service','living_street','track') or main in ('motorway','trunk') or h.endswith('_link') else 1.65 if kind=='arterial' else .9
 if t.get('sidewalk') in ('no','none','separate'):sw=0
 if t.get('sidewalk') in ('both','yes','left','right'):sw=max(sw,1.4)
 if t.get('sidewalk:both')=='separate':sw=0
 bridge=t.get('bridge','no') not in ('no','false','0'); tunnel=t.get('tunnel','no') not in ('no','false','0','building_passage'); layer=int(max(-5,min(5,num(t.get('layer'),0)))) if not str(t.get('layer','0')).startswith('-') else -int(num(t['layer']))
 if bridge and layer<=0:layer=1
 if tunnel and layer>=0:layer=-1
 if layer>0 and not tunnel:kind='bridge'
 if layer<0 and not bridge:kind='tunnel'
 if not (bridge or tunnel) and layer==0 and main=='motorway':kind='expressway'
 speed=int(num(t.get('maxspeed'),80 if main=='motorway' else 60 if main=='trunk' else 50 if kind=='arterial' else 30 if kind=='street' else 20))
 name=t.get('name','') or t.get('ref','') or ('보행로' if ispath else '생활도로' if kind=='alley' else '도로')
 idx=len(roads); nd={'id':'osm-'+str(wid),'osmId':wid,'name':name,'kind':kind,'highway':h,'lanes':lanes,'laneW':round(width/lanes,3),'sidewalk':sw,'width':round(width,2),'median':False,'oneway':bool(on),'walkOnly':ispath,'layer':layer,'bridge':bridge,'tunnel':tunnel,'speed':max(5,speed),'points':arr,'length':round(L.length,2),'surface':t.get('surface',''),'tags':{k:t[k] for k in ('lanes','width','oneway','bridge','tunnel','layer','maxspeed','junction','sidewalk') if k in t}}
 roads.append(nd); lines.append(L);grade.append(layer);inn=L.buffer(width/2,quad_segs=2);out=L.buffer(width/2+sw,quad_segs=2)
 inner.append(inn);outer.append(out)
 # shared topology from exact node IDs, not proximity. Include all at-grade non-walk motor ways for junctions.
 if not ispath:
  dpos=0;prev=None
  for j,p in enumerate(pts):
   q=xy(p[1],p[2])
   if prev is not None:dpos+=math.dist(prev,q)
   prev=q
   if not (-HALF<=q[0]<=HALF and -HALF<=q[1]<=HALF):continue
   # distance from clipped geometry start if clipped
   d=float(L.project(Point(q))) if not extent.covers(LineString([points[0],points[-1]])) else dpos
   nodearms[(p[0],layer)].append((idx,round(d,2),j,len(pts),p[0]))
   nodepos[(p[0],layer)]=q
print('roads prepared',len(roads),collections.Counter(r['kind'] for r in roads),flush=True)
# Actual official signal controller points plus OSM highway=traffic_signals. Match to real road-node junction topology.
junctions=[]; jkeys=[]; official=[]
for f in json.load(open('realdata/signals.geojson'))['features']:
 if f['properties'].get('road_type')!='교차로':continue
 x,z=xy(*f['geometry']['coordinates'])
 if abs(x)<=HALF and abs(z)<=HALF:official.append((x,z,f['properties'].get('ins_place') or ''))
osm_signals=[xy(s[1],s[2]) for s in D['signals'] if s[3].get('highway')=='traffic_signals']
sigids={s[0] for s in D['signals'] if s[3].get('highway')=='traffic_signals'}
# Need at least three distinct road directions. Pure way segmentation is not a junction.
for key,ars in nodearms.items():
 if len(ars)<2:continue
 x,z=nodepos[key];arms=[]
 for i,d,j,n,_ in ars:
  r=roads[i];L=lines[i]
  if d>1:
   p=L.interpolate(max(0,d-7));v=np.array([p.x-x,p.y-z]);nn=np.linalg.norm(v)
   if nn>.4:arms.append((i,d,-1,v/nn))
  if L.length-d>1:
   p=L.interpolate(min(L.length,d+7));v=np.array([p.x-x,p.y-z]);nn=np.linalg.norm(v)
   if nn>.4:arms.append((i,d,1,v/nn))
 unique=[]
 for a in arms:
  if not any(np.dot(a[3],b)>.94 for b in unique):unique.append(a[3])
 if len(unique)<3:continue
 # Skip tiny path junctions; actual OSM road topology retained but no signal.
 jkeys.append(key);junctions.append(dict(x=x,z=z,layer=key[1],arms=[[i,round(d,2),di] for i,d,di,v in arms],signal=False,official=False))
print('junctions',len(junctions),'official intersection signal pts',len(official),'OSM signals',len(osm_signals),flush=True)
# Real signals: OSM known signal nodes or nearest official controller within tolerance; reject alley-only.
major=lambda i: roads[i]['highway'].replace('_link','') in ('motorway','trunk','primary','secondary','tertiary') or (roads[i]['lanes']>=2 and roads[i]['kind']=='street' and roads[i]['width']>=6)
eligible=[i for i,j in enumerate(junctions) if j['layer']==0 and len({a[0] for a in j['arms'] if major(a[0])})>=2]
tree=cKDTree([[junctions[i]['x'],junctions[i]['z']] for i in eligible])
for x,z,name in official:
 dist,k=tree.query([x,z])
 if dist<=38:
  j=junctions[eligible[k]];j['signal']=True;j['official']=True;j['signalName']=name
for x,z in osm_signals:
 dist,k=tree.query([x,z])
 if dist<=25:junctions[eligible[k]]['signal']=True
# road cut spans at node by joining physical widths of crossing approaches; not equal to fixed 21m offsets.
for j in junctions:
 for i,d,di in j['arms']:
  r=roads[i]; other=[roads[k]['width']/2+roads[k]['sidewalk'] for k,dd,s in j['arms'] if k!=i]
  if not other:continue
  cut=min(22,max(2.1,max(other)+1.2))
  r.setdefault('cuts',[]).append([round(max(0,d-cut),2),round(min(r['length'],d+cut),2)])
  if j['signal'] and major(i):
   # di is outgoing from junction; approaching traffic travels -di.
   stop=d+di*(cut+3.2)
   if 2<stop<r['length']-2:
    # no signal facing against a one-way road
    if r['oneway'] and di==1:continue
    pp=lines[i].interpolate(min(r['length'],max(0,d+di*7)));vx=pp.x-j['x'];vz=pp.y-j['z']
    axis=0 if abs(vx)>=abs(vz) else 1
    r.setdefault('signals',[]).append([round(stop,2),-di,axis,junctions.index(j) if False else 0])
# Assign signal group index without O(n2): rederive approach groups
for r in roads:r.pop('signals',None)
for ji,j in enumerate(junctions):
 if not j['signal']:continue
 for i,d,di in j['arms']:
  r=roads[i]
  if not major(i) or (r['oneway'] and di==1):continue
  other=[roads[k]['width']/2+roads[k]['sidewalk'] for k,dd,s in j['arms'] if k!=i]
  if not other:continue
  cut=min(22,max(2.1,max(other)+1.2));stop=d+di*(cut+3.2)
  if not 2<stop<r['length']-2:continue
  pp=lines[i].interpolate(min(r['length'],max(0,d+di*7)));axis=0 if abs(pp.x-j['x'])>=abs(pp.y-j['z']) else 1
  r.setdefault('signals',[]).append([round(stop,2),-di,axis,ji])
# Cut intervals merged, preserve road connectivity and markings.
for r in roads:
 cuts=sorted(r.get('cuts',[])); merged=[]
 for a,b in cuts:
  if merged and a<=merged[-1][1]+.7:merged[-1][1]=max(merged[-1][1],b)
  else:merged.append([a,b])
 r['cuts']=merged
print('matched signal groups',sum(j['signal'] for j in junctions),'official',sum(j['official'] for j in junctions),flush=True)
# Spatially indexed GIS union computed for each 600m tile. Asphalt surfaces at grade 0, pedestrian only areas and sidewalks differ.
gtree=STRtree(outer);TILES=[]
for z in range(-HALF,HALF,600):
 for x in range(-HALF,HALF,600):
  tile=box(x,z,min(x+600,HALF),min(z+600,HALF));idx=gtree.query(tile,predicate='intersects')
  ids=[int(i) for i in idx if grade[i]==0]
  if not ids:continue
  dr=[i for i in ids if not roads[i]['walkOnly']];wa=[i for i in ids if roads[i]['walkOnly']]
  # union, then clip. No shared-road double mesh. Paths and sidewalks are their own material.
  a=union_all([inner[i] for i in dr]).intersection(tile) if dr else Polygon()
  o=union_all([outer[i] for i in ids]).intersection(tile)
  b=o.difference(a)
  def triang(g):
   if g.is_empty:return []
   g=shapely.simplify(g,.055,preserve_topology=True)
   # constrain triangles to polygon incl holes
   out=[]
   for p in shapely.get_parts(g):
    if p.geom_type!='Polygon' or p.area<.025:continue
    tr=constrained_delaunay_triangles(p)
    for t in shapely.get_parts(tr):
     q=list(t.exterior.coords)[:3]
     out.extend([round((xx-x)*100) for xx,zz in q for _ in [0]]) if False else None
     for xx,zz in q:out.extend([round((xx-x)*100),round((zz-z)*100)])
   return out
  aa=triang(a);bb=triang(b)
  if aa or bb:TILES.append([x,z,b64(np.asarray(aa,dtype='<u2')),b64(np.asarray(bb,dtype='<u2'))])
print('tiles',len(TILES),'quads data',sum(len(t[2])+len(t[3]) for t in TILES),flush=True)
# OSM buildings: OBB contained in footprint, preflight with full road buffers. No invented buildings.
# Keep all geometries that can fit, skip duplicate and collision; actual building heights where tagged.
building=[];geoms=[];raws=[]
for wid,t,pts in D['buildings']:
 try:
  poly=Polygon([xy(p[1],p[2]) for p in pts]);poly=shapely.make_valid(poly)
  if poly.geom_type!='Polygon' or poly.area<9 or not extent.covers(poly):continue
  rect=poly.minimum_rotated_rectangle
  q=list(rect.exterior.coords)[:4]; a=math.dist(q[0],q[1]);b=math.dist(q[1],q[2])
  if min(a,b)<2:continue
  cx,cz=rect.centroid.x,rect.centroid.y
  # rectangle must remain inside actual building; reduce width in irregular footprints
  yaw=math.atan2(q[1][1]-q[0][1],q[1][0]-q[0][0]);w,d=a,b
  from shapely.affinity import scale
  fac=.96
  while fac>.32:
   r=scale(rect,xfact=fac,yfact=fac,origin='centroid')
   if poly.buffer(.20).covers(r) and not any(outer[int(k)].intersects(r.buffer(.75)) for k in gtree.query(r.buffer(.75),predicate='intersects') if grade[int(k)]>=0):break
   fac*=.85
  if fac<=.32 or min(w,d)*fac<2:continue
  tag=t.get('building','yes');levels=num(t.get('building:levels'),0);height=num(t.get('height'),0)
  if not height:height=levels*3.1 if levels else 12 if tag in ('apartments','commercial','office') else 6.5
  height=max(3.2,min(430,height))
  fam='apartmentTower' if height>65 else 'apartment' if height>20 else 'officeGlass' if tag=='office' else 'warehouse' if tag in ('industrial','warehouse') else 'school' if tag in ('school','university','college') else 'sangga' if tag in ('commercial','retail') else 'villa'
  rec={'x':round(cx,2),'z':round(cz,2),'w':round(w*fac,2),'d':round(d*fac,2),'yaw':round(yaw,5),'h':round(height,1),'family':fam,'zone':'osm','real':True,'osmId':wid}
  geoms.append(r.buffer(.35));raws.append(rec)
 except Exception:continue
bt=STRtree(geoms);accepted=set()
for i in sorted(range(len(raws)),key=lambda i:-geoms[i].area):
 if any(int(k) in accepted for k in bt.query(geoms[i],predicate='intersects')):continue
 accepted.add(i);building.append(raws[i])
print('real buildings retained',len(building),'of',len(D['buildings']),flush=True)
# Compact export: separate files so old geo-data stays untouched.
(P/'actual-roads.js').write_text('// Actual OpenStreetMap road ways (Geofabrik South Korea extract). ODbL. No inferred road centreline.\nexport const ACTUAL_ROADS='+dump(roads)+';\nexport const ACTUAL_JUNCTIONS='+dump([{'x':j['x'],'z':j['z'],'layer':j['layer'],'signal':j['signal'],'official':j['official']} for j in junctions])+';\n')
(P/'actual-surfaces.js').write_text('// GIS union of actual OSM road carriageways and sidewalks; tile geometry, centimeters. ODbL.\nexport const SURFACE_TILES='+dump(TILES)+';\n')
(P/'actual-buildings.js').write_text('// OSM footprint-constrained building placements, ODbL.\nexport const ACTUAL_BUILDINGS='+dump(building)+';\n')
Path('realdata/stats.json').write_text(dump(dict(roads=len(roads),kind=collections.Counter(r['kind'] for r in roads),highway=collections.Counter(r['highway'] for r in roads),junctions=len(junctions),signalGroups=sum(j['signal'] for j in junctions),official=sum(j['official'] for j in junctions),tiles=len(TILES),buildings=len(building),dem=[float(H.min()),float(H.max())])))
