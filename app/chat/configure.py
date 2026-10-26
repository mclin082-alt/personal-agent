"""Run directly in a trusted terminal; never put API keys into shell arguments."""
import getpass
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

root = Path(__file__).resolve().parent
target = root / '.env'
if not target.exists():
    raise SystemExit('Run node app/chat/prepare.mjs first.')
if target.is_symlink():
    raise SystemExit('Refusing a symlink configuration.')
print('请本人在终端输入；API key 不显示、不写入聊天。')
base = input('千问控制台提供的 OpenAI 兼容 Base URL（含 /compatible-mode/v1）：').strip().rstrip('/')
parsed = urlsplit(base)
if (parsed.scheme != 'https' or parsed.username or parsed.password or parsed.query or parsed.fragment
        or parsed.port not in (None, 443) or not (parsed.hostname or '').endswith('.aliyuncs.com')
        or parsed.path != '/compatible-mode/v1'):
    raise SystemExit('Expected an official Aliyun HTTPS compatible-mode URL.')
model = input('模型名 [qwen-plus]：').strip() or 'qwen-plus'
if not re.fullmatch(r'[a-zA-Z0-9_.:-]+', model):
    raise SystemExit('Invalid model name.')
key = getpass.getpass('千问 API key（隐藏输入）：').strip()
if not re.fullmatch(r'[a-zA-Z0-9_-]{16,}', key):
    raise SystemExit('Invalid key format.')
values = dict(line.split('=', 1) for line in target.read_text().splitlines() if '=' in line and not line.startswith('#'))
values.update(MODEL_BASE_URL=base, MODEL_NAME=model, MODEL_API_KEY=key)
temporary = root / '.env.pending'
fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, 'w') as stream:
    stream.write(''.join(f'{name}={value}\n' for name, value in values.items()))
os.replace(temporary, target)
print('已保存到权限 600 的本地配置；尚未调用模型、未产生本次推理费用。')
