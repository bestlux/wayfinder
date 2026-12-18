import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyDraft } from "../src/draft-service";
import { WayfinderActorAuthorityError } from "../src/permissions";
import { enqueueActorOperation } from "../src/shared/actor-operation-queue";
import type { DraftState } from "../src/types";
import { isDraftMutationAction, parseWayfinderAction } from "../src/wayfinder/actions";
import { describeDraftConflict, reviewDraftConflict } from "../src/wayfinder/application/draft-conflict-service";
import { hasApplyRecoveryState } from "../src/wayfinder/application/draft-lifecycle-service";
import { DraftPersistenceCoordinator } from "../src/wayfinder/application/draft-persistence-service";
import {
  PersistedDraftWriteGuard,
  saveDraftWithWriteGuard,
  WayfinderDraftWriteConflictError,
} from "../src/wayfinder/application/draft-write-guard";
import { buildDraftSaveView } from "../src/wayfinder/application/wayfinder-context-service";

async function conflictingWindow() {
  const actor = {
    isOwner: true,
    type: "character",
    level: 1,
    saved: createEmptyDraft(1) as DraftState | null,
    getFlag: (): DraftState | null => actor.saved,
    update: vi.fn(async () => undefined),
  };
  const guard = new PersistedDraftWriteGuard(actor.saved);
  const persistence = new DraftPersistenceCoordinator({
    saveDraft: (draft) => saveDraftWithWriteGuard(actor, draft, 1, guard),
  });
  let local = createEmptyDraft(1);
  persistence.initialize(local);
  local.targetLevel = 2;
  persistence.schedule(local);
  actor.saved = createEmptyDraft(3);
  await expect(persistence.flush()).rejects.toBeInstanceOf(WayfinderDraftWriteConflictError);
  return {
    actor,
    guard,
    persistence,
    localDraft: () => local,
    currentLevel: () => actor.level,
    confirm: vi.fn(async (_local: DraftState, _saved: DraftState | null) => true),
    adopt: vi.fn((saved: DraftState | null, currentLevel: number) => {
      local = saved ?? createEmptyDraft(currentLevel);
      guard.acceptCurrent(saved);
      persistence.reset(local);
    }),
  };
}

