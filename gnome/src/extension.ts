// GNOME Shell imports a module one time in a session, by its path (ADR-0017).
// Thus this file only imports the bundle that code-file names (esbuild.mjs).
// A disable and an enable then start a new version of Leike with no logout.
// A new version of this file needs a new login.
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

interface LeikeInstance {
  store: unknown;
  clipboard: unknown;
  injector: unknown;
  popup: unknown;
  enable(): void;
  disable(): void;
  openHistory(): void;
}

interface LeikeModule {
  Leike: new (extension: Extension) => LeikeInstance;
}

export default class LeikeExtension extends Extension {
  private token: object | null = null;
  private leike: LeikeInstance | null = null;

  get store(): unknown {
    return this.leike?.store ?? null;
  }

  get clipboard(): unknown {
    return this.leike?.clipboard ?? null;
  }

  get injector(): unknown {
    return this.leike?.injector ?? null;
  }

  get popup(): unknown {
    return this.leike?.popup ?? null;
  }

  // An error in enable() would set the state ERROR, and then GNOME Shell does
  // no disable and no enable before the next login. Thus the error goes to the
  // log, and the next `just install` can repair it.
  override enable(): void {
    const token = {};
    this.token = token;
    void this.start(token);
  }

  override disable(): void {
    this.token = null;
    this.leike?.disable();
    this.leike = null;
  }

  openHistory(): void {
    this.leike?.openHistory();
  }

  private async start(token: object): Promise<void> {
    try {
      const { Leike } = await this.importCode();
      // A disable came before the end of the import.
      if (this.token !== token) {
        return;
      }
      const leike = new Leike(this);
      leike.enable();
      this.leike = leike;
    } catch (error) {
      const detail = error instanceof Error && error.stack ? `${error.message}\n${error.stack}` : String(error);
      console.error(`Leike: cannot start: ${detail}`);
    }
  }

  private async importCode(): Promise<LeikeModule> {
    const bytes = await new Promise<Uint8Array>((resolve, reject) => {
      this.dir.get_child('code-file').load_contents_async(null, (file, result) => {
        try {
          if (!file) {
            reject(new Error('code-file handle is missing'));
            return;
          }
          const [, contents] = file.load_contents_finish(result);
          resolve(contents);
        } catch (error) {
          reject(error);
        }
      });
    });
    const name = new TextDecoder().decode(bytes).trim();
    if (!name || name.includes('/')) {
      throw new Error(`Invalid code-file entry: ${JSON.stringify(name)}`);
    }
    return (await import(this.dir.get_child(name).get_uri())) as LeikeModule;
  }
}
