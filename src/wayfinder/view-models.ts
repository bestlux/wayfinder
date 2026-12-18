import type {
  AbilityKey,
  BoostLevel,
  OptionRecord,
  PickerFilterMenuKind,
  PickerInfoState,
  PickerSuppressionNotice,
  SingletonChoiceMeta,
} from "../types.js";
import type { EquipmentComparisonFacts } from "./application/equipment-comparison-facts.js";
import type { FeatTraitFilterPane } from "./panes/feat-trait-filters.js";

export interface StepNavRow {
  id: string;
  index: number;
  level: number;
  title: string;
  active: boolean;
  complete: boolean;
  invalidated: boolean;
  modeLabel: string;
  status: string;
  firstInLevel: boolean;
}

export interface RailLevelGroup {
  level: number;
  steps: readonly StepNavRow[];
  completedCount: number;
  stepCount: number;
  active: boolean;
  invalidated: boolean;
  expanded: boolean;
}

export interface SummaryItem {
  label: string;
  value: string;
  complete: boolean;
}

export interface DetailRow {
  label: string;
  value: string;
}

export interface PreviewPane {
  title: string;
  img: string;
  source: string | null;
  rarity: string | null;
  tags: string[];
  details: DetailRow[];
  description: string;
  disclosure?: string | null;
  selected: boolean;
  selectedLabel: string;
  value: string;
}

export interface PickerFilterGroupPane {
  key: PickerFilterMenuKind;
  label: string;
  summaryLabel: string;
  selectedCount: number;
  isOpen: boolean;
  range: boolean;
  options: Array<{
    value: string;
    label: string;
    count: number;
    selected: boolean;
  }>;
  values: Array<{
    value: number;
    label: string;
    minimumSelected: boolean;
    maximumSelected: boolean;
    minimumRangeStart: number;
    minimumRangeEnd: number;
    maximumRangeStart: number;
    maximumRangeEnd: number;
  }>;
}

export type PaneTemplateKind =
  | "pick-item"
  | "manual"
  | "boost"
  | "skill-increase"
  | "skill-training"
  | "singleton-choice"
  | "language-choice"
  | "class-choice"
  | "spell-choice"
  | "starting-equipment";

export interface PickStepPane {
  kind: "pick-item";
  templateKind: "pick-item";
  stepId: string;
  slotId: string;
  level: number;
  modeLabel: string;
  title: string;
  description: string;
  search: string;
  activeFilterCount: number;
  selectedValue: string;
  selectedLabel: string | null;
  resultCount: number;
  contextNote: string | null;
  infoState: PickerInfoState | null;
  suppressionNotice: PickerSuppressionNotice | null;
  filterGroups: PickerFilterGroupPane[];
  traitFilter?: FeatTraitFilterPane;
  options: Array<OptionRecord & { selected: boolean; previewing: boolean; sourceLabel: string }>;
  preview: PreviewPane | null;
}

export interface ManualStepPane {
  kind: "manual";
  templateKind: "manual";
  stepId: string;
  slotId: string;
  level: number;
  modeLabel: string;
  title: string;
  description: string;
  completed: boolean;
  selectedLabel: string;
}

export interface BoostAttributeButton {
  attribute: AbilityKey;
  label: string;
  selected: boolean;
  disabled: boolean;
  partial?: boolean;
}

export interface VoluntaryFlawButton {
  attribute: AbilityKey;
  label: string;
  flawSelected: boolean;
  flawDisabled: boolean;
  secondFlawSelected: boolean;
  secondFlawDisabled: boolean;
  showSecondFlaw: boolean;
  boostSelected: boolean;
  boostDisabled: boolean;
  showBoost: boolean;
}

export interface BoostAbilitySummary {
  attribute: AbilityKey;
  label: string;
  modifierLabel: string;
  partial: boolean;
}

