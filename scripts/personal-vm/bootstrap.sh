#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
[[ "$(id -u)" == 0 ]] || { echo 'Run on the dedicated VM as root'; exit 1; }
command -v docker >/dev/null
if docker image inspect sha256:5b706bcee1ca154a1e2987303aaeca0eb27f97919cccee4bb604226c2f8abf61 >/dev/null 2>&1; then
  export VM_RUNTIME_IMAGE=sha256:5b706bcee1ca154a1e2987303aaeca0eb27f97919cccee4bb604226c2f8abf61
fi
docker compose version >/dev/null
umask 077
chmod 700 private
chmod 600 private/vm.env
chmod 400 private/model.env
chown 1000:1000 private/model.env
install -d -m 700 -o 1000 -g 1000 private/state private/workspace private/tls
if [[ ! -e private/tls/server.key && ! -e private/tls/server.crt ]]; then
  openssl req -x509 -newkey rsa:2048 -sha256 -nodes -days 30 \
    -keyout private/tls/server.key -out private/tls/server.crt \
    -subj '/CN=personal-vm01' -addext 'subjectAltName=IP:172.18.188.161,DNS:vm01.internal' \
    -addext 'basicConstraints=critical,CA:TRUE' >/dev/null 2>&1
fi
[[ -s private/tls/server.key && -s private/tls/server.crt ]]
chown 1000:1000 private/tls/server.key private/tls/server.crt
chmod 400 private/tls/server.key
chmod 444 private/tls/server.crt
for item in VM_PRIVATE_IP=172.18.188.161 TRUSTED_PLATFORM_IP=172.17.74.70; do
  key="${item%%=*}"
  if ! grep -q "^${key}=" private/vm.env; then printf '%s\n' "$item" >>private/vm.env; fi
done
install -m 644 vpc-route.service /etc/systemd/system/vm01-route.service
systemctl daemon-reload
systemctl enable --now vm01-route.service
# Do not print expanded Compose configuration or container environment.
docker compose --project-name personal-vm --env-file private/vm.env -f compose.yaml -f compose.tls.yaml config --quiet
docker compose --project-name personal-vm --env-file private/vm.env -f compose.yaml -f compose.tls.yaml up -d
docker compose --project-name personal-vm --env-file private/vm.env -f compose.yaml -f compose.tls.yaml ps --format '{{.Service}} {{.State}}'
openssl x509 -in private/tls/server.crt -noout -fingerprint -sha256
