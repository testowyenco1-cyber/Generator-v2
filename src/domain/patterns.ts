/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ENCO_COMPANY_SETTINGS } from './constants';
import { createDefaultStation, createDefaultUnifiedOffer, makeId, normalizeStationItem } from './migration';
import {
  ClosingSectionOrderKey,
  DEFAULT_AUTHORIZER_PERSON,
  DEFAULT_PREPARER_PERSON,
  DocumentFooterSettings,
  DocumentHeadingsConfig,
  DocumentStaticTextsConfig,
  OfferDocumentConfig,
  PatternOfferDefaults,
  PatternStationType,
  StationFavorite,
  StationItem,
  StationPatternRecord,
  StationPatternsStore,
  StationSectionOrderKey,
  StationTemplateType,
  UnifiedOffer,
} from './types';
import {
  isZksnType,
  resolveDefaultPatternKeyForObjectType,
} from './objectTypes';
import { getScopeSectionItems } from './scopeLists';
import {
  isAutoTelemechanicsScopeItem,
  isLegacyAutoTelemechanicsText,
  syncStationTelemechanicsScope,
} from './telemechanics';

export const DEFAULT_STATION_SECTION_ORDER: StationSectionOrderKey[] = [
  'building',
  'sn',
  'nn',
  'metering',
  'auxpower',
  'tele',
  'cables',
  'extras',
  'exclusions',
  'price',
];

export const DEFAULT_CLOSING_SECTION_ORDER: ClosingSectionOrderKey[] = [
  'summary',
  'commercial_terms',
  'authorization',
];

export const STATION_SECTION_LABELS: Record<StationSectionOrderKey, string> = {
  building: 'Obudowa / Budynek stacji',
  sn: 'Rozdzielnica SN',
  nn: 'Rozdzielnica nN',
  metering: 'Tablica licznikowa / pomiar',
  auxpower: 'Rozdzielnica potrzeb własnych + transformator',
  tele: 'Telemechanika i telemetria',
  cables: 'Mosty i połączenia kablowe',
  extras: 'Dostawa obejmuje',
  exclusions: 'Dostawa nie obejmuje',
  price: 'Ramka ceny pozycji',
};

export const CLOSING_SECTION_LABELS: Record<ClosingSectionOrderKey, string> = {
  summary: 'Zestawienie ofertowe i suma wartości',
  commercial_terms: 'Ogólne warunki handlowe (OWH)',
  authorization: 'Autoryzacja, podpis i pieczątka',
};

export const DEFAULT_DOCUMENT_FOOTER: DocumentFooterSettings = {
  companyName: ENCO_COMPANY_SETTINGS.name,
  shortName: ENCO_COMPANY_SETTINGS.shortName,
  address: ENCO_COMPANY_SETTINGS.address,
  nip: ENCO_COMPANY_SETTINGS.nip,
  regon: ENCO_COMPANY_SETTINGS.regon,
  phone: ENCO_COMPANY_SETTINGS.phoneMain,
  email: ENCO_COMPANY_SETTINGS.email,
  website: ENCO_COMPANY_SETTINGS.website,
  pageLabel: 'Strona',
};

export const DEFAULT_DOCUMENT_HEADINGS: DocumentHeadingsConfig = {
  buildingTitle: 'OBUDOWA / BUDYNEK STACJI',
  buildingMultiTitle: 'OBUDOWY / BUDYNKI STACJI',
  snTitle: 'ROZDZIELNICA SN',
  snMultiTitle: 'ROZDZIELNICE SN',
  snExtrasTitle: 'Pozostałe elementy wyposażenia SN',
  nnTitle: 'ROZDZIELNICA nN',
  nnMultiTitle: 'ROZDZIELNICE nN',
  meteringTitle: 'TABLICA LICZNIKOWA / POMIAR',
  auxpowerTitle: 'ROZDZIELNICA POTRZEB WŁASNYCH + TRANSFORMATOR POTRZEB WŁASNYCH',
  teleTitle: 'TELEMECHANIKA I TELEMETRIA',
  cablesTitle: 'MOSTY I POŁĄCZENIA KABLOWE',
  extrasTitle: 'DOSTAWA OBEJMUJE',
  exclusionsTitle: 'DOSTAWA NIE OBEJMUJE',
  summaryHeading: 'ZESTAWIENIE OFERTOWE POZYCJI I WARTOŚCI',
  commercialTermsHeading: 'OGÓLNE WARUNKI HANDLOWE',
  authorizationHeading: 'Ofertę autoryzował',
  preparerHeading: 'Ofertę przygotował',
};

