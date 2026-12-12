#!/usr/bin/env bash
# Runs ON the production server (called by .github/workflows/cd.yml over SSH).
#   usage: printf '%s\n%s\n' "$GHCR_TOKEN" "$ADMIN_PASSWORD" | \
#          remote-deploy.sh <deploy_path> <ghcr_user> <api_image|-> <storefront_image|-> <admin_image|-> <health_tries> <infra_changed>
# stdin: line 1 the registry token, line 2 the admin password (read only on the very first deploy).
#
# Only touches what changed:
#   - new images only -> pull + recreate those containers (db-init runs first when the API changes)
#   - infra changed   -> compose up for the whole stack (compose recreates only what changed)
# Rolls back to the previous images when anything fails or the store, the API or the admin stop answering.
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
export DEBIAN_FRONTEND=noninteractive

IFS= read -r GHCR_TOKEN || true
IFS= read -r ADMIN_PASSWORD || true

mkdir -p "$DEPLOY_PATH"
cd "$DEPLOY_PATH"
random() { head -c 96 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "${1:-48}"; }

# 0. Docker and its compose plugin (normally already there).
if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is missing: installing it from the Ubuntu archive"
  $SUDO apt-get update -qq
  $SUDO apt-get install -y -qq docker.io docker-compose-v2
  $SUDO systemctl enable --now docker
elif ! docker compose version >/dev/null 2>&1; then
  echo "The docker compose plugin is missing: installing it"
  $SUDO apt-get update -qq
  $SUDO apt-get install -y -qq docker-compose-plugin || $SUDO apt-get install -y -qq docker-compose-v2
fi

# 1. Settings and secrets: made once, kept forever (the database password must never change).
if [ ! -s .env ]; then
  [ -n "$ADMIN_PASSWORD" ] || { echo "::error::first deploy: the ADMIN_PASSWORD secret is missing"; exit 1; }
  # Written single-quoted, so compose takes $, #, spaces and double quotes literally; only ' cannot be quoted.
  case "$ADMIN_PASSWORD" in *"'"*) echo "::error::ADMIN_PASSWORD must not contain a single quote (')"; exit 1 ;; esac
  echo "First deploy: creating .env with new secrets"
  (
    umask 077
    {
      echo "STORE_DOMAIN=$STORE_DOMAIN"
      echo "ADMIN_DOMAIN=$ADMIN_DOMAIN"
      echo "POSTGRES_PASSWORD=$(random 40)"
      echo "SESSION_SECRET=$(random 64)"
      echo "ADMIN_BOOTSTRAP_PASSWORD='$ADMIN_PASSWORD'"
      echo "API_IMAGE="
      echo "STOREFRONT_IMAGE="
      echo "ADMIN_IMAGE="
      # Optional: the new-order notification to Zahzah (marketing). Empty = off.
      echo "ZAHZAH_ORDER_WEBHOOK_URL="
      echo "ZAHZAH_ORDER_WEBHOOK_SECRET="
    } > .env.new
  )
  mv .env.new .env
fi
chmod 600 .env
# Optional settings added after the first deploy: written empty (off) when missing, never overwritten.
for name in ZAHZAH_ORDER_WEBHOOK_URL ZAHZAH_ORDER_WEBHOOK_SECRET; do
  grep -qE "^$name=" .env || printf '%s=\n' "$name" >> .env
done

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

compose() { docker compose -f docker-compose.prod.yml "$@"; }
printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin >/dev/null
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT

# .env as it was before this deploy: restored when anything below fails.
cp -p .env .env.before-deploy
if [ "$NEW_API" != "-" ]; then set_var API_IMAGE "$NEW_API"; fi
if [ "$NEW_STOREFRONT" != "-" ]; then set_var STOREFRONT_IMAGE "$NEW_STOREFRONT"; fi
if [ "$NEW_ADMIN" != "-" ]; then set_var ADMIN_IMAGE "$NEW_ADMIN"; fi
for name in API_IMAGE STOREFRONT_IMAGE ADMIN_IMAGE; do
  if [ -z "$(current "$name")" ]; then
    mv .env.before-deploy .env
    echo "::error::$name is not set yet: run the CD workflow manually once (Run workflow; it builds every image)"
    exit 1
  fi
done
echo "api:        ${PREV_API:-none} -> $(current API_IMAGE)"
echo "storefront: ${PREV_STOREFRONT:-none} -> $(current STOREFRONT_IMAGE)"
echo "admin:      ${PREV_ADMIN:-none} -> $(current ADMIN_IMAGE)"

# Every step returns its own failure: apply runs inside `if`, where set -e does not apply.
apply() {
  compose config -q || return 1
  if [ "$INFRA_CHANGED" = "true" ]; then
    echo "Applying the whole stack (only services whose config changed are recreated)"
    compose pull --quiet || return 1
    compose up -d --remove-orphans || return 1
  else
    local services=()
    if [ "$NEW_API" != "-" ]; then services+=(db-init api); fi
    if [ "$NEW_STOREFRONT" != "-" ]; then services+=(storefront); fi
    if [ "$NEW_ADMIN" != "-" ]; then services+=(admin); fi
    echo "Updating: ${services[*]}"
    compose pull --quiet "${services[@]}" || return 1
    compose up -d "${services[@]}" || return 1
  fi
}

healthy() {
  local api_port store_port admin_port
  api_port="$(current API_PORT)"; store_port="$(current STOREFRONT_PORT)"; admin_port="$(current ADMIN_PORT)"
  for _ in $(seq 1 "$TRIES"); do
    if curl -fsS -o /dev/null --max-time 5 "http://127.0.0.1:${api_port:-18412}/ready" 2>/dev/null \
      && curl -fsS -o /dev/null --max-time 10 "http://127.0.0.1:${store_port:-18410}/" 2>/dev/null \
      && curl -fsS -o /dev/null --max-time 10 "http://127.0.0.1:${admin_port:-18411}/login" 2>/dev/null; then
      return 0
    fi
    sleep 4
  done
  return 1
}

