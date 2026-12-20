"""Build a local street name index from the source PBF."""
import osmium,json,sys,collections
with open('src/main/resources/static/roads.txt') as f:
 nodes={tuple(map(float,next(f).split()[:2])):i for i in range(int(next(f)))}
 edges={tuple(map(int,l.split()[:2])) for l in f}
streets=collections.defaultdict(list)
class Names(osmium.SimpleHandler):
 def way(self,w):
  name=w.tags.get('name:en') or w.tags.get('name')
  if not name or 'highway' not in w.tags:return
  last=None
  for n in w.nodes:
   i=nodes.get((n.lat,n.lon)) if n.location.valid() else None
   if (last,i) in edges or (i,last) in edges:streets[name].append(i)
   last=i
Names().apply_file(sys.argv[1],locations=True,idx='flex_mem')
with open('src/main/resources/static/streets.json','w') as f:json.dump([[s,a[len(a)//2]] for s,a in sorted(streets.items())],f,ensure_ascii=False)
print(len(streets),'named roads')
