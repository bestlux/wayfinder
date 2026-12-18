/** Explicit navigation supersedes in-flight moves without cancelling queued draft edits. */
export class StepNavigation {
    host;
    #revision = 0;
    constructor(host) {
        this.host = host;
    }
    capture(stepId) {
        return { stepId, revision: this.#revision };
    }
    select(stepId) {
        this.#revision++;
        this.host.activate(stepId);
    }
    async arrow(stepId, delta) {
        // The visible button can belong to the previous pane while rendering.
        if (stepId !== this.host.activeStepId())
            return false;
        this.#revision++;
        return this.#move(this.capture(stepId), delta);
    }
    advance(selection) {
        return this.#move(selection, 1);
    }
    async #move(origin, delta) {
        const current = () => origin.revision === this.#revision && origin.stepId === this.host.activeStepId();
        if (!origin.stepId || !current())
            return false;
        const { steps } = await this.host.buildPlan();
        if (!current())
            return false;
        const index = steps.findIndex((step) => step.id === origin.stepId);
        const next = index < 0 ? undefined : steps[index + delta];
        if (!next)
            return false;
        this.select(next.id);
        return true;
    }
}
//# sourceMappingURL=step-navigation.js.map