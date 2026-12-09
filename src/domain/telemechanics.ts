/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ChecklistSection, ScopeListItem, StationItem, TelemechanicsSpec } from './types';
import { getScopeSectionItems, withScopeItems } from './scopeLists';

export const TELEMECHANICS_VARIANTS = [
  'Szafa telemechaniki - ze sterownikiem',
  'Szafa telemechaniki - ze sterownikiem RTU',
  'Szafa telemechaniki - ze sterownikiem BTC',
  'Szafa telemechaniki - bez sterownika',
  'Szafa telemechaniki - Rezerwa miejsca',
  'Własny opis',
] as const;

export type TelemechanicsVariant = (typeof TELEMECHANICS_VARIANTS)[number];

export const DEFAULT_TELEMECHANICS_VARIANT: TelemechanicsVariant =
  'Szafa telemechaniki - ze sterownikiem';

export const TELEMECHANICS_SCOPE_TEXT_CABINET = 'Szafa telemechaniki.';
export const TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS = 'Edycja kanału i testy telemechaniki.';
export const TELEMECHANICS_SCOPE_TEXT_RESERVE = 'Szafa telemechaniki (rezerwa miejsca).';

export const TELEMECHANICS_TABLE_LABELS: Record<TelemechanicsVariant, string> = {
  'Szafa telemechaniki - ze sterownikiem': 'Ze sterownikiem',
  'Szafa telemechaniki - ze sterownikiem RTU': 'Ze sterownikiem RTU',
  'Szafa telemechaniki - ze sterownikiem BTC': 'Ze sterownikiem BTC',
  'Szafa telemechaniki - bez sterownika': 'Bez sterownika',
  'Szafa telemechaniki - Rezerwa miejsca': 'Rezerwa miejsca',
  'Własny opis': 'Własny opis...',
};

const PRESET_STRING_SET = new Set<string>(
  TELEMECHANICS_VARIANTS.filter((v) => v !== 'Własny opis').map((v) => v.toLowerCase())
);

const LEGACY_AUTO_TELEMECHANICS_TEXTS = new Set<string>([
  'szafa telemechaniki, sensory prądowe i napięciowe',
  'szafa telemechaniki',
  'szafa telemechaniki.',
  'edycja kanału i testy telemechaniki',
  'edycja kanału i testy telemechaniki.',
  'szafa telemechaniki (rezerwa miejsca)',
  'szafa telemechaniki (rezerwa miejsca).',
]);

export interface TelemechanicsScopeRule {
  active: boolean;
  included: string[];
  notIncluded: string[];
}

export function resolveTelemechanicsVariant(
  tele: Partial<TelemechanicsSpec> | undefined | null
): TelemechanicsVariant {
  const explicit = String(tele?.wariant || '').trim().toLowerCase();
  if (explicit === 'własny opis' || explicit === 'wlasny opis') {
    return 'Własny opis';
  }
  if (
    explicit === 'szafa telemechaniki - rezerwa miejsca' ||
    explicit === 'rezerwa miejsca'
  ) {
    return 'Szafa telemechaniki - Rezerwa miejsca';
  }
  if (
    explicit === 'szafa telemechaniki - bez sterownika' ||
    explicit === 'bez sterownika'
  ) {
    return 'Szafa telemechaniki - bez sterownika';
  }
  if (
    explicit === 'szafa telemechaniki - ze sterownikiem btc' ||
    explicit === 'btc'
  ) {
    return 'Szafa telemechaniki - ze sterownikiem BTC';
  }
  if (
    explicit === 'szafa telemechaniki - ze sterownikiem rtu' ||
    explicit === 'rtu'
  ) {
    return 'Szafa telemechaniki - ze sterownikiem RTU';
  }
  if (
    explicit === 'szafa telemechaniki - ze sterownikiem' ||
    explicit === 'szafa ze sterownikiem'
  ) {
    return 'Szafa telemechaniki - ze sterownikiem';
  }

  const ctrl = String(tele?.sterownik || '').trim().toLowerCase();
  if (!ctrl || ctrl === 'szafa ze sterownikiem' || ctrl === 'szafa telemechaniki - ze sterownikiem') {
    return DEFAULT_TELEMECHANICS_VARIANT;
  }
  if (ctrl.includes('rezerwa')) return 'Szafa telemechaniki - Rezerwa miejsca';
  if (ctrl.includes('bez sterownika')) return 'Szafa telemechaniki - bez sterownika';
  if (ctrl.includes('btc')) return 'Szafa telemechaniki - ze sterownikiem BTC';
  if (ctrl.includes('rtu')) return 'Szafa telemechaniki - ze sterownikiem RTU';

  return 'Własny opis';
}