export const DEFAULT_DOCUMENT_STATIC_TEXTS: DocumentStaticTextsConfig = {
  headerDocType: 'OFERTA HANDLOWA',
  coverBuyerLabel: 'DLA / ZAMAWIAJĄCY',
  coverSubjectLabel: 'PRZEDMIOT OFERTY',
  offerTitleDefault: 'OFERTA DO ZAKUPU',
  introTextDefault: '',
  buildingFoundationLabel: 'Fundament',
  buildingFoundationText: 'monolityczny z wydzieloną misą olejową i systemem przepustów',
  showBuildingFoundation: true,
  buildingInternalInstText: 'Wewnętrzna instalacja uziemiająca i oświetleniowa',
  showBuildingInternalInst: true,
  buildingAntigraffitiText: 'Powłoka antygraffiti na elewacji zewnętrznej w standardzie',
  buildingConduitsHeading: 'Przepusty kablowe',
  buildingRalHeading: 'Kolorystyka RAL',
  buildingDoorsHeading: 'Stolarka drzwiowa i kratki wentylacyjne',
  meteringDefaultText:
    'Zintegrowana tablica licznikowa uchylna z listwą kontrolno-pomiarową (SKa), przygotowana fabrycznie pod montaż układów pomiarowych ZE.',
  commercialClosingNote:
    'Mamy nadzieję, że przedstawiona oferta spełni Państwa wymagania techniczne i handlowe. Z przyjemnością odpowiemy na dodatkowe pytania.',
  authStampLabel: 'Dokument elektroniczny ENCO',
  authSignatureLabel: 'Podpis i pieczątka',
  itemPriceLabelDefault: 'Cena pozycji netto:',
  totalsNettoLabelDefault: 'ŁĄCZNA WARTOŚĆ OFERTY NETTO:',
  totalsMultiNettoLabelDefault: 'ŁĄCZNA WARTOŚĆ NETTO CAŁOŚCI OFEROWANYCH URZĄDZEŃ:',
};

export function createDefaultOfferDocumentConfig(): OfferDocumentConfig {
  return {
    stationSectionOrder: [...DEFAULT_STATION_SECTION_ORDER],
    closingSectionOrder: [...DEFAULT_CLOSING_SECTION_ORDER],
    headings: { ...DEFAULT_DOCUMENT_HEADINGS },
    staticTexts: { ...DEFAULT_DOCUMENT_STATIC_TEXTS },
    footer: { ...DEFAULT_DOCUMENT_FOOTER },
  };
}

export function createDefaultPatternOfferDefaults(
  stationType: PatternStationType
): PatternOfferDefaults {
  return {
    tytul_oferty: 'OFERTA DO ZAKUPU',
    dot_tekst:
      stationType === 'BEK'
        ? 'Dot. dostawy stacji transformatorowej BEK'
        : 'Dot. dostawy stacji transformatorowej',
    wstep_tekst: '',
    cena_netto_etykieta: '',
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
  };
}

export function normalizeOrder<T extends string>(
  rawOrder: unknown,
  allowedOrder: readonly T[]
): T[] {
  const allowedSet = new Set<string>(allowedOrder);
  const seen = new Set<string>();
  const result: T[] = [];
  if (Array.isArray(rawOrder)) {
    for (const item of rawOrder) {
      const key = String(item);
      if (allowedSet.has(key) && !seen.has(key)) {
        seen.add(key);
        result.push(key as T);
      }
    }
  }
  for (const key of allowedOrder) {
    if (!seen.has(key)) {
      result.push(key);
    }
  }
  return result;
}

