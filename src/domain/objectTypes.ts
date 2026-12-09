/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BuildingSpec, PatternStationType, StationTemplateType } from './types';

export type CanonicalObjectKind = 'NZ' | 'BEK' | 'ZKSN' | 'KOMPONENTY';

/**
 * Mapping from independent object types to their default pattern key in StationPatternsStore
 * used when creating new objects or offers.
 */
export const TEMPORARY_DEFAULT_PATTERN_MAP: Record<'NZ' | 'BEK' | 'ZKSN', PatternStationType> = {
  NZ: 'NZ',
  BEK: 'BEK',
  ZKSN: 'ZKSN',
};

export function isZksnType(type: StationTemplateType | string | undefined | null): boolean {
  return String(type || '').trim().toLowerCase().includes('zksn');
}

export function isKomponentyType(type: StationTemplateType | string | undefined | null): boolean {
  const norm = String(type || '').trim().toLowerCase();
  return norm.includes('komponenty') || norm.includes('komp');
}

export function resolveCanonicalObjectKind(
  type: StationTemplateType | string | undefined | null
): CanonicalObjectKind {
  const norm = String(type || '').trim().toLowerCase();
  if (norm.includes('komponenty') || norm.includes('komp')) return 'KOMPONENTY';
  if (norm.includes('zksn')) return 'ZKSN';
  if (norm.includes('bek')) return 'BEK';
  return 'NZ';
}

export function resolveOfferTypeForObject(
  type: StationTemplateType | string | undefined | null
): StationTemplateType {
  const kind = resolveCanonicalObjectKind(type);
  switch (kind) {
    case 'KOMPONENTY':
      return 'komponenty';
    case 'ZKSN':
      return 'zksn';
    case 'BEK':
      return 'stacja_bek';
    case 'NZ':
    default:
      return 'stacja_nz';
  }
}

export function resolveBuildingTypeForObject(
  type: StationTemplateType | string | undefined | null
): BuildingSpec['typ_budynku'] {
  const kind = resolveCanonicalObjectKind(type);
  switch (kind) {
    case 'KOMPONENTY':
      return 'komponenty';
    case 'ZKSN':
      return 'ZKSN';
    case 'BEK':
      return 'BEK';
    case 'NZ':
    default:
      return 'NZ';
  }
}

export function resolveDefaultPatternKeyForObjectType(
  type: StationTemplateType | string | undefined | null
): PatternStationType | null {
  const norm = String(type || '').trim().toLowerCase();
  if (!norm) return 'NZ';
  if (isKomponentyType(norm)) return null;
  if (isZksnType(norm)) return TEMPORARY_DEFAULT_PATTERN_MAP.ZKSN;
  if (norm.includes('bek')) return TEMPORARY_DEFAULT_PATTERN_MAP.BEK;
  if (norm.includes('nz') || norm === 'stacja_nz') return TEMPORARY_DEFAULT_PATTERN_MAP.NZ;
  return null;
}
