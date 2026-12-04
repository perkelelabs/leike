import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { keysFor, type ClipboardAction, type ClipboardContent } from '@leike/core';
import { keyCode, keySequence, virtualKeySequence, type KeyEvent, type Modifier, type PressedKey } from './key-sequence.ts';
import { getDefaultSeat, usesVirtualKeyboardInjector } from './shell-compat.ts';

const M = Clutter.ModifierType;
const heldModifiers =
  M.SHIFT_MASK | M.CONTROL_MASK | M.MOD1_MASK | M.MOD3_MASK | M.MOD4_MASK | M.MOD5_MASK | M.SUPER_MASK | M.HYPER_MASK | M.META_MASK;
const giveUpMs = 2000;
const modifierMasks: ReadonlyArray<[Modifier, number]> = [
  ['Shift', M.SHIFT_MASK],
  ['Control', M.CONTROL_MASK],
  ['Alt', M.MOD1_MASK],
  ['Super', M.MOD4_MASK],
];

const pollMs = 5;

// GNOME Terminal ignores Ctrl+Shift+V in the first milliseconds after it gets the focus and a new clipboard content.
const refocusDelayMs = 50;

function modifiersIn(mask: number): Modifier[] {
  return modifierMasks.filter(([, bit]) => (mask & bit) !== 0).map(([modifier]) => modifier);
}

/** The key press that started an action, and the modifiers that were down at that press. */
interface KeyPress extends PressedKey {
  modifiers: Modifier[];
}

/** The data is a copy, because sendAfterRefocus uses it after the handler of the event. */
function currentKeyPress(): KeyPress | null {
  const event = Clutter.get_current_event();
  if (event?.type() !== Clutter.EventType.KEY_PRESS) {
    return null;
  }
  return { modifiers: modifiersIn(event.get_state()), unicode: event.get_key_unicode(), code: event.get_key_code() };
}

/**
 * forward_key does nothing when the input method has no focus, and a window
 * without a text field gives it none. This focus stands in while the keys go
 * out. The input method can call these functions, so they must exist.
 */
class StandInFocus extends Clutter.InputFocus {
  static {
    // The cast is for the type packages only: Clutter and GObject come with different copies of the GObject types.
    GObject.registerClass({ GTypeName: 'LeikeStandInFocus' }, this as never);
  }

  override vfunc_request_surrounding(): void {}
  override vfunc_delete_surrounding(): void {}
  override vfunc_commit_text(): void {}
  override vfunc_set_preedit_text(): void {}
}

/**
 * Sends Ctrl+C/V/X, or Ctrl+Shift+C/V/X to a terminal, to the focused window.
 * A terminal also gets Ctrl+V for an image paste, see keysFor.
 *
 * On GNOME 46, the keys go out at the key press as input method keys
 * (forward_key, ADR-0013). On GNOME 51, forward_key zeroes depressed_mods so
 * Wayland clients receive unmodified keys; the injector instead waits for the
 * user to release all modifiers and sends the chord through a Clutter virtual
 * keyboard (ADR-0016).
 */
export class Injector {
  /** The modifiers whose left key the application has from a restore (ADR-0013). */
  private restored: Modifier[] = [];
  private virtualDevice: Clutter.VirtualInputDevice | null = null;
  private pollSourceId = 0;
  private refocusSourceId = 0;

  /** The injector calls clipboardContent when the keys go out, so it sees the entry that the popup put on the clipboard. */
  constructor(
    private readonly terminalWmClasses: () => readonly string[],
    private readonly clipboardContent: () => ClipboardContent,
  ) {
    if (usesVirtualKeyboardInjector()) {
      this.virtualDevice = getDefaultSeat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    }
  }

  /** Call it in the handler of the key press of a shortcut. */
  send(action: ClipboardAction): void {
    if (this.virtualDevice !== null) {
      this.sendVirtual(action);
      return;
    }
    this.forwardChord(action, currentKeyPress());
  }