export function normalizeDocumentConfig(raw: any): OfferDocumentConfig {
  const defaults = createDefaultOfferDocumentConfig();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const headingsRaw = raw.headings && typeof raw.headings === 'object' ? raw.headings : {};
  const staticRaw = raw.staticTexts && typeof raw.staticTexts === 'object' ? raw.staticTexts : {};
  const footerRaw = raw.footer && typeof raw.footer === 'object' ? raw.footer : {};

  const strOr = (val: unknown, fallback: string) =>
    typeof val === 'string' ? val : val !== undefined && val !== null ? String(val) : fallback;

  return {
    stationSectionOrder: normalizeOrder<StationSectionOrderKey>(
      raw.stationSectionOrder,
      DEFAULT_STATION_SECTION_ORDER
    ),
    closingSectionOrder: normalizeOrder<ClosingSectionOrderKey>(
      raw.closingSectionOrder,
      DEFAULT_CLOSING_SECTION_ORDER
    ),
    headings: {
      buildingTitle: strOr(headingsRaw.buildingTitle, defaults.headings.buildingTitle),
      buildingMultiTitle: strOr(headingsRaw.buildingMultiTitle, defaults.headings.buildingMultiTitle),
      snTitle: strOr(headingsRaw.snTitle, defaults.headings.snTitle),
      snMultiTitle: strOr(headingsRaw.snMultiTitle, defaults.headings.snMultiTitle),
      snExtrasTitle: strOr(headingsRaw.snExtrasTitle, defaults.headings.snExtrasTitle),
      nnTitle: strOr(headingsRaw.nnTitle, defaults.headings.nnTitle),
      nnMultiTitle: strOr(headingsRaw.nnMultiTitle, defaults.headings.nnMultiTitle),
      meteringTitle: strOr(headingsRaw.meteringTitle, defaults.headings.meteringTitle),
      auxpowerTitle: strOr(headingsRaw.auxpowerTitle, defaults.headings.auxpowerTitle),
      teleTitle: strOr(headingsRaw.teleTitle, defaults.headings.teleTitle),
      cablesTitle: strOr(headingsRaw.cablesTitle, defaults.headings.cablesTitle),
      extrasTitle: strOr(headingsRaw.extrasTitle, defaults.headings.extrasTitle),
      exclusionsTitle: strOr(headingsRaw.exclusionsTitle, defaults.headings.exclusionsTitle),
      summaryHeading: strOr(headingsRaw.summaryHeading, defaults.headings.summaryHeading),
      commercialTermsHeading: strOr(
        headingsRaw.commercialTermsHeading,
        defaults.headings.commercialTermsHeading
      ),
      authorizationHeading: strOr(
        headingsRaw.authorizationHeading,
        defaults.headings.authorizationHeading
      ),
      preparerHeading: strOr(
        headingsRaw.preparerHeading,
        defaults.headings.preparerHeading || 'Ofertę przygotował'
      ),
    },
    staticTexts: {
      headerDocType: strOr(staticRaw.headerDocType, defaults.staticTexts.headerDocType),
      coverBuyerLabel: strOr(staticRaw.coverBuyerLabel, defaults.staticTexts.coverBuyerLabel),
      coverSubjectLabel: strOr(staticRaw.coverSubjectLabel, defaults.staticTexts.coverSubjectLabel),
      offerTitleDefault: strOr(staticRaw.offerTitleDefault, defaults.staticTexts.offerTitleDefault),
      introTextDefault: strOr(staticRaw.introTextDefault, defaults.staticTexts.introTextDefault),
      buildingFoundationLabel: strOr(
        staticRaw.buildingFoundationLabel,
        defaults.staticTexts.buildingFoundationLabel
      ),
      buildingFoundationText: strOr(
        staticRaw.buildingFoundationText,
        defaults.staticTexts.buildingFoundationText
      ),
      showBuildingFoundation:
        typeof staticRaw.showBuildingFoundation === 'boolean'
          ? staticRaw.showBuildingFoundation
          : defaults.staticTexts.showBuildingFoundation,
      buildingInternalInstText: strOr(
        staticRaw.buildingInternalInstText,
        defaults.staticTexts.buildingInternalInstText
      ),
      showBuildingInternalInst:
        typeof staticRaw.showBuildingInternalInst === 'boolean'
          ? staticRaw.showBuildingInternalInst
          : defaults.staticTexts.showBuildingInternalInst,
      buildingAntigraffitiText: strOr(
        staticRaw.buildingAntigraffitiText,
        defaults.staticTexts.buildingAntigraffitiText
      ),
      buildingConduitsHeading: strOr(
        staticRaw.buildingConduitsHeading,
        defaults.staticTexts.buildingConduitsHeading
      ),
      buildingRalHeading: strOr(
        staticRaw.buildingRalHeading,
        defaults.staticTexts.buildingRalHeading
      ),
      buildingDoorsHeading: strOr(
        staticRaw.buildingDoorsHeading,
        defaults.staticTexts.buildingDoorsHeading
      ),
      meteringDefaultText: strOr(
        staticRaw.meteringDefaultText,
        defaults.staticTexts.meteringDefaultText
      ),
      commercialClosingNote: strOr(
        staticRaw.commercialClosingNote,
        defaults.staticTexts.commercialClosingNote
      ),
      authStampLabel: strOr(staticRaw.authStampLabel, defaults.staticTexts.authStampLabel),
      authSignatureLabel: strOr(
        staticRaw.authSignatureLabel,
        defaults.staticTexts.authSignatureLabel
      ),
      itemPriceLabelDefault: strOr(
        staticRaw.itemPriceLabelDefault,
        defaults.staticTexts.itemPriceLabelDefault
      ),
      totalsNettoLabelDefault: strOr(
        staticRaw.totalsNettoLabelDefault,
        defaults.staticTexts.totalsNettoLabelDefault
      ),
      totalsMultiNettoLabelDefault: strOr(
        staticRaw.totalsMultiNettoLabelDefault,
        defaults.staticTexts.totalsMultiNettoLabelDefault
      ),
    },
    footer: {
      companyName: strOr(footerRaw.companyName, defaults.footer.companyName),
      shortName: strOr(footerRaw.shortName, defaults.footer.shortName),
      address: strOr(footerRaw.address, defaults.footer.address),
      nip: strOr(footerRaw.nip, defaults.footer.nip),
      regon: strOr(footerRaw.regon, defaults.footer.regon),
      phone: strOr(footerRaw.phone, defaults.footer.phone),
      email: strOr(footerRaw.email, defaults.footer.email),
      website: strOr(footerRaw.website, defaults.footer.website),
      pageLabel: strOr(footerRaw.pageLabel, defaults.footer.pageLabel) || 'Strona',
    },
  };
}

