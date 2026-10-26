"""Resolve the model name; LibreChat resolves credential fields, not model arrays."""
import os
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
mode = sys.argv[1] if len(sys.argv) > 1 else 'local'
if mode not in ('local', 'cloud', 'smoke'):
    raise SystemExit('Invalid deployment mode.')
env = root / ('private/smoke.env' if mode == 'smoke' else '.env')
values = dict(line.split('=', 1) for line in env.read_text().splitlines() if '=' in line and not line.startswith('#'))
model = values.get('MODEL_NAME', '')
if not re.fullmatch(r'[\w.:-]+', model):
    raise SystemExit('Configure a valid MODEL_NAME first.')
template = (root / 'librechat.yaml').read_text()
rendered = template.replace('${MODEL_NAME}', model)
target = root / f'private/librechat.{mode}.yaml'
target.parent.mkdir(exist_ok=True, mode=0o700)
temporary = target.with_suffix('.pending')
# This file contains only environment references and a public model ID. The
# API runs as uid 1000 while Linux deployment files are created by root.
fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
with os.fdopen(fd, 'w') as stream:
    stream.write(rendered)
os.replace(temporary, target)
os.chmod(target, 0o644)
print('Runtime model configuration rendered; credentials remain environment references.')
