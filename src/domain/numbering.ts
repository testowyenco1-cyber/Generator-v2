/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export function extractOfferNumber(numStr?: string): number {
  if (!numStr) return 0;
  const match = numStr.match(/\d+/);
  return match ? parseInt(match[0], 10) : 0;
}

export function sortOffersNewestFirst<T extends { numer_oferty?: string }>(
  offersList: T[]
): T[] {
  return [...offersList].sort((a, b) => {
    const numA = extractOfferNumber(a.numer_oferty);
    const numB = extractOfferNumber(b.numer_oferty);
    if (numA !== numB) {
      return numB - numA;
    }
    return 0;
  });
}

export function getHighestOfferNumber(
  offersList: Array<{ numer_oferty?: string }>
): string | undefined {
  if (!offersList || offersList.length === 0) return undefined;
  let maxNum = -1;
  let maxStr: string | undefined;

  for (const o of offersList) {
    if (!o.numer_oferty) continue;
    const val = extractOfferNumber(o.numer_oferty);
    if (val > maxNum) {
      maxNum = val;
      maxStr = o.numer_oferty;
    }
  }
  return maxStr || offersList[0]?.numer_oferty;
}

export function generateNextOfferNumber(
  lastOfferNumber?: string,
  now: Date = new Date()
): string {
  const yearShort = now.getFullYear() % 100;
  const monthStr = String(now.getMonth() + 1).padStart(2, '0');
  const fallback = `L. Dz. 154/${monthStr}/${yearShort}`;

  if (!lastOfferNumber || !lastOfferNumber.trim()) {
    return fallback;
  }

  const match = lastOfferNumber.trim().match(/^([^\d]*)(\d+)(.*)$/);
  if (!match) {
    return fallback;
  }

  const [, prefix, numStr, suffix] = match;
  const numVal = parseInt(numStr, 10);
  if (Number.isNaN(numVal)) {
    return fallback;
  }

  const nextNumVal = numVal + 1;
  const paddedNextNum =
    numStr.startsWith('0') && numStr.length > 1
      ? String(nextNumVal).padStart(numStr.length, '0')
      : String(nextNumVal);

  return `${prefix}${paddedNextNum}${suffix}`;
}