export function createFactoryPatternRecord(
  stationType: PatternStationType
): StationPatternRecord {
  const templateType: StationTemplateType =
    stationType === 'BEK' ? 'stacja_bek' : stationType === 'ZKSN' ? 'zksn' : 'stacja_nz';
  const defaultStation = createDefaultStation(
    templateType,
    0,
    stationType === 'BEK' ? 'STACJA BEK-1' : stationType === 'ZKSN' ? 'ZKSN-1' : 'POST NZ-1'
  );
  return {
    stationType,
    stationDefaults: {
      ...defaultStation,
      id: `pattern-${stationType.toLowerCase()}`,
    },
    offerDefaults: createDefaultPatternOfferDefaults(stationType),
    documentConfig: createDefaultOfferDocumentConfig(),
    updatedAt: new Date().toISOString(),
  };
}

export function createFactoryPatternsStore(): StationPatternsStore {
  return {
    NZ: createFactoryPatternRecord('NZ'),
    BEK: createFactoryPatternRecord('BEK'),
    ZKSN: createFactoryPatternRecord('ZKSN'),
  };
}

export function normalizeStationPatternRecord(
  raw: any,
  stationType: PatternStationType
): StationPatternRecord {
  const factory = createFactoryPatternRecord(stationType);
  if (!raw || typeof raw !== 'object') {
    return factory;
  }

  const templateType: StationTemplateType =
    stationType === 'BEK' ? 'stacja_bek' : stationType === 'ZKSN' ? 'zksn' : 'stacja_nz';
  const normalizedStation = raw.stationDefaults
    ? normalizeStationItem(
        {
          ...raw.stationDefaults,
          id: `pattern-${stationType.toLowerCase()}`,
          offer_type: templateType,
          budynek: {
            ...(raw.stationDefaults.budynek || {}),
            typ_budynku: stationType,
          },
          budynki: Array.isArray(raw.stationDefaults.budynki)
            ? raw.stationDefaults.budynki.map((b: any, idx: number) => ({
                ...b,
                typ_budynku: idx === 0 ? stationType : b?.typ_budynku || stationType,
              }))
            : undefined,
        },
        null,
        0
      )
    : factory.stationDefaults;

  // Strip nested documentConfig inside stationDefaults so pattern stores it in one canonical place
  delete normalizedStation.documentConfig;

  const currentExtras = getScopeSectionItems(normalizedStation.dodatkowe_elementy, 'ext');
  const currentExcls = getScopeSectionItems(normalizedStation.dostawa_nie_obejmuje, 'exc');
  const hasAutoTags =
    currentExtras.some((it) => isAutoTelemechanicsScopeItem(it)) ||
    currentExcls.some((it) => isAutoTelemechanicsScopeItem(it));
  const hasLegacyTeleDefaults = currentExtras.some((it) => isLegacyAutoTelemechanicsText(it.tekst));
  const syncedStation =
    !hasAutoTags && hasLegacyTeleDefaults
      ? syncStationTelemechanicsScope(normalizedStation)
      : normalizedStation;

  const od = raw.offerDefaults && typeof raw.offerDefaults === 'object' ? raw.offerDefaults : {};
  const strOr = (val: unknown, fallback: string) =>
    typeof val === 'string' ? val : val !== undefined && val !== null ? String(val) : fallback;

  return {
    stationType,
    stationDefaults: syncedStation,
    offerDefaults: {
      tytul_oferty: strOr(od.tytul_oferty, factory.offerDefaults.tytul_oferty),
      dot_tekst: strOr(od.dot_tekst, factory.offerDefaults.dot_tekst),
      wstep_tekst: strOr(od.wstep_tekst, factory.offerDefaults.wstep_tekst),
      cena_netto_etykieta: strOr(od.cena_netto_etykieta, factory.offerDefaults.cena_netto_etykieta),
      termin_dostawy: strOr(od.termin_dostawy, factory.offerDefaults.termin_dostawy),
      warunki_dostawy: strOr(od.warunki_dostawy, factory.offerDefaults.warunki_dostawy),
      warunki_gwarancji: strOr(od.warunki_gwarancji, factory.offerDefaults.warunki_gwarancji),
      warunki_platnosci: strOr(od.warunki_platnosci, factory.offerDefaults.warunki_platnosci),
      waznosc_oferty: strOr(od.waznosc_oferty, factory.offerDefaults.waznosc_oferty),
      uwagi_handlowe: strOr(od.uwagi_handlowe, factory.offerDefaults.uwagi_handlowe),
      pokaz_autoryzacje:
        typeof od.pokaz_autoryzacje === 'boolean'
          ? od.pokaz_autoryzacje
          : Boolean(factory.offerDefaults.pokaz_autoryzacje ?? true),
      osoba_zatwierdzajaca: strOr(
        od.osoba_zatwierdzajaca,
        factory.offerDefaults.osoba_zatwierdzajaca
      ),
      osoba_zatwierdzajaca_stanowisko: strOr(
        od.osoba_zatwierdzajaca_stanowisko,
        factory.offerDefaults.osoba_zatwierdzajaca_stanowisko
      ),
      osoba_zatwierdzajaca_telefon: strOr(
        od.osoba_zatwierdzajaca_telefon,
        factory.offerDefaults.osoba_zatwierdzajaca_telefon
      ),
      osoba_zatwierdzajaca_email: strOr(
        od.osoba_zatwierdzajaca_email,
        factory.offerDefaults.osoba_zatwierdzajaca_email
      ),
      pokaz_przygotowal:
        typeof od.pokaz_przygotowal === 'boolean'
          ? od.pokaz_przygotowal
          : Boolean(factory.offerDefaults.pokaz_przygotowal ?? true),
      osoba_przygotowujaca: strOr(
        od.osoba_przygotowujaca,
        factory.offerDefaults.osoba_przygotowujaca || DEFAULT_PREPARER_PERSON.imie_nazwisko
      ),
      osoba_przygotowujaca_stanowisko: strOr(
        od.osoba_przygotowujaca_stanowisko,
        factory.offerDefaults.osoba_przygotowujaca_stanowisko ?? ''
      ),
      osoba_przygotowujaca_telefon: strOr(
        od.osoba_przygotowujaca_telefon,
        factory.offerDefaults.osoba_przygotowujaca_telefon || DEFAULT_PREPARER_PERSON.telefon
      ),
      osoba_przygotowujaca_email: strOr(
        od.osoba_przygotowujaca_email,
        factory.offerDefaults.osoba_przygotowujaca_email || DEFAULT_PREPARER_PERSON.email
      ),
    },
    documentConfig: normalizeDocumentConfig(raw.documentConfig),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : factory.updatedAt,
  };
}

