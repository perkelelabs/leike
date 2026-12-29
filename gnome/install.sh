#!/usr/bin/env bash
# Installs the extension package to DIR (default:
# ${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions). It does not
# enable or replace the running extension. With no arguments, it packs the zip
# first (used by the headless shell instructions in README.md).
#
#   gnome/install.sh [ZIP [DIR]]
set -euo pipefail

uuid="leike@repo.pet"
gnome_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_dir="$(dirname "$gnome_dir")"
default_dir="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions"

if [[ $# -eq 0 ]]; then
  "$gnome_dir/pack.sh"
  zip="$repo_dir/$uuid.zip"
  dir="$default_dir"
elif [[ $# -le 2 && -f $1 ]]; then
  zip="$1"
  dir="${2:-$default_dir}"
else
  echo "usage: $0 [ZIP [DIR]]" >&2
  exit 2
fi

installed="$dir/$uuid"
mkdir -p "$dir"
new="$(mktemp -d "$dir/.leike-new.XXXXXX")"
trap 'rm -rf "$new"' EXIT
chmod 0755 "$new"

# -DD: the time of each file is the time of the installation. An unchanged
# extension.js or metadata.json keeps its time, because replace.sh compares
# it with the start time of GNOME Shell.
unzip -q -DD "$zip" -d "$new"
glib-compile-schemas --strict "$new/schemas"
for file in extension.js metadata.json; do
  if cmp -s "$installed/$file" "$new/$file"; then
    touch -r "$installed/$file" "$new/$file"
  fi
done
rm -rf "$installed"
mv "$new" "$installed"
trap - EXIT
echo "Installed $uuid to $installed"
