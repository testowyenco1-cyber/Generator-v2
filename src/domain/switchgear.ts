/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { LvPole, LvSwitchgearSpec, MvPole, MvSwitchgearSpec } from './types';

export const LV_OUTGOING_VARIANTS = [
  'ARS2 400A',
  'ARS2 Smart Pro 400A',
  'AR3 630A',
  'ARS3 Smart Pro 630A',
] as const;

export type LvOutgoingVariant = (typeof LV_OUTGOING_VARIANTS)[number];

export const DEFAULT_LV_OUTGOING_VARIANT: LvOutgoingVariant = 'ARS2 400A';

const DEFAULT_MV_LINEAR_EQUIPMENT =
  'rozłącznik z uziemnikiem, napęd silnikowy 24 V DC, wskaźnik obecności napięcia, styki pomocnicze, przełączniki sterowania, wskaźniki przepływu prądu zwarciowego CPZ-4s';

function generateLocalId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).substring(2, 9)}`;
}

export function parsePoleCount(val: string | number | undefined | null): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : null;
  }
  const str = String(val ?? '').trim();
  if (!str) return null;
  const match = str.match(/(\d+)/);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function pluralizePolishPoles(
  count: number,
  singular: string,
  few: string,
  many: string
): string {
  const n = Math.max(0, Math.floor(count));
  if (n === 1) return `${n} ${singular}`;
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) {
    return `${n} ${few}`;
  }
  return `${n} ${many}`;
}

// --- SN (MV) Switchgear Helpers ---

export function isMvLinearPole(pole: MvPole): boolean {
  const name = (pole.nazwa || '').toLowerCase();
  return name.includes('liniow') && !name.includes('transformator');
}

export function countMvLinearPoles(pola: MvPole[] | undefined | null): number {
  return (pola || []).reduce((sum, pole) => {
    if (!isMvLinearPole(pole)) return sum;
    return sum + (parsePoleCount(pole.ilosc) ?? 0);
  }, 0);
}

export function countMvNonLinearPoles(pola: MvPole[] | undefined | null): number {
  return (pola || []).reduce((sum, pole) => {
    if (isMvLinearPole(pole)) return sum;
    return sum + (parsePoleCount(pole.ilosc) ?? 0);
  }, 0);
}

export function countMvTotalPoles(pola: MvPole[] | undefined | null): number {
  return countMvLinearPoles(pola) + countMvNonLinearPoles(pola);
}

export function formatMvTotalCountPreservingSuffix(
  total: number,
  previousRaw: string | undefined
): string {
  const clean = Math.max(0, Math.floor(total));
  if (previousRaw && previousRaw.toLowerCase().includes('-polow')) {
    return `${clean}-polowa`;
  }
  return String(clean);
}

export function formatMvLinearPolesLabel(linearCount: number): string {
  return pluralizePolishPoles(linearCount, 'pole liniowe', 'pola liniowe', 'pól liniowych');
}

export function formatMvTotalPolesLabel(totalCount: number): string {
  return pluralizePolishPoles(totalCount, 'pole', 'pola', 'pól');
}

/**
 * Adjusts MV linear poles to match target total SN bay count while accounting
 * for existing non-linear bays (e.g. transformer, measurement, coupler bays).
 */
export function syncMvPolesWithTotalCount(
  sn: MvSwitchgearSpec,
  nextIloscPolRaw: string
): MvSwitchgearSpec {
  const parsedTotal = parsePoleCount(nextIloscPolRaw);
  const currentPola = Array.isArray(sn.pola) ? sn.pola : [];
  if (parsedTotal === null) {
    return {
      ...sn,
      ilosc_pol: nextIloscPolRaw,
    };
  }

  const nonLinearCount = countMvNonLinearPoles(currentPola);
  const targetLinear = Math.max(0, parsedTotal - nonLinearCount);
  const firstLinearIdx = currentPola.findIndex((p) => isMvLinearPole(p));

  let nextPola: MvPole[];
  if (firstLinearIdx >= 0) {
    let assignedPrimary = false;
    nextPola = currentPola.map((p, idx) => {
      if (!isMvLinearPole(p)) return p;
      if (!assignedPrimary && idx === firstLinearIdx) {
        assignedPrimary = true;
        return { ...p, ilosc: String(targetLinear) };
      }
      return { ...p, ilosc: '0' };
    });
  } else if (targetLinear > 0) {
    nextPola = [
      {
        id: generateLocalId('sn-pole'),
        nazwa: 'Pole liniowe',
        ilosc: String(targetLinear),
        wyposazenie: DEFAULT_MV_LINEAR_EQUIPMENT,
      },
      ...currentPola,
    ];
  } else {
    nextPola = [...currentPola];
  }

  return {
    ...sn,
    ilosc_pol: nextIloscPolRaw,
    pola: nextPola,
  };
}

// --- NN (LV) Switchgear Helpers ---

export function isLvOutgoingPole(pole: LvPole): boolean {
  const name = (pole.nazwa || '').toLowerCase();
  return name.includes('odpływ') || name.includes('odplyw');
}

export function countLvOutgoingPoles(pola: LvPole[] | undefined | null): number {
  return (pola || []).reduce((sum, pole) => {
    if (!isLvOutgoingPole(pole)) return sum;
    return sum + (parsePoleCount(pole.ilosc) ?? 0);
  }, 0);
}

export function formatLvOutgoingPolesLabel(outgoingCount: number): string {
  return pluralizePolishPoles(
    outgoingCount,
    'pole odpływowe',
    'pola odpływowe',
    'pól odpływowych'
  );
}

/**
 * Resolves the current apparatus type shown in the outgoing variant selector.
 * Preserves legacy values (e.g. NSL2 400A / NSL3 630A) instead of coercing them
 * to ARS2 400A unless typ_pola_odplywowego was explicitly set.
 */
export function getLvOutgoingVariantDisplay(nn: LvSwitchgearSpec): string {
  if (nn.typ_pola_odplywowego && nn.typ_pola_odplywowego.trim()) {
    return nn.typ_pola_odplywowego.trim();
  }
  const outgoingParams = Array.from(
    new Set(
      (nn.pola || [])
        .filter((p) => isLvOutgoingPole(p))
        .map((p) => (p.parametry || '').trim())
        .filter(Boolean)
    )
  );
  if (outgoingParams.length === 1) {
    return outgoingParams[0];
  }
  if (outgoingParams.length > 1) {
    return outgoingParams.join(', ');
  }
  return DEFAULT_LV_OUTGOING_VARIANT;
}

export function isCanonicalLvVariant(value: string): value is LvOutgoingVariant {
  return (LV_OUTGOING_VARIANTS as readonly string[]).includes(value);
}

export function createDefaultNewLvPoles(
  outgoingCount: number,
  outgoingVariant: string = DEFAULT_LV_OUTGOING_VARIANT,
  disconnectorLabel = 'Rozłącznik: SIRCO 1250A'
): LvPole[] {
  return [
    {
      id: 'nn-pole-1',
      nazwa: 'Pole zasilające',
      parametry: disconnectorLabel,
      ilosc: '1',
    },
    {
      id: 'nn-pole-2',
      nazwa: 'Pola odpływowe (bez wkładek bezpiecznikowych)',
      parametry: outgoingVariant,
      ilosc: String(Math.max(0, Math.floor(outgoingCount))),
    },
    {
      id: 'nn-pole-4',
      nazwa: 'Przekładniki prądowe',
      parametry: 'wzorcowane do układu pomiarowego',
      ilosc: '1 kpl.',
    },
    {
      id: 'nn-pole-5',
      nazwa: 'Zasilanie potrzeb własnych stacji',
      parametry: 'standardowe (zabezpieczenie nadprądowe)',
      ilosc: '1',
    },
  ];
}

/**
 * Adjusts LV outgoing poles in configuration when the outgoing count changes,
 * preserving the existing apparatus type (legacy or newly selected variant).
 */
export function syncLvOutgoingWithCount(
  nn: LvSwitchgearSpec,
  nextIloscPolRaw: string
): LvSwitchgearSpec {
  const parsedCount = parsePoleCount(nextIloscPolRaw);
  const currentPola = Array.isArray(nn.pola) ? nn.pola : [];
  if (parsedCount === null) {
    return {
      ...nn,
      ilosc_pol: nextIloscPolRaw,
    };
  }

  const targetCount = Math.max(0, parsedCount);
  const firstOutgoingIdx = currentPola.findIndex((p) => isLvOutgoingPole(p));

  let nextPola: LvPole[];
  if (firstOutgoingIdx >= 0) {
    // Keep the first outgoing row with its preserved apparatus type and drop/zero extra split rows
    // so total count matches targetCount deterministically.
    nextPola = currentPola
      .map((p, idx) => {
        if (!isLvOutgoingPole(p)) return p;
        if (idx === firstOutgoingIdx) {
          return { ...p, ilosc: String(targetCount) };
        }
        return null;
      })
      .filter((p): p is LvPole => p !== null);
  } else {
    const newOutgoing: LvPole = {
      id: generateLocalId('nn-pole'),
      nazwa: 'Pola odpływowe (bez wkładek bezpiecznikowych)',
      parametry: nn.typ_pola_odplywowego || DEFAULT_LV_OUTGOING_VARIANT,
      ilosc: String(targetCount),
    };
    const feedingIdx = currentPola.findIndex((p) =>
      (p.nazwa || '').toLowerCase().includes('zasilaj')
    );
    nextPola = [...currentPola];
    nextPola.splice(feedingIdx >= 0 ? feedingIdx + 1 : 0, 0, newOutgoing);
  }

  return {
    ...nn,
    ilosc_pol: nextIloscPolRaw,
    pola: nextPola,
  };
}

/**
 * Applies the selected outgoing apparatus variant to LV configuration without
 * losing outgoing bay quantity.
 */
export function applyLvOutgoingVariant(
  nn: LvSwitchgearSpec,
  variant: string
): LvSwitchgearSpec {
  const currentPola = Array.isArray(nn.pola) ? nn.pola : [];
  const totalOutgoing =
    currentPola.some((p) => isLvOutgoingPole(p))
      ? countLvOutgoingPoles(currentPola)
      : parsePoleCount(nn.ilosc_pol) ?? 12;

  const firstOutgoingIdx = currentPola.findIndex((p) => isLvOutgoingPole(p));
  let nextPola: LvPole[];

  if (firstOutgoingIdx >= 0) {
    nextPola = currentPola
      .map((p, idx) => {
        if (!isLvOutgoingPole(p)) return p;
        if (idx === firstOutgoingIdx) {
          return {
            ...p,
            parametry: variant,
            ilosc: String(totalOutgoing),
          };
        }
        return null;
      })
      .filter((p): p is LvPole => p !== null);
  } else {
    const feedingIdx = currentPola.findIndex((p) =>
      (p.nazwa || '').toLowerCase().includes('zasilaj')
    );
    nextPola = [...currentPola];
    nextPola.splice(feedingIdx >= 0 ? feedingIdx + 1 : 0, 0, {
      id: generateLocalId('nn-pole'),
      nazwa: 'Pola odpływowe (bez wkładek bezpiecznikowych)',
      parametry: variant,
      ilosc: String(totalOutgoing),
    });
  }

  return {
    ...nn,
    typ_pola_odplywowego: variant,
    pola: nextPola,
  };
}

/**
 * Reorders LV switchgear pole rows immutably by moving the whole LvPole object
 * from `fromIndex` to `toIndex`, preserving every property (id, nazwa, parametry, ilosc).
 */
export function reorderLvPoles(
  pola: LvPole[] | undefined | null,
  fromIndex: number,
  toIndex: number
): LvPole[] {
  const list = Array.isArray(pola) ? pola : [];
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return [...list];
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function moveLvPoleUp(
  pola: LvPole[] | undefined | null,
  index: number
): LvPole[] {
  return reorderLvPoles(pola, index, index - 1);
}

export function moveLvPoleDown(
  pola: LvPole[] | undefined | null,
  index: number
): LvPole[] {
  return reorderLvPoles(pola, index, index + 1);
}

