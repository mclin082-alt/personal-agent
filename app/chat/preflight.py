"""Fail closed before starting a real-model deployment; print field names only."""
import re
import stat
import sys
from pathlib import Path
from urllib.parse import urlsplit

path = Path(__file__).resolve().parent / '.env'
if not path.exists() or path.is_symlink() or not path.is_file():
    raise SystemExit('Private .env configuration is missing or invalid.')
if stat.S_IMODE(path.stat().st_mode) & 0o077:
    raise SystemExit('.env must be readable only by its owner (chmod 600).')
values = dict(line.split('=', 1) for line in path.read_text().splitlines() if '=' in line and not line.startswith('#'))
required = ['MODEL_API_KEY', 'MODEL_BASE_URL', 'MODEL_NAME', 'CREDS_KEY', 'CREDS_IV', 'JWT_SECRET', 'JWT_REFRESH_SECRET']
missing = [key for key in required if not values.get(key)]
if missing:
    raise SystemExit('Configuration needed: ' + ', '.join(missing))
url = urlsplit(values['MODEL_BASE_URL'])
if (url.scheme != 'https' or not (url.hostname or '').endswith('.aliyuncs.com')
        or url.username or url.password or url.query or url.fragment or url.port not in (None, 443)
        or url.path != '/compatible-mode/v1'):
    raise SystemExit('Expected official Qwen HTTPS endpoint.')
if not re.fullmatch(r'[\w.:-]+', values['MODEL_NAME']):
    raise SystemExit('Invalid model name.')
if len(sys.argv) > 1 and sys.argv[1] == 'cloud':
    domain = values.get('CHAT_DOMAIN', '')
    if not re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}', domain):
        raise SystemExit('Configure CHAT_DOMAIN first.')
    if any(values.get(key) != 'https://' + domain for key in ['DOMAIN_CLIENT', 'DOMAIN_SERVER']):
        raise SystemExit('Public HTTPS origins must match CHAT_DOMAIN.')
print('Real deployment configuration checks passed; values withheld.')
