import osmium, json, math, collections, time
from pathlib import Path
W,S,E,N=128.984,35.039,129.220,35.231
# Keep way node identity and tags; exact geometry, no inferred paths.
class H(osmium.SimpleHandler):
 def __init__(self):super().__init__();self.roads=[];self.builds=[];self.signals=[];self.track=collections.Counter()
 def node(self,n):
  if n.tags.get('highway') not in ('traffic_signals','crossing','stop','give_way'):return
  x,y=n.location.lon,n.location.lat
  if W<=x<=E and S<=y<=N:self.signals.append([n.id,x,y,dict(n.tags)])
 def way(self,w):
  t=w.tags; high=t.get('highway');b=t.get('building')
  if not high and not b:return
  if high and (high in ('proposed','construction','raceway','platform','bus_stop','rest_area','services','corridor','elevator','traffic_island') or t.get('area')=='yes'):return
  pts=[]
  for n in w.nodes:
   if not n.location.valid():return
   pts.append([n.ref,n.location.lon,n.location.lat])
  if len(pts)<2 or max(p[1] for p in pts)<W or min(p[1] for p in pts)>E or max(p[2] for p in pts)<S or min(p[2] for p in pts)>N:return
  tags=dict(t)
  if high:self.roads.append([w.id,tags,pts]);self.track[high]+=1
  elif b and len(pts)>3 and pts[0][0]==pts[-1][0]:self.builds.append([w.id,tags,pts])
h=H();h.apply_file('realdata/korea.osm.pbf',locations=True,idx='flex_mem')
print('ROADS',len(h.roads),'BUILDINGS',len(h.builds),'SIGNALS',len(h.signals),h.track,flush=True)
Path('realdata/extracted.json').write_text(json.dumps(dict(roads=h.roads,buildings=h.builds,signals=h.signals),ensure_ascii=False,separators=(',',':')))
