#!/usr/bin/env bash
# Runs ON the production server (called by .github/workflows/cd.yml over SSH).
#   usage: printf '%s\n%s\n' "$GHCR_TOKEN" "$ADMIN_PASSWORD" | \
#          remote-deploy.sh <deploy_path> <ghcr_user> <api_image|-> <storefront_image|-> <admin_image|-> <health_tries> <infra_changed>
# stdin: line 1 the registry token, line 2 the admin password (read only on the very first deploy).
#
# Only touches what changed:
#   - new images only -> pull + recreate those containers (db-init runs first when the API changes)
#   - infra changed   -> compose up for the whole stack (compose recreates only what changed)
# Rolls the changed images back when the store or the API stop answering.
set -euo pipefail

DEPLOY_PATH="$1"
GHCR_USER="$2"
NEW_API="$3"
NEW_STOREFRONT="$4"
NEW_ADMIN="$5"
TRIES="${6:-30}"
INFRA_CHANGED="${7:-true}"

STORE_DOMAIN=al-amira.aurexis.cc
ADMIN_DOMAIN=mtue2oarbo.aurexis.cc
if [ "$(id -u)" -eq 0 ]; then SUDO=""; else SUDO="sudo"; fi

IFS= read -r GHCR_TOKEN || true
IFS= read -r ADMIN_PASSWORD || true

cd "$DEPLOY_PATH"
umask 077
random() { head -c 64 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "${1:-48}"; }

# 1. Settings and secrets: made once, kept forever (the database password must never change).
if [ ! -s .env ]; then
  [ -n "$ADMIN_PASSWORD" ] || { echo "::error::first deploy: the ADMIN_PASSWORD secret is missing"; exit 1; }
  echo "First deploy: creating .env with new secrets"
  {
    echo "STORE_DOMAIN=$STORE_DOMAIN"
    echo "ADMIN_DOMAIN=$ADMIN_DOMAIN"
    echo "POSTGRES_PASSWORD=$(random 40)"
    echo "SESSION_SECRET=$(random 64)"
    echo "ADMIN_BOOTSTRAP_PASSWORD=$ADMIN_PASSWORD"
    echo "API_IMAGE="
    echo "STOREFRONT_IMAGE="
    echo "ADMIN_IMAGE="
  } > .env
fi
chmod 600 .env

current() { grep -E "^$1=" .env | tail -n1 | cut -d= -f2- || true; }
set_var() {
  if grep -qE "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else printf '%s=%s\n' "$1" "$2" >> .env; fi
}

PREV_API="$(current API_IMAGE)"
PREV_STOREFRONT="$(current STOREFRONT_IMAGE)"
PREV_ADMIN="$(current ADMIN_IMAGE)"

if [ "$NEW_API$NEW_STOREFRONT$NEW_ADMIN" = "---" ] && [ "$INFRA_CHANGED" != "true" ]; then
  echo "Nothing to deploy."
  exit 0
fi

[ "$NEW_API" != "-" ] && set_var API_IMAGE "$NEW_API"
[ "$NEW_STOREFRONT" != "-" ] && set_var STOREFRONT_IMAGE "$NEW_STOREFRONT"
[ "$NEW_ADMIN" != "-" ] && set_var ADMIN_IMAGE "$NEW_ADMIN"
for name in API_IMAGE STOREFRONT_IMAGE ADMIN_IMAGE; do
  [ -n "$(current "$name")" ] || { echo "::error::$name is not set yet: run the CD workflow manually once (it builds every image)"; exit 1; }
done
echo "api:        ${PREV_API:-none} -> $(current API_IMAGE)"
echo "storefront: ${PREV_STOREFRONT:-none} -> $(current STOREFRONT_IMAGE)"
echo "admin:      ${PREV_ADMIN:-none} -> $(current ADMIN_IMAGE)"

compose() { docker compose -f docker-compose.prod.yml "$@"; }
printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin >/dev/null
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT
compose config -q

apply() {
  if [ "$INFRA_CHANGED" = "true" ]; then
    echo "Applying the whole stack (only services whose config changed are recreated)"
    compose pull --quiet
    compose up -d --remove-orphans
  else
    services=()
    [ "$NEW_API" != "-" ] && services+=(db-init api)
    [ "$NEW_STOREFRONT" != "-" ] && services+=(storefront)
    [ "$NEW_ADMIN" != "-" ] && services+=(admin)
    echo "Updating: ${services[*]}"
    compose pull --quiet "${services[@]}"
    compose up -d "${services[@]}"
  fi
}

