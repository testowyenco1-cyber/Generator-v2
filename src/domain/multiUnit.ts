/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BuildingSpec,
  LvSwitchgearSpec,
  MvSwitchgearSpec,
  StationItem,
} from './types';

export function parseUnitMultiplier(raw: string | number | undefined | null): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 1;
  }
  const match = String(raw ?? '').trim().match(/(\d+)/);
  if (!match) return 1;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

export function getStationBuildings(st: StationItem): BuildingSpec[] {
  if (Array.isArray(st.budynki) && st.budynki.length > 0) {
    if (st.budynek && st.budynek !== st.budynki[0]) {
      return [st.budynek, ...st.budynki.slice(1)];
    }
    return st.budynki;
  }
  return st.budynek ? [st.budynek] : [];
}

export function getStationMvSwitchgears(st: StationItem): MvSwitchgearSpec[] {
  if (Array.isArray(st.rozdzielnice_sn) && st.rozdzielnice_sn.length > 0) {
    if (st.rozdzielnica_sn && st.rozdzielnica_sn !== st.rozdzielnice_sn[0]) {
      return [st.rozdzielnica_sn, ...st.rozdzielnice_sn.slice(1)];
    }
    return st.rozdzielnice_sn;
  }
  return st.rozdzielnica_sn ? [st.rozdzielnica_sn] : [];
}

export function getStationLvSwitchgears(st: StationItem): LvSwitchgearSpec[] {
  if (Array.isArray(st.rozdzielnice_nn) && st.rozdzielnice_nn.length > 0) {
    if (st.rozdzielnica_nn && st.rozdzielnica_nn !== st.rozdzielnice_nn[0]) {
      return [st.rozdzielnica_nn, ...st.rozdzielnice_nn.slice(1)];
    }
    return st.rozdzielnice_nn;
  }
  return st.rozdzielnica_nn ? [st.rozdzielnica_nn] : [];
}

export function withStationBuildings(st: StationItem, buildings: BuildingSpec[]): StationItem {
  const safeList = buildings.length > 0 ? buildings : [st.budynek];
  return {
    ...st,
    budynek: safeList[0],
    budynki: safeList,
  };
}

export function withStationMvSwitchgears(
  st: StationItem,
  mvList: MvSwitchgearSpec[]
): StationItem {
  const safeList = mvList.length > 0 ? mvList : [st.rozdzielnica_sn];
  return {
    ...st,
    rozdzielnica_sn: safeList[0],
    rozdzielnice_sn: safeList,
  };
}

export function withStationLvSwitchgears(
  st: StationItem,
  lvList: LvSwitchgearSpec[]
): StationItem {
  const safeList = lvList.length > 0 ? lvList : [st.rozdzielnica_nn];
  return {
    ...st,
    rozdzielnica_nn: safeList[0],
    rozdzielnice_nn: safeList,
  };
}

export function countTotalBuildingUnits(st: StationItem): number {
  return getStationBuildings(st).reduce(
    (sum, b) => sum + parseUnitMultiplier(b.ilosc_sztuk),
    0
  );
}

export function countTotalMvUnits(st: StationItem): number {
  return getStationMvSwitchgears(st).reduce(
    (sum, sn) => sum + parseUnitMultiplier(sn.ilosc_sztuk),
    0
  );
}

export function countTotalLvUnits(st: StationItem): number {
  return getStationLvSwitchgears(st).reduce(
    (sum, nn) => sum + parseUnitMultiplier(nn.ilosc_sztuk),
    0
  );
}

export function pluralizePolishBuildings(count: number): string {
  const n = Math.max(0, Math.floor(count));
  if (n === 1) return '1 budynek';
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) {
    return `${n} budynki`;
  }
  return `${n} budynków`;
}

export function formatBuildingDimsCompact(b: BuildingSpec): string {
  return `${b.wymiary_dlugosc || '0'}×${b.wymiary_szerokosc || '0'}×${b.wymiary_wysokosc || '0'} m`;
}

export function formatStationBuildingsSummaryCell(st: StationItem): string {
  const buildings = getStationBuildings(st);
  if (
    st.pomin_budynek_stacji ||
    buildings.length === 0 ||
    (buildings.length === 1 && buildings[0]?.typ_budynku === 'komponenty')
  ) {
    return 'Komponenty';
  }

  // Group consecutive/identical (typ + dimensions) entries cleanly (e.g. two 3.0×5.0×2.66 buildings => 2× (3.0×5.0×2.66 m))
  const grouped: Array<{ typ: string; dims: string; qty: number }> = [];
  for (const b of buildings) {
    const typ = b.typ_budynku || 'NZ';
    const dims = formatBuildingDimsCompact(b);
    const qty = parseUnitMultiplier(b.ilosc_sztuk);
    const match = grouped.find((g) => g.typ === typ && g.dims === dims);
    if (match) {
      match.qty += qty;
    } else {
      grouped.push({ typ, dims, qty });
    }
  }

  return grouped
    .map((g) => (g.qty > 1 ? `${g.typ} · ${g.qty}× (${g.dims})` : `${g.typ} · ${g.dims}`))
    .join(' + ');
}
