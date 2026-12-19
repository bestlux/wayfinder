import type { PendingStep } from "../../types.js";
import type { WayfinderStepIssue } from "../domain/step-evaluation.js";

interface Decision {
  readonly issue: WayfinderStepIssue;
  readonly level: number | null;
}

export interface RemainingDecisions {
  readonly panelId: string;
  readonly count: number;
  readonly groups: ReadonlyMap<string, readonly Decision[]>;
  readonly first: WayfinderStepIssue | null;
}

/** Use the dependency that can invalidate a choice, even when the choice is in a different pane. */
function groupForStep(step: PendingStep | undefined): string {
  if (!step) return "Review";
  const dependency =
    step.branch?.dependsOn ??
    step.classArchetype?.selector.dependsOn ??
    step.classChoice?.dependsOn ??
    step.spellChoice?.dependsOn ??
    step.grantSelection?.dependsOn ??
    (step.kind === "pick-item" ? step.flagChoice?.dependsOn : null);
  const source =
    step.kind === "singleton-choice"
      ? step.singletonChoice.sourceItemType
      : step.kind === "pick-item"
        ? (step.grantSelection?.sourceItemType ?? step.flagChoice?.sourceItemType)
        : null;
  switch (dependency ?? source ?? step.slotKind) {
    case "ancestry":
    case "heritage":
    case "ancestry-feat":
    case "language-choice":
      return "Ancestry";
    case "background":
      return "Background";
    case "class":
    case "classfeature":
    case "class-branch":
    case "class-feat":
      return "Class";
    case "deity":
      return "Deity";
    case "ability-boosts":
    case "skill-training":
    case "skill-increase":
    case "skill-feat":
      return "Training";
    case "spell-choice":
      return "Spells";
    case "starting-equipment":
      return "Equipment";
    case "feat":
    case "archetype-feat":
    case "general-feat":
    case "campaign-feat":
      return "Feats";
    default:
      return "Review";
  }
}

export function buildRemainingDecisions(
  actorId: string,
  steps: readonly PendingStep[],
  blockers: readonly WayfinderStepIssue[]
): RemainingDecisions {
  const groups = new Map<string, Decision[]>();
  const byId = new Map(steps.map((step) => [step.id, step]));
  const bySlot = new Map(steps.map((step) => [step.slotId, step]));
  let first: WayfinderStepIssue | null = null;
  for (const blocker of blockers) {
    // Coverage and compatibility checks can append issues outside the ordinary step evaluations.
    const step = byId.get(blocker.stepId) ?? bySlot.get(blocker.slotId);
    const issue = step?.id === blocker.stepId ? blocker : { ...blocker, stepId: step?.id ?? "" };
    first ??= issue;
    const key = groupForStep(step);
    const group = groups.get(key) ?? [];
    group.push({ issue, level: step?.level ?? null });
    groups.set(key, group);
  }
  return { panelId: `wayfinder-decisions-${actorId}`, count: blockers.length, groups, first };
}

/** Mount the rows only on demand. The footer and its snapshot are replaced together on a full render. */
export function bindRemainingDecisions(
  root: HTMLElement,
  decisions: RemainingDecisions,
  onAction: (event: Event) => Promise<void>
): void {
  const container = root.querySelector<HTMLElement>("[data-wayfinder-decisions]");
  const trigger = container?.querySelector<HTMLButtonElement>("[data-wayfinder-decisions-toggle]");
  const panel = container?.querySelector<HTMLElement>("[data-wayfinder-decisions-panel]");
  const close = panel?.querySelector<HTMLButtonElement>("[data-wayfinder-decisions-close]");
  const list = panel?.querySelector<HTMLElement>("[data-wayfinder-decisions-list]");
  if (!container || !trigger || !panel || !close || !list) return;

  const dismiss = (returnFocus: boolean) => {
    trigger.setAttribute("aria-expanded", "false");
    panel.hidden = true;
    if (returnFocus) trigger.focus({ preventScroll: true });
  };
  const select = (event: Event) => {
    if (panel.hidden || !panel.isConnected) return;
    dismiss(false);
    void onAction(event);
  };

  trigger.addEventListener("click", () => {
    if (!panel.hidden) return dismiss(true);
    if (!list.childElementCount) mountDecisions(list, decisions, select);
    trigger.setAttribute("aria-expanded", "true");
    panel.hidden = false;
    list.scrollTop = 0;
    (list.querySelector("button") ?? close).focus({ preventScroll: true });
  });
  close.addEventListener("click", () => dismiss(true));
  container.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || panel.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    dismiss(true);
  });
  container.addEventListener("focusout", (event) => {
    if (panel.hidden || (event.relatedTarget instanceof Node && container.contains(event.relatedTarget))) return;
    // PF2E blurs buttons on mouseup. Let the pending click select the row before hiding it.
    if (event.relatedTarget) return dismiss(false);
    setTimeout(() => {
      if (!container.contains(container.ownerDocument.activeElement)) dismiss(false);
    }, 0);
  });
}

function mountDecisions(list: HTMLElement, decisions: RemainingDecisions, select: (event: Event) => void): void {
  const doc = list.ownerDocument;
  for (const [key, rows] of decisions.groups) {
    const heading = doc.createElement("h4");
    heading.textContent = game.i18n.localize(`wayfinder-pf2e.Decisions.${key}`);
    list.append(heading);
    for (const { issue, level } of rows) {
      const row = doc.createElement(issue.stepId ? "button" : "p");
      if (row instanceof HTMLButtonElement) {
        row.type = "button";
        row.dataset.keyboardFocus = "true";
        row.dataset.wayfinderAction = "select-step";
        row.dataset.stepId = issue.stepId;
        if (issue.focusId) row.dataset.focusId = issue.focusId;
        row.addEventListener("click", select);
      }
      if (level !== null) {
        const label = doc.createElement("small");
        label.textContent = game.i18n.format("wayfinder-pf2e.Rail.Level", { level });
        row.append(label);
      }
      const message = doc.createElement("span");
      message.textContent = issue.message;
      row.append(message);
      list.append(row);
    }
  }
}
