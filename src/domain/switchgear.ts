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

export function isMvTransformerPole(pole: MvPole): boolean {
  const name = (pole.nazwa || '').toLowerCase();
  return name.includes('transformator');
}

export function countMvTransformerPoles(pola: MvPole[] | undefined | null): number {
  return (pola || []).reduce((sum, pole) => {
    if (!isMvTransformerPole(pole)) return sum;
    return sum + (parsePoleCount(pole.ilosc) ?? 0);
  }, 0);
}

export function countMvOtherCustomPoles(pola: MvPole[] | undefined | null): number {
  return (pola || []).reduce((sum, pole) => {
    if (isMvLinearPole(pole) || isMvTransformerPole(pole)) return sum;
    return sum + (parsePoleCount(pole.ilosc) ?? 0);
  }, 0);
}

const DEFAULT_MV_TRANSFORMER_EQUIPMENT =
  'rozłącznik z uziemnikiem i bezpiecznikami, napęd ręczny, wskaźnik obecności napięcia, styki pomocnicze';

/**
 * Updates the count of MV linear poles in `sn.pola` and recalculates `ilosc_pol`
 * preserving any existing suffix such as "-polowa".
 */
export function syncMvLinearPoleCount(
  sn: MvSwitchgearSpec,
  nextLinearRaw: string
): MvSwitchgearSpec {
  const parsed = parsePoleCount(nextLinearRaw);
  const currentPola = Array.isArray(sn.pola) ? sn.pola : [];
  if (parsed === null) {
    return {
      ...sn,
      pol_liniowe: nextLinearRaw,
    };
  }

  const target = Math.max(0, parsed);
  const firstLinearIdx = currentPola.findIndex((p) => isMvLinearPole(p));

  let nextPola: MvPole[];
  if (firstLinearIdx >= 0) {
    nextPola = currentPola.map((p, idx) => {
      if (!isMvLinearPole(p)) return p;
      return idx === firstLinearIdx ? { ...p, ilosc: String(target) } : { ...p, ilosc: '0' };
    });
  } else if (target > 0) {
    nextPola = [
      {
        id: generateLocalId('sn-pole'),
        nazwa: 'Pole liniowe',
        ilosc: String(target),
        wyposazenie: DEFAULT_MV_LINEAR_EQUIPMENT,
      },
      ...currentPola,
    ];
  } else {
    nextPola = [...currentPola];
  }

  const nextTotal = countMvTotalPoles(nextPola);
  return {
    ...sn,
    pol_liniowe: String(target),
    ilosc_pol: formatMvTotalCountPreservingSuffix(nextTotal, sn.ilosc_pol),
    pola: nextPola,
  };
}

/**
 * Updates the count of MV transformer poles in `sn.pola` and recalculates `ilosc_pol`
 * preserving any existing suffix such as "-polowa".
 */
