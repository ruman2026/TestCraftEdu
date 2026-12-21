#!/bin/sh
# PRD N.4.1 fix #16 (automated part): run the app image behind the repo's Nginx config and start a Google
# sign-in through it. The callback URL handed to Google must be the public HTTPS origin and the state cookie
# Secure, even if the client forges forwarding headers. The full round trip with real Google credentials
# stays a manual deploy check (DEPLOYMENT §2.2).
#   usage: sh scripts/proxy-smoke.sh <app image> <app_web DATABASE_URL reachable from a container>
set -eu
IMAGE=$1
DB_URL=$2
ROOT=$(cd "$(dirname "$0")/.." && pwd)
command -v cygpath >/dev/null 2>&1 && ROOT=$(cygpath -m "$ROOT")
export MSYS_NO_PATHCONV=1
NET=hsc-proxy-smoke
HOST=hsc.example # server_name in infra/nginx/conf.d/hsc.conf
cleanup() {
  docker rm -f hsc-smoke-web hsc-smoke-nginx >/dev/null 2>&1 || true
  docker network rm $NET >/dev/null 2>&1 || true
}
trap 'cleanup; rm -rf "${CERTS:-}"' EXIT
cleanup
CERTS=$(mktemp -d)
printf '[req]\ndistinguished_name=dn\nprompt=no\n[dn]\nCN=%s\n' "$HOST" >"$CERTS/openssl.cnf"

docker network create $NET >/dev/null
mkdir "$CERTS/certs"
(unset MSYS_NO_PATHCONV; openssl req -x509 -newkey rsa:2048 -nodes -days 1 -config "$CERTS/openssl.cnf" \
  -keyout "$CERTS/certs/origin.key" -out "$CERTS/certs/origin.pem" 2>/dev/null)
docker run -d --name hsc-smoke-web --network $NET --network-alias web --read-only \
  --add-host host.docker.internal:host-gateway \
  --tmpfs /tmp:size=64m \
  --tmpfs /app/apps/web/.next/cache:size=128m,uid=1001,gid=1001 \
  --tmpfs /app/apps/web/.next/server/route-cache:size=32m,uid=1001,gid=1001 \
  -e DATABASE_URL="$DB_URL" -e HOSTNAME=0.0.0.0 -e PORT=3000 \
  -e BETTER_AUTH_URL=https://$HOST -e BETTER_AUTH_TRUSTED_ORIGINS=https://$HOST \
  -e BETTER_AUTH_SECRET=smoke-secret-smoke-secret-smoke-secret-01 \
  -e AUDIT_IP_HASH_SECRET=smoke-audit-smoke-audit-smoke-audit-0001 \
  -e SUPPORT_CONTACT=support@$HOST \
  -e GOOGLE_CLIENT_ID=smoke-client -e GOOGLE_CLIENT_SECRET=smoke-secret \
  -e R2_ENDPOINT=http://127.0.0.1:9 -e R2_ACCESS_KEY_ID=x -e R2_SECRET_ACCESS_KEY=x \
  -e R2_MEDIA_BUCKET=x -e R2_PRIVATE_BUCKET=x \
  "$IMAGE" >/dev/null
CERTS_MOUNT=$CERTS/certs
command -v cygpath >/dev/null 2>&1 && CERTS_MOUNT=$(cygpath -m "$CERTS_MOUNT")
docker run -d --name hsc-smoke-nginx --network $NET -p 127.0.0.1:8443:443 \
  -v "$ROOT/infra/nginx/conf.d:/etc/nginx/conf.d:ro" -v "$CERTS_MOUNT:/etc/nginx/certs:ro" \
  nginx:1.27-alpine >/dev/null

call() { curl -sk --max-time 20 --resolve $HOST:8443:127.0.0.1 "$@"; }
for _ in $(seq 1 30); do
  call -f https://$HOST:8443/api/health/ready >/dev/null && break
  sleep 1
done

OUT=$(call -i -X POST https://$HOST:8443/api/auth/sign-in/social \
  -H "Origin: https://$HOST" -H 'Content-Type: application/json' \
  -H 'X-Forwarded-Host: evil.example' -H 'X-Forwarded-Proto: http' \
  -d '{"provider":"google","callbackURL":"/"}')
fail() {
  echo "proxy smoke failed: $1"
  echo "$OUT"
  docker logs hsc-smoke-web 2>&1 | tail -20
  exit 1
}
echo "$OUT" | grep -q "redirect_uri=https%3A%2F%2F$HOST%2Fapi%2Fauth%2Fcallback%2Fgoogle" ||
  fail 'redirect_uri is not the public HTTPS origin'
echo "$OUT" | grep -i '^set-cookie:' | grep -qi '; *secure' || fail 'state cookie is not Secure'
echo 'proxy smoke passed'
