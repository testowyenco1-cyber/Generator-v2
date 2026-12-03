/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TelemechanicsSpec } from './types';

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
