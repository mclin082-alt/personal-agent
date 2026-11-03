"""Prepare a private, reproducible local overlay without changing upstream code."""

import base64
import re
import secrets
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
UPSTREAM = ROOT / "work/LIA-Assistant"
LOCAL = UPSTREAM / ".local-spike"
LOCAL.mkdir(exist_ok=True)

if not (UPSTREAM / ".env").exists():
    values = {
        "SECRET_KEY": secrets.token_urlsafe(48),
        "FERNET_KEY": base64.urlsafe_b64encode(secrets.token_bytes(32)).decode(),
        "POSTGRES_USER": "lia_spike", "POSTGRES_PASSWORD": secrets.token_hex(24),
        "REDIS_PASSWORD": secrets.token_hex(24), "SESSION_COOKIE_SECURE": "false",
        "SESSION_COOKIE_DOMAIN": "", "CORS_ORIGINS": "http://localhost:3090,http://127.0.0.1:3090",
        "FRONTEND_URL": "http://localhost:3090", "API_URL": "http://localhost:8090",
        "NEXT_PUBLIC_API_URL": "", "NEXT_PUBLIC_APP_URL": "http://localhost:3090",
        "API_URL_SERVER": "http://api:8000", "APP_URL_SERVER": "http://localhost:3090",
        "DEFAULT_LANGUAGE": "zh", "WEB_CONCURRENCY": "1", "DATABASE_POOL_SIZE": "3",
        "DATABASE_MAX_OVERFLOW": "5", "POSTGRES_BACKUP_HOST_DIR": "./.local-spike/backups",
    }
    content = (UPSTREAM / ".env.min.prod.example").read_text()
    for key, value in values.items():
        content = re.sub(r"^" + key + r"=.*$", lambda match: key + "=" + value, content, flags=re.M)
    content += "\n" + "\n".join([
        "LANGFUSE_ENABLED=false", "HEARTBEAT_ENABLED=false", "INTERESTS_ENABLED=false",
        "DIAGNOSTICS_ENABLED=false", "SKILLS_SCRIPTS_ENABLED=false",
        "LIA_API_IMAGE=personal-agent-lia-api:b32961fc", "LIA_WEB_IMAGE=personal-agent-lia-web:b32961fc",
        "ALERTMANAGER_SMTP_SMARTHOST=mail:1025", "APPLICATION_SMTP_FROM=lia-spike@example.org",
        "ALERTMANAGER_SMTP_AUTH_USERNAME=", "ALERTMANAGER_SMTP_AUTH_PASSWORD=", "",
    ])
    private_env = UPSTREAM / ".env"
    private_env.write_text(content)
    private_env.chmod(0o600)

api = (UPSTREAM / "apps/api/Dockerfile.prod").read_text()
api = api.replace("apt-get update", "sed -i 's|http://deb.debian.org|https://mirrors.aliyun.com|g' /etc/apt/sources.list.d/debian.sources && apt-get update")
api = api.replace("RUN URLLIB3_NO_OVERRIDE=1 pip install", "ENV PIP_INDEX_URL=https://mirrors.aliyun.com/pypi/simple/\nENV PIP_DEFAULT_TIMEOUT=60\nRUN URLLIB3_NO_OVERRIDE=1 pip install")
(LOCAL / "Dockerfile.api.https").write_text(api)
web = (UPSTREAM / "apps/web/Dockerfile.prod").read_text()
web = web.replace("ENV NEXT_TELEMETRY_DISABLED=1", 'ENV NEXT_TELEMETRY_DISABLED=1\nENV NODE_OPTIONS="--max-old-space-size=4096"', 1)
(LOCAL / "Dockerfile.web.local").write_text(web)
(LOCAL / "compose.override.yml").write_text('''services:
  mail:
    image: python:3.14.7-slim-trixie@sha256:51dafde81dbdb6ebde285137a295cf18a47ca95234fe388a343719cb97305b3d
    container_name: personal-agent-lia-mail
    command: python -B /mail-capture.py
    volumes:
      - ../../scripts/lia-reuse/mail-capture.py:/mail-capture.py:ro
    ports:
      - "127.0.0.1:8026:8026"
    networks:
      - lia-network
  postgres:
    container_name: personal-agent-lia-postgres
    ports: !override []
    command: postgres -c max_connections=200 -c shared_buffers=256MB -c effective_cache_size=512MB -c work_mem=16MB
    deploy:
      resources:
        limits:
          memory: 1G
  redis:
    container_name: personal-agent-lia-redis
  api:
    build:
      dockerfile: ../../.local-spike/Dockerfile.api.https
    container_name: personal-agent-lia-api
    ports: !override
      - "127.0.0.1:8090:8000"
    deploy:
      resources:
        limits:
          memory: 3G
  web:
    build:
      dockerfile: .local-spike/Dockerfile.web.local
    container_name: personal-agent-lia-web
    ports: !override
      - "127.0.0.1:3090:3000"
''')
print("Local overlay prepared; existing private environment preserved; provider keys not added.")