export interface BoostStepPane {
  kind: "boost";
  templateKind: "boost";
  stepId: string;
  slotId: string;
  level: number;
  modeLabel: string;
  title: string;
  description: string;
  blocked: boolean;
  blockedTitle: string | null;
  blockedMessage: string | null;
  completed: boolean;
  selectedLabel: string;
  abilitySummary: BoostAbilitySummary[];
  ancestrySection: null | {
    mode: "standard" | "alternate";
    canToggleAlternate: boolean;
    remaining: number;
    buttons: BoostAttributeButton[];
  };
  voluntarySection: null | {
    enabled: boolean;
    legacy: boolean;
    buttons: VoluntaryFlawButton[];
  };
  backgroundSection: null | {
    remaining: number;
    buttons: BoostAttributeButton[];
  };
  classSection: null | {
    options: BoostAttributeButton[];
  };
  levelSection: {
    level: number;
    batchLevel: BoostLevel;
    remaining: number;
    buttons: BoostAttributeButton[];
  };
}

export interface SkillOption {
  slug: string;
  label: string;
  currentRank: number;
  currentRankLabel: string;
  currentRankCode: string;
  targetRank: number;
  targetRankLabel: string;
  targetRankCode: string;
  selected: boolean;
  disabled: boolean;
  disabledReason: string | null;
}

export interface SkillIncreaseStepPane {
  kind: "skill-increase";
  templateKind: "skill-increase";
  stepId: string;
  slotId: string;
  level: number;
  modeLabel: string;
  title: string;
  description: string;
  completed: boolean;
  selectedLabel: string;
  maxRankLabel: string;
  skills: SkillOption[];
}

export interface SkillTrainingRuleChoicePane {
  key: string;
  prompt: string;
  sourceLabel: string;
  selectedSlug: string | null;
  selectedLabel: string | null;
  unavailableLegend: string | null;
  options: Array<{
    slug: string;
    label: string;
    currentRank: number;
    currentRankLabel: string;
    currentRankCode: string;
    keyAbility: string | null;
    selected: boolean;
    disabled: boolean;
    disabledReason: string | null;
  }>;
}

export interface SkillTrainingLoreChoicePane {
  key: string;
  prompt: string;
  sourceLabel: string;
  value: string;
  placeholder: string;
  allowCustom: boolean;
  suggestions: Array<{
    value: string;
    selected: boolean;
  }>;
}

export interface SkillTrainingStepPane {
  kind: "skill-training";
  templateKind: "skill-training";
  stepId: string;
  slotId: string;
  level: number;
  modeLabel: string;
  title: string;
  description: string;
  completed: boolean;
  selectedLabel: string;
  className: string;
  fixedSkills: string[];
  fixedLores: string[];
  choiceSections: SkillTrainingRuleChoicePane[];
  loreSections: SkillTrainingLoreChoicePane[];
  additionalCount: number;
  additionalRemaining: number;
  additionalSkills: Array<SkillOption & { selected: boolean }>;
}

export interface ClassChoiceStepPane {
  kind: "class-choice" | "class-archetype";
  templateKind: "class-choice";
  stepId: string;
  slotId: string;
  level: number;
  modeLabel: string;
  title: string;
  description: string;
  completed: boolean;
  selectedLabel: string;
  eyebrow: string;
  action: "select-class-choice" | "select-class-archetype";
  sourceName: string;
  dependsOn: "class" | "deity";
  blocked: boolean;
  blockedTitle: string | null;
  blockedMessage: string | null;
  options: Array<{
    value: string;
    label: string;
    img: string | null;
    detail: string | null;
    selected: boolean;
  }>;
}

export interface SingletonChoiceStepPane {
  kind: "singleton-choice";
  templateKind: "singleton-choice";
  stepId: string;
  slotId: string;
  level: number;
  modeLabel: string;
  title: string;
  description: string;
  completed: boolean;
  selectedLabel: string;
  sourceName: string;
  sourceItemType: SingletonChoiceMeta["sourceItemType"];
  options: Array<{
    value: string;
    label: string;
    img: string | null;
    detail: string | null;
    selected: boolean;
  }>;
}

