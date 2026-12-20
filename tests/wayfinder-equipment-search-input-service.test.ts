import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createEquipmentSearchScheduler,
  EQUIPMENT_SEARCH_DELAY_MS,
  type EquipmentSearchInputState,
  scheduleEquipmentSearchInput,
} from "../src/wayfinder/application/equipment-search-input-service";
import type { PickerSearchRequest } from "../src/wayfinder/application/picker-search-scheduler";

describe("equipment search input service", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("coalesces rapid typing while capturing the latest query and caret synchronously", async () => {
    const rendered: PickerSearchRequest[] = [];
    const captured: EquipmentSearchInputState[] = [];
    const scheduler = createEquipmentSearchScheduler({
      render: async (request) => {
        rendered.push(request);
      },
    });

    let previous = "";
    for (const query of ["D", "Da", "Dag", "Dagg", "Dagge", "Dagger"]) {
      scheduleEquipmentSearchInput(
        {
          dataset: { stepId: "starting-equipment-level-5" },
          value: query,
          selectionStart: query.length,
        },
        scheduler,
        previous,
        (state) => captured.push(state)
      );
      previous = query;
      expect(captured.at(-1)?.query).toBe(query);
      await vi.advanceTimersByTimeAsync(8);
    }

    expect(rendered).toEqual([]);
    await vi.advanceTimersByTimeAsync(4);

    expect(rendered).toHaveLength(1);
    expect(rendered[0]).toMatchObject({
      stepId: "starting-equipment-level-5",
      query: "Dagger",
    });
    expect(captured.at(-1)).toEqual({
      stepId: "starting-equipment-level-5",
      query: "Dagger",
      cursor: 6,
    });
  });

  it.each([
    ["", "spray pellets", 5],
    ["dagger", "", 0],
  ] as const)("flushes a bulk change from '%s' to '%s' on the next task", async (previous, value, cursor) => {
    const render = vi.fn(async () => undefined);
    const capture = vi.fn();
    const scheduler = createEquipmentSearchScheduler({ render });
    const pending = scheduler.schedule("gear", previous);
    const latest = scheduleEquipmentSearchInput(
      { dataset: { stepId: "gear" }, value, selectionStart: cursor },
      scheduler,
      previous,
      capture
    );
    expect(capture).toHaveBeenCalledWith({ stepId: "gear", query: value, cursor });
    expect(pending && scheduler.isCurrent(pending)).toBe(false);
    expect(render).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(render).toHaveBeenCalledWith(latest, expect.anything());
    await vi.runAllTimersAsync();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("lets an immediate facet overtake a queued paste without replaying either search", async () => {
    const render = vi.fn(async () => undefined);
    const scheduler = createEquipmentSearchScheduler({ render });
    let previous = "";
    for (const value of ["D", "Dagger"]) {
      scheduleEquipmentSearchInput(
        { dataset: { stepId: "gear" }, value, selectionStart: null },
        scheduler,
        previous,
        () => {
          previous = value;
        }
      );
    }
    const facet = scheduler.schedule("gear", previous, "immediate");
    expect(render).toHaveBeenCalledWith(facet, expect.anything());
    await vi.runAllTimersAsync();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("cancels same-turn replacements and leaves the default panel delay intact", async () => {
    const render = vi.fn(async () => undefined);
    const scheduler = createEquipmentSearchScheduler({ render });
    const input = { dataset: { stepId: "gear" }, value: "Dagger", selectionStart: null };
    scheduleEquipmentSearchInput(input, scheduler, "", vi.fn());
    const latest = scheduleEquipmentSearchInput({ ...input, value: "" }, scheduler, input.value, vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    expect(render).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledWith(latest, expect.anything());

    const panel = scheduler.schedule("gear", "");
    await vi.advanceTimersByTimeAsync(23);
    expect(render).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(render).toHaveBeenLastCalledWith(panel, expect.anything());
  });

  it("aborts obsolete equipment work and starts the latest target before it settles", async () => {
    const first = deferred<void>();
    const rendered: PickerSearchRequest[] = [];
    const signals: AbortSignal[] = [];
    const scheduler = createEquipmentSearchScheduler({
      render: async (request, context) => {
        rendered.push(request);
        signals.push(context.signal);
        if (rendered.length === 1) await first.promise;
      },
    });

    const obsolete = scheduler.schedule("starting-equipment-level-5", "");
    await vi.advanceTimersByTimeAsync(EQUIPMENT_SEARCH_DELAY_MS);
    expect(rendered).toEqual([obsolete]);

    // Window and facet changes deliberately reuse the same query text.
    const latest = scheduler.schedule("starting-equipment-level-5", "");
    expect(signals[0]?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(EQUIPMENT_SEARCH_DELAY_MS);
    expect(rendered).toEqual([obsolete, latest]);

    first.resolve();
    await vi.runAllTimersAsync();
    expect(signals[1]?.aborted).toBe(false);
  });

  it("reports a current failure once and remains available for an immediate retry", async () => {
    const errors: unknown[] = [];
    let calls = 0;
    const scheduler = createEquipmentSearchScheduler({
      render: async () => {
        calls += 1;
        if (calls === 1) throw new Error("current projection failed");
      },
      onError: (error) => errors.push(error),
    });

    scheduler.schedule("starting-equipment-level-5", "");
    await vi.advanceTimersByTimeAsync(EQUIPMENT_SEARCH_DELAY_MS);
    expect(errors).toEqual([new Error("current projection failed")]);

    scheduler.schedule("starting-equipment-level-5", "");
    await vi.advanceTimersByTimeAsync(EQUIPMENT_SEARCH_DELAY_MS);
    expect(calls).toBe(2);
  });
});

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}
