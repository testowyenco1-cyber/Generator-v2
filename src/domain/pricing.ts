/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { StationItem } from './types';

export function parsePrice(valStr: string | undefined | null): number {
  if (!valStr) return 0;
  let clean = String(valStr).trim();
  clean = clean.replace(/[\s\xa0]/g, '');
  clean = clean.replace(/[a-zA-ZzłZŁ]/g, '');

  const lastDot = clean.lastIndexOf('.');
  const lastComma = clean.lastIndexOf(',');

  if (lastDot !== -1 && lastComma !== -1) {
    if (lastComma > lastDot) {
      clean = clean.replace(/\./g, '').replace(/,/g, '.');
    } else {
      clean = clean.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    clean = clean.replace(/,/g, '.');
  } else if (lastDot !== -1) {
    const parts = clean.split('.');
    if (parts.length === 2 && parts[1].length === 3) {
      clean = clean.replace(/\./g, '');
    }
  }

  const parsed = parseFloat(clean);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function computeBruttoStringFromNetto(nettoStr: string): string {
  const numeric = parsePrice(nettoStr);
  const isNumericInput = /^[0-9\s.,złzŁ]*$/i.test(String(nettoStr || '').trim());
  if (isNumericInput && numeric > 0) {
    return String(Math.round(numeric * 1.23));
  }
  return nettoStr;
}

export function formatPLN(amount: number): string {
  return (
    amount.toLocaleString('pl-PL', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + ' zł'
  );
}

export function formatPriceField(
  rawPrice: string | undefined | null,
  suffix = ''
): string {
  if (!rawPrice) return '0,00 zł' + suffix;
  const clean = String(rawPrice).trim();
  const numericVal = parsePrice(clean);
  const isNumeric = /^[0-9\s.,złzŁ]*$/i.test(clean);

  if (isNumeric && numericVal > 0) {
    return formatPLN(numericVal) + suffix;
  }
  if (numericVal === 0 && isNumeric) {
    return '0,00 zł' + suffix;
  }
  return clean + suffix;
}

export interface OfferTotals {
  totalNetto: number;
  totalVat: number;
  totalBrutto: number;
}

export function computeOfferTotals(stations: StationItem[]): OfferTotals {
  const totalNetto = stations.reduce(
    (acc, st) => acc + parsePrice(st.cena?.cena_netto),
    0
  );

  const totalBrutto = stations.reduce((acc, st) => {
    const bVal = parsePrice(st.cena?.cena_brutto);
    const nVal = parsePrice(st.cena?.cena_netto);
    const finalB = bVal > 0 ? bVal : Math.round(nVal * 1.23);
    return acc + finalB;
  }, 0);

  const totalVat =
    totalBrutto > totalNetto
      ? totalBrutto - totalNetto
      : Math.round(totalNetto * 0.23);

  return { totalNetto, totalVat, totalBrutto };
}
