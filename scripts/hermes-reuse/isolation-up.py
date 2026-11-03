"""Launch fixed upstream whole-process tenant containers and an isolated inference relay."""
import subprocess,json,os
from pathlib import Path
r=Path(__file__).resolve().parents[2];e=r/'docs/delivery/evidence/hermes-reuse/e05';e.mkdir(parents=True,exist_ok=True)
image='nousresearch/hermes-agent@sha256:84b4ad581793f1b26b15c0ca7e4cca6f518cec36aec892b8d274ce4d174794b9'
def run(*args):return subprocess.check_output(['docker',*args],text=True).strip()
for owner in ['a','b']:
 net='hermes-e05-'+owner
 if subprocess.run(['docker','network','inspect',net],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode:run('network','create','--internal',net)
relay='hermes-e05-model-relay'
run('run','-d','--name',relay,'--read-only','--user','65534:65534','--cap-drop','ALL','--security-opt','no-new-privileges','--pids-limit','64','--memory','96m','-p','127.0.0.1:9152:9152','-p','127.0.0.1:9153:9153','--mount',f'type=bind,src={r}/scripts/hermes-reuse/model-relay.py,dst=/relay.py,readonly','sha256:51dafde81dbdb6ebde285137a295cf18a47ca95234fe388a343719cb97305b3d','python','/relay.py')
for owner,port in [('a',9152),('b',9153)]:
 net='hermes-e05-'+owner;run('network','connect','--alias','model-relay',net,relay)
 name='hermes-e05-'+owner
 run('run','-d','--name',name,'--network',net,'--security-opt','no-new-privileges','--pids-limit','512','--memory','1g','--cpus','1','--mount',f'type=bind,src={r}/work/hermes-isolation/{owner},dst=/opt/data','-e',f'HERMES_UID={os.getuid()}','-e',f'HERMES_GID={os.getgid()}',image,'gateway','run')
print('Started two tenants on loopback 9152/9153; no provider keys mounted')
(e/'version.json').write_text(json.dumps({'image':image,'revision':'92213f976785c3582502d84495cb4e5aad5833c8','shared_inference_counter':'e04','limit':50},indent=2))
