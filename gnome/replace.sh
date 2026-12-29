#!/usr/bin/env bash
# Installs the extension package to DIR and replaces the extension that runs
# in GNOME Shell with no logout (ADR-0017).
#
#   gnome/replace.sh ZIP [DIR]
set -euo pipefail

if [[ $# -lt 1 || $# -gt 2 || ! -f $1 ]]; then
  echo "usage: $0 ZIP [DIR]" >&2
  exit 2
fi

uuid="leike@repo.pet"
gnome_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
zip="$1"
dir="${2:-${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions}"
installed="$dir/$uuid"

gnome_extensions="gnome-extensions"
if [[ -x /usr/bin/gnome-extensions ]]; then
  gnome_extensions="/usr/bin/gnome-extensions"
fi
gdbus_bin="gdbus"
if [[ -x /usr/bin/gdbus ]]; then
  gdbus_bin="/usr/bin/gdbus"
fi

state() {
  LC_ALL=C "$gnome_extensions" info "$uuid" 2>/dev/null | sed -n 's/^ *State: //p' || true
}

wait_for_state() {
  for _ in $(seq 100); do
    [[ $(state) == "$1" ]] && return
    sleep 0.1
  done
  echo "the state of the extension is $(state), not $1" >&2
  return 1
}

shell_start() {
  local pid
  pid=$("$gdbus_bin" call --session --dest org.freedesktop.DBus \
    --object-path /org/freedesktop/DBus \
    --method org.freedesktop.DBus.GetConnectionUnixProcessID org.gnome.Shell |
    sed 's/.*uint32 \([0-9]*\).*/\1/')
  echo $(($(date +%s) - $(ps -o etimes= -p "$pid")))
}

"$gnome_dir/install.sh" "$zip" "$dir"

if [[ $(state) != ACTIVE ]]; then
  echo "The extension is not active in GNOME Shell. The new files are installed."
  echo "If the extension is new, log out and log in."
  echo "Then run: gnome-extensions enable $uuid"
  exit 0
fi

start=$(shell_start)
if [[ $(stat -c %Y "$installed/extension.js") -ge $start ]]; then
  echo "The new files are installed, but GNOME Shell started before this extension.js."
  echo "Log out and log in to use the new version."
  exit 0
fi

trap '"$gnome_extensions" enable "$uuid"' EXIT
"$gnome_extensions" disable "$uuid"
wait_for_state INACTIVE
trap - EXIT
"$gnome_extensions" enable "$uuid"
wait_for_state ACTIVE
echo "The extension is replaced."
if [[ $(stat -c %Y "$installed/metadata.json") -ge $start ]]; then
  echo "GNOME Shell reads the new metadata.json at the next login."
fi
