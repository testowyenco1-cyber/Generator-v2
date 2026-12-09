/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  DEFAULT_TEMPLATE_PREFIX,
  GLOBAL_DEFAULT_TEMPLATE_KEY,
} from './defaults';
import {
  createDefaultStation,
  makeId,
  normalizeStationItem,
} from './migration';
import {
  FavoriteStationType,
  StationFavorite,
  StationItem,
  StationTemplateType,
} from './types';
import { countLvTotalPoles } from './switchgear';
import { getScopeSectionItems, withScopeItems } from './scopeLists';

export function resolveStationFavoriteGroup(
  stationOrType: StationItem | StationTemplateType | string | undefined | null
): FavoriteStationType {
  if (!stationOrType) return 'NZ';
  if (typeof stationOrType === 'string') {
    const norm = stationOrType.toLowerCase();
    if (norm.includes('zksn')) return 'ZKSN';
    return norm.includes('bek') ? 'BEK' : 'NZ';
  }
  const buildingType = String(stationOrType.budynek?.typ_budynku || '').toLowerCase();
  if (buildingType === 'bek') {
    return 'BEK';
  }
  if (buildingType === 'zksn') {
    return 'ZKSN';
  }
  if (buildingType === 'nz' || buildingType === 'obudowa') {
    return 'NZ';
  }
  const offerType = String(stationOrType.offer_type || '').toLowerCase();
  if (offerType.includes('zksn')) return 'ZKSN';
  return offerType.includes('bek') ? 'BEK' : 'NZ';
}

export function resolveFavoriteGroupForOfferType(
  type: StationTemplateType | undefined | null
): FavoriteStationType | null {
  const norm = String(type || '').toLowerCase();
  if (norm.includes('komponenty') || norm.includes('komp')) {
    return null;
  }
  if (norm.includes('zksn')) return 'ZKSN';
  return norm.includes('bek') ? 'BEK' : 'NZ';
}

export function getFavoriteGroupLabel(group: FavoriteStationType): string {
  if (group === 'BEK') return 'Stacje BEK';
  if (group === 'ZKSN') return 'ZKSN (Złącze SN)';
  return 'Stacje NZ';
}

/**
 * Normalizes a StationItem before saving inside a favorite record,
 * guaranteeing complete, deep-cloned configuration aligned with NZ, BEK, or ZKSN.
 */
export function sanitizeStationForFavorite(
  station: StationItem,
  targetGroup: FavoriteStationType
): StationItem {
  const cloned = JSON.parse(JSON.stringify(station || {}));
  const canonicalOfferType: StationTemplateType =
    targetGroup === 'BEK' ? 'stacja_bek' : targetGroup === 'ZKSN' ? 'zksn' : 'stacja_nz';
  const normalized = normalizeStationItem(
    {
      ...cloned,
      offer_type: canonicalOfferType,
    },
    null,
    0
  );

  const currentBldType = String(normalized.budynek?.typ_budynku || '').toUpperCase();
  const alignedBuildings = (normalized.budynki || [normalized.budynek]).map((b, idx) => {
    let nextTyp = b.typ_budynku;
    if (idx === 0) {
      if (targetGroup === 'ZKSN') {
        nextTyp = 'ZKSN';
      } else if (targetGroup === 'BEK' && currentBldType !== 'BEK') {
        nextTyp = 'BEK';
      } else if (
        targetGroup === 'NZ' &&
        (currentBldType === 'BEK' || currentBldType === 'ZKSN' || currentBldType === 'KOMPONENTY')
      ) {
        nextTyp = 'NZ';
      }
    }
    return {
      ...b,
      id: b.id || makeId('bld'),
      typ_budynku: nextTyp,
    };
  });

  return {
    ...normalized,
    offer_type: canonicalOfferType,
    pomin_budynek_stacji:
      normalized.budynek?.typ_budynku === 'komponenty' ? false : normalized.pomin_budynek_stacji,
    budynek: alignedBuildings[0],
    budynki: alignedBuildings,
  };
}

