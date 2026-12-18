import { describe, expect, it } from "vitest";
import {
  bindWayfinderInteractions,
  isDraftMutationAction,
  isPendingChoice,
  parseWayfinderAction,
  scrollActiveStepIntoView,
  showPendingAction,
} from "../src/wayfinder/actions";
import { SemanticCommandQueue } from "../src/wayfinder/application/semantic-command-queue";

describe("Wayfinder actions", () => {
  it.each([
    "toggle-language-choice",
    "select-class-choice",
    "select-singleton-choice",
  ] as const)("ignores repeated %s clicks on an old choice during render and keeps distinct edits", async (type) => {
    const queue = new SemanticCommandQueue();
    const edits: string[] = [];
    let rendered!: () => void;
    const rendering = new Promise<void>((resolve) => {
      rendered = resolve;
    });
    const control = () =>
      ({ setAttribute: () => undefined, removeAttribute: () => undefined }) as unknown as HTMLElement;
    const click = (target: HTMLElement, value: string) => {
      if (isPendingChoice(target, { type, stepId: "step", value })) return;
      const pending = queue.enqueue(async () => {
        edits.push(value);
        await rendering;
      });
      if (pending !== null) return showPendingAction(target, pending);
    };
    const first = control();
    const choice = click(first, "first");
    await expect.poll(() => edits).toEqual(["first"]);
    expect(click(first, "first")).toBeUndefined();
    const other = click(control(), "other");
    rendered();
    await Promise.all([choice, other]);
    expect(edits).toEqual(["first", "other"]);
    await click(first, "first");
    expect(edits).toEqual(["first", "other", "first"]);
  });

  it("pins navigation to the step displayed by the clicked control", () => {
    for (const wayfinderAction of ["previous-step", "next-step"]) {
      const dataset = { wayfinderAction, stepId: "cantrips" };
      expect(parseWayfinderAction({ dataset } as unknown as HTMLElement)).toEqual({
        type: wayfinderAction,
        stepId: "cantrips",
      });
    }
  });

  it("marks pending choices immediately and keeps separate controls available", async () => {
    const attributes = new Map<string, string>();
    const control = {
      setAttribute: (name: string, value: string) => attributes.set(name, value),
      removeAttribute: (name: string) => attributes.delete(name),
    } as unknown as HTMLElement;
    const action = { type: "select-option", stepId: "ancestry", value: "human" } as const;
    const first = showPendingAction(control, Promise.resolve());
    expect(attributes.get("aria-busy")).toBe("true");
    expect(isPendingChoice(control, action)).toBe(true);
    expect(isPendingChoice({} as HTMLElement, action)).toBe(false);
    expect(isPendingChoice(control, { type: "target-up" })).toBe(false);
    await first;
    expect(attributes.has("aria-busy")).toBe(false);
    expect(isPendingChoice(control, action)).toBe(false);

    const second = showPendingAction(control, Promise.resolve());
    let fail!: () => void;
    const third = showPendingAction(
      control,
      new Promise<void>((_resolve, reject) => {
        fail = () => reject(new Error("failed"));
      })
    );
    await second;
    expect(attributes.get("aria-busy")).toBe("true");
    fail();
    await expect(third).rejects.toThrow("failed");
    expect(attributes.has("aria-busy")).toBe(false);
  });

  it("parses trait filters as view-only actions and rejects invalid modes", () => {
    const element = {
      dataset: {
        wayfinderAction: "toggle-picker-trait",
        stepId: "class-feat-level-2",
        value: "dedication",
        mode: "exclude",
      },
    } as unknown as HTMLElement;
    const action = parseWayfinderAction(element);
    expect(action).toEqual({
      type: "toggle-picker-trait",
      stepId: "class-feat-level-2",
      value: "dedication",
      mode: "exclude",
    });
    expect(isDraftMutationAction(action!)).toBe(false);
    element.dataset.mode = "unknown";
    expect(parseWayfinderAction(element)).toBeNull();
  });
  it("parses rail level disclosure toggles as ephemeral view actions", () => {
    const collapse = {
      dataset: { wayfinderAction: "toggle-rail-level", level: "5", levelOpen: "true" },
    } as unknown as HTMLElement;
    const expand = {
      dataset: { wayfinderAction: "toggle-rail-level", level: "5", levelOpen: "false" },
    } as unknown as HTMLElement;

    expect(parseWayfinderAction(collapse)).toEqual({ type: "toggle-rail-level", level: 5, expanded: false });
    expect(parseWayfinderAction(expand)).toEqual({ type: "toggle-rail-level", level: 5, expanded: true });
    expect(isDraftMutationAction(parseWayfinderAction(expand)!)).toBe(false);
  });

  it("parses the existing-character history import action", () => {
    const element = {
      dataset: {
        wayfinderAction: "import-existing-history",
      },
    } as unknown as HTMLElement;

    expect(parseWayfinderAction(element)).toEqual({ type: "import-existing-history" });
  });

  it("parses retry and distinguishes semantic draft mutations from browser state", () => {
    const retry = {
      dataset: { wayfinderAction: "retry-draft-save" },
    } as unknown as HTMLElement;

    expect(parseWayfinderAction(retry)).toEqual({ type: "retry-draft-save" });
    expect(parseWayfinderAction({ dataset: { wayfinderAction: "open-inventory" } } as unknown as HTMLElement)).toEqual({
      type: "open-inventory",
    });
    expect(isDraftMutationAction({ type: "target-up" })).toBe(true);
    expect(isDraftMutationAction({ type: "preview-option", stepId: "step", value: "item" })).toBe(false);
    expect(isDraftMutationAction({ type: "clear-picker-filters", stepId: "step" })).toBe(false);
    expect(isDraftMutationAction({ type: "retain-all-equipment", stepId: "equipment" })).toBe(true);
    expect(
      isDraftMutationAction({ type: "decline-equipment-policy-request", stepId: "equipment", requestId: "request-1" })
    ).toBe(true);
    expect(isDraftMutationAction({ type: "open-inventory" })).toBe(false);
    expect(
      isDraftMutationAction({
        type: "toggle-equipment-filter",
        stepId: "equipment",
        filterKey: "type",
        value: "weapon",
      })
    ).toBe(false);
    expect(
      parseWayfinderAction({
        dataset: {
          wayfinderAction: "toggle-equipment-filter-panel",
          stepId: "equipment",
          filterKey: "source",
        },
      } as unknown as HTMLElement)
    ).toEqual({ type: "toggle-equipment-filter-panel", stepId: "equipment", filterKey: "source" });
    expect(
      isDraftMutationAction({ type: "toggle-equipment-filter-panel", stepId: "equipment", filterKey: "rarity" })
    ).toBe(false);
    expect(
      parseWayfinderAction({
        dataset: {
          wayfinderAction: "set-equipment-level-range",
          stepId: "equipment",
          minimum: "1",
          maximum: "4",
        },
      } as unknown as HTMLElement)
    ).toEqual({ type: "set-equipment-level-range", stepId: "equipment", minimum: 1, maximum: 4 });
    expect(
      isDraftMutationAction({ type: "set-equipment-level-range", stepId: "equipment", minimum: 1, maximum: 4 })
    ).toBe(false);
    expect(
      parseWayfinderAction({
        dataset: { wayfinderAction: "set-equipment-result-window", stepId: "equipment", offset: "24" },
      } as unknown as HTMLElement)
    ).toEqual({ type: "set-equipment-result-window", stepId: "equipment", offset: 24 });
    expect(isDraftMutationAction({ type: "set-equipment-result-window", stepId: "equipment", offset: 24 })).toBe(false);
  });

  it("keeps the active rail step visible without smooth motion when reduced motion is requested", () => {
    const options: ScrollIntoViewOptions[] = [];
    const activeStep = {
      scrollIntoView: (value: ScrollIntoViewOptions) => options.push(value),
    } as unknown as HTMLElement;
    const root = {
      querySelector: (selector: string) => (selector === ".wizard-step-list .step-link.active" ? activeStep : null),
    } as unknown as HTMLElement;

    scrollActiveStepIntoView(root, false);
    scrollActiveStepIntoView(root, true);

    expect(options).toEqual([
      { behavior: "smooth", block: "nearest", inline: "nearest" },
      { behavior: "auto", block: "nearest", inline: "nearest" },
    ]);
  });

  it("restores a scoped render target when the target is itself the scroll container", () => {
    const listeners: string[] = [];
    const root = {
      addEventListener: (type: string) => listeners.push(type),
      dataset: { wayfinderScrollId: "equipment:detail" },
      matches: (selector: string) => selector === "[data-wayfinder-scroll-id]",
      querySelector: () => null,
      querySelectorAll: () => [],
      scrollTop: 0,
    } as unknown as HTMLElement;
    const noop = () => undefined;

    bindWayfinderInteractions(
      root,
      {
        onActionClick: noop,
        onSearchInput: noop,
        onEquipmentSearchInput: noop,
        onEquipmentSourceSearchInput: noop,
        onEquipmentQuantityCommit: noop,
        onScrollableScroll: noop,
        onManualChange: noop,
        onLoreInputChange: noop,
      },
      new Map([["equipment:detail", 144]]),
      null
    );

    expect(root.scrollTop).toBe(144);
    expect(listeners).toEqual(["scroll"]);
  });
});