describe("Wayfinder draft conflict recovery", () => {
  beforeEach(() => {
    vi.stubGlobal("game", { system: { id: "pf2e" } });
    vi.stubGlobal("CONST", { DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps a conflicting unsaved draft open with a distinct recovery action", async () => {
    const { actor, persistence } = await conflictingWindow();
    await expect(persistence.pauseAndFlush()).rejects.toThrow();
    persistence.resume();
    expect(actor.update).not.toHaveBeenCalled();
    expect(buildDraftSaveView(persistence.state)).toMatchObject({ error: true, retryable: false, conflict: true });
    const action = parseWayfinderAction({
      dataset: { wayfinderAction: "review-draft-conflict" },
    } as unknown as HTMLElement);
    expect(action).toEqual({ type: "review-draft-conflict" });
    expect(isDraftMutationAction(action!)).toBe(false);
  });

  it("keeps the local draft and original write guard on cancel, then reloads and permits close with no writes", async () => {
    const window = await conflictingWindow();
    window.confirm.mockResolvedValueOnce(false);
    await expect(reviewDraftConflict(window)).resolves.toBe(false);
    expect(window.confirm).toHaveBeenCalledWith(createEmptyDraft(2), createEmptyDraft(3));
    expect(window.localDraft().targetLevel).toBe(2);
    expect(window.adopt).not.toHaveBeenCalled();
    expect(() => window.guard.assertCurrent(window.actor.saved)).toThrow(WayfinderDraftWriteConflictError);
    await expect(window.persistence.pauseAndFlush()).rejects.toThrow();
    window.persistence.resume();

    await expect(reviewDraftConflict(window)).resolves.toBe(true);
    expect(window.localDraft().targetLevel).toBe(3);
    expect(() => window.guard.assertCurrent(window.actor.saved)).not.toThrow();
    await expect(window.persistence.pauseAndFlush()).resolves.toBeUndefined();
    expect(window.persistence.state).toMatchObject({ phase: "idle", revision: 0, durableRevision: 0 });
    expect(window.actor.update).not.toHaveBeenCalled();
    await expect(reviewDraftConflict(window)).resolves.toBe(false);
    expect(window.confirm).toHaveBeenCalledTimes(2);
  });

  it("adopts a remote clear without resurrecting the local draft", async () => {
    const window = await conflictingWindow();
    window.actor.level = 5;
    window.actor.saved = null;
    await expect(reviewDraftConflict(window)).resolves.toBe(true);
    expect(window.localDraft()).toEqual(createEmptyDraft(5));
    expect(() => window.guard.assertCurrent(null)).not.toThrow();
    expect(() => window.guard.assertCurrent(window.localDraft())).toThrow(WayfinderDraftWriteConflictError);
    await window.persistence.pauseAndFlush();
    expect(window.actor.update).not.toHaveBeenCalled();
  });

  it("retains the exact recovery draft on reload, including the Apply lock", async () => {
    const window = await conflictingWindow();
    const recovery = createEmptyDraft(3);
    recovery.applyAttemptStepIds = ["class-level-1"];
    window.actor.saved = recovery;
    expect(describeDraftConflict(window.localDraft(), recovery, (key, data) => String(data?.level ?? key))).toContain(
      "DraftConflictSaved\n3\nwayfinder-pf2e.App.DraftConflictRecovery"
    );
    await expect(reviewDraftConflict(window)).resolves.toBe(true);
    expect(window.localDraft()).toEqual(recovery);
    expect(hasApplyRecoveryState(window.localDraft())).toBe(true);
    expect(window.actor.update).not.toHaveBeenCalled();
  });

  it("distinguishes same-level drafts with different choices even when the totals match", () => {
    const local = createEmptyDraft(5);
    const saved = createEmptyDraft(5);
    local.boosts.class.keyAbility = "dex";
    saved.boosts.class.keyAbility = "str";
    local.skillIncreases.one = "arcana";
    saved.skillIncreases.one = "athletics";
    const summary = describeDraftConflict(local, saved, (key, data) => String(data?.areas ?? key));
    expect(summary).toContain("DraftConflictBoosts · wayfinder-pf2e.App.DraftConflictSkills");
    expect(summary).not.toContain("DraftConflictGear");
  });

  it.each([
    "local",
    "saved",
    "timestamp",
    "level",
    "permission",
  ] as const)("requires a fresh review after a change to %s during confirmation", async (change) => {
    const window = await conflictingWindow();
    window.confirm.mockImplementationOnce(async () => {
      if (change === "local") window.localDraft().targetLevel = 6;
      if (change === "saved") window.actor.saved = null;
      if (change === "timestamp") window.actor.saved = { ...createEmptyDraft(3), updatedAt: "2026-12-02T08:33:00Z" };
      if (change === "level") window.actor.level = 2;
      if (change === "permission") window.actor.isOwner = false;
      return true;
    });
    await expect(reviewDraftConflict(window)).rejects.toBeInstanceOf(
      change === "permission" ? WayfinderActorAuthorityError : WayfinderDraftWriteConflictError
    );
    expect(window.adopt).not.toHaveBeenCalled();
    expect(window.persistence.conflicted).toBe(true);
    expect(window.actor.update).not.toHaveBeenCalled();
  });

  it("re-reads after actor work queued during confirmation", async () => {
    const window = await conflictingWindow();
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    window.confirm.mockImplementationOnce(async () => {
      void enqueueActorOperation(window.actor, async () => {
        await waiting;
        window.actor.saved = createEmptyDraft(4);
      });
      return true;
    });
    const review = reviewDraftConflict(window);
    await Promise.resolve();
    expect(window.adopt).not.toHaveBeenCalled();
    release();
    await expect(review).rejects.toThrow(WayfinderDraftWriteConflictError);
    expect(window.actor.update).not.toHaveBeenCalled();
  });

  it("stops a newer debounce timer when a previous in-flight save reports a conflict", async () => {
    vi.useFakeTimers();
    let reject!: (error: Error) => void;
    const saveDraft = vi.fn(
      () =>
        new Promise<void>((_, fail) => {
          reject = fail;
        })
    );
    const persistence = new DraftPersistenceCoordinator({ saveDraft });
    persistence.initialize(createEmptyDraft(1));
    persistence.schedule(createEmptyDraft(2));
    const flushing = persistence.flush();
    persistence.schedule(createEmptyDraft(3));
    reject(new WayfinderDraftWriteConflictError());
    await expect(flushing).rejects.toThrow(WayfinderDraftWriteConflictError);
    await vi.runAllTimersAsync();
    persistence.schedule(createEmptyDraft(4), { force: true });
    await vi.runAllTimersAsync();
    expect(saveDraft).toHaveBeenCalledTimes(1);
    expect(persistence.state).toMatchObject({ phase: "error", failureKind: "conflict", revision: 3 });
  });

  it("ignores late save completions after an independent conflict", async () => {
    let finish!: () => void;
    const persistence = new DraftPersistenceCoordinator({
      saveDraft: () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    });
    persistence.schedule(createEmptyDraft(2));
    const inFlight = persistence.flush();
    persistence.reportConflict(new WayfinderDraftWriteConflictError());
    finish();
    await expect(inFlight).rejects.toThrow();
    expect(persistence.conflicted).toBe(true);
    await expect(persistence.pauseAndFlush()).rejects.toThrow();
  });
});