/**
 * Produces a completely independent StationItem clone with fresh IDs so edits in
 * offers never mutate the source favorite and favorite edits never mutate offers.
 */
export function deepCloneStationWithFreshIds(
  sourceStation: StationItem,
  index = 0,
  targetGroup?: FavoriteStationType,
  overrides?: {
    preserveId?: string;
    postTemat?: string;
  }
): StationItem {
  const group = targetGroup || resolveStationFavoriteGroup(sourceStation);
  const rawClone = JSON.parse(JSON.stringify(sourceStation || {}));
  const normalized = normalizeStationItem(rawClone, null, index);

  const freshBuildings = (normalized.budynki || [normalized.budynek]).map((b, idx) => ({
    ...b,
    id: makeId(`bld-${idx + 1}`),
  }));

  const freshMv = (normalized.rozdzielnice_sn || [normalized.rozdzielnica_sn]).map((sn, idx) => ({
    ...sn,
    id: makeId(`mv-${idx + 1}`),
    pola: (sn.pola || []).map((p, pIdx) => ({
      ...p,
      id: makeId(`sn-pole-${pIdx + 1}`),
    })),
  }));

  const freshLv = (normalized.rozdzielnice_nn || [normalized.rozdzielnica_nn]).map((nn, idx) => ({
    ...nn,
    id: makeId(`lv-${idx + 1}`),
    pola: (nn.pola || []).map((p, pIdx) => ({
      ...p,
      id: makeId(`nn-pole-${pIdx + 1}`),
    })),
    custom_punkty: (nn.custom_punkty || []).map((cp, cpIdx) => ({
      ...cp,
      id: makeId(`nn-cp-${cpIdx + 1}`),
    })),
  }));

  const nextPostTemat =
    overrides?.postTemat !== undefined
      ? overrides.postTemat
      : normalized.post_temat;

  const freshExtras = withScopeItems(
    getScopeSectionItems(normalized.dodatkowe_elementy, 'ext').map((it, itIdx) => ({
      id: it.autoSource === 'telemechanika' ? makeId(`auto-tele-ext-${itIdx + 1}`) : makeId(`ext-${itIdx + 1}`),
      tekst: it.tekst,
      ...(it.autoSource ? { autoSource: it.autoSource } : {}),
    }))
  );
  const freshExclusions = withScopeItems(
    getScopeSectionItems(normalized.dostawa_nie_obejmuje, 'exc').map((it, itIdx) => ({
      id: it.autoSource === 'telemechanika' ? makeId(`auto-tele-exc-${itIdx + 1}`) : makeId(`exc-${itIdx + 1}`),
      tekst: it.tekst,
      ...(it.autoSource ? { autoSource: it.autoSource } : {}),
    }))
  );

  return {
    ...normalized,
    id: overrides?.preserveId || makeId('stacja'),
    offer_type: group === 'BEK' ? 'stacja_bek' : group === 'ZKSN' ? 'zksn' : 'stacja_nz',
    post_temat: nextPostTemat,
    budynek: freshBuildings[0],
    budynki: freshBuildings,
    rozdzielnica_sn: freshMv[0],
    rozdzielnice_sn: freshMv,
    rozdzielnica_nn: freshLv[0],
    rozdzielnice_nn: freshLv,
    dodatkowe_elementy: freshExtras,
    dostawa_nie_obejmuje: freshExclusions,
  };
}

export function resolveDefaultFavorite(
  favorites: StationFavorite[] | undefined | null,
  group: FavoriteStationType
): StationFavorite | null {
  if (!Array.isArray(favorites)) return null;
  return favorites.find((f) => f.stationType === group && Boolean(f.isDefault)) || null;
}

