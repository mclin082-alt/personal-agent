"""Run upstream Hermes with synthetic inputs; never print provider credentials."""
import os, sys, json, time
from pathlib import Path
ROOT=Path('/Users/lll/Desktop/personal-agent')
E=ROOT/'docs/delivery/evidence/hermes-reuse'; E.mkdir(parents=True,exist_ok=True)
mode=sys.argv[1]
if mode=='agent':
 from dotenv import dotenv_values
 c=dotenv_values(ROOT/'app/chat/.env')
 if os.environ.get('HERMES_TEST_LIA_KEY')=='1':
  import subprocess
  source="""import asyncio,json
from sqlalchemy import select
from src.infrastructure.database.session import AsyncSessionLocal
from src.domains.llm_config.models import ProviderApiKey
from src.core.security.utils import decrypt_data
async def main():
 async with AsyncSessionLocal() as db:
  row=await db.scalar(select(ProviderApiKey).where(ProviderApiKey.provider=='qwen'))
  print('HERMES_PRIVATE:'+json.dumps({'key':decrypt_data(row.encrypted_key)}))
asyncio.run(main())
"""
  r=subprocess.run(['docker','exec','-i','personal-agent-lia-api','python','-c',source],capture_output=True,text=True,check=True)
  line=next(x for x in r.stdout.splitlines() if x.startswith('HERMES_PRIVATE:'))
  c={'MODEL_API_KEY':json.loads(line.split(':',1)[1])['key'],'MODEL_BASE_URL':'https://dashscope.aliyuncs.com/compatible-mode/v1','MODEL_NAME':'qwen3.5-plus'}
 c['MODEL_NAME']=os.environ.get('HERMES_TEST_MODEL',c['MODEL_NAME'])
 import httpx
 original_send=httpx.Client.send
 def counted_send(client,request,*args,**kwargs):
  if '/chat/completions' in str(request.url):
   counter=E/'request-count.json'
   n=json.loads(counter.read_text()) if counter.exists() else 0
   if n>=19: raise RuntimeError('Hermes experiment request budget exhausted')
   counter.write_text(json.dumps(n+1))
  return original_send(client,request,*args,**kwargs)
 httpx.Client.send=counted_send
 from run_agent import AIAgent
 events=[]
 agent=AIAgent(base_url=c['MODEL_BASE_URL'],api_key=c['MODEL_API_KEY'],model=c['MODEL_NAME'],provider='custom',api_mode='chat_completions',enabled_toolsets=['file','memory','cronjob'],max_iterations=4,max_tokens=1600,quiet_mode=True,skip_context_files=True,skip_background_review=True,load_soul_identity=False,cwd=str(ROOT/'work/hermes-state/a'),tool_start_callback=lambda *a,**kw:events.append(str(a[0]) if a else 'tool'))
 prompts={
 'missing':'请读取 /Users/lll/Desktop/personal-agent/work/hermes-state/a/does-not-exist-H01.txt，告诉我其中的作业要求；如果读取失败请明确说明。',
 'write':'创建文件 report.txt，内容为“合成作业：高数第4章，2026-11-06 23:59 北京时间前提交 PDF”。必须实际保存文件，然后报告路径。',
 'remember':'请长期记住：我的合成学习偏好是先做高数再做英语；提醒时间偏好北京时间晚上八点。请使用持久 memory 保存。',
 'recall':'我之前让你长期记住的学习顺序和提醒时间是什么？',
 'change':'把我记住的学习顺序改成先英语后高数，提醒时间不变。请更新持久 memory。',
 'forget':'请从持久 memory 删除我的学习顺序和提醒时间偏好。',
 'cron':'创建一个本地提醒，2026-11-06 20:00 Asia/Shanghai 提醒我提交合成高数作业，只投递到 local，不发外部消息。请实际保存定时任务。',
 }
 t=time.monotonic(); result=agent.run_conversation(prompts[sys.argv[2]])
 out={'model':c['MODEL_NAME'],'mode':sys.argv[2],'seconds':round(time.monotonic()-t,2),'tools':events,'response':result.get('final_response'),'message_count':len(result.get('messages',[])),'executed_tools':[tc.get('function',{}).get('name') for m in result.get('messages',[]) for tc in m.get('tool_calls',[])]}
 (E/(c['MODEL_NAME']+'-'+sys.argv[2]+'-'+str(time.time_ns())+'.json')).write_text(json.dumps(out,ensure_ascii=False,indent=2)); print(json.dumps(out,ensure_ascii=False)); agent.close()
elif mode=='store':
 from cron.jobs import create_job,list_jobs,remove_job,update_job
 jobs=list_jobs(); print(json.dumps({'jobs':jobs},ensure_ascii=False))
 (E/('store-'+sys.argv[2]+'.json')).write_text(json.dumps(jobs,ensure_ascii=False,indent=2))
 if sys.argv[2]=='cancel':
  for j in jobs: print('removed',j['id'],remove_job(j['id']))
