"""Named demo pickups, snapped to nearby drivable road vertices."""
import json,math
places=[
('Bandra Kurla Complex',19.0655,72.8691),('Airoli Station',19.158,72.998),('Andheri Station',19.1197,72.8478),('Borivali Station',19.229,72.857),('Churchgate',18.935,72.827),('Colaba Causeway',18.921,72.832),('CSMT',18.94,72.8355),('Dadar Station',19.018,72.843),('Gateway of India',18.922,72.834),('Ghatkopar Station',19.085,72.908),('Goregaon',19.165,72.849),('Haji Ali Junction',18.977,72.812),('Juhu Beach',19.098,72.827),('Kandivali',19.204,72.851),('Kurla Station',19.066,72.88),('Lower Parel',18.995,72.83),('Malad',19.186,72.849),('Marine Drive',18.944,72.823),('Mulund Station',19.172,72.956),('Mumbai Airport T2',19.099,72.874),('Nariman Point',18.925,72.824),('Powai',19.119,72.905),('Sion Circle',19.042,72.863),('Thane Station',19.186,72.975),('Vashi Station',19.064,72.999),('Worli',19.009,72.817)]
with open('src/main/resources/static/roads.txt') as f:
 nodes=[tuple(map(float,next(f).split()[:2])) for _ in range(int(next(f)))]
items=[]
for name,lat,lon in places:
 def d(i):return math.hypot((nodes[i][0]-lat)*111200,(nodes[i][1]-lon)*105200)
 i=min(range(len(nodes)),key=d)
 print(name,i,round(d(i)))
 if d(i)<550:items.append([name,i])
json.dump(items,open('src/main/resources/static/places.json','w'),indent=1)
