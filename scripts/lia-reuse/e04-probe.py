"""Local synthetic E04 probes; secrets stay in ignored state."""
import json, sys, time
from pathlib import Path
from acceptance import Client, STATE, login
state=json.loads(STATE.read_text()); c=Client('A'); login(c,state['A'])
if sys.argv[1]=='providers':
 a=Client('admin');login(a,state['admin']);status,body=a.request('GET','/admin/llm-config/providers')
 def safe(v):
  if isinstance(v,dict): return {k:safe(x) for k,x in v.items() if not any(t in k.lower() for t in ['key','secret','token']) or isinstance(x,bool)}
  if isinstance(v,list): return [safe(x) for x in v]
  return v
 print(status,json.dumps(safe(body)))
else:
 _,before=c.request('GET','/workboard/tickets');start=time.time()
 code,result=c.request('POST','/agents/chat/stream',{'message':sys.argv[2],'user_id':state['A']['id'],'session_id':'e04-'+str(int(start))})
 _,after=c.request('GET','/workboard/tickets')
 evidence={'status':code,'seconds':round(time.time()-start,2),'message':sys.argv[2],'response':result,'before':before,'after':after}
 Path('docs/delivery/evidence/lia-reuse/e04-'+sys.argv[1]+'.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2))
 events=[]
 for line in result.get('text','').splitlines():
  if line.startswith('data: '):
   try: events.append(json.loads(line[6:]))
   except ValueError: pass
 print(json.dumps({'status':code,'seconds':evidence['seconds'],'events':[e for e in events if e.get('type') not in ['token','reasoning','heartbeat']],'before':before,'after':after},ensure_ascii=False)[:14000])
