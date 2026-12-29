# Hot-replace extension code with a content-hashed bundle

Status: accepted.

On Wayland, GNOME Shell caches each ES module by its URI for the full session, so disabling and enabling an extension normally runs the old `extension.js` until the next login. Leike splits the GNOME Shell entry point into a thin static loader (`extension.js`) and a content-hashed runtime bundle (`leike-<hash>.js`) named in `code-file`, so `just install` replaces the running extension code with no logout.

## Decision

- `gnome/src/extension.ts` compiles to a thin `dist/extension.js` with no imports from the rest of the codebase. On `enable()`, it reads `code-file` asynchronously and dynamically imports `leike-<hash>.js` from `this.dir`.
- `gnome/src/leike.ts` holds the extension logic and compiles to `dist/leike-<hash>.js`, where `<hash>` is the first 12 hex characters of the SHA-256 digest of the bundle. `gnome/esbuild.mjs` writes the filename to `dist/code-file`.
- `LeikeExtension.enable()` catches errors and logs them instead of throwing, so GNOME Shell does not place the extension in the `ERROR` state (which blocks disable and enable until the next login) and a subsequent `just install` can repair a broken build.
- `gnome/install.sh` preserves the mtime of an unchanged `extension.js` and `metadata.json`. `gnome/replace.sh` compares the mtime of `extension.js` against the start time of GNOME Shell and disables and enables the extension only when the shell already runs the current loader.

## Considered Options

- **Require a logout on every code change**: Rejected because developing and installing updates to a daily-use clipboard manager becomes slow and disruptive.
- **Pass a query string to `import('./leike.js?v=...')`**: Rejected in favor of distinct content-hashed filenames (`leike-<hash>.js`) so each installed bundle is self-contained on disk and matches the pattern used in sibling GNOME Shell extensions.

## Consequences

- The first install of the thin loader, and any later change to `gnome/src/extension.ts`, still require a logout and login before GNOME Shell loads the new loader. `gnome/replace.sh` detects this and tells the user.
- GNOME Shell reads `metadata.json` only at login, so `version-name` shown by GNOME Shell stays on the previous value until the next login.
- Previous `leike-<hash>.js` modules stay in GNOME Shell's JS engine memory until logout, though their instances are destroyed on `disable()`.
- `enable()` starts `Leike` asynchronously after reading `code-file` and importing the bundle. A `disable()` that arrives before the import finishes cancels startup with a token check.
