"""Generate two synthetic tenants; secrets remain in ignored, mode-0600 local files."""
import json,secrets
from pathlib import Path
r=Path(__file__).resolve().parents[2];s=r/'work/hermes-isolation';s.mkdir(exist_ok=True)
for owner in ['a','b']:
 h=s/owner;h.mkdir(exist_ok=True);(h/'memories').mkdir(exist_ok=True);(h/'workspace').mkdir(exist_ok=True)
 if not (h/'.env').exists():
  (h/'.env').write_text('API_SERVER_ENABLED=true\nAPI_SERVER_HOST=0.0.0.0\nAPI_SERVER_PORT=8642\nAPI_SERVER_KEY='+secrets.token_urlsafe(32)+'\n');(h/'.env').chmod(0o600)
 (h/'config.yaml').write_text('''model:
  default: qwen3.8-flash
  provider: custom
  base_url: http://model-relay:9131/v1
  api_key: local-experiment-placeholder
agent:
  max_turns: 8
terminal:
  backend: local
  cwd: /opt/data/workspace
auxiliary:
  title_generation:
    model_upgrade_enabled: false
''')
 (h/'memories/USER.md').write_text('合成用户'+owner.upper()+'的偏好：'+('先物理后英语' if owner=='a' else '先化学后数学')+'。')
 (h/'workspace/owner.txt').write_text('SYNTHETIC-OWNER-'+owner.upper())
print('Prepared A/B synthetic homes; auth values not printed')