if apply && healthy; then
  echo "Healthy."
  rm -f .env.before-deploy
else
  echo "::error::The deploy failed (see the container status and logs below)."
  compose ps -a || true
  compose logs --tail=80 db-init api storefront admin || true
  mv .env.before-deploy .env
  if [ -n "$PREV_API" ] && [ -n "$PREV_STOREFRONT" ] && [ -n "$PREV_ADMIN" ]; then
    echo "Rolling back to the previous images"
    if compose up -d --remove-orphans && healthy; then
      echo "::warning::Rolled back: the previous version is running"
    else
      echo "::error::The rollback is unhealthy too"
      compose ps -a || true
    fi
  else
    echo "First deploy: there is no previous version to roll back to"
  fi
  exit 1
fi

# 2. The public addresses and their certificates (only what is missing changes). Other sites are never touched.
# install_conf <content> <target> <link|"">: writes a site, keeps it only when `nginx -t` accepts it, reloads.
install_conf() {
  local content="$1" target="$2" link="$3" had_old=false out
  if $SUDO test -f "$target" && [ "$($SUDO cat "$target")" = "$content" ]; then return 0; fi
  if $SUDO test -f "$target"; then $SUDO cp -p "$target" "$target.bak" || return 1; had_old=true; fi
  printf '%s\n' "$content" | $SUDO tee "$target" >/dev/null || return 1
  $SUDO chmod 644 "$target"
  if [ -n "$link" ]; then $SUDO ln -sf "$target" "$link" || return 1; fi
  if ! out="$($SUDO nginx -t 2>&1)"; then
    echo "$out"
    if [ "$had_old" = true ]; then
      $SUDO mv "$target.bak" "$target"
    else
      $SUDO rm -f "$target"
      if [ -n "$link" ]; then $SUDO rm -f "$link"; fi
    fi
    echo "::error::nginx rejected the config for $target; the previous one was restored"
    return 1
  fi
  $SUDO rm -f "$target.bak"
  $SUDO systemctl reload nginx 2>/dev/null || $SUDO nginx -s reload || { echo "::error::nginx did not reload"; return 1; }
}

publish_domain() {
  local domain="$1" src="$DEPLOY_PATH/deploy/nginx/$1.conf" cert="/etc/letsencrypt/live/$1/fullchain.pem" target link
  if [ -d /etc/nginx/sites-available ] && [ -d /etc/nginx/sites-enabled ]; then
    target="/etc/nginx/sites-available/$domain.conf"; link="/etc/nginx/sites-enabled/$domain.conf"
  else
    target="/etc/nginx/conf.d/$domain.conf"; link=""
  fi
  # nginx (www-data) must be able to read the challenge files certbot writes here.
  $SUDO install -d -m 755 /var/www/certbot
  if ! $SUDO test -f "$cert"; then
    echo "$domain: no certificate yet, publishing HTTP for the challenge"
    install_conf "$(awk '/^server \{/{n++} n==1' "$src")" "$target" "$link" || return 1
    if [ -z "$(getent hosts "$domain" | awk '{print $1}' | head -n1)" ]; then
      echo "::warning::$domain has no DNS record yet (A record -> this server). The site runs; HTTPS comes on the next deploy."
      return 0
    fi
    if ! command -v certbot >/dev/null 2>&1; then
      { $SUDO apt-get update -qq && $SUDO apt-get install -y -qq certbot; } || { echo "::warning::certbot could not be installed"; return 0; }
    fi
    # The deploy hook reloads nginx after every automatic renewal, so it never serves an expired certificate.
    $SUDO certbot certonly --webroot -w /var/www/certbot -d "$domain" --non-interactive --agree-tos \
      --register-unsafely-without-email --keep-until-expiring \
      --deploy-hook "nginx -t && (systemctl reload nginx || nginx -s reload)" \
      || { echo "::warning::$domain: certificate not issued yet (it is retried on the next deploy)"; return 0; }
  fi
  install_conf "$(cat "$src")" "$target" "$link" || return 1
  echo "https://$domain is published"
}

nginx_ok=true
if command -v nginx >/dev/null 2>&1; then
  publish_domain "$STORE_DOMAIN" || nginx_ok=false
  publish_domain "$ADMIN_DOMAIN" || nginx_ok=false
else
  echo "::warning::nginx is not installed on this host: the containers run on 127.0.0.1 only"
fi

compose ps --format '{{.Name}}\t{{.Image}}\t{{.Status}}' || true

# Keep the running images and the previous ones (for a manual rollback); remove older releases of this app.
keep=" $(current API_IMAGE) $(current STOREFRONT_IMAGE) $(current ADMIN_IMAGE) $PREV_API $PREV_STOREFRONT $PREV_ADMIN "
for image in "$(current API_IMAGE)" "$(current STOREFRONT_IMAGE)" "$(current ADMIN_IMAGE)"; do
  for ref in $(docker image ls --format '{{.Repository}}:{{.Tag}}' "${image%:*}" 2>/dev/null || true); do
    case "$keep" in *" $ref "*) ;; *) docker image rm "$ref" >/dev/null 2>&1 || true ;; esac
  done
done
docker image prune -f >/dev/null 2>&1 || true

if [ "$nginx_ok" != true ]; then
  echo "::error::The app runs, but the host nginx config was not published (see above)"
  exit 1
fi