export function normalizePatternsStore(
  raw: any,
  seedFavorites?: StationFavorite[]
): StationPatternsStore {
  const hasRawNZ = raw && typeof raw === 'object' && raw.NZ;
  const hasRawBEK = raw && typeof raw === 'object' && raw.BEK;
  const hasRawZKSN = raw && typeof raw === 'object' && raw.ZKSN;

  let nz = normalizeStationPatternRecord(hasRawNZ ? raw.NZ : null, 'NZ');
  let bek = normalizeStationPatternRecord(hasRawBEK ? raw.BEK : null, 'BEK');

  if (!hasRawNZ && Array.isArray(seedFavorites)) {
    const legacyDefaultNz = seedFavorites.find(
      (fav) => fav.stationType === 'NZ' && fav.isDefault && fav.station
    );
    if (legacyDefaultNz) {
      nz = normalizeStationPatternRecord(
        {
          ...nz,
          stationDefaults: legacyDefaultNz.station,
          updatedAt: legacyDefaultNz.updatedAt || nz.updatedAt,
        },
        'NZ'
      );
    }
  }

  if (!hasRawBEK && Array.isArray(seedFavorites)) {
    const legacyDefaultBek = seedFavorites.find(
      (fav) => fav.stationType === 'BEK' && fav.isDefault && fav.station
    );
    if (legacyDefaultBek) {
      bek = normalizeStationPatternRecord(
        {
          ...bek,
          stationDefaults: legacyDefaultBek.station,
          updatedAt: legacyDefaultBek.updatedAt || bek.updatedAt,
        },
        'BEK'
      );
    }
  }

  const zksn = hasRawZKSN
    ? normalizeStationPatternRecord(raw.ZKSN, 'ZKSN')
    : hasRawNZ
    ? normalizeStationPatternRecord(
        {
          ...nz,
          stationDefaults: {
            ...nz.stationDefaults,
            post_temat:
              !nz.stationDefaults.post_temat ||
              /^POST\s+NZ-1$/i.test(nz.stationDefaults.post_temat.trim())
                ? 'ZKSN-1'
                : nz.stationDefaults.post_temat,
          },
        },
        'ZKSN'
      )
    : createFactoryPatternRecord('ZKSN');

  return { NZ: nz, BEK: bek, ZKSN: zksn };
}

