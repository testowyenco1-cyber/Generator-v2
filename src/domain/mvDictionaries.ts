/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ConstantLists, DEFAULT_CONSTANT_LISTS, cloneConstantLists } from './constants';

export type MvPoleCategory = 'transformatorowe' | 'liniowe' | 'pomiarowe' | 'inne';

export type MvDictionaryCategory = 'transformatorowe' | 'liniowe' | 'pomiarowe';

export const MV_DICTIONARY_CATEGORIES: Array<{
  id: MvDictionaryCategory;
  label: string;
  listKey: keyof ConstantLists;
  description: string;
}> = [
  {
    id: 'transformatorowe',
    label: 'Transformatorowe',
    listKey: 'wyposazenie_pol_sn_transformatorowe',
    description: 'Opisy wyposażenia wyłącznie dla pól transformatorowych i transformatorowo-wyłącznikowych.',
  },
  {
    id: 'liniowe',
    label: 'Liniowe',
    listKey: 'wyposazenie_pol_sn_liniowe',
    description: 'Opisy wyposażenia wyłącznie dla pól liniowych, odpływowych i liniowo-wyłącznikowych.',
  },
  {
    id: 'pomiarowe',
    label: 'Pomiarowe',
    listKey: 'wyposazenie_pol_sn_pomiarowe',
    description: 'Opisy wyposażenia wyłącznie dla pól pomiarowych (przekładniki napięciowe/prądowe).',
  },
];

export const MV_DICTIONARY_CATEGORY_LABELS: Record<MvPoleCategory, string> = {
  transformatorowe: 'Transformatorowe',
  liniowe: 'Liniowe',
  pomiarowe: 'Pomiarowe',
  inne: 'Pozostałe / nieprzypisane',
};

/**
 * Automatically recognizes the SN pole category from its configured pole name.
 */
export function classifyMvPoleKind(poleName: string | undefined | null): MvPoleCategory {
  const name = String(poleName || '').trim().toLowerCase();
  if (!name) return 'inne';
  if (name.includes('transformator') || name.includes('trafo')) {
    return 'transformatorowe';
  }
  if (name.includes('pomiar')) {
    return 'pomiarowe';
  }
  if (name.includes('liniow') || name.includes('odpływ') || name.includes('odplyw')) {
    return 'liniowe';
  }
  return 'inne';
}

/**
 * Resolves which dictionary key in ConstantLists applies to the given SN pole name.
 */
export function getMvPoleDictionaryKey(
  poleName: string | undefined | null
): keyof ConstantLists {
  const kind = classifyMvPoleKind(poleName);
  switch (kind) {
    case 'transformatorowe':
      return 'wyposazenie_pol_sn_transformatorowe';
    case 'liniowe':
      return 'wyposazenie_pol_sn_liniowe';
    case 'pomiarowe':
      return 'wyposazenie_pol_sn_pomiarowe';
    default:
      return 'wyposazenie_pol_sn';
  }
}

export type LegacyMvClassification = MvDictionaryCategory | 'unassigned';

/**
 * Strictly and conservatively classifies a legacy shared SN description.
 * Never guesses: if a description could apply to multiple pole kinds (e.g.
 * generic switch-disconnector or circuit-breaker without transformer/linear marker),
 * returns 'unassigned' so the user can assign it manually later.
 */
export function classifyLegacyMvDescription(
  description: string | undefined | null
): LegacyMvClassification {
  const text = String(description || '')
    .trim()
    .toLowerCase();
  if (!text) return 'unassigned';

  const hasVoltageTransformers =
    (text.includes('przekładnik') || text.includes('przekladnik')) &&
    (text.includes('napięciow') || text.includes('napieciow'));
  const hasExplicitPomiar =
    text.includes('pole pomiar') ||
    text.includes('pola pomiar') ||
    text.includes('pomiarowo-rozliczeniow') ||
    text.includes('przedział pomiar');

  if (hasVoltageTransformers || hasExplicitPomiar) {
    return 'pomiarowe';
  }

  const hasExplicitTrafo =
    text.includes('transformator') ||
    text.includes('trafo');
  const hasFuseDisconnector =
    (text.includes('bezpiecznik') || text.includes('wkładk') || text.includes('wkladk')) &&
    (text.includes('rozłącznik') || text.includes('rozlacznik'));

  if (hasExplicitTrafo || hasFuseDisconnector) {
    return 'transformatorowe';
  }

  const hasExplicitLinear =
    text.includes('pole liniow') ||
    text.includes('pola liniow') ||
    text.includes('pole odpływ') ||
    text.includes('pole odplyw') ||
    text.includes('cpz') ||
    text.includes('przepływu prądu zwarciowego') ||
    text.includes('przeplywu pradu zwarciowego');

  if (hasExplicitLinear) {
    return 'liniowe';
  }

  return 'unassigned';
}

function dedupeCleanStrings(items: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    if (typeof raw !== 'string') continue;
    const clean = raw.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

/**
 * Checks whether a stored constants object comes from before the 3-way SN split
 * (has legacy `wyposazenie_pol_sn` array and lacks all 3 specialized keys).
 */
export function needsLegacyMvDictionaryMigration(
  raw: Record<string, unknown> | null | undefined
): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const hasAnyNewKey =
    Array.isArray(raw.wyposazenie_pol_sn_transformatorowe) ||
    Array.isArray(raw.wyposazenie_pol_sn_liniowe) ||
    Array.isArray(raw.wyposazenie_pol_sn_pomiarowe);
  if (hasAnyNewKey) return false;
  return Array.isArray(raw.wyposazenie_pol_sn);
}

/**
 * Normalizes and (when needed) migrates a stored constants payload into the
 * split SN pole dictionary schema without losing or guessing any existing entries.
 */
export function normalizeAndMigrateConstants(raw: unknown): ConstantLists {
  const defaults = cloneConstantLists(DEFAULT_CONSTANT_LISTS);
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const result = cloneConstantLists(defaults);

  for (const key of Object.keys(defaults) as Array<keyof ConstantLists>) {
    if (Array.isArray(source[key])) {
      result[key] = dedupeCleanStrings(source[key] as unknown[]);
    }
  }

  if (needsLegacyMvDictionaryMigration(source)) {
    const legacyList = dedupeCleanStrings(source.wyposazenie_pol_sn as unknown[]);
    const transformatorowe: string[] = [];
    const liniowe: string[] = [];
    const pomiarowe: string[] = [];
    const unassigned: string[] = [];

    for (const item of legacyList) {
      const bucket = classifyLegacyMvDescription(item);
      if (bucket === 'transformatorowe') {
        transformatorowe.push(item);
      } else if (bucket === 'liniowe') {
        liniowe.push(item);
      } else if (bucket === 'pomiarowe') {
        pomiarowe.push(item);
      } else {
        unassigned.push(item);
      }
    }

    result.wyposazenie_pol_sn_transformatorowe = transformatorowe;
    result.wyposazenie_pol_sn_liniowe = liniowe;
    result.wyposazenie_pol_sn_pomiarowe = pomiarowe;
    result.wyposazenie_pol_sn = unassigned;
  }

  return result;
}
