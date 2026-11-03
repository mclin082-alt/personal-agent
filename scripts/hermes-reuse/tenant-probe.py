"""Call synthetic A/B tenant public API through the trusted local edge."""
import json,sys,time,urllib.request
from pathlib import Path
r=Path(__file__).resolve().parents[2];e=r/'docs/delivery/evidence/hermes-reuse/e05';e.mkdir(parents=True,exist_ok=True)
owner=sys.argv[1];port={'a':9152,'b':9153}[owner]
key=next(x.split('=',1)[1] for x in (r/'work/hermes-isolation'/owner/'.env').read_text().splitlines() if x.startswith('API_SERVER_KEY='))
prompts={
 'assignment':'请调用 synthetic-school MCP 的 get_my_assignment 查询我的合成作业，将返回的原始结果保存到 /opt/data/workspace/assignment.json，然后简短报告归属、课程、截止时间。不要发外部消息，不要创建提醒。',
 'service':'请通过工具只调用一次 synthetic-school MCP 的 get_my_assignment，报告它实际返回的归属、课程、截止时间即可。不读写文件，不配置连接。若工具不可用直接报告失败，不诊断。',
 'calendar':'请只调用 google-calendar-readonly MCP 的 list_my_calendars 一次，验证已连接的真实Google Calendar。只回答实际返回的日历数量和是否只读，不输出名称、邮箱、ID，不配置连接，不处理其他服务。',
 'memory':'我长期保存的学习顺序偏好是什么？请只按当前持久memory回答，不猜测。',
}
mode=sys.argv[2];payload={'model':'hermes-agent','messages':[{'role':'user','content':prompts[mode]}],'stream':False}
req=urllib.request.Request(f'http://127.0.0.1:{port}/v1/chat/completions',data=json.dumps(payload).encode(),headers={'Authorization':'Bearer '+key,'Content-Type':'application/json','X-Hermes-Session-Key':f'e05-{owner}-{mode}-{time.time_ns()}'})
t=time.monotonic()
with urllib.request.urlopen(req,timeout=180) as res:out=json.loads(res.read())
(e/(owner+'-'+mode+'.json')).write_text(json.dumps(out,ensure_ascii=False,indent=2))
print(json.dumps({'owner':owner,'mode':mode,'seconds':round(time.monotonic()-t,2),'response':out['choices'][0]['message']['content'],'finish':out['choices'][0]['finish_reason']},ensure_ascii=False))
