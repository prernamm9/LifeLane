"""Run only against a fresh test database."""
from concurrent.futures import ThreadPoolExecutor
import urllib.request as http, json,os
base=os.getenv('BASE','http://127.0.0.1:8080')
def request(path,body=None):
 req=http.Request(base+'/api/'+path,data=json.dumps(body).encode() if body else None,headers={'Content-Type':'application/json'})
 try:
  with http.urlopen(req) as r:return r.status,json.loads(r.read() or 'null')
 except http.HTTPError as e:return e.code,None
def dispatch(i):
 return request('dispatch',dict(node=128347,service=1,traffic=1,priority=True))[0]
if __name__=='__main__':
 assert not request('state')[1]['active']
 with ThreadPoolExecutor(12) as pool:codes=list(pool.map(dispatch,range(40)))
 print('HTTP success',codes.count(200),'conflicts',codes.count(409))
 assert codes.count(200)==1 and codes.count(409)==39
 assert request('preview',dict(node=9999999,service=0,traffic=1,priority=False))[0]==400
