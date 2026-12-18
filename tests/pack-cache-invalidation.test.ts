import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getPackIndex,
  getPackSourceGeneration,
  invalidatePackSourceCaches,
  type PackIndexEntry,
} from "../src/pack/access";
import { invalidatePackSources, registerPackSourceCacheInvalidation } from "../src/pack/cache-invalidation";

const testGlobals = globalThis as typeof globalThis & { Hooks: any };

describe("pack source cache invalidation hooks", () => {
  beforeEach(() => {
    invalidatePackSourceCaches();
  });

  it("shares cold reads and retries after a rejected index read", async () => {
    const getIndex = vi.fn(async () => [{ _id: "current" }]);
    getIndex.mockRejectedValueOnce(new Error("offline"));
    const pack = { getIndex, getDocument: async () => null };
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => getPackIndex(pack, "example.items")));
    expect(getIndex).toHaveBeenCalledOnce();
    expect(results.every((result) => result.status === "rejected")).toBe(true);
    const [first, second] = await Promise.all([
      getPackIndex(pack, "example.items"),
      getPackIndex(pack, "example.items"),
    ]);
    expect(first).toEqual([{ _id: "current" }]);
    expect(second).toBe(first);
    expect(getIndex).toHaveBeenCalledTimes(2);
  });

  it.each(["resolve", "reject"])("does not let a late %s overwrite or evict the new generation", async (outcome) => {
    let finish!: () => void;
    const staleIndex = new Promise<PackIndexEntry[]>((resolve, reject) => {
      finish = () => (outcome === "resolve" ? resolve([{ _id: "old" }]) : reject(new Error("offline")));
    });
    const getIndex = vi
      .fn<() => Promise<PackIndexEntry[]>>()
      .mockReturnValueOnce(staleIndex)
      .mockResolvedValue([{ _id: "current" }]);
    const pack = { getIndex, getDocument: async () => null };
    const stale = getPackIndex(pack, "example.items");
    await Promise.resolve();
    invalidatePackSourceCaches();
    const next = await getPackIndex(pack, "example.items");
    expect(next).toEqual([{ _id: "current" }]);
    finish();
    if (outcome === "resolve") await expect(stale).resolves.toEqual([{ _id: "old" }]);
    else await expect(stale).rejects.toThrow("offline");
    expect(await getPackIndex(pack, "example.items")).toBe(next);
    expect(getIndex).toHaveBeenCalledTimes(2);
  });

  it("invalidates cached indexes and refreshes open apps for compendium item changes", async () => {
    const callbacks = new Map<string, (document: { pack?: string | null }) => void>();
    testGlobals.Hooks = {
      on: vi.fn((hook: string, callback: (document: { pack?: string | null }) => void) =>
        callbacks.set(hook, callback)
      ),
    };
    const entries = [{ _id: "first" }];
    const pack = { getIndex: vi.fn(async () => entries) } as any;
    const before = getPackSourceGeneration();
    const rerender = vi.fn(() => getPackSourceGeneration());
    registerPackSourceCacheInvalidation(rerender);
    const other = { getIndex: vi.fn(async () => []), getDocument: async () => null };
    await getPackIndex(other, "third-party.spells");

    expect(await getPackIndex(pack, "third-party.feats")).toEqual([{ _id: "first" }]);
    entries.splice(0, entries.length, { _id: "second" });
    expect(await getPackIndex(pack, "third-party.feats")).toEqual([{ _id: "first" }]);

    callbacks.get("updateItem")?.({ pack: "third-party.feats" });

    expect(await getPackIndex(pack, "third-party.feats")).toEqual([{ _id: "second" }]);
    await getPackIndex(other, "third-party.spells");
    expect(other.getIndex).toHaveBeenCalledOnce();
    expect(rerender).toHaveBeenCalledOnce();
    expect(rerender).toHaveBeenCalledWith("third-party.feats");
    expect(rerender).toHaveReturnedWith(before + 1);
    expect(testGlobals.Hooks.on).toHaveBeenCalledTimes(3);
  });

  it("ignores world item changes", () => {
    const callbacks = new Map<string, (document: { pack?: string | null }) => void>();
    testGlobals.Hooks = {
      on: (hook: string, callback: (document: { pack?: string | null }) => void) => callbacks.set(hook, callback),
    };
    const rerender = vi.fn();
    registerPackSourceCacheInvalidation(rerender);

    const before = getPackSourceGeneration();
    callbacks.get("createItem")?.({ pack: null });

    expect(getPackSourceGeneration()).toBe(before);
    expect(rerender).not.toHaveBeenCalled();
  });

  it("invalidates source caches for settings changes outside the source manager", async () => {
    const entries = [{ _id: "first" }];
    const pack = { getIndex: vi.fn(async () => entries) } as any;
    const rerender = vi.fn();

    expect(await getPackIndex(pack, "third-party.feats")).toEqual([{ _id: "first" }]);
    entries.splice(0, entries.length, { _id: "second" });

    invalidatePackSources(rerender);

    expect(await getPackIndex(pack, "third-party.feats")).toEqual([{ _id: "second" }]);
    expect(rerender).toHaveBeenCalledOnce();
  });
});
