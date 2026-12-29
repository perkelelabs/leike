#!/usr/bin/env bash
# Packs the zip, installs it over the installed extension, and replaces the
# running extension in GNOME Shell with no logout (ADR-0017).
set -euo pipefail

uuid="leike@repo.pet"
gnome_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_dir="$(dirname "$gnome_dir")"

"$gnome_dir/pack.sh"
"$gnome_dir/replace.sh" "$repo_dir/$uuid.zip"