interface LanguageChoiceOptionPane {
  value: string;
  label: string;
  requiresGmApproval: boolean;
  selected: boolean;
}

export interface LanguageChoiceStepPane {
  kind: "language-choice";
  templateKind: "language-choice";
  stepId: string;
  slotId: string;
  level: number;
  modeLabel: string;
  title: string;
  description: string;
  completed: boolean;
  selectedLabel: string | null;
  selectedValues: string[];
  selectedCount: number;
  requiredCount: number;
  remainingCount: number;
  sourceName: string;
  grantedLanguages: string[];
  sourceOptions: LanguageChoiceOptionPane[];
  approvalOptions: LanguageChoiceOptionPane[];
  approvalOptionCount: number;
  approvalOptionsOpen: boolean;
}

export interface SpellChoiceStepPane {
  kind: "spell-choice";
  templateKind: "spell-choice";
  stepId: string;
  slotId: string;
  level: number;
  modeLabel: string;
  title: string;
  description: string;
  search: string;
  activeFilterCount: number;
  selectedValues: string[];
  selectedLabel: string | null;
  selectedCount: number;
  requiredCount: number;
  remainingCount: number;
  excessCount: number;
  selectionState: "incomplete" | "complete" | "excess" | "invalid";
  resultCount: number;
  contextNote: string | null;
  infoState: PickerInfoState | null;
  suppressionNotice: PickerSuppressionNotice | null;
  destinationLabel: string;
  sourceName: string;
  rarityAccess: {
    visible: boolean;
    available: boolean;
    granted: boolean;
    locked: boolean;
    state: "none" | "unresolved" | "stale" | "attested" | "unused";
    basisLabel: string | null;
    reason: string | null;
    authorName: string | null;
    attestedAt: string | null;
    descriptionId: string;
  };
  filterGroups: PickerFilterGroupPane[];
  selectedSpells: Array<{
    value: string;
    name: string;
    rankLabel: string;
  }>;
  options: Array<
    OptionRecord & {
      selected: boolean;
      previewing: boolean;
      sourceLabel: string;
      rankLabel: string;
    }
  >;
  preview: PreviewPane | null;
}

export interface StartingEquipmentCatalogueRecord {
  /** Optional catalogue facts; cart-only metadata may not contain an item comparison. */
  readonly comparison?: EquipmentComparisonFacts | null;
  readonly sourceUuid: string;
  readonly name: string;
  readonly itemType: string;
  readonly level: number;
  readonly rarity: "common" | "uncommon" | "rare" | "unique";
  readonly sourceLabel: string;
  readonly priceCopper: number | null;
  readonly priceLabel: string;
  readonly priceContext?: {
    readonly materializedQuantity: number;
    readonly pricePer: number;
  } | null;
  /** Browse-only exact price enrichment is still pending; transaction actions always resolve afresh. */
  readonly pricePending?: boolean;
  /** Exact single-item quote without configuration. Always re-resolved before purchase. */
  readonly simplePrice?: boolean;
  readonly bulkLabel: string;
  readonly handsLabel: string | null;
  readonly traits: readonly string[];
  readonly available: boolean;
  readonly unavailableReason: string | null;
  readonly exceptionRequestable: boolean;
  readonly titanMaulerEligible: boolean;
}

