/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { StationTemplateType, UnifiedOffer } from './types';

export const DEFAULT_TEMPLATE_PREFIX = '__default__:';
export const GLOBAL_DEFAULT_TEMPLATE_KEY = '__default__:global';

export function getDefaultTemplateKeyForType(type: StationTemplateType): string {
  return `${DEFAULT_TEMPLATE_PREFIX}${type || 'stacja_nz'}`;
}

export function isDefaultTemplateKey(key: string): boolean {
  return key.startsWith(DEFAULT_TEMPLATE_PREFIX);
}

export function resolveDefaultOfferTemplate(
  templates: Record<string, UnifiedOffer> | undefined | null,
  type: StationTemplateType
): { scope: 'type' | 'global'; key: string; template: UnifiedOffer } | null {
  if (!templates) return null;
  const typeKey = getDefaultTemplateKeyForType(type);
  if (templates[typeKey]) {
    return { scope: 'type', key: typeKey, template: templates[typeKey] };
  }
  if (templates[GLOBAL_DEFAULT_TEMPLATE_KEY]) {
    return {
      scope: 'global',
      key: GLOBAL_DEFAULT_TEMPLATE_KEY,
      template: templates[GLOBAL_DEFAULT_TEMPLATE_KEY],
    };
  }
  return null;
}

export function prepareOfferAsDefaultTemplate(offer: UnifiedOffer): UnifiedOffer {
  const cloned: UnifiedOffer = JSON.parse(JSON.stringify(offer));
  return {
    ...cloned,
    documentState: { blocks: [] },
    updatedAt: new Date().toISOString(),
  };
}

export function getStationTypeDisplayLabel(type: StationTemplateType): string {
  const normalized = String(type || '').toLowerCase();
  if (normalized.includes('zksn')) return 'ZKSN (Złącze SN)';
  if (normalized.includes('bek')) return 'Stacja transformatorowa BEK';
  if (normalized.includes('komponenty')) return 'Komponenty i osprzęt SN/nN';
  return 'Stacja transformatorowa NZ';
}
