import Clutter from 'gi://Clutter';
import St from 'gi://St';
import * as Config from 'resource:///org/gnome/shell/misc/config.js';

type BoxLayoutVerticalProps = Partial<St.BoxLayout.ConstructorProps> & { orientation?: Clutter.Orientation };

interface ClickGestureInstance {
  connect(signal: 'recognize', callback: () => void): number;
}

interface KeyControllerInstance {
  connect(signal: 'key-press', callback: () => boolean): number;
  get_key(): [number, number, number];
  get_state(): [number, number, number, number];
}

interface Clutter51Extras {
  ClickGesture?: new (props: { required_button: number }) => ClickGestureInstance;
  KeyController?: new () => KeyControllerInstance;
  GrabState?: { KEYBOARD: number };
}

interface StageWithContext {
  context?: { get_backend(): Clutter.Backend };
}

const shellMajor = Number(Config.PACKAGE_VERSION.split('.')[0]);

/**
 * GNOME 48 replaced St.BoxLayout.vertical with orientation and GNOME 51 removed vertical.
 */
export function verticalBoxProps(): BoxLayoutVerticalProps {
  if ('orientation' in St.BoxLayout.prototype) {
    return { orientation: Clutter.Orientation.VERTICAL };
  }
  return { vertical: true };
}

/**
 * GNOME 49 replaced Clutter.ClickAction with Clutter.ClickGesture and GNOME 51 removed ClickAction.
 */
export function addPrimaryClick(actor: Clutter.Actor, onClick: () => void): void {
  const { ClickGesture } = Clutter as unknown as Clutter51Extras;
  if (ClickGesture) {
    const click = new ClickGesture({ required_button: Clutter.BUTTON_PRIMARY });
    click.connect('recognize', onClick);
    actor.add_action(click as unknown as Clutter.Action);
    return;
  }
  const click = new Clutter.ClickAction();
  click.connect('clicked', () => {
    if (click.get_button() === Clutter.BUTTON_PRIMARY) {
      onClick();
    }
  });
  actor.add_action(click);
}

/**
 * GNOME 51 handles Clutter.Text keys through Clutter.KeyController before key-press-event fires.
 */
export function onKeyPress(actor: Clutter.Actor, handler: (symbol: number, modifiers: number) => boolean): void {
  const { KeyController } = Clutter as unknown as Clutter51Extras;
  if (KeyController) {
    const controller = new KeyController();
    controller.connect('key-press', () => {
      const [, symbol] = controller.get_key();
      const [, pressed, latched, locked] = controller.get_state();
      return handler(symbol, pressed | latched | locked);
    });
    actor.add_action(controller as unknown as Clutter.Action);
    return;
  }
  actor.connect('key-press-event', (_actor, event: Clutter.Event) => handler(event.get_key_symbol(), event.get_state()));
}

/**
 * GNOME 50 removed Clutter.GrabState and Clutter.Grab.get_seat_state() when X11 support was dropped;
 * Wayland modal grabs always hold the keyboard.
 */
export function hasKeyboardGrab(grab: Clutter.Grab): boolean {
  const { GrabState } = Clutter as unknown as Clutter51Extras;
  if (!GrabState) {
    return true;
  }
  return (grab.get_seat_state() & GrabState.KEYBOARD) !== 0;
}

/**
 * GNOME 48 removed Clutter.get_default_backend() in favor of global.stage.context.get_backend().
 */
export function getDefaultSeat(): Clutter.Seat {
  const backend = (global.stage as unknown as StageWithContext).context?.get_backend() ?? Clutter.get_default_backend();
  return backend.get_default_seat();
}

/**
 * On GNOME 51, Main.inputMethod.forward_key() zeroes depressed_mods so Wayland clients
 * receive unmodified keys; use a Clutter virtual keyboard instead (ADR-0016).
 */
export function usesVirtualKeyboardInjector(): boolean {
  return Number.isFinite(shellMajor) && shellMajor >= 50;
}
