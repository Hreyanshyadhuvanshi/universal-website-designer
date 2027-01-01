#!/bin/sh
# Sends the newest backup of the database: one line with name, time and checksum, then the file itself.
# It is the only thing a key in .ssh/authorized_keys may do (see BACKUP_GUIDE.md).
cd "$(dirname "$0")/../backups" || exit 1
# The checksum is written last, so a backup that is still being made is not taken.
sum=$(ls -t site-*.db.sha256 2>/dev/null | head -n 1)
[ -n "$sum" ] || { echo "There is no backup on the server yet." >&2; exit 1; }
file=${sum%.sha256}
echo "$file $(stat -c %Y "$file") $(cat "$sum")"
cat "$file"