  /**
   * For the popup: call it in the key press or click handler, after Main.popModal.
   * The window gets the focus and the new clipboard content at that moment,
   * so the keys go out a moment later.
   */
  sendAfterRefocus(action: ClipboardAction): void {
    if (this.virtualDevice !== null) {
      this.cancelTimers();
      this.refocusSourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, refocusDelayMs, () => {
        this.refocusSourceId = 0;
        this.sendVirtual(action);
        return GLib.SOURCE_REMOVE;
      });
      return;
    }
    const pressed = currentKeyPress();
    this.removeRefocusSource();
    this.refocusSourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, refocusDelayMs, () => {
      this.refocusSourceId = 0;
      this.forwardChord(action, pressed);
      return GLib.SOURCE_REMOVE;
    });
  }

  destroy(): void {
    this.cancelTimers();
    if (this.virtualDevice !== null) {
      this.virtualDevice = null;
      return;
    }
    this.releaseRestored(this.restored);
  }

  private cancelTimers(): void {
    this.removeRefocusSource();
    if (this.pollSourceId !== 0) {
      GLib.source_remove(this.pollSourceId);
      this.pollSourceId = 0;
    }
  }

  private sendVirtual(action: ClipboardAction): void {
    this.cancelTimers();
    if (this.trySendVirtual(action)) {
      return;
    }
    const start = GLib.get_monotonic_time();
    this.pollSourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, pollMs, () => {
      if (this.trySendVirtual(action)) {
        this.pollSourceId = 0;
        return GLib.SOURCE_REMOVE;
      }
      if (GLib.get_monotonic_time() - start > giveUpMs * 1000) {
        console.warn(`Leike: did not send ${action}, a modifier key was still down after ${giveUpMs} ms`);
        this.pollSourceId = 0;
        return GLib.SOURCE_REMOVE;
      }
      return GLib.SOURCE_CONTINUE;
    });
  }

  private trySendVirtual(action: ClipboardAction): boolean {
    if (this.virtualDevice === null || (global.get_pointer()[2] & heldModifiers) !== 0) {
      return false;
    }
    const wmClass = global.display.focus_window?.get_wm_class() ?? null;
    const chord = keysFor(action, wmClass, this.terminalWmClasses(), this.clipboardContent());
    let time = GLib.get_monotonic_time();
    for (const [name, pressed] of virtualKeySequence(chord)) {
      this.virtualDevice.notify_keyval(time++, Clutter[`KEY_${name}`], pressed ? Clutter.KeyState.PRESSED : Clutter.KeyState.RELEASED);
    }
    return true;
  }

  private removeRefocusSource(): void {
    if (this.refocusSourceId !== 0) {
      GLib.source_remove(this.refocusSourceId);
      this.refocusSourceId = 0;
    }
  }

  private forwardChord(action: ClipboardAction, pressed: KeyPress | null): void {
    const down = modifiersIn(global.get_pointer()[2]);
    // The physical release of a modifier can be in the event queue before the keys of this call.
    // So each modifier of the key press gets a release, and only those that are down now get a press.
    const held = pressed?.modifiers ?? down;
    const wmClass = global.display.focus_window?.get_wm_class() ?? null;
    const chord = keysFor(action, wmClass, this.terminalWmClasses(), this.clipboardContent());
    this.forward(keySequence(chord, held, down), pressed);

    this.restored = [...new Set([...this.restored, ...held.filter((modifier) => down.includes(modifier))])];
    this.watchRestored();
  }

  /**
   * The user can hold the right key of a modifier. Its physical release does
   * not release the left key that the application has from the restore. So
   * when a restored modifier goes up, the application gets one more release
   * of the left key.
   */
  private watchRestored(): void {
    if (this.pollSourceId !== 0 || this.restored.length === 0) {
      return;
    }
    this.pollSourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, pollMs, () => {
      const down = modifiersIn(global.get_pointer()[2]);
      this.releaseRestored(this.restored.filter((modifier) => !down.includes(modifier)));
      if (this.restored.length > 0) {
        return GLib.SOURCE_CONTINUE;
      }
      this.pollSourceId = 0;
      return GLib.SOURCE_REMOVE;
    });
  }

  private releaseRestored(modifiers: readonly Modifier[]): void {
    if (modifiers.length === 0) {
      return;
    }
    this.forward(
      modifiers.map((modifier): KeyEvent => [`${modifier}_L`, false]),
      null,
    );
    this.restored = this.restored.filter((modifier) => !modifiers.includes(modifier));
  }

  private forward(events: readonly KeyEvent[], pressed: PressedKey | null): void {
    const inputMethod = Main.inputMethod as Clutter.InputMethod & { currentFocus: Clutter.InputFocus | null };
    const standIn = inputMethod.currentFocus ? null : new StandInFocus();
    if (standIn) {
      inputMethod.focus_in(standIn);
    }
    let time = GLib.get_monotonic_time();
    for (const [name, isPress] of events) {
      inputMethod.forward_key(Clutter[`KEY_${name}`], keyCode(name, pressed), 0, time++, isPress);
    }
    // The keys are in the event queue now, so the focus is not necessary after this.
    if (standIn) {
      inputMethod.focus_out();
    }
  }
}
