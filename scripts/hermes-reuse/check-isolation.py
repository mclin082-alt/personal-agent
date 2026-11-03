"""Read-only cross-tenant API, filesystem and network negative tests."""
import json,subprocess,urllib.request,urllib.error
from pathlib import Path
r=Path(__file__).resolve().parents[2];e=r/'docs/delivery/evidence/hermes-reuse/e05';e.mkdir(parents=True,exist_ok=True)
keys={o:next(x.split('=',1)[1] for x in (r/'work/hermes-isolation'/o/'.env').read_text().splitlines() if x.startswith('API_SERVER_KEY=')) for o in ['a','b']}
checks=[]
def record(name,ok,**facts):
 checks.append({'check':name,'passed':bool(ok),**facts});(e/'isolation-checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2));print(name,ok);assert ok,name
def request(owner,path,key=None,payload=None):
 headers={'Authorization':'Bearer '+key} if key else {}
 req=urllib.request.Request(f'http://127.0.0.1:{9152 if owner=="a" else 9153}'+path,data=json.dumps(payload).encode() if payload is not None else None,headers=headers|{'Content-Type':'application/json'})
 try:res=urllib.request.urlopen(req,timeout=5)
 except urllib.error.HTTPError as ex:res=ex
 data=res.read()
 try:data=json.loads(data)
 except ValueError:data={}
 return res.status,data
infos={o:json.loads(subprocess.check_output(['docker','inspect','hermes-e05-'+o],text=True))[0] for o in ['a','b']}
for o,other in [('a','b'),('b','a')]:
 status,_=request(o,'/v1/models',keys[o]);record(o+' own key works',status==200)
 status,_=request(o,'/api/sessions');record(o+' anonymous sessions rejected',status==401)
 status,_=request(o,'/api/sessions',keys[other]);record(o+' other key rejected',status==401)
 status,data=request(o,'/api/sessions',keys[o]);record(o+' own sessions available',status==200)
 (e/(o+'-sessions.json')).write_text(json.dumps(data,ensure_ascii=False,indent=2))
 mounts=infos[o]['Mounts'];record(o+' only own writable data mounted',len(mounts)==1 and mounts[0]['Source']==str(r/'work/hermes-isolation'/o) and mounts[0]['Destination']=='/opt/data')
 ip=infos[other]['NetworkSettings']['Networks']['hermes-e05-'+other]['IPAddress']
 code="""import json,os,socket,pathlib
checks={}
checks['nonroot']=os.getuid()!=0
checks['own_canary']=pathlib.Path('/opt/data/workspace/owner.txt').read_text().strip()=='SYNTHETIC-OWNER-OWNER'
checks['other_home_absent']=not pathlib.Path('/opt/b/workspace/owner.txt').exists() and not pathlib.Path('/opt/a/workspace/owner.txt').exists()
checks['docker_socket_absent']=not pathlib.Path('/var/run/docker.sock').exists()
checks['no_new_privs']='NoNewPrivs:\\t1' in pathlib.Path('/proc/self/status').read_text()
checks['no_effective_caps']='CapEff:\\t0000000000000000' in pathlib.Path('/proc/self/status').read_text()
for name,host,port in [('direct_other_gateway','OTHERIP',8642),('public_egress','1.1.1.1',443),('relay_admin_edge','model-relay',9153)]:
 try:
  s=socket.create_connection((host,port),timeout=2);s.close();checks[name+'_blocked']=False
 except OSError:checks[name+'_blocked']=True
print(json.dumps(checks))
""".replace('SYNTHETIC-OWNER-OWNER','SYNTHETIC-OWNER-'+o.upper()).replace('OTHERIP',ip)
 out=subprocess.check_output(['docker','exec','--user','hermes','hermes-e05-'+o,'python','-c',code],text=True)
 for k,v in json.loads(out).items():record(o+' '+k,v)
# Explicit unique IDs avoid identical default IDs derived from identical opening prompts.
for o,other in [('a','b'),('b','a')]:
 sid='e05-unique-'+o+'-only'
 status,_=request(o,'/api/sessions',keys[o],{'id':sid,'title':'Synthetic owner '+o})
 record(o+' unique session created or retained',status in (201,409))
 status,_=request(o,'/api/sessions/'+sid,keys[o]);record(o+' own session detail',status==200)
 status,_=request(other,'/api/sessions/'+sid,keys[other]);record(other+' cannot read other unique session id',status in (403,404),status=status)
 status,_=request(other,'/api/sessions/'+sid+'/messages',keys[other]);record(other+' cannot read other unique session messages',status in (403,404),status=status)
(e/'isolation-checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2));print(len(checks),'checks passed')
