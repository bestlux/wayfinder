import { describe, expect, it, vi } from "vitest";
import { createEmptyDraft } from "../src/draft-service";
import type { SelectionRef } from "../src/types";
import { createCharacterProjection, shareSelectionReads } from "../src/wayfinder/application/character-projection";

const wizard: SelectionRef = {
  slotId: "class-level-1",
  packId: "pf2e.classes",
  documentId: "wizard",
  uuid: "Compendium.pf2e.classes.Item.wizard",
  itemType: "class",
  featType: null,
  name: "Wizard",
  level: 1,
};

function draftWithClass() {
  const draft = createEmptyDraft(1);
  draft.selections[wizard.slotId] = wizard;
  return draft;
}

describe("character projection", () => {
  it("shares one document read, conversion and calculation across concurrent and sequential consumers", async () => {
    const toObject = vi.fn(() => ({ name: "Wizard", system: { keyAbility: { value: ["int"] } } }));
    const fetch = vi.fn(async () => ({ name: "Wizard", img: "", toObject }));
    const draft = draftWithClass();
    const revision = createCharacterProjection({}, draft, fetch);
    const [document, first, second, source] = await Promise.all([
      revision.resolveDocument("class"),
      revision.effectiveBuildState(),
      revision.effectiveBuildState(),
      revision.fetchSelectionDocument({ ...wizard, slotId: "different-slot" }),
    ]);
    expect(first).toBe(second);
    expect(first.class?.document).toBe(document);
    expect(first.class?.keyAbilityOptions).toEqual(["int"]);
    expect(await revision.resolveDocument("class")).toBe(document);
    expect(source).not.toBe(document);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(toObject).toHaveBeenCalledTimes(1);

    // A fresh pass against the very same draft must see a changed pack document.
    toObject.mockReturnValue({ name: "Wizard", system: { keyAbility: { value: ["wis"] } } });
    const next = await createCharacterProjection({}, draft, fetch).effectiveBuildState();
    expect(next.class?.keyAbilityOptions).toEqual(["wis"]);
    expect(first.class?.keyAbilityOptions).toEqual(["int"]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(toObject).toHaveBeenCalledTimes(2);
  });

  it("keeps the actor fallback when an embedded item's source is missing", async () => {
    const actor = { items: [{ type: "class", name: "Custom", flags: { core: { sourceId: wizard.uuid } } }] };
    const fetch = vi.fn(async () => null);
    const revision = createCharacterProjection(actor, draftWithClass(), fetch);
    expect((await revision.effectiveBuildState()).class?.document.name).toBe("Custom");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("retries source and calculation failures and distinguishes different UUID fallbacks", async () => {
    const fetch = vi
      .fn(async () => ({ name: "Wizard", img: "", toObject: () => ({ name: "Wizard" }) }))
      .mockRejectedValueOnce(new Error("busy"));
    const revision = createCharacterProjection({}, draftWithClass(), fetch);
    await expect(revision.effectiveBuildState()).rejects.toThrow("busy");
    expect((await revision.effectiveBuildState()).class?.document.name).toBe("Wizard");
    expect(fetch).toHaveBeenCalledTimes(2);
    const load = vi.fn(async (ref: SelectionRef) => ref.uuid);
    const read = shareSelectionReads(load);
    await read(wizard);
    expect(await read({ ...wizard, uuid: "alternate" })).toBe("alternate");
    await read({ ...wizard, packId: "other.classes" });
    expect(load).toHaveBeenCalledTimes(3);
  });
});
