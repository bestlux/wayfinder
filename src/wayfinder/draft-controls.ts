/** A saved draft replaces the whole editing session, including events still waiting in the command queue. */
export class DraftControls {
  #revision = 0;
  #mountedRevision = 0;

  get revision(): number {
    return this.#revision;
  }

  get pending(): boolean {
    return this.#mountedRevision !== this.#revision;
  }

  retire(root: HTMLElement | null): void {
    this.#revision++;
    // Keep the Foundry window header available for Close, even if the replacement fails.
    const shell = root?.querySelector<HTMLElement>(".wayfinder-shell");
    if (shell) shell.inert = true;
  }

  mounted(revision: number): void {
    if (revision === this.#revision) this.#mountedRevision = revision;
  }

  capture(control: HTMLElement | null): number | null {
    return !this.pending && control?.isConnected ? this.#revision : null;
  }
}
