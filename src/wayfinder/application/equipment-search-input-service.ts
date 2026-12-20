import {
  type PickerSearchRenderContext,
  type PickerSearchRequest,
  PickerSearchScheduler,
} from "./picker-search-scheduler.js";

export const EQUIPMENT_SEARCH_DELAY_MS = 24;
// Leave room for rapid 8 ms keystrokes to collapse into a single catalogue update.
const TYPING_DELAY_MS = 12;

export interface EquipmentSearchInputLike {
  readonly dataset: { readonly stepId?: string };
  readonly selectionStart: number | null;
  readonly value: string;
}

export interface EquipmentSearchInputState {
  readonly cursor: number;
  readonly query: string;
  readonly stepId: string;
}

interface EquipmentSearchSchedulerOptions {
  readonly render: (request: PickerSearchRequest, context: PickerSearchRenderContext) => Promise<void>;
  readonly onError?: (error: unknown, request: PickerSearchRequest) => void;
}

export function createEquipmentSearchScheduler(options: EquipmentSearchSchedulerOptions): PickerSearchScheduler {
  return new PickerSearchScheduler({ delayMs: EQUIPMENT_SEARCH_DELAY_MS, preemptInFlight: true, ...options });
}

export function scheduleEquipmentSearchInput(
  input: EquipmentSearchInputLike,
  scheduler: PickerSearchScheduler,
  previousQuery: string,
  capture: (state: EquipmentSearchInputState) => void
): PickerSearchRequest | null {
  const stepId = input.dataset.stepId;
  if (!stepId) return null;
  const state = {
    stepId,
    query: input.value,
    cursor: input.selectionStart ?? input.value.length,
  };
  capture(state);
  // A clear or a bulk edit (e.g. paste) doesn't need to wait for another keystroke.
  const typing = state.query !== "" && Math.abs(state.query.length - previousQuery.length) <= 1;
  return scheduler.schedule(state.stepId, state.query, typing ? TYPING_DELAY_MS : 0);
}
