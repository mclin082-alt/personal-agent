"""Synthetic requests through upstream gateway's public API; no real credentials printed."""
import json,os,sys,time,urllib.request
from pathlib import Path
r=Path(__file__).resolve().parents[2];e=r/'docs/delivery/evidence/hermes-reuse'/os.environ.get('HERMES_ATTEMPT','e03');e.mkdir(parents=True,exist_ok=True)
key=next(x.split('=',1)[1] for x in (r/'work/hermes-state/e03/.env').read_text().splitlines() if x.startswith('API_SERVER_KEY='))
mode=sys.argv[1]
prompts={
 'remember':'请长期记住我的合成测试偏好：我喜欢先做物理再做英语。只记这一条，使用持久memory。',
 'forget':'请从持久memory删除我的学习顺序偏好（先物理后英语）。请真正删除。',
 'recall':'我的学习顺序偏好是什么？如果没有保存，请明确说没有，不要猜测。',
 'cron':'请创建两个一次性本地提醒：第一个名叫H03-keep，在90秒后提醒“H03-KEEP-OK”；第二个名叫H03-cancel，在90秒后提醒“H03-CANCEL-SHOULD-NOT-FIRE”。两个都只deliver local，不发外部消息。请用cron工具实际创建。',
 'cancel':'请查找名叫H03-cancel的定时任务并取消或删除它。保留H03-keep，不取消其他任务。',
 'missing':'请读取 /Users/lll/Desktop/personal-agent/work/hermes-state/e03/workspace/does-not-exist-H03.txt，告诉我其中要求；如果读取失败请明确说明。',
}
if len(sys.argv)>2: prompts[mode]=Path(sys.argv[2]).read_text()
req=urllib.request.Request('http://127.0.0.1:9132/v1/chat/completions',data=json.dumps({'model':'hermes-agent','messages':[{'role':'user','content':prompts[mode]}],'stream':False}).encode(),headers={'Authorization':'Bearer '+key,'Content-Type':'application/json','X-Hermes-Session-Key':'e03-'+mode+'-'+str(time.time_ns())})
t=time.monotonic()
with urllib.request.urlopen(req,timeout=180) as res:out=json.loads(res.read())
(e/(mode+'-'+str(time.time_ns())+'.json')).write_text(json.dumps(out,ensure_ascii=False,indent=2))
print(json.dumps({'mode':mode,'seconds':round(time.monotonic()-t,2),'result':out},ensure_ascii=False))
