"""Build an offline Mumbai road graph. Usage: python import_map.py Bombay.osm.pbf"""
import osmium, sys, collections
edges=set()
nodes={}
signals=set()
class Streets(osmium.SimpleHandler):
 def node(self,n):
  if n.tags.get('highway')=='traffic_signals':signals.add(n.id)
 def way(self,w):
  t=w.tags
  kind=t.get('highway','').split('_')[0]
  if kind not in ('primary','secondary','tertiary','residential','service','unclassified','trunk','living','motorway') or any(t.get(k) in ('no','private') for k in ('motor_vehicle','vehicle','access','motorcar')):return
  direction=t.get('oneway','yes' if t.get('junction')=='roundabout' or kind=='motorway' else 'no')
  speed=40 if kind in ('primary','secondary','trunk','motorway') else 25
  a=None
  for v in w.nodes:
   if not v.location.valid() or not (18.89<=v.lat<=19.28 and 72.77<=v.lon<=73.02):
    a=None
    continue
   b=v.ref
   nodes[b]=(v.lat,v.lon)
   if a is not None and a!=b:
    if direction!='-1':edges.add((a,b,speed))
    if direction not in ('yes','true','1'):edges.add((b,a,speed))
   a=b
Streets().apply_file(sys.argv[1],locations=True,idx='flex_mem')
print(len(nodes),len(edges),flush=True)
g=collections.defaultdict(set);rev=collections.defaultdict(set)
for a,b,s in edges:g[a].add(b);rev[b].add(a)
def visit(g,u):
 seen={u};stack=[u]
 while stack:
  for n in g[stack.pop()]-seen:seen.add(n);stack.append(n)
 return seen
remain=set(g);best=set()
while len(remain)>len(best):
 u=next(iter(remain));comp=visit(g,u)&visit(rev,u)
 if len(comp)>len(best):best=comp
 remain-=comp
ix={v:i for i,v in enumerate(sorted(best))}
with open('src/main/resources/static/roads.txt','w') as out:
 print(len(ix),file=out)
 for v in ix:
  lat,lon=nodes[v];print(lat,lon,int(v in signals or (len(g[v]|rev[v])>=4 and ix[v]%6==0)),file=out)
 for a,b,s in sorted(edges):
  if a in ix and b in ix:print(ix[a],ix[b],s,file=out)
print(len(ix),'nodes')