export function validateStationPatternRecord(
  record: StationPatternRecord
): { ok: true } | { ok: false; error: string } {
  if (
    !record ||
    (record.stationType !== 'NZ' && record.stationType !== 'BEK' && record.stationType !== 'ZKSN')
  ) {
    return {
      ok: false,
      error: 'Nieprawidłowy typ stacji wzoru (dozwolone: NZ, BEK lub ZKSN).',
    };
  }
  if (!record.stationDefaults || typeof record.stationDefaults !== 'object') {
    return { ok: false, error: 'Brak domyślnej konfiguracji stacji we wzorze.' };
  }
  const h = record.documentConfig?.headings;
  if (
    !h ||
    !String(h.buildingTitle || '').trim() ||
    !String(h.snTitle || '').trim() ||
    !String(h.nnTitle || '').trim()
  ) {
    return {
      ok: false,
      error: 'Nagłówki głównych sekcji (Budynek, Rozdzielnica SN, Rozdzielnica nN) nie mogą być puste.',
    };
  }
  const f = record.documentConfig?.footer;
  if (!f || !String(f.companyName || '').trim()) {
    return { ok: false, error: 'Nazwa firmy w stopce dokumentu nie może być pusta.' };
  }
  if (!String(record.documentConfig?.staticTexts?.headerDocType || '').trim()) {
    return { ok: false, error: 'Typ dokumentu w nagłówku (np. OFERTA HANDLOWA) nie może być pusty.' };
  }
  return { ok: true };
}

export function resolvePatternType(type: StationTemplateType | string | undefined): PatternStationType | null {
  return resolveDefaultPatternKeyForObjectType(type);
}

function regenerateNestedUnitIds(station: StationItem): StationItem {
  const clone: StationItem = JSON.parse(JSON.stringify(station));
  if (Array.isArray(clone.budynki)) {
    clone.budynki = clone.budynki.map((b, idx) => ({ ...b, id: makeId(`bld-${idx + 1}`) }));
    clone.budynek = clone.budynki[0] || clone.budynek;
  }
  if (Array.isArray(clone.rozdzielnice_sn)) {
    clone.rozdzielnice_sn = clone.rozdzielnice_sn.map((sn, idx) => ({
      ...sn,
      id: makeId(`mv-${idx + 1}`),
      pola: (sn.pola || []).map((p, pIdx) => ({ ...p, id: makeId(`sn-pole-${pIdx + 1}`) })),
    }));
    clone.rozdzielnica_sn = clone.rozdzielnice_sn[0] || clone.rozdzielnica_sn;
  }
  if (Array.isArray(clone.rozdzielnice_nn)) {
    clone.rozdzielnice_nn = clone.rozdzielnice_nn.map((nn, idx) => ({
      ...nn,
      id: makeId(`lv-${idx + 1}`),
      pola: (nn.pola || []).map((p, pIdx) => ({ ...p, id: makeId(`nn-pole-${pIdx + 1}`) })),
      custom_punkty: (nn.custom_punkty || []).map((cp, cIdx) => ({
        ...cp,
        id: makeId(`lv-pt-${cIdx + 1}`),
      })),
    }));
    clone.rozdzielnica_nn = clone.rozdzielnice_nn[0] || clone.rozdzielnica_nn;
  }
  if (clone.dodatkowe_elementy?.items) {
    clone.dodatkowe_elementy.items = clone.dodatkowe_elementy.items.map((it) => ({
      ...it,
      id: makeId('ext'),
    }));
  }
  if (clone.dostawa_nie_obejmuje?.items) {
    clone.dostawa_nie_obejmuje.items = clone.dostawa_nie_obejmuje.items.map((it) => ({
      ...it,
      id: makeId('exc'),
    }));
  }
  return clone;
}