healthy() {
  for _ in $(seq 1 "$TRIES"); do
    if curl -fsS -o /dev/null --max-time 5 "http://127.0.0.1:${API_PORT:-18412}/ready" \
      && curl -fsS -o /dev/null --max-time 10 "http://127.0.0.1:${STOREFRONT_PORT:-18410}/" \
      && curl -fsS -o /dev/null --max-time 10 "http://127.0.0.1:${ADMIN_PORT:-18411}/login"; then
      return 0
    fi
    sleep 4
  done
  return 1
}

apply
if healthy; then
  echo "Healthy."
else
  echo "::error::Health check failed."
  compose ps || true
  compose logs --tail=60 db-init api storefront admin || true
  rolled=false
  if [ "$NEW_API" != "-" ] && [ -n "$PREV_API" ]; then set_var API_IMAGE "$PREV_API"; rolled=true; fi
  if [ "$NEW_STOREFRONT" != "-" ] && [ -n "$PREV_STOREFRONT" ]; then set_var STOREFRONT_IMAGE "$PREV_STOREFRONT"; rolled=true; fi
  if [ "$NEW_ADMIN" != "-" ] && [ -n "$PREV_ADMIN" ]; then set_var ADMIN_IMAGE "$PREV_ADMIN"; rolled=true; fi
  if [ "$rolled" = true ]; then
    echo "Rolling back to the previous images"
    compose up -d --remove-orphans
    if healthy; then echo "::warning::Rolled back to the previous version"; else echo "::error::The rollback is unhealthy too"; fi
  fi
  exit 1
fi

# 2. The public addresses and their certificates (only what is missing changes). Other sites are never touched.
publish_domain() {
  local domain="$1" src="$DEPLOY_PATH/deploy/nginx/$1.conf" target link cert="/etc/letsencrypt/live/$1/fullchain.pem"
  if [ -d /etc/nginx/sites-available ]; then target="/etc/nginx/sites-available/$domain.conf"; link="/etc/nginx/sites-enabled/$domain.conf"
  else target="/etc/nginx/conf.d/$domain.conf"; link=""; fi
  install_conf() {
    if $SUDO test -f "$target" && [ "$($SUDO cat "$target")" = "$1" ]; then return 0; fi
    $SUDO test -f "$target" && $SUDO cp "$target" "$target.bak"
    printf '%s\n' "$1" | $SUDO tee "$target" >/dev/null
    [ -n "$link" ] && $SUDO ln -sf "$target" "$link"
    if ! $SUDO nginx -t 2>/dev/null; then
      if $SUDO test -f "$target.bak"; then $SUDO mv "$target.bak" "$target"; else $SUDO rm -f "$target" ${link:+"$link"}; fi
      echo "::error::nginx rejected the $domain config; the previous one was restored"; return 1
    fi
    $SUDO systemctl reload nginx 2>/dev/null || $SUDO nginx -s reload
  }
  $SUDO mkdir -p /var/www/certbot
  if ! $SUDO test -f "$cert"; then
    echo "$domain: no certificate yet, publishing HTTP for the challenge"
    install_conf "$(awk 'BEGIN{n=0} /^server \{/{n++} n==1' "$src")"
    if [ -z "$(getent hosts "$domain" | awk '{print $1}' | head -1)" ]; then
      echo "::warning::$domain has no DNS record yet (A record -> this server). The site runs; HTTPS comes on the next deploy."
      return 0
    fi
    command -v certbot >/dev/null 2>&1 || { $SUDO apt-get update -qq && $SUDO DEBIAN_FRONTEND=noninteractive apt-get install -y -qq certbot; }
    $SUDO certbot certonly --webroot -w /var/www/certbot -d "$domain" --non-interactive --agree-tos \
      --register-unsafely-without-email --keep-until-expiring || { echo "::warning::$domain: certificate not issued yet"; return 0; }
  fi
  install_conf "$(cat "$src")" && echo "https://$domain is published"
}
if command -v nginx >/dev/null 2>&1; then
  publish_domain "$STORE_DOMAIN"
  publish_domain "$ADMIN_DOMAIN"
else
  echo "::warning::nginx is not installed on this host: the containers run on 127.0.0.1 only"
fi

compose ps --format '{{.Name}}\t{{.Image}}\t{{.Status}}'
docker image prune -f >/dev/null 2>&1 || true
