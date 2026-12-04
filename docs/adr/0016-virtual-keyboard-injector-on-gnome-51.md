# Virtual keyboard injector on GNOME 51

Status: accepted. This ADR changes one case of ADR-0013: key injection on GNOME 50 and later (tested on GNOME 51).

In Mutter 51, `clutter_input_method_forward_key()` creates key events with zeroed `depressed_mods`, and `meta_wayland_keyboard` reads modifier state directly from `clutter_event_get_key_state()` instead of maintaining a separate `xkb_state` updated by forwarded modifier keys. As a result, `Main.inputMethod.forward_key()` always delivers unmodified keys to Wayland clients on GNOME 51. On GNOME 50 and later, the injector falls back to a `Clutter.VirtualInputDevice` obtained via `global.stage.context.get_backend().get_default_seat()`, polling until all modifiers are released and then sending Ctrl+C/V/X (or Ctrl+Shift+C/V/X to terminals) with `notify_keyval()`, while GNOME 46 keeps the immediate `forward_key()` path of ADR-0013.

## Consequences

- On GNOME 51, the copy/paste/cut chord goes out when the user releases the shortcut's modifier keys, matching the trade-offs of ADR-0011 (release the letter before the modifier; holding the modifier with repeated presses fires once on release).
- Because `notify_keyval()` looks up keysyms in the active keymap, the letter works across keyboard layouts and does not depend on PC hardware key codes.
- GNOME 46 keeps the zero-delay `forward_key()` behaviour of ADR-0013 unchanged.

## Considered Options

- Keep `Main.inputMethod.forward_key()` with a non-zero `state` argument: Mutter 51 copies `state` only into `event->modifier_state`, not into `depressed_mods` (which `clutter_event_key_new` receives as 0 from `clutter_input_method_forward_key`), so `meta_wayland_keyboard` still sends `wl_keyboard.modifiers(0, 0, 0)`.
- Switch GNOME 46 to `Clutter.VirtualInputDevice` as well: would regress the instant key-press copy/paste/cut behaviour that ADR-0013 established on GNOME 46.
