/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AuxiliaryPowerSpec,
  BuildingSpec,
  DEFAULT_AUTHORIZER_PERSON,
  DEFAULT_AUXILIARY_POWER_DESCRIPTION,
  DEFAULT_LV_POLES,
  DEFAULT_MV_EXTRA,
  DEFAULT_MV_POLES,
  DEFAULT_PREPARER_PERSON,
  StationItem,
  StationTemplateType,
  UnifiedOffer,
} from './types';
import {
  createDefaultNewLvPoles,
  DEFAULT_LV_OUTGOING_VARIANT,
  syncLvOutgoingWithCount,
  syncMvPolesWithTotalCount,
} from './switchgear';
import { generateNextOfferNumber } from './numbering';
import {
  DEFAULT_TELEMECHANICS_VARIANT,
  resolveTelemechanicsVariant,
} from './telemechanics';
import { parseUnitMultiplier } from './multiUnit';
import { normalizeScopeSection } from './scopeLists';
import { normalizeOfferName } from './offerNaming';
import { isZksnType } from './objectTypes';

export function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).substring(2, 9)}`;
}

export function splitDoorAndVentilationLines(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .flatMap((line) =>
      line
        .split(/(?:,|;)\s+(?=\d+\s*(?:[x×]|szt\.?)\b)/i)
        .flatMap((part) => part.split(/;\s+/))
    )
    .map((l) => l.replace(/^[•◦\-–*]\s+/, '').trim())
    .filter(Boolean);
}

export function inferBuildingTypeFromOfferType(
  offerType: string
): BuildingSpec['typ_budynku'] {
  const normalized = (offerType || '').toLowerCase();
  if (normalized.includes('komponenty') || normalized.includes('komp')) {
    return 'komponenty';
  }
  if (normalized.includes('zksn')) {
    return 'ZKSN';
  }
  if (normalized.includes('bek')) {
    return 'BEK';
  }
  return 'NZ';
}

function normalizeUnitQuantity(raw: unknown): string {
  if (raw === undefined || raw === null || String(raw).trim() === '') return '1';
  const parsed = parseUnitMultiplier(String(raw));
  return String(parsed);
}

function normalizeBuilding(raw: any, offerType: string, index = 0): BuildingSpec {
  const defaultTyp = inferBuildingTypeFromOfferType(offerType);
  const b = raw || {};
  return {
    id: b.id || `bld-${index + 1}`,
    ...(typeof b.nazwa === 'string' && b.nazwa.trim() ? { nazwa: b.nazwa.trim() } : {}),
    ilosc_sztuk: normalizeUnitQuantity(b.ilosc_sztuk),
    typ_budynku: b.typ_budynku || defaultTyp,
    wymiary_dlugosc: String(b.wymiary_dlugosc ?? (defaultTyp === 'komponenty' ? '0' : '2.1')),
    wymiary_szerokosc: String(b.wymiary_szerokosc ?? (defaultTyp === 'komponenty' ? '0' : '2.9')),
    wymiary_wysokosc: String(b.wymiary_wysokosc ?? (defaultTyp === 'komponenty' ? '0' : '2.66')),
    wymiary_wysokosc_typ: b.wymiary_wysokosc_typ === 'wewnetrzna' ? 'wewnetrzna' : 'zewnetrzna',
    przepusty_nn: String(b.przepusty_nn ?? '12'),
    przepusty_nn_typ: b.przepusty_nn_typ || 'BWS 100',
    przepusty_sn: String(b.przepusty_sn ?? '2'),
    przepusty_sn_typ: b.przepusty_sn_typ || 'BWS 150',
    przepusty_uziemienie: String(b.przepusty_uziemienie ?? '3'),
    przepusty_uziemienie_typ: b.przepusty_uziemienie_typ || 'HEA',
    powloka_antygraffiti: Boolean(b.powloka_antygraffiti ?? defaultTyp !== 'komponenty'),
    kolor_obudowa: typeof b.kolor_obudowa === 'string' ? b.kolor_obudowa : 'RAL 1013',
    kolor_slusarka: typeof b.kolor_slusarka === 'string' ? b.kolor_slusarka : 'RAL 8014',
    kolor_dach:
      typeof b.kolor_dach === 'string'
        ? b.kolor_dach
        : typeof b.kolor_slusarka === 'string'
          ? b.kolor_slusarka
          : 'RAL 8014',
    kolor_drzwi_kraty:
      typeof b.kolor_drzwi_kraty === 'string'
        ? b.kolor_drzwi_kraty
        : typeof b.kolor_slusarka === 'string'
          ? b.kolor_slusarka
          : 'RAL 8014',
    drzwi_typ_ilosc: splitDoorAndVentilationLines(b.drzwi_typ_ilosc ?? '').join('\n'),
    drzwi_rozmiary: b.drzwi_rozmiary || 'standardowe',
    drzwi_ei: b.drzwi_ei || 'EI 120 / standard',
    kraty_typ_ilosc: b.kraty_typ_ilosc || '1 szt. wkomponowana w skrzydło',
    wentylatory_nawiew: String(b.wentylatory_nawiew ?? '0'),
    wentylatory_wywiew: String(b.wentylatory_wywiew ?? '0'),
    konstrukcja_budynku: b.konstrukcja_budynku || 'żelbetowa z betonu C35/45',
    sciany_rei120_ilosc: String(b.sciany_rei120_ilosc ?? '0'),
    sciany_rei_klasa: b.sciany_rei_klasa || 'REI 120',
    dach_rei120: Boolean(b.dach_rei120 ?? false),
    dach_rei_klasa: b.dach_rei_klasa || 'REI 120',
    typ_dachu: b.typ_dachu || 'kopertowy',
    dodatkowe_punkty: Array.isArray(b.dodatkowe_punkty) ? [...b.dodatkowe_punkty] : [],
  };
}

function normalizeMvSwitchgear(raw: any, index = 0): StationItem['rozdzielnica_sn'] {
  const sn = raw || {};
  const hasExplicitPoles = Array.isArray(sn.pola) && sn.pola.length > 0;
  const rawPoles = hasExplicitPoles
    ? sn.pola
    : DEFAULT_MV_POLES.map((p) => ({ ...p }));
  const pola = rawPoles.map((p: any, i: number) => {
    const wyposazenie = p.aparat_typ && String(p.aparat_typ).trim()
      ? p.wyposazenie
        ? `${p.aparat_typ}, ${p.wyposazenie}`
        : String(p.aparat_typ)
      : String(p.wyposazenie || '');
    return {
      id: p.id || `sn-pole-${i + 1}`,
      nazwa: String(p.nazwa || 'Pole liniowe'),
      ilosc: String(p.ilosc ?? '1'),
      wyposazenie,
    };
  });

  const baseSpec: StationItem['rozdzielnica_sn'] = {
    id: sn.id || `mv-${index + 1}`,
    ...(typeof sn.nazwa === 'string' && sn.nazwa.trim() ? { nazwa: sn.nazwa.trim() } : {}),
    ilosc_sztuk: normalizeUnitQuantity(sn.ilosc_sztuk),
    typ: sn.typ || 'AirSet',
    typ_custom_opis:
      sn.typ_custom_opis ||
      (sn.typ === 'Siemens'
        ? 'Siemens 8DJH 24 blue-GIS (bez gazu SF6), układ R-R-R-T, 24 kV, 630 A, 16 kA/1s'
        : ''),
    izolacja: sn.izolacja || 'powietrzna',
    ilosc_pol: String(sn.ilosc_pol || '4-polowa'),
    pol_liniowe: String(sn.pol_liniowe || ''),
    pol_transformatorowe: String(sn.pol_transformatorowe || ''),
    pol_niestandardowe: String(sn.pol_niestandardowe || ''),
    parametry: String(sn.parametry || '24 kV, 630 A, 20 kA/1s'),
    pola,
    dodatkowe_wyposazenie: Array.isArray(sn.dodatkowe_wyposazenie)
      ? [...sn.dodatkowe_wyposazenie]
      : [...DEFAULT_MV_EXTRA],
  };

  if (!hasExplicitPoles && sn.ilosc_pol) {
    return syncMvPolesWithTotalCount(baseSpec, String(sn.ilosc_pol));
  }
  return baseSpec;
}

function parseLegacyLvAssignmentRow(rawText: string): { qty: string; parametry: string } | null {
  const clean = String(rawText || '').trim();
  if (!clean) return null;
  const match = clean.match(/^(\d+)\s*[x×]\s*(.+)$/i);
  if (match) {
    return { qty: match[1], parametry: match[2].trim() };
  }
  return { qty: '1', parametry: clean };
}

function normalizeLvSwitchgear(raw: any, index = 0): StationItem['rozdzielnica_nn'] {
  const nn = raw || {};
  const hasExplicitPoles = Array.isArray(nn.pola) && nn.pola.length > 0;
  const legacy630 = !hasExplicitPoles ? parseLegacyLvAssignmentRow(nn.przydzial_630a) : null;
  const legacy400 = !hasExplicitPoles ? parseLegacyLvAssignmentRow(nn.przydzial_400a) : null;

  let rawPoles: any[];
  if (hasExplicitPoles) {
    rawPoles = nn.pola;
  } else if (legacy630 || legacy400) {
    rawPoles = [
      {
        id: 'nn-pole-1',
        nazwa: 'Pole zasilające',
        parametry: nn.rozlacznik_niestandardowy_opis
          ? `Rozłącznik: ${nn.rozlacznik_niestandardowy_opis}`
          : 'Rozłącznik: SIRCO 1250A',
        ilosc: '1',
      },
      ...(legacy630
        ? [
            {
              id: 'nn-pole-2',
              nazwa: 'Pola odpływowe (bez wkładek bezpiecznikowych)',
              parametry: legacy630.parametry,
              ilosc: legacy630.qty,
            },
          ]
        : []),
      ...(legacy400
        ? [
            {
              id: 'nn-pole-3',
              nazwa: /agregat/i.test(legacy400.parametry)
                ? 'Zasilanie agregatu'
                : 'Pola odpływowe (bez wkładek bezpiecznikowych)',
              parametry: legacy400.parametry,
              ilosc: legacy400.qty,
            },
          ]
        : []),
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
  } else {
    rawPoles = DEFAULT_LV_POLES.map((p) => ({ ...p }));
  }

  const baseSpec: StationItem['rozdzielnica_nn'] = {
    id: nn.id || `lv-${index + 1}`,
    ...(typeof nn.nazwa === 'string' && nn.nazwa.trim() ? { nazwa: nn.nazwa.trim() } : {}),
    ilosc_sztuk: normalizeUnitQuantity(nn.ilosc_sztuk),
    ilosc_pol: String(nn.ilosc_pol || '12'),
    rozlacznik_zasilajacy: nn.rozlacznik_zasilajacy || '1250A',
    rozlacznik_niestandardowy_opis: String(nn.rozlacznik_niestandardowy_opis || 'SIRCO 1250A'),
    ...(typeof nn.typ_pola_odplywowego === 'string' && nn.typ_pola_odplywowego.trim()
      ? { typ_pola_odplywowego: nn.typ_pola_odplywowego.trim() }
      : {}),
    przydzial_630a: String(nn.przydzial_630a || ''),
    przydzial_400a: String(nn.przydzial_400a || ''),
    technologia_smart: Boolean(nn.technologia_smart ?? true),
    custom_punkty: Array.isArray(nn.custom_punkty) ? [...nn.custom_punkty] : [],
    pola: rawPoles.map((p: any, i: number) => ({
      id: p.id || `nn-pole-${i + 1}`,
      nazwa: String(p.nazwa || ''),
      parametry: String(p.parametry || ''),
      ilosc: String(p.ilosc ?? '1'),
    })),
  };

  if (!hasExplicitPoles && !legacy630 && !legacy400 && nn.ilosc_pol) {
    return syncLvOutgoingWithCount(baseSpec, String(nn.ilosc_pol));
  }
  return baseSpec;
}

export function normalizeStationItem(raw: any, fallbackOffer: any, index = 0): StationItem {
  const offerType = raw?.offer_type || fallbackOffer?.offer_type || 'NZ';
  const isComponents = String(offerType).toLowerCase().includes('komponenty');

  const rawBuildings =
    Array.isArray(raw?.budynki) && raw.budynki.length > 0
      ? raw.budynki
      : [raw?.budynek || fallbackOffer?.budynek];
  const budynki = rawBuildings.map((b: any, bIdx: number) => normalizeBuilding(b, offerType, bIdx));

  const rawMvList =
    Array.isArray(raw?.rozdzielnice_sn) && raw.rozdzielnice_sn.length > 0
      ? raw.rozdzielnice_sn
      : [raw?.rozdzielnica_sn || fallbackOffer?.rozdzielnica_sn];
  const rozdzielnice_sn = rawMvList.map((sn: any, snIdx: number) =>
    normalizeMvSwitchgear(sn, snIdx)
  );

  const rawLvList =
    Array.isArray(raw?.rozdzielnice_nn) && raw.rozdzielnice_nn.length > 0
      ? raw.rozdzielnice_nn
      : [raw?.rozdzielnica_nn || fallbackOffer?.rozdzielnica_nn];
  const rozdzielnice_nn = rawLvList.map((nn: any, nnIdx: number) =>
    normalizeLvSwitchgear(nn, nnIdx)
  );

  return {
    id: raw?.id || makeId(`st-${index + 1}`),
    post_temat: String(raw?.post_temat ?? fallbackOffer?.post_temat ?? `Stacja ${index + 1}`),
    offer_type: offerType,
    budynek: budynki[0],
    budynki,
    rozdzielnica_sn: rozdzielnice_sn[0],
    rozdzielnice_sn,
    rozdzielnica_nn: rozdzielnice_nn[0],
    rozdzielnice_nn,
    telemechanika: (() => {
      const rawTele = raw?.telemechanika ?? fallbackOffer?.telemechanika;
      const wlaczone = Boolean(rawTele?.wlaczone ?? true);
      const rawCtrl =
        rawTele?.sterownik !== undefined && rawTele?.sterownik !== null
          ? String(rawTele.sterownik)
          : DEFAULT_TELEMECHANICS_VARIANT;
      const wariant = resolveTelemechanicsVariant({
        wariant: rawTele?.wariant,
        sterownik: rawCtrl,
      });
      return {
        wlaczone,
        wariant,
        sterownik: rawCtrl,
        sensory: String(rawTele?.sensory ?? ''),
      };
    })(),
    potrzeby_wlasne: ((): AuxiliaryPowerSpec => {
      const rawAux = raw?.potrzeby_wlasne ?? fallbackOffer?.potrzeby_wlasne;
      const hasAuxField = rawAux !== undefined && rawAux !== null && typeof rawAux === 'object';
      return {
        wlaczone: hasAuxField ? Boolean(rawAux.wlaczone ?? false) : false,
        opis:
          hasAuxField && rawAux.opis !== undefined && rawAux.opis !== null
            ? String(rawAux.opis)
            : DEFAULT_AUXILIARY_POWER_DESCRIPTION,
      };
    })(),
    polaczenia_kablowe: {
      most_sn: String(raw?.polaczenia_kablowe?.most_sn ?? fallbackOffer?.polaczenia_kablowe?.most_sn ?? ''),
      most_nn: String(raw?.polaczenia_kablowe?.most_nn ?? fallbackOffer?.polaczenia_kablowe?.most_nn ?? ''),
      inne: String(raw?.polaczenia_kablowe?.inne ?? fallbackOffer?.polaczenia_kablowe?.inne ?? ''),
    },
    dodatkowe_elementy: normalizeScopeSection(
      raw?.dodatkowe_elementy,
      fallbackOffer?.dodatkowe_elementy,
      'ext'
    ),
    dostawa_nie_obejmuje: normalizeScopeSection(
      raw?.dostawa_nie_obejmuje,
      fallbackOffer?.dostawa_nie_obejmuje,
      'exc'
    ),
    cena: {
      cena_netto: String(raw?.cena?.cena_netto ?? fallbackOffer?.cena?.cena_netto ?? '0'),
      cena_brutto: String(raw?.cena?.cena_brutto ?? fallbackOffer?.cena?.cena_brutto ?? '0'),
      waluta: String(raw?.cena?.waluta ?? fallbackOffer?.cena?.waluta ?? 'PLN'),
      etykieta_ceny: raw?.cena?.etykieta_ceny ?? fallbackOffer?.cena?.etykieta_ceny,
      opis_ceny: raw?.cena?.opis_ceny ?? fallbackOffer?.cena?.opis_ceny,
    },
    pomin_budynek_stacji: Boolean(
      raw?.pomin_budynek_stacji ?? fallbackOffer?.pomin_budynek_stacji ?? isComponents
    ),
    pomin_rozdzielnice_SN: Boolean(raw?.pomin_rozdzielnice_SN ?? fallbackOffer?.pomin_rozdzielnice_SN ?? false),
    pomin_rozdzielnice_NN: Boolean(raw?.pomin_rozdzielnice_NN ?? fallbackOffer?.pomin_rozdzielnice_NN ?? false),
    pomin_telemechanike: Boolean(raw?.pomin_telemechanike ?? fallbackOffer?.pomin_telemechanike ?? false),
    pomin_polaczenia_kablowe: Boolean(
      raw?.pomin_polaczenia_kablowe ?? fallbackOffer?.pomin_polaczenia_kablowe ?? false
    ),
    pomin_tablice_licznikowa: Boolean(
      raw?.pomin_tablice_licznikowa ?? fallbackOffer?.pomin_tablice_licznikowa ?? false
    ),
    naglowek_stacji_tekst: raw?.naglowek_stacji_tekst ?? fallbackOffer?.naglowek_stacji_tekst,
    tablica_licznikowa_tytul: raw?.tablica_licznikowa_tytul ?? fallbackOffer?.tablica_licznikowa_tytul,
    tablica_licznikowa_tekst: raw?.tablica_licznikowa_tekst ?? fallbackOffer?.tablica_licznikowa_tekst,
    ...(raw?.documentConfig && typeof raw.documentConfig === 'object'
      ? { documentConfig: JSON.parse(JSON.stringify(raw.documentConfig)) }
      : {}),
  };
}

export function migrateLegacyOffer(raw: any): UnifiedOffer {
  const sourceStations: any[] =
    Array.isArray(raw?.stations) && raw.stations.length > 0
      ? raw.stations
      : Array.isArray(raw?.stacje) && raw.stacje.length > 0
      ? raw.stacje
      : [raw || {}];

  const stations = sourceStations.map((st, idx) => normalizeStationItem(st, raw, idx));

  const normalizedOfferName = normalizeOfferName(raw?.offerName);

  return {
    id: raw?.id || makeId('enco'),
    ...(normalizedOfferName ? { offerName: normalizedOfferName } : {}),
    offer_type: raw?.offer_type || stations[0]?.offer_type || 'stacja_nz',
    numer_oferty: String(raw?.numer_oferty || 'L. Dz. 154/01/26'),
    tytul_oferty: String(raw?.tytul_oferty || 'OFERTA DO ZAKUPU'),
    data_oferty: String(raw?.data_oferty || new Date().toLocaleDateString('pl-PL')),
    wersja: raw?.wersja || '01',
    post_temat: String(raw?.post_temat || stations[0]?.post_temat || 'POST'),
    klient_nazwa: String(raw?.klient_nazwa || ''),
    klient_adres: String(raw?.klient_adres || ''),
    klient_miejscowosc_kod: String(raw?.klient_miejscowosc_kod || ''),
    klient_nip: raw?.klient_nip || '',
    klient_osoba_kontaktowa: String(raw?.klient_osoba_kontaktowa || ''),
    klient_stanowisko: raw?.klient_stanowisko || '',
    klient_telefon: String(raw?.klient_telefon || ''),
    klient_email: String(raw?.klient_email || ''),
    inwestycja_nazwa: raw?.inwestycja_nazwa || '',
    inwestycja_lokalizacja: raw?.inwestycja_lokalizacja || '',
    dot_tekst: raw?.dot_tekst,
    wstep_tekst: raw?.wstep_tekst,
    cena_netto_etykieta: raw?.cena_netto_etykieta,
    termin_dostawy: String(raw?.termin_dostawy || '12 tygodni od zamówienia i zatwierdzenia rysunków'),
    warunki_dostawy: String(raw?.warunki_dostawy || 'na miejsce wskazane przez Zamawiającego (DAP)'),
    warunki_gwarancji: String(raw?.warunki_gwarancji || '36 miesięcy'),
    warunki_platnosci: String(raw?.warunki_platnosci || 'przelew 30 dni'),
    waznosc_oferty: String(raw?.waznosc_oferty || '30 dni'),
    uwagi_handlowe: raw?.uwagi_handlowe || '',
    pokaz_autoryzacje: raw?.pokaz_autoryzacje !== undefined ? Boolean(raw.pokaz_autoryzacje) : true,
    osoba_zatwierdzajaca: String(raw?.osoba_zatwierdzajaca || DEFAULT_AUTHORIZER_PERSON.imie_nazwisko),
    osoba_zatwierdzajaca_stanowisko:
      raw?.osoba_zatwierdzajaca_stanowisko !== undefined
        ? String(raw.osoba_zatwierdzajaca_stanowisko)
        : DEFAULT_AUTHORIZER_PERSON.stanowisko,
    osoba_zatwierdzajaca_telefon: String(
      raw?.osoba_zatwierdzajaca_telefon || DEFAULT_AUTHORIZER_PERSON.telefon
    ),
    osoba_zatwierdzajaca_email: String(
      raw?.osoba_zatwierdzajaca_email || DEFAULT_AUTHORIZER_PERSON.email
    ),
    pokaz_przygotowal: raw?.pokaz_przygotowal !== undefined ? Boolean(raw.pokaz_przygotowal) : true,
    osoba_przygotowujaca: String(raw?.osoba_przygotowujaca || DEFAULT_PREPARER_PERSON.imie_nazwisko),
    osoba_przygotowujaca_stanowisko: String(
      raw?.osoba_przygotowujaca_stanowisko ?? DEFAULT_PREPARER_PERSON.stanowisko
    ),
    osoba_przygotowujaca_telefon: String(
      raw?.osoba_przygotowujaca_telefon || DEFAULT_PREPARER_PERSON.telefon
    ),
    osoba_przygotowujaca_email: String(
      raw?.osoba_przygotowujaca_email || DEFAULT_PREPARER_PERSON.email
    ),
    stations,
    documentState: raw?.documentState?.blocks
      ? { blocks: raw.documentState.blocks }
      : { blocks: [] },
    ...(raw?.documentConfig && typeof raw.documentConfig === 'object'
      ? { documentConfig: JSON.parse(JSON.stringify(raw.documentConfig)) }
      : {}),
    updatedAt: raw?.updatedAt,
  };
}

export function createDefaultStation(
  type: StationTemplateType,
  index = 0,
  postTemat?: string
): StationItem {
  const isBek = String(type).toLowerCase().includes('bek');
  const isComp = String(type).toLowerCase().includes('komponenty');

  if (isBek) {
    return normalizeStationItem(
      {
        id: makeId('stacja'),
        offer_type: type,
        post_temat: postTemat || `STACJA BEK-${index + 1}`,
        budynek: {
          typ_budynku: 'BEK',
          wymiary_dlugosc: '2.50',
          wymiary_szerokosc: '3.60',
          wymiary_wysokosc: '2.50',
          wymiary_wysokosc_typ: 'zewnetrzna',
          przepusty_nn: '16',
          przepusty_sn: '4',
          przepusty_uziemienie: '4',
          powloka_antygraffiti: true,
          kolor_obudowa: 'RAL 7035 (szary)',
          kolor_slusarka: 'RAL 7016 (antracyt)',
          kolor_dach: 'RAL 7016',
          kolor_drzwi_kraty: 'RAL 7016',
          drzwi_typ_ilosc:
            '2 x drzwi dwuskrzydłowe stalowe EI 60 z kratkami nawiewnymi oraz demontowalny świetlik dachowy',
          wentylatory_nawiew: '1',
          wentylatory_wywiew: '1',
          konstrukcja_budynku: 'żelbetowa z betonu C35/45',
          sciany_rei120_ilosc: '0',
          dach_rei120: false,
          typ_dachu: 'kopertowy',
        },
        rozdzielnica_sn: {
          typ: 'Siemens',
          typ_custom_opis: 'Siemens 8DJH w układzie IIIQ - 24kV, 630A, 20kA/1s',
          izolacja: 'gazowa SF6',
          ilosc_pol: '4-polowa',
          parametry: '24 kV, 630 A, 20 kA/1s',
          pola: DEFAULT_MV_POLES.map((p) => ({ ...p })),
          dodatkowe_wyposazenie: ['czujnik ciśnienia gazu ze stykiem', 'uzgadniacz faz'],
        },
        rozdzielnica_nn: {
          ilosc_pol: '16',
          rozlacznik_zasilajacy: '1600A',
          rozlacznik_niestandardowy_opis: 'SIRCO 1600A w polu zasilającym',
          typ_pola_odplywowego: DEFAULT_LV_OUTGOING_VARIANT,
          pola: createDefaultNewLvPoles(16, DEFAULT_LV_OUTGOING_VARIANT, 'Rozłącznik: SIRCO 1600A'),
        },
        telemechanika: {
          wlaczone: true,
          wariant: DEFAULT_TELEMECHANICS_VARIANT,
          sterownik: DEFAULT_TELEMECHANICS_VARIANT,
          sensory: '',
        },
        potrzeby_wlasne: {
          wlaczone: false,
          opis: DEFAULT_AUXILIARY_POWER_DESCRIPTION,
        },
        polaczenia_kablowe: {
          most_sn: 'Zestaw mostu kablowego SN kabel 3 x YHAKXS 1x120mm²',
          most_nn: 'Podwójny most kablowy nN kabel 8 x 2 x YKXS 1x240mm²',
          inne: 'Układ oświetlenia LED, uziemienia główne i dodatkowe szafy telemechaniki',
        },
        dodatkowe_elementy: {
          items: [
            { id: makeId('ext'), tekst: 'Dostawa stacji na plac budowy' },
            { id: 'auto-tele-ext-1', tekst: 'Szafa telemechaniki.', autoSource: 'telemechanika' },
            { id: 'auto-tele-ext-2', tekst: 'Edycja kanału i testy telemechaniki.', autoSource: 'telemechanika' },
            {
              id: makeId('ext'),
              tekst: 'Zewnętrzny maszt antenowy składany, maszt uziemiający.',
            },
          ],
          selected: [
            'Dostawa stacji na plac budowy',
            'Szafa telemechaniki.',
            'Edycja kanału i testy telemechaniki.',
            'Zewnętrzny maszt antenowy składany, maszt uziemiający.',
          ],
          custom: '',
        },
        dostawa_nie_obejmuje: {
          selected: [
            'Dostawy i montażu transformatora',
            'Przygotowania wykopu, rozładunku stacji i posadowienia w wykopie',
            'Wykonania otoku uziemiającego',
          ],
          custom: '',
        },
        cena: { cena_netto: '0', cena_brutto: '0', waluta: 'PLN' },
      },
      null,
      index
    );
  }

  if (isComp) {
    return normalizeStationItem(
      {
        id: makeId('stacja'),
        offer_type: type,
        post_temat: postTemat || `Zestaw komponentów ${index + 1}`,
        pomin_budynek_stacji: true,
        budynek: {
          typ_budynku: 'komponenty',
          wymiary_dlugosc: '0',
          wymiary_szerokosc: '0',
          wymiary_wysokosc: '0',
          powloka_antygraffiti: false,
          konstrukcja_budynku: 'brak',
          typ_dachu: 'brak',
        },
        rozdzielnica_sn: {
          typ: 'Xiria',
          typ_custom_opis: 'Eaton Xiria blok kompaktowy - 24kV, 630A, 16kA/1s',
          izolacja: 'stała / próżniowa',
          ilosc_pol: '3-polowa',
          parametry: '24 kV, 630 A, 16 kA/1s',
          pola: [
            {
              id: makeId('sn-pole'),
              nazwa: 'Pole liniowe',
              ilosc: '2',
              wyposazenie: 'Eaton Xiria - pola liniowe rozłącznikowe, izolowane próżniowo i stało żywicznie',
            },
            {
              id: makeId('sn-pole'),
              nazwa: 'Pole transformatorowe',
              ilosc: '1',
              wyposazenie: 'Eaton Xiria - pole transformatorowe z zabezpieczeniem elektronicznym',
            },
          ],
          dodatkowe_wyposazenie: [],
        },
        rozdzielnica_nn: {
          ilosc_pol: '8',
          rozlacznik_zasilajacy: '1250A',
          rozlacznik_niestandardowy_opis: 'SIRCO 1250A',
          typ_pola_odplywowego: DEFAULT_LV_OUTGOING_VARIANT,
          pola: createDefaultNewLvPoles(8, DEFAULT_LV_OUTGOING_VARIANT, 'Rozłącznik: SIRCO 1250A'),
        },
        telemechanika: { wlaczone: false, sterownik: '', sensory: '' },
        potrzeby_wlasne: {
          wlaczone: false,
          opis: DEFAULT_AUXILIARY_POWER_DESCRIPTION,
        },
        polaczenia_kablowe: { most_sn: 'brak', most_nn: 'brak', inne: 'brak' },
        dodatkowe_elementy: {
          selected: [],
          custom:
            'Dostawa komponentów w fabrycznych opakowaniach zabezpieczających, ubezpieczona na czas przewozu.',
        },
        dostawa_nie_obejmuje: {
          selected: [
            'Dostawy i montażu transformatora',
            'Przygotowania wykopu, rozładunku stacji i posadowienia w wykopie',
          ],
          custom: '',
        },
        cena: { cena_netto: '0', cena_brutto: '0', waluta: 'PLN' },
      },
      null,
      index
    );
  }

  // Default NZ station (also temporary base for ZKSN while keeping independent ZKSN identity)
  const isZksn = isZksnType(type);
  return normalizeStationItem(
    {
      id: makeId('stacja'),
      offer_type: isZksn ? 'zksn' : type || 'stacja_nz',
      post_temat: postTemat || (isZksn ? `ZKSN-${index + 1}` : `POST NZ-${index + 1}`),
      budynek: {
        typ_budynku: isZksn ? 'ZKSN' : 'NZ',
        wymiary_dlugosc: '2.10',
        wymiary_szerokosc: '2.90',
        wymiary_wysokosc: '2.66',
        wymiary_wysokosc_typ: 'zewnetrzna',
        przepusty_nn: '12',
        przepusty_sn: '2',
        przepusty_uziemienie: '3',
        powloka_antygraffiti: true,
        kolor_obudowa: 'RAL 1013',
        kolor_slusarka: 'RAL 8014',
        kolor_dach: 'RAL 8014',
        kolor_drzwi_kraty: 'RAL 8014',
        drzwi_typ_ilosc:
          '1 x drzwi jednoskrzydłowe pełne EI 120 do komory transformatora\n1 x drzwi jednoskrzydłowe pełne do tablicy pomiarowej\n1 x drzwi dwuskrzydłowe z kratą wentylacyjną do pomieszczenia rozdzielnicy SN i nN\n1 x otwór fi 100 zaślepiony demontowalną przegrodą (kable agregatu)',
        konstrukcja_budynku: 'żelbetowa z betonu C35/45',
        sciany_rei120_ilosc: '0',
        dach_rei120: false,
        typ_dachu: 'kopertowy',
      },
      rozdzielnica_sn: {
        typ: 'AirSet',
        typ_custom_opis: 'Schneider Electric RM AirSet w układzie IIQ - 24kV, 630A, 20kA/1s',
        izolacja: 'powietrzna',
        ilosc_pol: '4-polowa',
        parametry: '24 kV, 630 A, 20 kA/1s',
        pola: DEFAULT_MV_POLES.map((p) => ({ ...p })),
        dodatkowe_wyposazenie: DEFAULT_MV_EXTRA,
      },
      rozdzielnica_nn: {
        ilosc_pol: '12',
        rozlacznik_zasilajacy: '1250A',
        rozlacznik_niestandardowy_opis: 'SIRCO 1250A',
        typ_pola_odplywowego: DEFAULT_LV_OUTGOING_VARIANT,
        pola: createDefaultNewLvPoles(12, DEFAULT_LV_OUTGOING_VARIANT, 'Rozłącznik: SIRCO 1250A'),
      },
      telemechanika: {
        wlaczone: true,
        wariant: DEFAULT_TELEMECHANICS_VARIANT,
        sterownik: DEFAULT_TELEMECHANICS_VARIANT,
        sensory: '',
      },
      potrzeby_wlasne: {
        wlaczone: false,
        opis: DEFAULT_AUXILIARY_POWER_DESCRIPTION,
      },
      polaczenia_kablowe: {
        most_sn:
          'Most kablowy SN pomiędzy transformatorem a rozdzielnicą SN – kabel 3 x YHAKXS 1 x 70mm² wraz z głowicami',
        most_nn:
          'Most kablowy nN pomiędzy transformatorem a rozdzielnicą nN – kabel 4 x 2 x YKXS 1 x 240mm²',
        inne: 'Zasilanie potrzeb własnych stacji\nMaszt + antena zewnętrzna',
      },
      dodatkowe_elementy: {
        items: [
          { id: makeId('ext'), tekst: 'Dostawa stacji na plac budowy' },
          { id: makeId('ext'), tekst: 'Podkładki antywibracyjne pod transformator (1 kpl.)' },
          { id: 'auto-tele-ext-1', tekst: 'Szafa telemechaniki.', autoSource: 'telemechanika' },
          { id: 'auto-tele-ext-2', tekst: 'Edycja kanału i testy telemechaniki.', autoSource: 'telemechanika' },
          { id: makeId('ext'), tekst: 'Uzgadniacz faz do rozdzielnicy SN' },
          { id: makeId('ext'), tekst: 'Przepusty systemowe i wkłady uszczelniające' },
        ],
        selected: [
          'Dostawa stacji na plac budowy',
          'Podkładki antywibracyjne pod transformator (1 kpl.)',
          'Szafa telemechaniki.',
          'Edycja kanału i testy telemechaniki.',
          'Uzgadniacz faz do rozdzielnicy SN',
          'Przepusty systemowe i wkłady uszczelniające',
        ],
        custom: '',
      },
      dostawa_nie_obejmuje: {
        selected: [
          'Dostawy i montażu transformatora',
          'Przygotowania wykopu, rozładunku stacji i posadowienia w wykopie',
          'Wyprowadzenia i podłączenia kabli zewnętrznych SN i nN',
          'Wykonania otoku uziemiającego',
        ],
        custom: '',
      },
      cena: { cena_netto: '0', cena_brutto: '0', waluta: 'PLN' },
    },
    null,
    index
  );
}

export function createDefaultUnifiedOffer(
  type: StationTemplateType,
  lastOfferNumber?: string,
  template?: UnifiedOffer | null,
  initialStation?: StationItem | null
): UnifiedOffer {
  const nextNumerOferty = generateNextOfferNumber(lastOfferNumber);
  const dateStr = new Date().toLocaleDateString('pl-PL');

  if (template) {
    const cloned: UnifiedOffer = JSON.parse(JSON.stringify(template));
    const templateStations = (cloned.stations || []).map((st, idx) =>
      normalizeStationItem({ ...st, id: makeId(`st-${idx + 1}`) }, cloned, idx)
    );
    return {
      ...cloned,
      id: makeId('enco'),
      offerName: undefined,
      offer_type: type,
      data_oferty: dateStr,
      numer_oferty: nextNumerOferty,
      wersja: '01',
      stations: initialStation ? [initialStation] : templateStations,
      documentState: { blocks: [] },
    };
  }

  const firstStation = initialStation || createDefaultStation(type, 0);

  return {
    id: makeId('enco'),
    offer_type: type,
    numer_oferty: nextNumerOferty,
    tytul_oferty: 'OFERTA DO ZAKUPU',
    data_oferty: dateStr,
    wersja: '01',
    post_temat: '',
    dot_tekst: 'Dot. dostawy stacji transformatorowej',
    klient_nazwa: 'NOWY KLIENT SP. Z O.O.',
    klient_adres: 'ul. Energetyków 12',
    klient_miejscowosc_kod: '00-001 Warszawa',
    klient_nip: '',
    klient_osoba_kontaktowa: 'Jan Kowalski',
    klient_stanowisko: '',
    klient_telefon: '500 600 700',
    klient_email: 'kontakt@nowyklient.pl',
    inwestycja_nazwa: '',
    inwestycja_lokalizacja: '',
    termin_dostawy: '12 tygodni od zamówienia i zatwierdzenia rysunków',
    warunki_dostawy: 'na miejsce wskazane przez Zamawiającego (DAP)',
    warunki_gwarancji: '36 miesięcy',
    warunki_platnosci: 'przelew 30 dni',
    waznosc_oferty: '30 dni',
    uwagi_handlowe: '',
    pokaz_autoryzacje: true,
    osoba_zatwierdzajaca: DEFAULT_AUTHORIZER_PERSON.imie_nazwisko,
    osoba_zatwierdzajaca_stanowisko: DEFAULT_AUTHORIZER_PERSON.stanowisko,
    osoba_zatwierdzajaca_telefon: DEFAULT_AUTHORIZER_PERSON.telefon,
    osoba_zatwierdzajaca_email: DEFAULT_AUTHORIZER_PERSON.email,
    pokaz_przygotowal: true,
    osoba_przygotowujaca: DEFAULT_PREPARER_PERSON.imie_nazwisko,
    osoba_przygotowujaca_stanowisko: DEFAULT_PREPARER_PERSON.stanowisko,
    osoba_przygotowujaca_telefon: DEFAULT_PREPARER_PERSON.telefon,
    osoba_przygotowujaca_email: DEFAULT_PREPARER_PERSON.email,
    stations: [firstStation],
    documentState: { blocks: [] },
  };
}
