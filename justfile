# Recipes run in bash whatever the caller's shell is (zsh does not split unquoted words), and
# get their arguments unchanged as "$@".
set shell := ["bash", "-euo", "pipefail", "-c"]
set positional-arguments

uuid := "leike@repo.pet"
extensions := data_directory() / "gnome-shell/extensions"

# List the recipes.
[private]
default:
    @just --list

# Build core and the GNOME Shell extension into gnome/dist/.
build:
    npm run build

# Run the unit tests and the GJS tests.
test:
    npm test

# Build and write the release package leike@repo.pet.zip.
pack:
    npm run pack

# Build, install the extension for this user, and replace the running extension with no logout.
install: pack
    gnome/replace.sh "{{uuid}}.zip" "{{extensions}}"

# Disable and remove the installed extension for this user. Keeps the clipboard history.
uninstall:
    gnome/uninstall.sh

# Open the preferences window from gnome/dist/ with your real settings.
prefs:
    npm run prefs

# Open the preferences window from gnome/dist/ with temporary settings.
prefs-sandbox:
    npm run prefs-sandbox

# Make a draft GitHub release at HEAD, for example `just release patch` or `just release v1.2.3 --dry-run`.
release *args:
    bin/release-github "$@"

# Remove build outputs and the release package.
clean:
    rm -rf core/dist gnome/dist gnome/build gnome/coverage "{{uuid}}.zip"
