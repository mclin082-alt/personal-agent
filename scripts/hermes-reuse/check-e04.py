"""Verify actual durable records after the E04 gateway restart/catch-up run."""
import json,sqlite3
from pathlib import Path
r=Path(__file__).resolve().parents[2];h=r/'work/hermes-state/e03';e=r/'docs/delivery/evidence/hermes-reuse/e04'
created=json.loads((e/'store-created.json').read_text());kid=created['H04-keep']['id'];cid=created['H04-cancel']['id']
jobs=json.loads((h/'cron/jobs.json').read_text())['jobs'];keep=next(j for j in jobs if j['id']==kid)
assert all(j['id']!=cid for j in jobs)
assert keep['state']=='completed' and keep['last_status']=='ok' and keep['repeat']['completed']==1
c=sqlite3.connect(h/'cron/executions.db');c.row_factory=sqlite3.Row
kept=[dict(x) for x in c.execute('select * from executions where job_id=?',(kid,))]
cancelled=[dict(x) for x in c.execute('select * from executions where job_id=?',(cid,))]
assert len(kept)==1 and kept[0]['status']=='completed';assert not cancelled
files=list((h/'cron/output'/kid).glob('*.md'));assert len(files)==1
assert 'H04-KEEP-OK' in files[0].read_text();assert not (h/'cron/output'/cid).exists()
count=json.loads((e/'count.json').read_text());assert count<=30
out={'model_requests':count,'limit':30,'keep':keep,'kept_executions':kept,'cancelled_executions':cancelled,'output_files':len(files)}
(e/'final-checks.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));(e/'scheduled-result.md').write_text(files[0].read_text())
print('PASS: natural-language create/cancel, catch-up after restart, one kept execution/output, zero cancelled executions;',count,'/30 model requests')