export function syncMvTransformerPoleCount(
  sn: MvSwitchgearSpec,
  nextTransformerRaw: string
): MvSwitchgearSpec {
  const parsed = parsePoleCount(nextTransformerRaw);
  const currentPola = Array.isArray(sn.pola) ? sn.pola : [];
  if (parsed === null) {
    return {
      ...sn,
      pol_transformatorowe: nextTransformerRaw,
    };
  }

  const target = Math.max(0, parsed);
  const firstTrafoIdx = currentPola.findIndex((p) => isMvTransformerPole(p));

  let nextPola: MvPole[];
  if (firstTrafoIdx >= 0) {
    nextPola = currentPola.map((p, idx) => {
      if (!isMvTransformerPole(p)) return p;
      return idx === firstTrafoIdx ? { ...p, ilosc: String(target) } : { ...p, ilosc: '0' };
    });
  } else if (target > 0) {
    nextPola = [
      ...currentPola,
      {
        id: generateLocalId('sn-pole'),
        nazwa: 'Pole transformatorowe',
        ilosc: String(target),
        wyposazenie: DEFAULT_MV_TRANSFORMER_EQUIPMENT,
      },
    ];
  } else {
    nextPola = [...currentPola];
  }

  const nextTotal = countMvTotalPoles(nextPola);
  return {
    ...sn,
    pol_transformatorowe: String(target),
    ilosc_pol: formatMvTotalCountPreservingSuffix(nextTotal, sn.ilosc_pol),
    pola: nextPola,
  };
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

/**
 * Recognizes 3-slot generator-feed bays such as "SL3-3-3: 910A (zasilanie agregatu)".
 * A single unit physically occupies 3 bays in the LV switchgear.
 * Note: single-module "SL3 630A" is NOT matched and continues to occupy 1 bay.
 */
export function isLvThreeSlotGeneratorPole(pole: LvPole): boolean {
  const combined = `${pole.nazwa || ''} ${pole.parametry || ''}`.toLowerCase();
  if (/sl3[\s-]*3[\s-]*3/i.test(combined)) {
    return true;
  }
  if (/910\s*a/i.test(combined) && /agregat/i.test(combined)) {
    return true;
  }
  return false;
}

export function getLvPoleSlotMultiplier(pole: LvPole): number {
  return isLvThreeSlotGeneratorPole(pole) ? 3 : 1;
}

export function isLvOutgoingPole(pole: LvPole): boolean {
  const name = (pole.nazwa || '').toLowerCase();
  return name.includes('odpływ') || name.includes('odplyw');
}

export function isLvRegularOutgoingPole(pole: LvPole): boolean {
  return isLvOutgoingPole(pole) && !isLvThreeSlotGeneratorPole(pole);
}

export function countLvRegularOutgoingPoles(pola: LvPole[] | undefined | null): number {
  return (pola || []).reduce((sum, pole) => {
    if (!isLvRegularOutgoingPole(pole)) return sum;
    return sum + (parsePoleCount(pole.ilosc) ?? 0);
  }, 0);
}

export function countLvThreeSlotGeneratorUnits(pola: LvPole[] | undefined | null): number {
  return (pola || []).reduce((sum, pole) => {
    if (!isLvThreeSlotGeneratorPole(pole)) return sum;
    return sum + (parsePoleCount(pole.ilosc) ?? 0);
  }, 0);
}

export function countLvThreeSlotGeneratorPoles(pola: LvPole[] | undefined | null): number {
  return countLvThreeSlotGeneratorUnits(pola) * 3;
}

export function hasLvThreeSlotGeneratorPole(pola: LvPole[] | undefined | null): boolean {
  return (pola || []).some((pole) => isLvThreeSlotGeneratorPole(pole));
}

export function countLvTotalPoles(pola: LvPole[] | undefined | null): number {
  return countLvRegularOutgoingPoles(pola) + countLvThreeSlotGeneratorPoles(pola);
}

export function countLvOutgoingPoles(pola: LvPole[] | undefined | null): number {
  return countLvTotalPoles(pola);
}

export function formatLvOutgoingPolesLabel(outgoingCount: number): string {
  return pluralizePolishPoles(
    outgoingCount,
    'pole odpływowe',
    'pola odpływowe',
    'pól odpływowych'
  );
}

export function formatLvTotalPolesLabel(totalCount: number): string {
  return pluralizePolishPoles(totalCount, 'pole', 'pola', 'pól');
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
        .filter((p) => isLvRegularOutgoingPole(p))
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
 * Adjusts LV outgoing poles in configuration when total NN bay count changes,
 * accounting for 3-slot SL3-3-3 generator-feed bays and preserving their rows.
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

  const threeSlotPoles = countLvThreeSlotGeneratorPoles(currentPola);
  const targetRegularCount = Math.max(0, parsedCount - threeSlotPoles);
  const firstOutgoingIdx = currentPola.findIndex((p) => isLvRegularOutgoingPole(p));

  let nextPola: LvPole[];
  if (firstOutgoingIdx >= 0) {
    // Keep the first regular outgoing row with its preserved apparatus type and drop/zero extra split rows
    // while preserving 3-slot SL3-3-3 rows untouched.
    nextPola = currentPola
      .map((p, idx) => {
        if (!isLvRegularOutgoingPole(p)) return p;
        if (idx === firstOutgoingIdx) {
          return { ...p, ilosc: String(targetRegularCount) };
        }
        return null;
      })
      .filter((p): p is LvPole => p !== null);
  } else if (targetRegularCount > 0 || threeSlotPoles === 0) {
    const newOutgoing: LvPole = {
      id: generateLocalId('nn-pole'),
      nazwa: 'Pola odpływowe (bez wkładek bezpiecznikowych)',
      parametry: nn.typ_pola_odplywowego || DEFAULT_LV_OUTGOING_VARIANT,
      ilosc: String(targetRegularCount),
    };
    const feedingIdx = currentPola.findIndex((p) =>
      (p.nazwa || '').toLowerCase().includes('zasilaj')
    );
    nextPola = [...currentPola];
    nextPola.splice(feedingIdx >= 0 ? feedingIdx + 1 : 0, 0, newOutgoing);
  } else {
    nextPola = [...currentPola];
  }

  return {
    ...nn,
    ilosc_pol: nextIloscPolRaw,
    pola: nextPola,
  };
}

/**
 * Applies the selected outgoing apparatus variant to LV configuration without
 * losing regular outgoing bay quantity or overwriting 3-slot SL3-3-3 rows.
 */
export function applyLvOutgoingVariant(
  nn: LvSwitchgearSpec,
  variant: string
): LvSwitchgearSpec {
  const currentPola = Array.isArray(nn.pola) ? nn.pola : [];
  const threeSlotPoles = countLvThreeSlotGeneratorPoles(currentPola);
  const totalRegularOutgoing =
    currentPola.some((p) => isLvRegularOutgoingPole(p))
      ? countLvRegularOutgoingPoles(currentPola)
      : Math.max(0, (parsePoleCount(nn.ilosc_pol) ?? 12) - threeSlotPoles);

  const firstOutgoingIdx = currentPola.findIndex((p) => isLvRegularOutgoingPole(p));
  let nextPola: LvPole[];

  if (firstOutgoingIdx >= 0) {
    nextPola = currentPola
      .map((p, idx) => {
        if (!isLvRegularOutgoingPole(p)) return p;
        if (idx === firstOutgoingIdx) {
          return {
            ...p,
            parametry: variant,
            ilosc: String(totalRegularOutgoing),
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
      ilosc: String(totalRegularOutgoing),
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

