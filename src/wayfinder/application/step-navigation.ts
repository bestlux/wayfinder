export interface StepOrigin {
  readonly stepId: string | null;
  readonly revision: number;
}

interface StepNavigationHost {
  activeStepId: () => string | null;
  buildPlan: () => Promise<{ steps: readonly { id: string }[] }>;
  activate: (stepId: string) => void;
}

/** Explicit navigation supersedes in-flight moves without cancelling queued draft edits. */
export class StepNavigation {
  #revision = 0;

  constructor(private readonly host: StepNavigationHost) {}

  capture(stepId: string | null): StepOrigin {
    return { stepId, revision: this.#revision };
  }

  select(stepId: string): void {
    this.#revision++;
    this.host.activate(stepId);
  }

  async arrow(stepId: string, delta: -1 | 1): Promise<boolean> {
    // The visible button can belong to the previous pane while rendering.
    if (stepId !== this.host.activeStepId()) return false;
    this.#revision++;
    return this.#move(this.capture(stepId), delta);
  }

  advance(selection: StepOrigin): Promise<boolean> {
    return this.#move(selection, 1);
  }

  async #move(origin: StepOrigin, delta: -1 | 1): Promise<boolean> {
    const current = () => origin.revision === this.#revision && origin.stepId === this.host.activeStepId();
    if (!origin.stepId || !current()) return false;

    const { steps } = await this.host.buildPlan();
    if (!current()) return false;
    const index = steps.findIndex((step) => step.id === origin.stepId);
    const next = index < 0 ? undefined : steps[index + delta];
    if (!next) return false;

    this.select(next.id);
    return true;
  }
}
