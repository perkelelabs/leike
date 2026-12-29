#!/usr/bin/env bash
# Removes Leike for this user: takes leike@repo.pet out of enabled-extensions
# and disabled-extensions of org.gnome.shell, then removes the extension
# directory. Keeps the clipboard history in $XDG_DATA_HOME/leike.
#
# Uses /usr/bin/gjs instead of gnome-extensions uninstall: GNOME Shell 46
# ignores an extension that it did not load, and Homebrew's gsettings has no
# dconf backend.
set -euo pipefail

uuid="leike@repo.pet"
data_dir="${XDG_DATA_HOME:-$HOME/.local/share}"
dir="$data_dir/gnome-shell/extensions/$uuid"

gjs_bin="gjs"
if [[ -x /usr/bin/gjs ]]; then
  gjs_bin="/usr/bin/gjs"
fi

if command -v "$gjs_bin" >/dev/null 2>&1; then
  # shellcheck disable=SC2016 # JavaScript, not shell
  gjs_cmd=("$gjs_bin" -c '
    const {Gio} = imports.gi;
    const uuid = ARGV[0];
    if (!Gio.SettingsSchemaSource.get_default()?.lookup("org.gnome.shell", true)) {
      print("No schema org.gnome.shell: no list to change");
    } else {
      const settings = new Gio.Settings({schema_id: "org.gnome.shell"});
      let changed = false;
      for (const key of ["enabled-extensions", "disabled-extensions"]) {
        const list = settings.get_strv(key);
        if (!list.includes(uuid))
          continue;
        if (!settings.set_strv(key, list.filter(entry => entry !== uuid))) {
          printerr(`Cannot change ${key} of org.gnome.shell`);
          imports.system.exit(1);
        }
        print(`Removed ${uuid} from ${key}`);
        changed = true;
      }
      Gio.Settings.sync();
      if (!changed)
        print(`${uuid} is in no list of org.gnome.shell`);
    }' "$uuid")
  if [[ -z "${DBUS_SESSION_BUS_ADDRESS:-}" && ! -S "${XDG_RUNTIME_DIR:-/nonexistent}/bus" ]]; then
    GIO_USE_VFS=local /usr/bin/dbus-run-session --dbus-daemon=/usr/bin/dbus-daemon -- "${gjs_cmd[@]}"
  else
    "${gjs_cmd[@]}"
  fi
else
  echo "No gjs found: no list to change"
fi

if [[ -e "$dir" || -L "$dir" ]]; then
  rm -rf -- "$dir"
  echo "Removed $dir"
else
  echo "No directory $dir"
fi

echo "Kept clipboard history in $data_dir/leike"