export interface StartingEquipmentCataloguePaneRow extends StartingEquipmentCatalogueRecord {
  readonly quickAdd?: {
    readonly priceCopper: number;
    readonly label: string;
    readonly ariaLabel: string;
    readonly focusId: string;
  };
  readonly comparisonLabel: string | null;
  readonly comparisonExplanation: string | null;
  readonly typeIcon: string;
  readonly levelLabel: string;
  readonly rarityLabel: string;
  readonly itemTypeLabel: string;
  readonly resultIndex: number;
  readonly resultPosition: number;
  readonly currencyAffordable: boolean;
  readonly previewing: boolean;
  readonly canAdd: boolean;
  readonly resultLabel: string;
  readonly canBuyWithCurrency: boolean;
  readonly previewAriaLabel: string;
  readonly previewFocusId: string;
  readonly buyAriaLabel: string;
  readonly buyFocusId: string;
  readonly unavailableAriaLabel: string;
  readonly allowanceOptions: readonly { allowanceId: string; label: string; ariaLabel: string; focusId: string }[];
  readonly canChooseTitanMauler: boolean;
  readonly titanMaulerAriaLabel: string;
  readonly titanMaulerFocusId: string;
  readonly canRequestException: boolean;
  readonly requestExceptionAriaLabel: string;
  readonly requestExceptionFocusId: string;
  readonly canApproveException: boolean;
  readonly approveExceptionAriaLabel: string;
  readonly approveExceptionFocusId: string;
}