export function instantiateStationFromFavorite(
  favorite: StationFavorite,
  index = 0,
  options?: {
    preserveId?: string;
    postTematOverride?: string;
    existingPostTemats?: string[];
  }
): StationItem {
  const savedName = String(favorite.station?.post_temat || '').trim();
  const isGenericTemplateName =
    !savedName ||
    /^(POST\s+NZ-\d+|STACJA\s+BEK-\d+|ZKSN-\d+|Stacja\s+\d+)$/i.test(savedName);

  let nextPostTemat: string;
  if (options?.postTematOverride !== undefined) {
    nextPostTemat = options.postTematOverride;
  } else if (isGenericTemplateName) {
    nextPostTemat =
      favorite.stationType === 'BEK'
        ? `STACJA BEK-${index + 1}`
        : favorite.stationType === 'ZKSN'
        ? `ZKSN-${index + 1}`
        : `POST NZ-${index + 1}`;
  } else {
    const existingSet = new Set(
      (options?.existingPostTemats || []).map((n) => n.trim().toLowerCase()).filter(Boolean)
    );
    nextPostTemat = existingSet.has(savedName.toLowerCase())
      ? `${savedName} (${index + 1})`
      : savedName;
  }

  return deepCloneStationWithFreshIds(favorite.station, index, favorite.stationType, {
    preserveId: options?.preserveId,
    postTemat: nextPostTemat,
  });
}

export function buildStationFromDefaultsOrFavorite(
  type: StationTemplateType,
  index: number,
  favorites: StationFavorite[] | undefined | null,
  options?: {
    favoriteId?: string;
    existingPostTemats?: string[];
  }
): { station: StationItem; usedFavorite: StationFavorite | null } {
  const list = Array.isArray(favorites) ? favorites : [];

  if (options?.favoriteId) {
    const explicit = list.find((f) => f.id === options.favoriteId);
    if (explicit) {
      return {
        station: instantiateStationFromFavorite(explicit, index, {
          existingPostTemats: options.existingPostTemats,
        }),
        usedFavorite: explicit,
      };
    }
  }

  const group = resolveFavoriteGroupForOfferType(type);
  if (group) {
    const def = resolveDefaultFavorite(list, group);
    if (def) {
      return {
        station: instantiateStationFromFavorite(def, index, {
          existingPostTemats: options?.existingPostTemats,
        }),
        usedFavorite: def,
      };
    }
  }

  return {
    station: createDefaultStation(type, index),
    usedFavorite: null,
  };
}

/**
 * Ensures at most ONE default favorite exists per NZ group and per BEK group independently.
 */
export function enforceSingleDefaultPerGroup(
  favorites: StationFavorite[],
  targetId: string,
  targetGroup: FavoriteStationType,
  isDefault: boolean
): StationFavorite[] {
  return favorites.map((fav) => {
    if (fav.id === targetId) {
      return { ...fav, stationType: targetGroup, isDefault };
    }
    if (isDefault && fav.stationType === targetGroup && fav.isDefault) {
      return { ...fav, isDefault: false };
    }
    return fav;
  });
}

export function sortFavoritesList(favorites: StationFavorite[]): StationFavorite[] {
  const rank: Record<FavoriteStationType, number> = { NZ: 0, BEK: 1, ZKSN: 2 };
  return [...favorites].sort((a, b) => {
    if (a.stationType !== b.stationType) {
      return (rank[a.stationType] ?? 9) - (rank[b.stationType] ?? 9);
    }
    if (a.isDefault !== b.isDefault) {
      return a.isDefault ? -1 : 1;
    }
    return String(a.name || '').localeCompare(String(b.name || ''), 'pl');
  });
}

