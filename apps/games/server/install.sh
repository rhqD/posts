#!/bin/bash
# First installation only, from a verified copy of server/. Run as root.
set -euo pipefail
cd "$(dirname "$0")"
app=/opt/river-relay
unit=/etc/systemd/system/river-relay.service
vhost=/etc/nginx/sites-available/battle.renhanquan.com
enabled=/etc/nginx/sites-enabled/battle.renhanquan.com
for file in "$app" "$unit" "$vhost" "$enabled"; do
    if [[ -e "$file" || -L "$file" ]]; then echo "Already exists: $file"; exit 1; fi
done
gateway() {
    systemctl is-active --quiet renhanquan-control
    curl --max-time 5 -fsS --resolve api.renhanquan.com:443:127.0.0.1 https://api.renhanquan.com/healthz | grep -q '"ok":true'
}
gateway
nginx -t
python3 - <<'PY'
import hashlib, pathlib, urllib.request
url = 'https://files.pythonhosted.org/packages/6f/28/258ebab549c2bf3e64d2b0217b973467394a9cea8c42f70418ca2c5d0d2e/websockets-16.0-py3-none-any.whl'
with urllib.request.urlopen(url, timeout=25) as res:
    data = res.read(250000)
if hashlib.sha256(data).hexdigest() != '1637db62fad1dc833276dded54215f2c7fa46912301a24bd94d45d46a011ceec':
    raise SystemExit("Unexpected dependency checksum")
pathlib.Path("websockets.whl").write_bytes(data)
PY
PYTHONPATH="$PWD/websockets.whl" python3 -B -s test_relay.py
install -d -m 0755 "$app"
install -m 0644 relay.py pressure.py civilizations.json websockets.whl "$app/"
install -m 0644 river-relay.service "$unit"
install -m 0644 battle.nginx "$vhost"
rollback() {
    if [[ -L "$enabled" && "$(readlink "$enabled")" = "$vhost" ]]; then
        mv "$enabled" "$app/failed-link"
        nginx -t && systemctl reload nginx
    fi
    systemctl disable --now river-relay.service || true
    echo 'Relay startup failed. Installation files retained.'
}
trap rollback ERR
systemctl daemon-reload
systemctl enable --now river-relay.service
sleep 2
curl --max-time 4 -fsS http://127.0.0.1:8791/healthz | grep -q ready
ln -s "$vhost" "$enabled"
nginx -t
systemctl reload nginx
sleep 1
curl -fsS --max-time 5 --resolve battle.renhanquan.com:443:127.0.0.1 https://battle.renhanquan.com/healthz | grep -q ready
gateway
systemctl is-active river-relay nginx renhanquan-control
echo "Local relay, TLS and home gateway healthy"