export interface StartingEquipmentStepPane {
  kind: "starting-equipment";
  templateKind: "starting-equipment";
  stepId: string;
  slotId: string;
  level: number;
  modeLabel: string;
  title: string;
  description: string;
  initialized: boolean;
  corrupt: boolean;
  setup: {
    awaitingAuthority: boolean;
    canChooseRecipe: boolean;
    selectedRecipe: "permanent-items" | "lump-sum" | null;
    recipeOptions: readonly {
      value: "permanent-items" | "lump-sum";
      label: string;
      selected: boolean;
    }[];
    authorityMessage: string | null;
    canActivate: boolean;
    canRequest: boolean;
    requestOutcomeMessage: string | null;
    pendingRequests: readonly {
      requestId: string;
      requesterName: string;
      requestedAt: string;
      requestedAtLabel: string;
      reason: string;
      kindLabel: string;
      approvalRecorded: boolean;
      canApprove: boolean;
      canDecline: boolean;
    }[];
    activeJudgmentId: string | null;
    canRevoke: boolean;
    canSetCustomLumpSum: boolean;
    canGrantExtraAllowance: boolean;
  };
  policy: {
    recipeLabel: string;
    budgetLabel: string;
    automaticEligibilityLabel: string;
    authorityLabel: string;
    recipeSelectionLabel: string;
    handoffLabel: string;
    explanations: readonly string[];
    allowances: readonly {
      allowanceId: string;
      itemLevel: number;
      label: string;
      statusLabel: string;
      used: boolean;
    }[];
    gmToolsAvailable: boolean;
  };
  catalogue: {
    state: "pending" | "ready" | "error";
    message: string;
    diagnostics: readonly {
      code: string;
      packId: string;
      sourceIdentity: string | null;
      message: string;
    }[];
    search: string;
    searchDisabled: boolean;
    filters: readonly {
      key: string;
      label: string;
      value: string;
      count: number;
      selected: boolean;
      focusId: string;
    }[];
    typeFilters: readonly {
      key: "type";
      label: string;
      value: string;
      icon: string;
      count: number;
      selected: boolean;
      focusId: string;
    }[];
    rarityFilters: readonly {
      key: "rarity";
      label: string;
      value: string;
      count: number;
      selected: boolean;
      focusId: string;
    }[];
    sourceFilters: readonly {
      key: "source";
      label: string;
      value: string;
      count: number;
      selected: boolean;
      focusId: string;
    }[];
    traitFilters: readonly {
      key: "trait";
      label: string;
      value: string;
      count: number;
      selected: boolean;
      focusId: string;
    }[];
    availabilityFilter: null | {
      key: "availability";
      label: string;
      value: "available";
      count: number;
      selected: boolean;
      focusId: string;
    };
    titanMaulerFilter: null | {
      key: "titan-mauler";
      label: string;
      value: "eligible";
      count: number;
      selected: boolean;
      focusId: string;
    };
    levelFilter: null | {
      active: boolean;
      label: string;
      summaryLabel: string;
      values: readonly {
        value: number;
        label: string;
        minimumSelected: boolean;
        maximumSelected: boolean;
        minimumRangeStart: number;
        minimumRangeEnd: number;
        maximumRangeStart: number;
        maximumRangeEnd: number;
      }[];
    };
    hasSourceFilters: boolean;
    hasTraitFilters: boolean;
    rarityFilterActive: boolean;
    rarityFilterLabel: string;
    sourceFilterActive: boolean;
    sourceFilterLabel: string;
    traitFilterActive: boolean;
    traitFilterLabel: string;
    openFilterPanel: "level" | "rarity" | "source" | "trait" | null;
    levelPanelOpen: boolean;
    rarityPanelOpen: boolean;
    sourcePanelOpen: boolean;
    traitPanelOpen: boolean;
    sourceSearch: string;
    sourceResultAnnouncement: string;
    traitSearch: string;
    traitResultAnnouncement: string;
    totalResultCount: number;
    visibleResultCount: number;
    resultOffset: number;
    resultLimit: number;
    leadingSpacerPx: number;
    trailingSpacerPx: number;
    hasPreviousWindow: boolean;
    hasNextWindow: boolean;
    previousWindowOffset: number;
    nextWindowOffset: number;
    resultAnnouncement: string;
    hiddenResultCount: number;
    narrowSearchHint: string | null;
    /** Identifies the ordered source UUID sequence for the stable catalogue controller. */
    rowOrderKey: string;
    /** Ordered lightweight identities; row localization is deferred to the mounted-row controller. */
    sourceUuids: readonly string[];
    hasItems: boolean;
    preview:
      | (StartingEquipmentCatalogueRecord & {
          comparisonLabel: string | null;
          comparisonExplanation: string | null;
          description: string;
          typeIcon: string;
          currencyAffordable: boolean;
          canAdd: boolean;
          canBuyWithCurrency: boolean;
          buyAriaLabel: string;
          buyFocusId: string;
          unavailableAriaLabel: string;
          allowanceOptions: readonly { allowanceId: string; label: string; ariaLabel: string; focusId: string }[];
          canChooseTitanMauler: boolean;
          titanMaulerAriaLabel: string;
          titanMaulerFocusId: string;
          canRequestException: boolean;
          requestExceptionAriaLabel: string;
          requestExceptionFocusId: string;
          canApproveException: boolean;
          approveExceptionAriaLabel: string;
          approveExceptionFocusId: string;
        })
      | null;
  };
  cart: {
    lines: readonly {
      lineId: string;
      sourceUuid: string;
      name: string;
      quantity: number;
      priceLabel: string;
      configurationLabel: string | null;
      fundingLabel: string;
      canRemove: boolean;
      canChangeQuantity: boolean;
      unavailableReason: string | null;
      focusId: string;
      quantityAriaLabel: string;
      quantityStep: number;
      quantityFocusId: string;
      decreaseAriaLabel: string;
      decreaseFocusId: string;
      increaseAriaLabel: string;
      increaseFocusId: string;
      removeAriaLabel: string;
      removeFocusId: string;
      children: readonly { name: string; quantity: number; nested: boolean }[];
    }[];
    empty: boolean;
    count: number;
    budgetLabel: string;
    spentLabel: string;
    remainingLabel: string;
    spentPercent: number;
    overspent: boolean;
    announcement: string;
  };
  titanMauler: {
    required: boolean;
    selected: boolean;
    selectedName: string | null;
  };
  review: {
    disposition: "not-started" | "unreviewed" | "purchase-ledger" | "retain-all" | "handoff";
    label: string;
    settled: boolean;
    canReviewPurchases: boolean;
    canRetainAll: boolean;
  };
  handoff: {
    active: boolean;
    acknowledged: boolean;
    reasons: readonly string[];
  };
}

export type ActivePane =
  | PickStepPane
  | ManualStepPane
  | BoostStepPane
  | SkillIncreaseStepPane
  | SkillTrainingStepPane
  | SingletonChoiceStepPane
  | LanguageChoiceStepPane
  | ClassChoiceStepPane
  | SpellChoiceStepPane
  | StartingEquipmentStepPane
  | null;