function resolveEffectivePatternRecord(
  patternKey: PatternStationType | null,
  patterns: StationPatternsStore | null | undefined
): StationPatternRecord | null {
  if (!patternKey || !patterns) return null;
  if (patterns[patternKey]) return patterns[patternKey];
  if (patternKey === 'ZKSN' && patterns.NZ) {
    return patterns.NZ;
  }
  return null;
}

export function buildStationFromPattern(
  type: StationTemplateType,
  patterns: StationPatternsStore | null | undefined,
  index = 0,
  postTemat?: string
): StationItem {
  const patternKey = resolvePatternType(type);
  const pattern = resolveEffectivePatternRecord(patternKey, patterns);
  if (!patternKey || !pattern) {
    return createDefaultStation(type, index, postTemat);
  }

  const baseStation = regenerateNestedUnitIds(
    normalizeStationItem(pattern.stationDefaults, null, index)
  );
  const isZksn = isZksnType(type);
  const resolvedOfferType: StationTemplateType = isZksn
    ? 'zksn'
    : patternKey === 'BEK'
    ? 'stacja_bek'
    : 'stacja_nz';
  const resolvedBuildingType = isZksn ? 'ZKSN' : patternKey;
  const defaultPrefix = isZksn ? 'ZKSN' : patternKey === 'BEK' ? 'STACJA BEK' : 'POST NZ';
  const rawBasePost = (pattern.stationDefaults.post_temat || '').trim();
  const isGenericRawPost = /^(POST\s+NZ-\d+|STACJA\s+BEK-\d+|ZKSN-\d+)$/i.test(rawBasePost);
  const resolvedPostTemat =
    postTemat?.trim() ||
    (index === 0 && rawBasePost && !(isZksn && isGenericRawPost)
      ? rawBasePost
      : `${defaultPrefix}-${index + 1}`);

  return {
    ...baseStation,
    id: makeId('stacja'),
    offer_type: resolvedOfferType,
    post_temat: resolvedPostTemat,
    budynek: {
      ...baseStation.budynek,
      typ_budynku: resolvedBuildingType,
    },
    budynki: (baseStation.budynki || [baseStation.budynek]).map((b, bIdx) => ({
      ...b,
      typ_budynku: bIdx === 0 ? resolvedBuildingType : b.typ_budynku || resolvedBuildingType,
    })),
    documentConfig: JSON.parse(JSON.stringify(normalizeDocumentConfig(pattern.documentConfig))),
  };
}

export function buildOfferFromPattern(
  type: StationTemplateType,
  patterns: StationPatternsStore | null | undefined,
  lastOfferNumber?: string,
  overrideInitialStation?: StationItem | null
): UnifiedOffer {
  const patternKey = resolvePatternType(type);
  const pattern = resolveEffectivePatternRecord(patternKey, patterns);
  if (!patternKey || !pattern) {
    return createDefaultUnifiedOffer(type, lastOfferNumber, null, overrideInitialStation);
  }

  const baseOffer = createDefaultUnifiedOffer(
    type,
    lastOfferNumber,
    null,
    overrideInitialStation || buildStationFromPattern(type, patterns, 0)
  );
  const od = pattern.offerDefaults;
  const docCfg = normalizeDocumentConfig(pattern.documentConfig);

  return {
    ...baseOffer,
    tytul_oferty: od.tytul_oferty || docCfg.staticTexts.offerTitleDefault || baseOffer.tytul_oferty,
    dot_tekst: od.dot_tekst ?? baseOffer.dot_tekst,
    wstep_tekst: od.wstep_tekst || docCfg.staticTexts.introTextDefault || '',
    cena_netto_etykieta: od.cena_netto_etykieta || baseOffer.cena_netto_etykieta,
    termin_dostawy: od.termin_dostawy || baseOffer.termin_dostawy,
    warunki_dostawy: od.warunki_dostawy || baseOffer.warunki_dostawy,
    warunki_gwarancji: od.warunki_gwarancji || baseOffer.warunki_gwarancji,
    warunki_platnosci: od.warunki_platnosci || baseOffer.warunki_platnosci,
    waznosc_oferty: od.waznosc_oferty || baseOffer.waznosc_oferty,
    uwagi_handlowe: od.uwagi_handlowe ?? baseOffer.uwagi_handlowe,
    pokaz_autoryzacje:
      od.pokaz_autoryzacje !== undefined ? Boolean(od.pokaz_autoryzacje) : baseOffer.pokaz_autoryzacje,
    osoba_zatwierdzajaca: od.osoba_zatwierdzajaca || baseOffer.osoba_zatwierdzajaca,
    osoba_zatwierdzajaca_stanowisko:
      od.osoba_zatwierdzajaca_stanowisko !== undefined
        ? od.osoba_zatwierdzajaca_stanowisko
        : baseOffer.osoba_zatwierdzajaca_stanowisko,
    osoba_zatwierdzajaca_telefon:
      od.osoba_zatwierdzajaca_telefon || baseOffer.osoba_zatwierdzajaca_telefon,
    osoba_zatwierdzajaca_email:
      od.osoba_zatwierdzajaca_email || baseOffer.osoba_zatwierdzajaca_email,
    pokaz_przygotowal:
      od.pokaz_przygotowal !== undefined ? Boolean(od.pokaz_przygotowal) : baseOffer.pokaz_przygotowal,
    osoba_przygotowujaca: od.osoba_przygotowujaca || baseOffer.osoba_przygotowujaca,
    osoba_przygotowujaca_stanowisko:
      od.osoba_przygotowujaca_stanowisko !== undefined
        ? od.osoba_przygotowujaca_stanowisko
        : baseOffer.osoba_przygotowujaca_stanowisko,
    osoba_przygotowujaca_telefon:
      od.osoba_przygotowujaca_telefon || baseOffer.osoba_przygotowujaca_telefon,
    osoba_przygotowujaca_email:
      od.osoba_przygotowujaca_email || baseOffer.osoba_przygotowujaca_email,
    documentConfig: JSON.parse(JSON.stringify(docCfg)),
  };
}

