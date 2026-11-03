import json
from pathlib import Path
from datetime import datetime,timezone,timedelta
from cron.jobs import create_job,list_jobs
j=create_job('这是合成提醒，只回复 H03-KEEP-OK，不调用工具，不发送外部消息。',(datetime.now(timezone.utc)+timedelta(seconds=25)).isoformat(),name='H03-keep-fixture',model='qwen3.8-flash',provider='custom',base_url='http://127.0.0.1:9131/v1',deliver='local',repeat=1,enabled_toolsets=[])
Path('docs/delivery/evidence/hermes-reuse/e03/scheduled-fixture.json').write_text(json.dumps(j,ensure_ascii=False,indent=2));print('fixture created',j['id'],j['next_run_at'])
