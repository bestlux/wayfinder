import { describe, expect, it, vi } from "vitest";
import { findCurrencyCartAggregationTargets } from "../src/wayfinder/domain/acquisition-aggregation";
import { acquisitionLine, acquisitionPrice } from "./fixtures/acquisition-fixture";

describe("currency cart aggregation", () => {
  it("skips material comparisons for empty carts and unrelated sources", () => {
    const line = acquisitionLine();
    const readPolicy = vi.fn(() => line.policyDecision);
    const watchedLine = (sourceUuid: string) => ({
      ...line,
      sourceUuid,
      get policyDecision() {
        return readPolicy();
      },
    });
    const incoming = watchedLine(line.sourceUuid);
    const other = watchedLine("Compendium.pf2e.equipment-srd.Item.other");

    expect(findCurrencyCartAggregationTargets([], incoming)).toEqual([]);
    expect(findCurrencyCartAggregationTargets([other], incoming)).toEqual([]);
    expect(readPolicy).not.toHaveBeenCalled();
  });

  it("preserves cart order and requires the full price and policy basis for the same source", () => {
    const incoming = acquisitionLine({ lineId: "incoming" });
    const first = acquisitionLine({ lineId: "first", requestedQuantity: 4 });
    const last = acquisitionLine({ lineId: "last" });
    const lines = [
      first,
      acquisitionLine({ lineId: "other-document", documentFingerprint: "changed" }),
      acquisitionLine({ lineId: "other-price", price: acquisitionPrice({ size: "large" }) }),
      acquisitionLine({
        lineId: "other-policy",
        policyDecision: { ...incoming.policyDecision, publicationSlug: "gm-core" },
      }),
      last,
    ];

    expect(findCurrencyCartAggregationTargets(lines, incoming)).toEqual([first, last]);
  });
});