export function applyTelemechanicsVariant(
  tele: TelemechanicsSpec,
  variant: TelemechanicsVariant
): TelemechanicsSpec {
  if (variant === 'Własny opis') {
    const currentCtrl = (tele.sterownik || '').trim();
    const isPresetOrGeneric =
      !currentCtrl ||
      PRESET_STRING_SET.has(currentCtrl.toLowerCase()) ||
      currentCtrl.toLowerCase() === 'szafa ze sterownikiem' ||
      currentCtrl.toUpperCase() === 'RTU' ||
      currentCtrl.toUpperCase() === 'BTC';

    return {
      ...tele,
      wlaczone: true,
      wariant: 'Własny opis',
      sterownik: isPresetOrGeneric ? '' : currentCtrl,
    };
  }

  return {
    ...tele,
    wlaczone: true,
    wariant: variant,
    sterownik: variant,
  };
}

export function formatTelemechanicsDocumentText(tele: TelemechanicsSpec): string {
  const variant = resolveTelemechanicsVariant(tele);
  const ctrl = (tele.sterownik || '').trim();
  const sensory = (tele.sensory || '').trim();

  let mainLine: string;

  if (variant === 'Własny opis') {
    mainLine = ctrl || 'Szafa telemechaniki';
  } else if (variant === 'Szafa telemechaniki - ze sterownikiem RTU') {
    const hasSpecificModel =
      ctrl &&
      !PRESET_STRING_SET.has(ctrl.toLowerCase()) &&
      ctrl.toUpperCase() !== 'RTU';
    mainLine = hasSpecificModel
      ? `Szafa telemechaniki - ze sterownikiem RTU (${ctrl})`
      : 'Szafa telemechaniki - ze sterownikiem RTU';
  } else if (variant === 'Szafa telemechaniki - ze sterownikiem BTC') {
    const hasSpecificModel =
      ctrl &&
      !PRESET_STRING_SET.has(ctrl.toLowerCase()) &&
      ctrl.toUpperCase() !== 'BTC';
    mainLine = hasSpecificModel
      ? `Szafa telemechaniki - ze sterownikiem BTC (${ctrl})`
      : 'Szafa telemechaniki - ze sterownikiem BTC';
  } else {
    mainLine = variant;
  }

  if (sensory) {
    return `${mainLine}. ${sensory}`;
  }
  return mainLine;
}

export function resolveTelemechanicsScopeRule(
  station: Pick<StationItem, 'pomin_telemechanike' | 'telemechanika'>
): TelemechanicsScopeRule {
  if (station.pomin_telemechanike || !station.telemechanika?.wlaczone) {
    return {
      active: false,
      included: [],
      notIncluded: [],
    };
  }

  const variant = resolveTelemechanicsVariant(station.telemechanika);

  if (variant === 'Szafa telemechaniki - Rezerwa miejsca') {
    return {
      active: true,
      included: [],
      notIncluded: [TELEMECHANICS_SCOPE_TEXT_RESERVE, TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS],
    };
  }

  if (variant === 'Szafa telemechaniki - bez sterownika') {
    return {
      active: true,
      included: [TELEMECHANICS_SCOPE_TEXT_CABINET],
      notIncluded: [TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS],
    };
  }

  if (variant === 'Własny opis') {
    const customLower = String(station.telemechanika?.sterownik || '').trim().toLowerCase();
    if (customLower.includes('rezerwa')) {
      return {
        active: true,
        included: [],
        notIncluded: [TELEMECHANICS_SCOPE_TEXT_RESERVE, TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS],
      };
    }
    if (customLower.includes('bez sterownika')) {
      return {
        active: true,
        included: [TELEMECHANICS_SCOPE_TEXT_CABINET],
        notIncluded: [TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS],
      };
    }
  }

  return {
    active: true,
    included: [TELEMECHANICS_SCOPE_TEXT_CABINET, TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS],
    notIncluded: [],
  };
}

