#!/usr/bin/env bash
# Puts another version of the website in place of the running one. The data, the settings (.env) and
# the backups stay. When the other version does not start, the one before comes back by itself.
#   sudo bash website-source/deploy/update.sh website-source [name]
# First argument: the folder of the version to use. Name: service, user and folder under /srv ("website").
set -euo pipefail
umask 077

main() {
  # Not "local": back() needs these after main has ended.
  state=building
  [ $# -ge 1 ] || { echo "Use: sudo bash website-source/deploy/update.sh FOLDER [NAME]" >&2; exit 1; }
  from=$(realpath "$1"); name=${2:-website}
  base=/srv/$name; live=$base/website-source; next=$base/next; previous=$base/previous
  as() { (cd "$1" && shift && sudo -u "$name" -H "$@"); }
  stop() { echo "$1" >&2; exit 1; }
  setting() { sed -n "s/^$1=//p" "$live/.env" | tail -n 1 | tr -d "\"'\r "; }

  [ "$(id -u)" = 0 ] || stop "Start this with sudo."
  [ -f "$from/content/site.json" ] || stop "$from is not a website-source folder."
  [ -f "$live/.env" ] && [ -d "$live/data" ] || stop "There is no website with .env and data in $live."
  [ "$from" != "$live" ] && [ "$from" != "$next" ] || stop "Give the folder of the other version, not of the running one."
  case "$(setting DATABASE_FILE)" in "" | data/*) ;; *) stop "This works only when DATABASE_FILE in .env is empty or begins with data/." ;; esac
  port=$(setting PORT); port=${port:-4321}

  # Waits at most 30 seconds for the website; a home page that is broken ends the wait at once.
  answers() {
    for _ in $(seq 60); do
      node -e 'const u = "http://127.0.0.1:" + process.argv[1]; Promise.all(["/healthz", "/"].map((p) => fetch(u + p, { redirect: "manual" }))).then((r) => process.exit(r.every((x) => x.status < 400) ? 0 : 2), () => process.exit(1))' "$port" && return 0
      [ $? = 1 ] || return 1
      sleep 0.5
    done
    return 1
  }
  back() {
    code=$?
    trap - EXIT
    trap "" HUP INT TERM # not to be stopped halfway, also when the connection to the server is lost
    set +e
    if [ "$state" = swapping ]; then
      echo "The other version did not work. Putting the version before back; its data was not touched." >&2
      journalctl -u "$name" -n 15 --no-pager -o cat >&2
      systemctl stop "$name"
      if [ -d "$previous" ]; then
        [ -d "$live/backups" ] && mv "$live/backups" "$previous/backups"
        rm -rf "$base/failed"
        [ -d "$live" ] && mv "$live" "$base/failed"
        mv "$previous" "$live"
      fi
      [ -d "$next/backups" ] && mv "$next/backups" "$live/backups"
      systemctl start "$name"
      answers && echo "The version before is running again. The one that failed is in $base/failed." >&2 || echo "The version before does not answer either: sudo journalctl -u $name" >&2
    else
      echo "The other version could not be prepared. The running website was not changed." >&2
    fi
    rm -rf "$next"
    exit $((code ? code : 1))
  }
  trap back EXIT

  echo "Preparing the other version. The website keeps running."
  rm -rf "$next"
  cp -r "$from" "$next"
  rm -rf "$next"/{data,backups,node_modules,dist}
  cp "$live/.env" "$next/.env"
  chown -R "$name:" "$next"
  chmod 600 "$next/.env"
  as "$next" npm ci --no-audit --no-fund
  as "$next" npm run build
  # Rehearsal on a copy of the database, before the website is stopped.
  as "$next" mkdir -m 700 data
  copy=backups/site-$(date +%Y-%m-%dT%H-%M-%S)-before-update.db
  as "$live" node --import tsx src/kit/server/cli.ts backup --to "$copy"
  cp -p "$live/$copy" "$next/data/rehearsal.db"
  as "$next" env DATABASE_FILE=data/rehearsal.db npm run migrate
  rm -rf "$next/data"

  echo "Changing over."
  rm -rf "$previous" # from here on this folder exists only when the running version was moved there
  state=swapping
  systemctl stop "$name"
  cp -a "$live/data" "$next/data"
  mv "$live/backups" "$next/backups"
  mv "$live" "$previous"
  mv "$next" "$live"
  as "$live" npm run migrate
  systemctl start "$name"
  answers
  trap - EXIT
  echo "The other version is running. The version before, with its data as it was, is in $previous."
  journalctl -u "$name" -n 5 --no-pager -o cat
}

main "$@"
