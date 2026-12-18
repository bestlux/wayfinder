/** A saved draft replaces the whole editing session, including events still waiting in the command queue. */
export class DraftControls {
    #revision = 0;
    #mountedRevision = 0;
    get revision() {
        return this.#revision;
    }
    get pending() {
        return this.#mountedRevision !== this.#revision;
    }
    retire(root) {
        this.#revision++;
        // Keep the Foundry window header available for Close, even if the replacement fails.
        // Foundry unwraps the root template into .window-content. Only its children are replaced.
        if (root) {
            for (const pane of root.querySelectorAll(".window-content > *, .wayfinder-shell")) {
                pane.inert = true;
            }
        }
    }
    mounted(revision) {
        if (revision === this.#revision)
            this.#mountedRevision = revision;
    }
    capture(control) {
        return !this.pending && control?.isConnected ? this.#revision : null;
    }
}
//# sourceMappingURL=draft-controls.js.map