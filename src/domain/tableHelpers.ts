/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ChecklistSection,
  DEFAULT_AUXILIARY_POWER_DESCRIPTION,
  ScopeListItem,
  StationItem,
} from './types';
import { getScopeSectionItems, withScopeItems } from './scopeLists';
import { isAutoTelemechanicsScopeItem } from './telemechanics';

export interface BuildingTypeOption {
  value: string;
  label: string;
}

/**
 * Builds deduplicated building type dropdown options from `constants.typy_stacji`
 * while guaranteeing `komponenty` and preserving any custom current value.
 */
export function getTableBuildingTypeOptions(
  dictionaryTypes: readonly string[] | undefined | null,
  currentType: string | undefined | null
): BuildingTypeOption[] {
  const seenUpper = new Set<string>();
  const options: BuildingTypeOption[] = [];

  const sourceList =
    Array.isArray(dictionaryTypes) && dictionaryTypes.length > 0
      ? dictionaryTypes
      : ['NZ', 'BEK', 'ZKSN', 'OBUDOWA', 'KOMPONENTY'];

  for (const raw of sourceList) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const upper = clean.toUpperCase();
    if (seenUpper.has(upper)) continue;
    seenUpper.add(upper);

    if (upper === 'KOMPONENTY') {
      options.push({ value: 'komponenty', label: 'Komponenty' });
    } else {
      options.push({ value: clean, label: clean });
    }
  }

  if (!seenUpper.has('KOMPONENTY')) {
    seenUpper.add('KOMPONENTY');
    options.push({ value: 'komponenty', label: 'Komponenty' });
  }

  const currentClean = String(currentType || '').trim();
  if (currentClean && !seenUpper.has(currentClean.toUpperCase())) {
    options.push({ value: currentClean, label: currentClean });
  }

  return options;
}

/**
 * Normalizes a station's building type value to match the canonical dropdown option values.
 */
export function resolveTableBuildingTypeSelectValue(
  rawType: string | undefined | null,
  isBuildingOmitted?: boolean
): string {
  const clean = String(rawType || '').trim();
  if (isBuildingOmitted || clean.toLowerCase() === 'komponenty') {
    return 'komponenty';
  }
  return clean || 'NZ';
}

/**
 * Toggles RPW & TPW (`potrzeby_wlasne.wlaczone`) directly on `StationItem`
 * while preserving any existing custom description (or initializing the default text).
 */
export function toggleStationAuxPower(
  station: StationItem,
  enabled: boolean
): StationItem {
  const existingOpis = station.potrzeby_wlasne?.opis;
  const resolvedOpis =
    existingOpis !== undefined && existingOpis !== null && existingOpis.trim() !== ''
      ? existingOpis
      : DEFAULT_AUXILIARY_POWER_DESCRIPTION;

  return {
    ...station,
    potrzeby_wlasne: {
      wlaczone: enabled,
      opis: resolvedOpis,
    },
  };
}

export interface SplitScopeResult {
  customItems: ScopeListItem[];
  standardItems: ScopeListItem[];
  standardCount: number;
}

/**
 * Splits a `ChecklistSection` into standard dictionary items (already rendered by
 * the document preview/Detailed Mode) and custom/non-standard items edited in Table Mode.
 */
export function splitScopeCustomAndStandard(
  section: ChecklistSection | undefined | null,
  dictionaryEntries: readonly string[] | undefined | null,
  idPrefix = 'scope'
): SplitScopeResult {
  const allItems = getScopeSectionItems(section, idPrefix);
  const dictSet = new Set(
    (Array.isArray(dictionaryEntries) ? dictionaryEntries : [])
      .map((entry) => String(entry ?? '').trim())
      .filter(Boolean)
  );

  const customItems: ScopeListItem[] = [];
  const standardItems: ScopeListItem[] = [];

  for (const item of allItems) {
    const trimmed = item.tekst.trim();
    if (isAutoTelemechanicsScopeItem(item) || (trimmed !== '' && dictSet.has(trimmed))) {
      standardItems.push(item);
    } else {
      customItems.push(item);
    }
  }

  return {
    customItems,
    standardItems,
    standardCount: standardItems.length,
  };
}

/**
 * Appends a new custom delivery point to a `ChecklistSection` while leaving
 * existing standard items completely untouched.
 */
export function addCustomScopeItem(
  section: ChecklistSection | undefined | null,
  newId: string,
  initialText = '',
  idPrefix = 'scope'
): ChecklistSection {
  const current = getScopeSectionItems(section, idPrefix);
  return withScopeItems([...current, { id: newId, tekst: initialText }]);
}

/**
 * Updates a single custom item's text without altering any standard items.
 */
export function updateCustomScopeItem(
  section: ChecklistSection | undefined | null,
  itemId: string,
  tekst: string,
  idPrefix = 'scope'
): ChecklistSection {
  const current = getScopeSectionItems(section, idPrefix);
  return withScopeItems(
    current.map((item) => (item.id === itemId ? { ...item, tekst } : item))
  );
}

/**
 * Removes a single custom item by ID without touching standard items or other sections.
 */
export function removeCustomScopeItem(
  section: ChecklistSection | undefined | null,
  itemId: string,
  idPrefix = 'scope'
): ChecklistSection {
  const current = getScopeSectionItems(section, idPrefix);
  return withScopeItems(current.filter((item) => item.id !== itemId));
}
