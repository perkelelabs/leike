# Leike

Leike keeps a history of your clipboard on GNOME. It has the look and the flow of the clipboard history in [Raycast](https://www.raycast.com/) and [Alfred](https://www.alfredapp.com/). Leike is Finnish for a clip.

Design goal is to be fast and to stay out of the way. Super+C, Super+V and Super+X copy, paste and cut in each application, also in a terminal. The history keeps text and images, and it stays after you log out. One shortcut opens the history: type to filter, move with the arrow keys and press Enter.

## Screenshots

![The Leike history popup](docs/screenshots/popup.png)

The history popup shows the search entry and the type filter on top, the entries by day on the left, and the preview with the Information table on the right. The popup is 1152 × 840 pixels on each monitor. A smaller monitor limits it.

## Default shortcuts

| Action        | Shortcut                                        | Sent to app / terminal                |
|---------------|-------------------------------------------------|---------------------------------------|
| Copy          | Super+C                                         | Ctrl+C / Ctrl+Shift+C                 |
| Paste         | Super+V                                         | Ctrl+V / Ctrl+Shift+V (image: Ctrl+V) |
| Cut           | Super+X                                         | Ctrl+X / Ctrl+Shift+X                 |
| Open history  | Super+AltGr+C (`<Super><Mod5>c`), Super+Alt+C   | opens the popup                       |

In the popup: Up and Down move, Page Up and Page Down move by 10, Enter copies the entry and pastes it into the window that had the focus, Shift+Enter only copies, Delete removes the entry when the cursor is at the end of the search text, Ctrl+P pins or unpins the entry, Ctrl+, (comma) opens the preferences window, Tab and Shift+Tab cycle the type filter, Escape closes. Typing filters the list, see [Search](#search). A pointer move selects the row, a click on a row copies and pastes it as Enter does, a click outside the popup closes it, a drag on the popup background moves the popup, and the gear button in the top right corner opens the preferences window.

Leike sends Ctrl+Shift+C, V and X to a terminal and Ctrl+C, V and X to other windows. The WM_CLASS of the focused window selects the keys. The default terminal list is in the setting `terminal-wm-classes`: org.gnome.Terminal, gnome-terminal-server, org.gnome.Ptyxis, org.gnome.Console, Alacritty, kitty, foot, org.wezfurlong.wezterm, com.mitchellh.ghostty, Terminator, Tilix and com.perkelelabs.PyTTY.

One exception: when the clipboard has an image, paste sends Ctrl+V also to a terminal. The paste of a terminal gives only text, so Ctrl+Shift+V does nothing with an image. A program in the terminal that accepts images reads the image from the clipboard when it gets Ctrl+V. Other programs do their own Ctrl+V action: Bash and Zsh start a quoted insert, where the next key goes into the command line as it is, and Vim starts a visual block. Leike has no setting for this. A spreadsheet cell that also offers a picture of its text is a text paste. See `docs/adr/0015-image-paste-into-a-terminal-sends-ctrl-v.md`.

GNOME 46 binds Super+V to the notification list. The preferences window shows the conflict and can remove the GNOME binding.

## Search

The search ignores the case of letters. It finds a text that contains the query. It also finds a text that has the characters of the query in the same order with small gaps between them, so `claw` finds `claude --allow`. These characters must be near each other: all of them are in a part of the text that is at most 6 times as long as the query, and in the first 4096 characters of the text. A long text that has the query characters far apart does not match.

While the search has a query, the best match is at the top, under the header "Best matches", and the list has no day headers. The order is:

1. A text that contains the query.
2. An entry whose application name contains the query. This is how an image matches.
3. A text that has the query characters with gaps.

In each group, a match at the start of the text or at the start of a word comes first. In the third group, a match with fewer and shorter gaps comes first, and a match near the start of the text comes before a match far into the text. Of two equal matches, the newer entry comes first. A pinned entry has no special place in the results. With an empty search, the list shows all entries, newest first, by day. The type filter also applies during a search. The search does not show which characters matched.

## Install manually the release zip

Node.js is not needed at runtime as GNOME Shell runs the extension.

1. Download `leike@repo.pet.zip` from the [latest GitHub release](https://github.com/pre/leike/releases/latest), or build it from source:

   ```sh
   npm install
   npm run pack   # writes leike@repo.pet.zip
   ```

2. Install Leike as a GNOME extension. Use `--force` to replace an installed version:

   ```sh
   gnome-extensions install --force leike@repo.pet.zip
   ```

3. Log out and log in again. On Wayland, GNOME Shell loads new extension code only at login.
4. Enable the extension:

   ```sh
   gnome-extensions enable leike@repo.pet
   ```

5. At the first enable, Leike opens its preferences window. On the Shortcuts page, click the red sign on the Paste row and then **Remove from GNOME**. GNOME then shows the notification list with Super+M only, and Super+V pastes. You can also do this in a terminal:

   ```sh
   gsettings set org.gnome.shell.keybindings toggle-message-tray "['<Super>m']"
   ```

To open the preferences window again, use the gear button or Ctrl+, in the history popup, the Extensions application or `gnome-extensions prefs leike@repo.pet`.

## Settings

The preferences window has three pages:

- **Shortcuts**: the shortcuts for copy, paste, cut and open history. Each row shows a conflict with a GNOME shortcut. Open history has two shortcuts by default. The capture dialog stores Super+AltGr+C as `<Super><Mod5>c`.
- **History**: the limits and the Clear history button.
  - Maximum number of entries, 500 by default. When the history is full, Leike removes the oldest entry that is not pinned.
  - Maximum image size in MiB, 10 by default. Leike does not keep a larger image.
  - Maximum text size in KiB, 1024 by default. Leike does not keep a larger text. A large text makes each save and each load of the history slow.
  - Clear history removes all entries and images, also the pinned entries.
- **Applications**: the terminal list (`terminal-wm-classes`) and the blocked applications (`blocklist-wm-classes`). To see the WM_CLASS of a window, press Alt+F2, type `lg`, press Enter and open the Windows tab.

The bottom of each page shows the version: `Leike v1.2.3` for a release, or `Leike git-<commit>` for a local build. The release workflow writes the release version to `version-name` in `metadata.json`. In a local build, `gnome/esbuild.mjs` writes `git-<commit>` there.

## How it works

Wayland has no command that tells an application to copy or paste. So Leike sends Ctrl+C, or Ctrl+Shift+C to a terminal. On GNOME 46, when you press Super+C, Super is still down, and an application does not copy on Super+Ctrl+C. GNOME Shell keeps one modifier state for its own shortcuts and one for the application. Leike sends its keys as input method keys, and these change only the state of the application: a Super release, then Ctrl+C, then a Super press. The application copies at the key press, and Super stays down for the next shortcut. Super held with V pressed three times pastes three times, and Super held with C and then V copies and pastes. See `docs/adr/0013-copy-paste-cut-send-forwarded-keys-at-the-key-press.md`. On GNOME 51, Mutter no longer derives Wayland modifier state from forwarded input method keys, so Leike waits until the shortcut's modifiers are released and sends the chord through a Clutter virtual keyboard (release the letter before the modifier). See `docs/adr/0016-virtual-keyboard-injector-on-gnome-51.md`.

Known limits:

- This works in a Wayland session.
- A copy, paste or cut shortcut can use Shift, Ctrl, Alt and Super. A shortcut with AltGr does not work.
- Leike sends the key codes of a PC keyboard for Ctrl and Shift. An XKB option that moves the left Ctrl or the left Shift key, for example Swap Ctrl and Caps Lock, breaks the keys.
- The letter is correct on each layout when the shortcut uses the letter of its action, as Super+V does for paste. Paste from the popup with Enter or a click, and a shortcut with a different key, send the key at the QWERTY position of the letter.

Leike watches the clipboard in GNOME Shell. It keeps text, images (PNG), links, colors and file lists. When you copy content that is already in the history, the entry moves to the top. Leike does not add the changes that it makes itself.

## Privacy

- Leike does not keep a clipboard change that offers the mime type `x-kde-passwordManagerHint`. KeePassXC, the Bitwarden desktop application and `wl-copy --sensitive` set this type when they copy a password. Leike checks the type before it reads the content.
- Leike does not keep a change from an application whose WM_CLASS is in the blocked applications list. Add a password manager that does not set `x-kde-passwordManagerHint` to this list.
- The history is not encrypted. The files have mode 0600 and the directories 0700, so only your user can read them.
- The history stays on your computer. Leike does not use the network.

## Data location

The history is in `~/.local/share/leike/` (`$XDG_DATA_HOME/leike/` when `XDG_DATA_HOME` is set):

- `history.json`: the entries. Leike writes it atomically, with a temporary file and a rename.
- `images/<id>.png`: one file for each image entry.

When `history.json` is not valid, Leike moves it to `history.json.broken-<time>` and starts with an empty history. To remove all history, use Clear history in the preferences window, or delete the directory. Clear history also deletes the `history.json.broken-<time>` files.

## Build from source

You need Node.js 22.18 or later, npm, `glib-compile-schemas`, `gjs`, `zip` and `unzip`. The tests of the GNOME layer run TypeScript files with Node.js directly, and Node.js does that with no flag from version 22.18.

With [`just`](https://github.com/casey/just) (`just` lists all recipes):

```sh
npm install
just build          # core with tsc, extension with esbuild, to gnome/dist/
just test           # unit tests and the GJS tests
just pack           # writes leike@repo.pet.zip
just install        # packs, installs and replaces the running extension with no logout
just uninstall      # disables and removes the extension; keeps ~/.local/share/leike
```

The same build, test, pack, reload and preferences tasks also run with npm:

```sh
npm install
npm run build       # core with tsc, extension with esbuild, to gnome/dist/
npm test            # unit tests and the GJS tests
npm run pack        # writes leike@repo.pet.zip
npm run reload      # packs, installs and replaces the running extension with no logout
```

`just install` (and `npm run reload`) installs the package for the current user and, when the extension is active, disables and enables it so GNOME Shell loads the new bundle, schema and stylesheet with no logout (see `docs/adr/0017-hot-replace-extension-code-with-hashed-bundle.md`). The first install, and any change to the thin loader `extension.js`, still require a logout and login; the command tells you when a logout is needed. GNOME Shell reads `metadata.json` at the next login.

### Build with Docker

To install dependencies, build, test and pack without installing Node.js, `gjs`, `glib-compile-schemas` or `zip` on the host, run the commands through `bin/docker` (works with Docker and Podman):

```sh
bin/docker npm ci
bin/docker npm run build
bin/docker npm test
bin/docker npm run pack
```

`bin/docker` builds the image from `Dockerfile` on first use. Pass `--rebuild` to rebuild the image.

### Test coverage

```sh
npm run test:coverage --workspace core
npm run test:coverage --workspace gnome
```

The number for the core covers `core/src`. The number for the GNOME layer covers only the modules of `gnome/src` that Node.js can load, which are the modules with no GNOME import. Below its report, the run lists the files that it does not measure. Of these files, `store.ts` and `clear-history.ts` run in the GJS tests (`gnome/test/gjs-*.js`) with no measurement of the coverage. The other files need GNOME Shell or GTK: the extension, the watcher, the clipboard, the injector, the keybindings, the popup and the preferences window. They have no automated test. Test them in a headless shell, as the next section shows.

### Test in a headless shell

On Wayland, GNOME Shell loads new extension code only at login. Do not test Leike in a nested shell (`gnome-shell --nested`). On GNOME 46 a virtual keyboard in a nested shell sends its keys through the Xwayland of your session, so the keys of a test can go to your real windows. Use a headless shell with its own data, config and runtime directories. See `docs/adr/0012-sandbox-tests-in-a-headless-shell.md`.

```sh
sandbox=$HOME/tmp/leike-sandbox
export XDG_DATA_HOME=$sandbox/data XDG_CONFIG_HOME=$sandbox/config
export XDG_CACHE_HOME=$sandbox/cache XDG_STATE_HOME=$sandbox/state
export XDG_RUNTIME_DIR=$sandbox/run XDG_SESSION_ID=leike-sandbox-none
export GSETTINGS_BACKEND=keyfile GNOME_SHELL_SESSION_MODE=user
unset DISPLAY WAYLAND_DISPLAY DBUS_SESSION_BUS_ADDRESS SESSION_MANAGER
mkdir -p "$XDG_RUNTIME_DIR" "$XDG_CONFIG_HOME/glib-2.0/settings" && chmod 700 "$XDG_RUNTIME_DIR"
cat > "$XDG_CONFIG_HOME/glib-2.0/settings/keyfile" <<'EOF'
[org/gnome/shell]
enabled-extensions=['leike@repo.pet']
disable-user-extensions=false

[org/gnome/desktop/screensaver]
lock-enabled=false
EOF
gnome/install.sh
dbus-run-session -- gnome-shell --headless --wayland --no-x11 --sm-disable \
  --mode=user --virtual-monitor 1280x800 --wayland-display=leike-sandbox-0
```

Omit `--sm-disable` on GNOME 51, where the flag was removed.

`XDG_SESSION_ID` keeps the headless shell away from the logind session of your real session. The headless shell has no window. Start applications in the same environment with `WAYLAND_DISPLAY=leike-sandbox-0`, and read the log in the terminal. Stop the shell with Ctrl+C.

### Preview the preferences window

```sh
just prefs                    # uses your real settings (or: npm run prefs)
just prefs-sandbox            # uses temporary settings (or: npm run prefs-sandbox)
```

`gnome/prefs-dev.sh` builds `gnome/dist` and opens `gnome/dist/prefs.js` with `gnome/test/prefs-launcher.js`. The window uses the schema in `gnome/dist/schemas`, not the installed schema.

## Publish a release

```sh
just release v1.2.3          # or major, minor or patch (or: bin/release-github ...)
```

The script makes a draft GitHub release at HEAD, with notes from the conventional commits since the previous `v*` tag. Then it starts `.github/workflows/release.yml`. The workflow runs the tests, writes the version to `version-name` in `metadata.json`, packs `leike@repo.pet.zip` and attaches the zip to the draft. When the build is done, the script opens the draft. Examine the draft and press **Publish release**. Publishing creates the git tag. Then upload the same zip at https://extensions.gnome.org/upload/.

The workflow needs the repository secret `RELEASE_BOT_TOKEN`, a token that can upload release assets. The default `GITHUB_TOKEN` of the workflow is read-only. Use `bin/release-github v1.2.3 --dry-run` to see the notes without a change on GitHub.

## Repository layout

- `core/`: the clipboard history data transforms, with no GNOME imports. A KDE, Windows or macOS front end can use the same core.
- `gnome/`: the GNOME Shell extension, the schema in `gnome/schemas/` and the build and install scripts.
- `justfile`: task runner entry points for build, test, pack, install, uninstall, preferences and release.
- `bin/docker` and `Dockerfile`: container build and test runner, see Build with Docker.
- `bin/release-github` and `.github/workflows/release.yml`: the release, see Publish a release.
- `docs/adr/`: the architecture decisions. Read them before you change the architecture.

## License

MIT, see `LICENSE`.