export function isLegacyAutoTelemechanicsText(text: string): boolean {
  const norm = String(text || '').trim().toLowerCase();
  return LEGACY_AUTO_TELEMECHANICS_TEXTS.has(norm);
}

export function isAutoTelemechanicsScopeItem(
  item: Pick<ScopeListItem, 'id' | 'autoSource'> | undefined | null
): boolean {
  if (!item) return false;
  return item.autoSource === 'telemechanika';
}

function synchronizeSingleScopeSection(
  section: ChecklistSection | undefined | null,
  targetTexts: string[],
  idPrefix: string,
  autoIdPrefix: string,
  replaceLegacyDefaults: boolean
): ChecklistSection {
  const currentItems = getScopeSectionItems(section, idPrefix);
  const retained: ScopeListItem[] = [];
  let firstAutoInsertIdx = -1;

  for (const item of currentItems) {
    const isAuto =
      isAutoTelemechanicsScopeItem(item) ||
      (replaceLegacyDefaults && isLegacyAutoTelemechanicsText(item.tekst));
    if (isAuto) {
      if (firstAutoInsertIdx === -1) {
        firstAutoInsertIdx = retained.length;
      }
      continue;
    }
    retained.push(item);
  }

  const usedIds = new Set(retained.map((item) => item.id));
  let suffix = 1;
  const autoItems: ScopeListItem[] = targetTexts.map((tekst) => {
    while (usedIds.has(`${autoIdPrefix}-${suffix}`)) {
      suffix += 1;
    }
    const id = `${autoIdPrefix}-${suffix}`;
    usedIds.add(id);
    suffix += 1;
    return {
      id,
      tekst,
      autoSource: 'telemechanika',
    };
  });

  if (autoItems.length === 0) {
    return withScopeItems(retained);
  }

  const nextItems = [...retained];
  if (firstAutoInsertIdx >= 0 && firstAutoInsertIdx <= nextItems.length) {
    nextItems.splice(firstAutoInsertIdx, 0, ...autoItems);
  } else {
    nextItems.push(...autoItems);
  }

  return withScopeItems(nextItems);
}

/**
 * Synchronizes automatically managed telemechanics delivery items inside
 * `dodatkowe_elementy` and `dostawa_nie_obejmuje` while strictly preserving
 * all manual user entries and their order.
 */
export function syncStationTelemechanicsScope(
  station: StationItem,
  options?: { replaceLegacyDefaults?: boolean }
): StationItem {
  const replaceLegacyDefaults = options?.replaceLegacyDefaults !== false;
  const rule = resolveTelemechanicsScopeRule(station);

  return {
    ...station,
    dodatkowe_elementy: synchronizeSingleScopeSection(
      station.dodatkowe_elementy,
      rule.included,
      'ext',
      'auto-tele-ext',
      replaceLegacyDefaults
    ),
    dostawa_nie_obejmuje: synchronizeSingleScopeSection(
      station.dostawa_nie_obejmuje,
      rule.notIncluded,
      'exc',
      'auto-tele-exc',
      replaceLegacyDefaults
    ),
  };
}

/**
 * Updates telemechanics state on a StationItem and immediately synchronizes
 * the corresponding automatic items in `dodatkowe_elementy` and `dostawa_nie_obejmuje`.
 */
export function updateStationTelemechanics(
  station: StationItem,
  nextTele: TelemechanicsSpec,
  nextPomin?: boolean
): StationItem {
  const resolvedPomin = nextPomin !== undefined ? nextPomin : !nextTele.wlaczone;
  return syncStationTelemechanicsScope({
    ...station,
    pomin_telemechanike: resolvedPomin,
    telemechanika: nextTele,
  });
}
