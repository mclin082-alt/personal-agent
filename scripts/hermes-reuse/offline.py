"""Upstream memory/cron persistence checks in separate local processes, no model."""
import os,json,sys
from pathlib import Path
from tools.memory_tool import load_on_disk_store,memory_tool
from cron.jobs import create_job,list_jobs,update_job,remove_job
home=Path(os.environ['HERMES_HOME']); mode=sys.argv[1]
s=load_on_disk_store()
def memory(): return '\n'.join(p.read_text() for p in (home/'memories').glob('*.md'))
if mode=='seed':
 assert json.loads(memory_tool(action='add',target='user',content='合成偏好：先高数后英语',store=s))['success']
 j=create_job('合成作业提醒','2026-11-06T20:00:00+08:00',name='H01 offline',deliver='local',timezone='Asia/Shanghai')
 (home/'check-job-id').write_text(j['id']); assert len(list_jobs())==1
 print('PASS memory add; cron create')
elif mode=='restore':
 assert '先高数后英语' in memory(); j=list_jobs()[0]; assert j['id']==(home/'check-job-id').read_text()
 assert json.loads(memory_tool(action='patch',target='user',old_text='合成偏好：先高数后英语',content='合成偏好：先英语后高数',store=s))['success']
 assert update_job(j['id'],{'name':'H01 edited'})['name']=='H01 edited'
 print('PASS process restart memory/cron restore; memory patch; cron update')
elif mode=='clean':
 assert '先英语后高数' in memory();j=list_jobs()[0];assert j['name']=='H01 edited'
 assert json.loads(memory_tool(action='remove',target='user',old_text='合成偏好：先英语后高数',store=s))['success']
 assert remove_job(j['id']);assert not list_jobs()
 print('PASS modified state persisted; memory remove; cron cancel')
elif mode=='empty':
 assert not memory().strip();assert not list_jobs(); print('PASS empty independent home / deleted state persists')
