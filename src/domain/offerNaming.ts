/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UnifiedOffer } from './types';

export function normalizeOfferName(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function hasExplicitOfferName(
  offer: Pick<UnifiedOffer, 'offerName'> | null | undefined
): boolean {
  return normalizeOfferName(offer?.offerName) !== undefined;
}

export function validateOfferName(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) {
    return {
      ok: false,
      error: 'Nazwa oferty jest wymagana i nie może być pusta.',
    };
  }
  return { ok: true, value: trimmed };
}

/**
 * Returns the UI display name for an offer list item or header.
 * Prioritizes independent `offerName`. For legacy offers without `offerName`,
 * falls back safely to client name or offer number — NEVER using `dot_tekst`.
 */
export function getOfferDisplayName(
  offer: Pick<UnifiedOffer, 'offerName' | 'klient_nazwa' | 'numer_oferty'> | null | undefined
): string {
  const explicit = normalizeOfferName(offer?.offerName);
  if (explicit) return explicit;

  const clientName = typeof offer?.klient_nazwa === 'string' ? offer.klient_nazwa.trim() : '';
  if (clientName) return clientName;

  const offerNum = typeof offer?.numer_oferty === 'string' ? offer.numer_oferty.trim() : '';
  if (offerNum) return offerNum;

  return 'Oferta bez nazwy';
}
