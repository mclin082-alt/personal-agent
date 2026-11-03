import os,sys,json
from pathlib import Path
from datetime import datetime,timedelta,timezone
from cron.jobs import create_job,list_jobs
h=Path(os.environ['HERMES_HOME'])
if sys.argv[1]=='seed':
 d=h/'scripts';d.mkdir(parents=True,exist_ok=True)
 (d/'synthetic.py').write_text("print('H01 synthetic reminder fired')\n")
 j=create_job(None,(datetime.now(timezone.utc)+timedelta(seconds=3)).isoformat(),name='H01 scheduled script',script='synthetic.py',no_agent=True,deliver='local',repeat=1,interpreter=sys.executable)
 print(json.dumps({'job_id':j['id'],'next_run_at':j['next_run_at']}))
else:
 from cron.scheduler_tick import tick
 print('tick',tick(verbose=True,headless=True))
 print(json.dumps(list_jobs(include_disabled=True),ensure_ascii=False,default=str))
