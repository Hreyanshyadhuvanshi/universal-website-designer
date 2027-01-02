#!/usr/bin/env bash
# Puts the website on a new Ubuntu server: programs, user, settings, database, owner account, nightly backup, HTTPS.
#   sudo bash website-source/deploy/setup.sh your-domain you@your-domain "Your name"
# It may be started again when it stopped halfway. For another version of a running website use update.sh.
set -euo pipefail

main() {
  stop() { echo "$1" >&2; exit 1; }
  [ $# -eq 3 ] || stop 'Use: sudo bash website-source/deploy/setup.sh your-domain you@your-domain "Your name"'
  domain=${1,,}; email=$2; name=$3
  from=$(realpath "$(dirname "${BASH_SOURCE[0]}")/.."); live=/srv/website/website-source

  [ "$(id -u)" = 0 ] || stop "Start this with sudo."
  [[ $domain =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])$ ]] || stop "Give the domain alone, such as example.com, without https:// and without a path."
  [[ $email == ?*@?*.?* ]] || stop "The second word must be the email address of the owner."
  command -v apt-get >/dev/null && [ -d /run/systemd/system ] || stop "This works only on an Ubuntu or Debian server. DEPLOYMENT.md has the steps for others."
  [ ! -e /etc/systemd/system/website.service ] || stop "A website is already set up here. For another version: sudo bash website-source/deploy/update.sh website-source"
  [ "$from" != "$live" ] || stop "Start this from the copy in your home folder."
  if (: </dev/tcp/127.0.0.1/4321) 2>/dev/null; then stop "Another program already uses port 4321. This script is for a server with one website."; fi
  as() { (cd "$live" && sudo -u website -H "$@"); }

  echo "1/5 Programs (this can take some minutes)"
  export DEBIAN_FRONTEND=noninteractive
  # A new server is often still installing its own updates: wait for that.
  apt() { apt-get -o DPkg::Lock::Timeout=600 -qq "$@" >/dev/null; }
  apt update
  apt install -y nginx certbot python3-certbot-nginx curl ca-certificates xz-utils sudo
  if [ "$(node -p 'parseInt(process.versions.node)' 2>/dev/null || echo 0)" -lt 24 ]; then
    case "$(uname -m)" in x86_64) cpu=x64 ;; aarch64) cpu=arm64 ;; *) stop "Install Node.js 24 yourself (https://nodejs.org), then start this again." ;; esac
    work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
    site=https://nodejs.org/dist/latest-v24.x
    curl -fsS --retry 3 "$site/SHASUMS256.txt" -o "$work/sums"
    file=$(grep -oE "node-v24[0-9.]+-linux-$cpu\.tar\.xz" "$work/sums" | head -n 1)
    curl -fsS --retry 3 "$site/$file" -o "$work/$file"
    (cd "$work" && grep " $file\$" sums | sha256sum --check --quiet) || stop "The download of Node.js is damaged; start this again."
    tar -xJf "$work/$file" -C /usr/local --strip-components=1
  fi

  echo "2/5 Website"
  id website >/dev/null 2>&1 || useradd --system --create-home --home-dir /srv/website --shell /usr/sbin/nologin website
  mkdir -p "$live"
  cp -r "$from/." "$live/"
  if [ ! -e "$live/.env" ]; then
    sed -e "s|^PUBLIC_ORIGIN=.*|PUBLIC_ORIGIN=https://$domain|" -e "s|^TRUST_PROXY=.*|TRUST_PROXY=1|" "$live/.env.example" >"$live/.env"
  fi
  grep -qx "PUBLIC_ORIGIN=https://$domain" "$live/.env" || stop "$live/.env names another address. Correct PUBLIC_ORIGIN there, then start this again."
  mkdir -p "$live/data" "$live/backups"
  chown -R website: /srv/website
  chmod 700 "$live/data" "$live/backups"
  chmod 600 "$live/.env"
  as npm ci --no-audit --no-fund --loglevel=error
  as npm run build
  as npm run migrate

  echo "3/5 Owner account"
  cli=(node --import tsx src/kit/server/cli.ts)
  if [ -z "$(as "${cli[@]}" list-users)" ]; then
    echo "Choose the password for $email (at least 12 characters). Nothing is shown while you type."
    for try in 1 2 3; do
      as "${cli[@]}" create-user --email "$email" --name "$name" --role owner && break
      [ "$try" -lt 3 ] || stop "The account was not created. Start this again."
      echo "Please try again."
    done
  fi

  echo "4/5 Start"
  sed "s/your-domain\.example/$domain/" "$live/deploy/nginx.conf" >/etc/nginx/sites-available/website
  ln -sf ../sites-available/website /etc/nginx/sites-enabled/website
  nginx -t -q
  systemctl reload-or-restart nginx
  if command -v ufw >/dev/null && ufw status | grep -q "^Status: active"; then ufw allow "Nginx Full" >/dev/null; fi
  cp "$live"/deploy/website{.service,-backup.service,-backup.timer} /etc/systemd/system/
  systemctl daemon-reload
  systemctl enable -q --now website.service website-backup.timer
  for _ in $(seq 60); do
    [ "$(curl -s -m 5 http://127.0.0.1:4321/healthz)" = ok ] && break
    sleep 0.5
  done
  [ "$(curl -s -m 5 http://127.0.0.1:4321/healthz)" = ok ] || stop "The website does not start. Its messages: sudo journalctl -u website -n 30"

  echo "5/5 HTTPS"
  if [ "$(curl -s -m 15 "http://$domain/healthz" || true)" != ok ]; then
    echo "The website runs, but $domain does not lead to this server yet. Point it here at your domain seller, wait until"
    echo "http://$domain shows the website, then: sudo certbot --nginx --redirect -d $domain"
    exit 0
  fi
  echo "Let's Encrypt gives the certificate free of charge. It asks for your email address and your agreement to its terms."
  certbot --nginx --redirect -d "$domain"
  echo "Ready: https://$domain  (admin area: https://$domain/admin)"
  echo "The nightly backup stays on this server. BACKUP_GUIDE.md says how to keep a copy elsewhere."
}

main "$@"