export function summarizeFavoriteStation(station: StationItem): string {
  const b = station.budynki?.[0] || station.budynek;
  const sn = station.rozdzielnice_sn?.[0] || station.rozdzielnica_sn;
  const nn = station.rozdzielnice_nn?.[0] || station.rozdzielnica_nn;

  const parts: string[] = [];
  if (!station.pomin_budynek_stacji && b) {
    const dims = [b.wymiary_dlugosc, b.wymiary_szerokosc, b.wymiary_wysokosc]
      .filter((v) => v && v !== '0')
      .join('×');
    if (dims) parts.push(`${b.typ_budynku || 'NZ'} ${dims} m`);
  }
  if (!station.pomin_rozdzielnice_SN && sn) {
    parts.push(`SN: ${sn.typ || 'AirSet'} (${sn.ilosc_pol || '4-polowa'})`);
  }
  if (!station.pomin_rozdzielnice_NN && nn) {
    const nnCount =
      nn.pola && nn.pola.length > 0 ? countLvTotalPoles(nn.pola) : nn.ilosc_pol || '12';
    const nnVar = nn.typ_pola_odplywowego ? ` · ${nn.typ_pola_odplywowego}` : '';
    parts.push(`nN: ${nnCount} pól${nnVar}`);
  }
  if (!station.pomin_telemechanike && station.telemechanika?.wlaczone) {
    parts.push(station.telemechanika.wariant || 'Telemechanika');
  }
  if (station.potrzeby_wlasne?.wlaczone) {
    parts.push('Potrzeby własne');
  }
  return parts.join(' · ') || 'Konfiguracja stacji';
}

/**
 * One-time migration helper from legacy `__default__:stacja_nz`, `__default__:stacja_bek`,
 * and `__default__:global` template entries to independent NZ and BEK favorites.
 */
export function migrateLegacyDefaultTemplatesToFavorites(
  templates: Record<string, any> | undefined | null
): StationFavorite[] {
  if (!templates || typeof templates !== 'object' || Array.isArray(templates)) {
    return [];
  }
  const now = new Date().toISOString();
  const result: StationFavorite[] = [];

  const nzKey = `${DEFAULT_TEMPLATE_PREFIX}stacja_nz`;
  const bekKey = `${DEFAULT_TEMPLATE_PREFIX}stacja_bek`;

  const extractStation = (tpl: any, group: FavoriteStationType): StationItem | null => {
    if (!tpl || typeof tpl !== 'object') return null;
    const rawStation = Array.isArray(tpl.stations) && tpl.stations[0] ? tpl.stations[0] : tpl;
    if (!rawStation || typeof rawStation !== 'object') return null;
    return sanitizeStationForFavorite(rawStation as StationItem, group);
  };

  if (templates[nzKey]) {
    const st = extractStation(templates[nzKey], 'NZ');
    if (st) {
      result.push({
        id: 'fav-migrated-nz-default',
        name: 'Domyślna konfiguracja NZ (przeniesiona)',
        stationType: 'NZ',
        isDefault: true,
        description: 'Automatycznie przeniesiona z wcześniejszego wzoru domyślnego.',
        station: st,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  if (templates[bekKey]) {
    const st = extractStation(templates[bekKey], 'BEK');
    if (st) {
      result.push({
        id: 'fav-migrated-bek-default',
        name: 'Domyślna konfiguracja BEK (przeniesiona)',
        stationType: 'BEK',
        isDefault: true,
        description: 'Automatycznie przeniesiona z wcześniejszego wzoru domyślnego.',
        station: st,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  if (templates[GLOBAL_DEFAULT_TEMPLATE_KEY]) {
    const globalTpl = templates[GLOBAL_DEFAULT_TEMPLATE_KEY];
    const detectedGroup = resolveStationFavoriteGroup(
      globalTpl?.stations?.[0] || globalTpl?.offer_type || 'stacja_nz'
    );
    const alreadyHasGroupDefault = result.some(
      (f) => f.stationType === detectedGroup && f.isDefault
    );
    const st = extractStation(globalTpl, detectedGroup);
    if (st) {
      result.push({
        id: 'fav-migrated-global',
        name: `Wzorzec ${detectedGroup} (przeniesiony globalny)`,
        stationType: detectedGroup,
        isDefault: !alreadyHasGroupDefault,
        description: 'Automatycznie przeniesiona z wcześniejszego globalnego wzoru domyślnego.',
        station: st,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  return sortFavoritesList(result);
}