export function applyPatternSwitchToExistingStation(
  existingStation: StationItem,
  targetType: PatternStationType,
  patterns: StationPatternsStore | null | undefined,
  stationIndex = 0,
  targetRawType?: string
): StationItem {
  const requestedType: StationTemplateType =
    targetRawType && isZksnType(targetRawType)
      ? 'zksn'
      : targetType === 'BEK'
      ? 'stacja_bek'
      : 'stacja_nz';
  const fresh = buildStationFromPattern(
    requestedType,
    patterns,
    stationIndex,
    existingStation.post_temat
  );
  return {
    ...fresh,
    id: existingStation.id,
    post_temat: existingStation.post_temat || fresh.post_temat,
  };
}

export function switchStationTypeOnly(
  existingStation: StationItem,
  targetType: string
): StationItem {
  const upper = targetType.toUpperCase();
  const nextOfferType: StationTemplateType =
    upper === 'BEK'
      ? 'stacja_bek'
      : upper === 'ZKSN'
      ? 'zksn'
      : upper === 'NZ'
      ? 'stacja_nz'
      : existingStation.offer_type;
  const budynki = (existingStation.budynki || [existingStation.budynek]).map((b, idx) =>
    idx === 0 ? { ...b, typ_budynku: targetType } : b
  );
  return {
    ...existingStation,
    offer_type: nextOfferType,
    budynek: budynki[0],
    budynki,
  };
}

export function moveListItem<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    fromIndex >= list.length ||
    toIndex < 0 ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function moveListItemUp<T>(list: T[], index: number): T[] {
  return moveListItem(list, index, index - 1);
}

export function moveListItemDown<T>(list: T[], index: number): T[] {
  return moveListItem(list, index, index + 1);
}

export function buildPreviewOfferForPattern(pattern: StationPatternRecord): UnifiedOffer {
  const type: StationTemplateType =
    pattern.stationType === 'BEK'
      ? 'stacja_bek'
      : pattern.stationType === 'ZKSN'
      ? 'zksn'
      : 'stacja_nz';
  const tempStore: StationPatternsStore = {
    NZ: pattern.stationType === 'NZ' ? pattern : createFactoryPatternRecord('NZ'),
    BEK: pattern.stationType === 'BEK' ? pattern : createFactoryPatternRecord('BEK'),
    ZKSN: pattern.stationType === 'ZKSN' ? pattern : createFactoryPatternRecord('ZKSN'),
  };
  const previewOffer = buildOfferFromPattern(type, tempStore, 'L. Dz. 100/01/26');
  previewOffer.klient_nazwa = 'PRZYKŁADOWY ZAMAWIAJĄCY SP. Z O.O.';
  previewOffer.klient_adres = 'ul. Przykładowa 15';
  previewOffer.klient_miejscowosc_kod = '00-100 Warszawa';
  previewOffer.klient_osoba_kontaktowa = 'Anna Nowak';
  previewOffer.klient_telefon = '+48 600 700 800';
  previewOffer.klient_email = 'a.nowak@przyklad.pl';
  return previewOffer;
}
