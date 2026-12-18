import { cloneData } from "../../shared/cloning.js";
const DEFAULT_DEBOUNCE_MS = 300;
export class DraftPersistenceCoordinator {
    #saveDraft;
    #debounceMs;
    #onStateChange;
    #state = createSaveState("idle", 0, 0, null);
    #pending = null;
    #latestSnapshot = null;
    #timer = null;
    #drainPromise = null;
    #generation = 0;
    #accepting = true;
    #disposed = false;
    #lastFingerprint = null;
    constructor(options) {
        this.#saveDraft = options.saveDraft;
        this.#debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
        this.#onStateChange = options.onStateChange;
    }
    get state() {
        return { ...this.#state };
    }
    get conflicted() {
        return this.#state.failureKind === "conflict";
    }
    reportConflict(error) {
        this.#assertUsable();
        // Retain the local snapshot but invalidate any queued writes and late completions.
        this.#invalidatePending();
        this.#setState({
            ...this.#state,
            phase: "error",
            failureKind: "conflict",
            retryable: false,
            message: error.message,
        });
    }
    initialize(draft) {
        if (this.#latestSnapshot || this.#state.revision > 0) {
            return;
        }
        const snapshot = cloneData(draft);
        const fingerprint = draftFingerprint(snapshot);
        this.#lastFingerprint = fingerprint;
        this.#latestSnapshot = {
            revision: 0,
            generation: this.#generation,
            fingerprint,
            draft: snapshot,
        };
    }
    schedule(draft, options = {}) {
        this.#assertUsable();
        if (!this.#accepting) {
            throw new Error("Wayfinder draft persistence is paused.");
        }
        const snapshot = cloneData(draft);
        const fingerprint = draftFingerprint(snapshot);
        if (fingerprint === this.#lastFingerprint &&
            (!options.force || this.#pending !== null || this.#state.phase === "saving")) {
            return this.#state.revision;
        }
        const revision = this.#state.revision + 1;
        const pending = {
            revision,
            generation: this.#generation,
            fingerprint,
            draft: snapshot,
        };
        this.#pending = pending;
        this.#latestSnapshot = pending;
        this.#lastFingerprint = fingerprint;
        if (this.conflicted) {
            // A command already in flight may finish after the write guard failed.
            // Preserve that local work without starting a new save over the other client.
            this.#setState({ ...this.#state, revision });
            return revision;
        }
        this.#setState(createSaveState("saving", revision, this.#state.durableRevision, null));
        this.#armTimer();
        return revision;
    }
    async flush() {
        this.#assertUsable();
        this.#assertRetryAllowed();
        this.#clearTimer();
        await this.#ensureDrain();
        this.#assertRetryAllowed();
    }
    async retry() {
        this.#assertUsable();
        this.#assertRetryAllowed();
        if (!this.#pending) {
            return;
        }
        this.#setState(createSaveState("saving", this.#state.revision, this.#state.durableRevision, null));
        await this.flush();
    }
    async pauseAndFlush() {
        this.#assertUsable();
        this.#accepting = false;
        await this.flush();
    }
    resume() {
        this.#assertUsable();
        this.#accepting = true;
    }
    async discardAndRun(operation) {
        this.#assertUsable();
        const recoverable = this.#latestSnapshot ? clonePending(this.#latestSnapshot) : null;
        this.#accepting = false;
        this.#invalidatePending();
        const drain = this.#drainPromise;
        if (drain !== null) {
            await drain.catch(() => undefined);
        }
        try {
            await operation();
        }
        catch (error) {
            this.#accepting = true;
            if (recoverable) {
                const restored = {
                    ...recoverable,
                    generation: this.#generation,
                    revision: this.#state.revision + 1,
                };
                this.#pending = restored;
                this.#latestSnapshot = restored;
                this.#lastFingerprint = restored.fingerprint;
                this.#setState(createFailureState(restored.revision, this.#state.durableRevision, error));
            }
            throw error;
        }
    }
    reset(draft) {
        this.#assertUsable();
        this.#invalidatePending();
        const snapshot = cloneData(draft);
        const fingerprint = draftFingerprint(snapshot);
        this.#latestSnapshot = {
            revision: 0,
            generation: this.#generation,
            fingerprint,
            draft: snapshot,
        };
        this.#lastFingerprint = fingerprint;
        this.#accepting = true;
        this.#setState(createSaveState("idle", 0, 0, null));
    }
    completeTerminalOperation() {
        this.#assertUsable();
        this.#accepting = false;
        this.#invalidatePending();
        this.#latestSnapshot = null;
        this.#lastFingerprint = null;
        this.#setState(createSaveState("idle", 0, 0, null));
    }
    dispose() {
        if (this.#disposed) {
            return;
        }
        this.#disposed = true;
        this.#accepting = false;
        this.#invalidatePending();
        this.#latestSnapshot = null;
    }
    #armTimer() {
        this.#clearTimer();
        const generation = this.#generation;
        this.#timer = setTimeout(() => {
            this.#timer = null;
            if (generation !== this.#generation || this.#disposed) {
                return;
            }
            void this.#ensureDrain().catch(() => undefined);
        }, this.#debounceMs);
    }
    #clearTimer() {
        if (this.#timer !== null) {
            clearTimeout(this.#timer);
            this.#timer = null;
        }
    }
    async #ensureDrain() {
        if (this.#drainPromise !== null) {
            return this.#drainPromise;
        }
        if (!this.#pending) {
            return;
        }
        const generation = this.#generation;
        const drain = this.#drain(generation);
        this.#drainPromise = drain;
        try {
            await drain;
        }
        finally {
            if (this.#drainPromise === drain) {
                this.#drainPromise = null;
            }
        }
    }
    async #drain(generation) {
        while (generation === this.#generation && !this.#disposed) {
            const pending = this.#pending;
            if (!pending || pending.generation !== generation) {
                return;
            }
            this.#pending = null;
            this.#clearTimer();
            this.#setState(createSaveState("saving", this.#state.revision, this.#state.durableRevision, null));
            try {
                await this.#saveDraft(cloneData(pending.draft));
            }
            catch (error) {
                if (generation === this.#generation && !this.#disposed) {
                    const newerPending = this.#pending;
                    if (!newerPending || newerPending.revision < pending.revision) {
                        this.#pending = pending;
                    }
                    const failure = createFailureState(this.#state.revision, this.#state.durableRevision, error);
                    if (failure.failureKind === "conflict")
                        this.#clearTimer();
                    this.#setState(failure);
                }
                throw error;
            }
            if (generation !== this.#generation || this.#disposed) {
                return;
            }
            const durableRevision = Math.max(this.#state.durableRevision, pending.revision);
            const phase = this.#pending ? "saving" : "saved";
            this.#setState(createSaveState(phase, this.#state.revision, durableRevision, null));
        }
    }
    #invalidatePending() {
        this.#generation += 1;
        this.#clearTimer();
        this.#pending = null;
    }
    #setState(state) {
        if (state.phase === this.#state.phase &&
            state.revision === this.#state.revision &&
            state.durableRevision === this.#state.durableRevision &&
            state.retryable === this.#state.retryable &&
            state.message === this.#state.message &&
            state.failureKind === this.#state.failureKind) {
            return;
        }
        this.#state = state;
        this.#onStateChange?.({ ...state });
    }
    #assertUsable() {
        if (this.#disposed) {
            throw new Error("Wayfinder draft persistence is disposed.");
        }
    }
    #assertRetryAllowed() {
        if (this.#state.phase === "error" && !this.#state.retryable) {
            throw new DraftPersistenceRetryUnavailableError(this.#state.message);
        }
    }
}
export class DraftPersistenceRetryUnavailableError extends Error {
    constructor(causeMessage) {
        super(causeMessage
            ? `This draft save cannot be retried unchanged. ${causeMessage}`
            : "This draft save cannot be retried unchanged.");
        this.name = "DraftPersistenceRetryUnavailableError";
    }
}
function createSaveState(phase, revision, durableRevision, message, failureKind = null) {
    return {
        phase,
        revision,
        durableRevision,
        retryable: phase === "error",
        message,
        failureKind,
    };
}
function createFailureState(revision, durableRevision, error) {
    const failure = classifyDraftSaveFailure(error);
    return {
        ...createSaveState("error", revision, durableRevision, failure.message, failure.kind),
        retryable: failure.retryable,
    };
}
function clonePending(pending) {
    return {
        ...pending,
        draft: cloneData(pending.draft),
    };
}
function draftFingerprint(draft) {
    return JSON.stringify(draft);
}
function classifyDraftSaveFailure(error) {
    const name = error instanceof Error ? error.name : "";
    const rawMessage = error instanceof Error && error.message ? error.message : "Wayfinder could not save this draft.";
    const message = rawMessage.trim().slice(0, 500);
    const evidence = `${name} ${message}`.toLowerCase();
    if (evidence.includes("draftwriteconflicterror") || evidence.includes("recoverydraftconflicterror")) {
        return { kind: "conflict", message, retryable: false };
    }
    if (evidence.includes("draftpreupdateguardunavailableerror") ||
        evidence.includes("draftroundtriperror") ||
        evidence.includes("did not persist wayfinder's complete draft") ||
        evidence.includes("malformed")) {
        return { kind: "integrity", message, retryable: false };
    }
    if (evidence.includes("validation") ||
        evidence.includes("invalid") ||
        evidence.includes("rejected") ||
        evidence.includes("permission") ||
        evidence.includes("ownership") ||
        evidence.includes("not permitted")) {
        return { kind: "rejected", message, retryable: false };
    }
    if (evidence.includes("timeout") ||
        evidence.includes("timed out") ||
        evidence.includes("network") ||
        evidence.includes("socket") ||
        evidence.includes("disconnected") ||
        evidence.includes("temporarily unavailable")) {
        return { kind: "transient", message, retryable: true };
    }
    return { kind: "unknown", message, retryable: true };
}
//# sourceMappingURL=draft-persistence-service.js.map