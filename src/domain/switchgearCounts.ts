import { LvSwitchgearSpec, MvSwitchgearSpec } from './types';

export const DEFAULT_LV_OUTGOING_FIELD_TYPES = [
  'ARS2 400A',
  'ARS2 Smart Pro 400A',
  'AR3 630A',
  'ARS3 Smart Pro 630A',
] as const;
export const DEFAULT_LV_OUTGOING_FIELD_TYPE = DEFAULT_LV_OUTGOING_FIELD_TYPES[0];

export function parseFieldCount(value: unknown): number | null {
  const match = String(value ?? '').match(/\d+/);
  if (!match) return null;
  const count = Number.parseInt(match[0], 10);
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}

const isLinearMvPole = (name: string) => /liniow/i.test(name || '');
const isOutgoingLvPole = (name: string) => /odpływ|odplyw/i.test(name || '');

export function getMvLinearPoleCount(spec: Pick<MvSwitchgearSpec, 'pola'>): number {
  return (spec.pola || []).reduce(
    (sum, pole) => sum + (isLinearMvPole(pole.nazwa) ? parseFieldCount(pole.ilosc) ?? 0 : 0),
    0
  );
}

export function getLvOutgoingPoleCount(
  spec: Pick<LvSwitchgearSpec, 'pola' | 'ilosc_pol'>
): number {
  // The simplified editor's "Pola NN" value is the source of truth for the
  // number of outgoing bays. Detailed rows can contain legacy/custom groups,
  // so summing every old row could display a different count than the form.
  const configuredCount = parseFieldCount(spec.ilosc_pol);
  if (configuredCount !== null) return configuredCount;

  return (spec.pola || []).reduce(
    (sum, pole) =>
      sum + (isOutgoingLvPole(pole.nazwa) ? parseFieldCount(pole.ilosc) ?? 0 : 0),
    0
  );
}

export function getLvOutgoingFieldType(
  spec: Pick<LvSwitchgearSpec, 'pola' | 'typ_pola_odplywowego'>
): string {
  return (
    spec.typ_pola_odplywowego ||
    spec.pola?.find((pole) => isOutgoingLvPole(pole.nazwa))?.parametry ||
    DEFAULT_LV_OUTGOING_FIELD_TYPE
  );
}

export function updateMvTotalPoleCount(spec: MvSwitchgearSpec, value: string): MvSwitchgearSpec {
  const total = parseFieldCount(value);
  if (total === null) return { ...spec, ilosc_pol: value };

  let poles = [...(spec.pola || [])];
  let indexes = poles.map((p, i) => (isLinearMvPole(p.nazwa) ? i : -1)).filter((i) => i >= 0);
  if (!indexes.length) {
    poles.push({
      id: 'sn-pole-linear-generated',
      nazwa: 'Pole liniowe',
      ilosc: '0',
      wyposazenie: 'rozłącznik z uziemnikiem, napęd ręczny, wskaźnik obecności napięcia',
    });
    indexes = [poles.length - 1];
  }

  const otherCount = poles.reduce(
    (sum, p) => sum + (!isLinearMvPole(p.nazwa) ? parseFieldCount(p.ilosc) ?? 0 : 0),
    0
  );
  let remaining = Math.max(0, total - otherCount);

  poles = poles.map((pole, index) => {
    if (!indexes.includes(index)) return pole;
    const assigned = Math.min(parseFieldCount(pole.ilosc) ?? 0, remaining);
    remaining -= assigned;
    return { ...pole, ilosc: String(assigned) };
  });

  if (remaining > 0) {
    const first = indexes[0];
    poles[first] = {
      ...poles[first],
      ilosc: String((parseFieldCount(poles[first].ilosc) ?? 0) + remaining),
    };
  }

  return { ...spec, ilosc_pol: value, pola: poles };
}

function withOutgoingConfiguration(
  spec: LvSwitchgearSpec,
  count: number,
  fieldType: string,
  enteredValue: string
): LvSwitchgearSpec {
  const oldPoles = [...(spec.pola || [])];
  const firstIndex = oldPoles.findIndex((p) => isOutgoingLvPole(p.nazwa));
  const first = firstIndex >= 0 ? oldPoles[firstIndex] : undefined;
  const outgoing = {
    id: first?.id || 'nn-pole-outgoing-generated',
    nazwa: first?.nazwa || 'Pola odpływowe',
    parametry: fieldType,
    ilosc: String(count),
  };

  let poles: LvSwitchgearSpec['pola'];
  if (firstIndex >= 0) {
    poles = [];
    oldPoles.forEach((pole, index) => {
      if (index === firstIndex) poles.push(outgoing);
      else if (!isOutgoingLvPole(pole.nazwa)) poles.push(pole);
    });
  } else {
    const supplyIndex = oldPoles.findIndex((p) => /zasilaj|główn|glown/i.test(p.nazwa || ''));
    const insertAt = supplyIndex >= 0 ? supplyIndex + 1 : oldPoles.length;
    poles = [...oldPoles.slice(0, insertAt), outgoing, ...oldPoles.slice(insertAt)];
  }

  return {
    ...spec,
    ilosc_pol: enteredValue,
    typ_pola_odplywowego: fieldType,
    pola: poles,
  };
}

export function updateLvOutgoingPoleCount(spec: LvSwitchgearSpec, value: string): LvSwitchgearSpec {
  const count = parseFieldCount(value);
  if (count === null) return { ...spec, ilosc_pol: value };
  return withOutgoingConfiguration(spec, count, getLvOutgoingFieldType(spec), value);
}

export function updateLvOutgoingFieldType(spec: LvSwitchgearSpec, fieldType: string): LvSwitchgearSpec {
  const count = parseFieldCount(spec.ilosc_pol) ?? getLvOutgoingPoleCount(spec);
  return withOutgoingConfiguration(spec, count, fieldType, spec.ilosc_pol || String(count));
}

export function formatPoleCount(count: number, singular: string, few: string, many: string): string {
  const lastTwo = count % 100;
  const last = count % 10;
  const form =
    lastTwo >= 12 && lastTwo <= 14 ? many : last === 1 ? singular : last >= 2 && last <= 4 ? few : many;
  return `${count} ${form}`;
}

export const formatLinearMvPoleCount = (count: number) =>
  formatPoleCount(count, 'pole liniowe', 'pola liniowe', 'pól liniowych');
export const formatOutgoingLvPoleCount = (count: number) =>
  formatPoleCount(count, 'pole odpływowe', 'pola odpływowe', 'pól odpływowych');
