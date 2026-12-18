import type { DraftState } from "../../types.js";
import { resolveAcquisitionPrice } from "../domain/acquisition-ledger.js";
import type { AcquisitionLineDraft, AcquisitionPriceSnapshot } from "../domain/acquisition-types.js";
import { hasApplyRecoveryState } from "./draft-lifecycle-service.js";

export function equipmentSpentCopper(lines: readonly AcquisitionLineDraft[]): number {
  return lines.reduce((sum, line) => {
    if (line.funding.lane === "class-grant") return sum;
    const resolved = resolveAcquisitionPrice(line.price);
    if (resolved.ok === false) return sum + line.price.linePriceCopper;
    return sum + (line.funding.lane === "allowance" ? resolved.value.supplementalCopper : resolved.value.totalCopper);
  }, 0);
}

export function equipmentUsedAllowanceIds(lines: readonly AcquisitionLineDraft[]): Set<string> {
  return new Set(
    lines.flatMap(({ funding }) =>
      funding.lane === "allowance" && funding.assignment.mode === "player" ? [funding.assignment.allowanceId] : []
    )
  );
}

/** Bundles, configured purchases and unresolved browse prices still require the detail view. */
export function isSimpleEquipmentPrice(price: AcquisitionPriceSnapshot | null | undefined): boolean {
  return (
    !!price &&
    !price.configurationComponents &&
    price.configurationPriceCopper === 0 &&
    price.requestedQuantity === 1 &&
    price.materializedQuantity === 1 &&
    price.pricePer === 1
  );
}

export function canQuickAddEquipment(draft: DraftState): boolean {
  const acquisition = draft.acquisition;
  return (
    !!acquisition?.policySnapshot &&
    acquisition.disposition.kind === "unreviewed" &&
    !draft.acquisitionCorrupt &&
    !hasApplyRecoveryState(draft) &&
    !acquisition.classGrantReconciliations.length
  );
}

/** Check the authoritative prepared line against the displayed quote and the cart as of command execution. */
export function canCommitEquipmentQuickAdd(
  draft: DraftState,
  line: AcquisitionLineDraft,
  priceCopper: number
): boolean {
  const acquisition = draft.acquisition;
  const policy = acquisition?.policySnapshot?.material;
  if (
    !acquisition ||
    !policy ||
    !canQuickAddEquipment(draft) ||
    !line.policyDecision.eligible ||
    line.funding.lane !== "currency" ||
    line.kitExpansion ||
    !isSimpleEquipmentPrice(line.price) ||
    line.price.linePriceCopper !== priceCopper ||
    acquisition.plannedClassGrants.some((grant) => grant.expected.sourceUuid === line.sourceUuid)
  ) {
    return false;
  }

  if (policy.resolvedRecipe.kind === "permanent-items" && line.permanence === "permanent") {
    const used = equipmentUsedAllowanceIds(acquisition.lines);
    if (
      policy.allowances.some((allowance) => allowance.itemLevel >= line.itemLevel && !used.has(allowance.allowanceId))
    ) {
      return false;
    }
  }
  return equipmentSpentCopper(acquisition.lines) + priceCopper <= policy.budgetCopper;
}
