/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type WorkMode = 'table' | 'detailed' | 'document';

export type StationTemplateType = 'stacja_nz' | 'stacja_bek' | 'zksn' | 'komponenty' | string;

export interface BuildingSpec {
  id?: string;
  nazwa?: string;
  ilosc_sztuk?: string;
  typ_budynku: 'NZ' | 'BEK' | 'ZKSN' | 'OBUDOWA' | 'komponenty' | string;
  wymiary_dlugosc: string;
  wymiary_szerokosc: string;
  wymiary_wysokosc: string;
  wymiary_wysokosc_typ: 'zewnetrzna' | 'wewnetrzna';
  przepusty_nn: string;
  przepusty_nn_typ: string;
  przepusty_sn: string;
  przepusty_sn_typ: string;
  przepusty_uziemienie: string;
  przepusty_uziemienie_typ: string;
  powloka_antygraffiti: boolean;
  kolor_obudowa: string;
  kolor_slusarka: string;
  kolor_dach: string;
  kolor_drzwi_kraty: string;
  drzwi_typ_ilosc: string;
  drzwi_rozmiary: string;
  drzwi_ei: string;
  kraty_typ_ilosc: string;
  wentylatory_nawiew: string;
  wentylatory_wywiew: string;
  konstrukcja_budynku: string;
  sciany_rei120_ilosc: string;
  sciany_rei_klasa: string;
  dach_rei120: boolean;
  dach_rei_klasa: string;
  typ_dachu: string;
  dodatkowe_punkty: string[];
}

export interface MvPole {
  id: string;
  nazwa: string;
  ilosc: string;
  wyposazenie: string;
}

export interface MvSwitchgearSpec {
  id?: string;
  nazwa?: string;
  ilosc_sztuk?: string;
  typ: string;
  typ_custom_opis: string;
  izolacja: string;
  ilosc_pol: string;
  pol_liniowe: string;
  pol_transformatorowe: string;
  pol_niestandardowe: string;
  parametry: string;
  pola: MvPole[];
  dodatkowe_wyposazenie: string[];
}

export interface LvPole {
  id: string;
  nazwa: string;
  parametry: string;
  ilosc: string;
}

export interface CustomLvPoint {
  id: string;
  etykieta: string;
  wartosc: string;
}

export interface LvSwitchgearSpec {
  id?: string;
  nazwa?: string;
  ilosc_sztuk?: string;
  ilosc_pol: string;
  rozlacznik_zasilajacy: '1250A' | '1600A' | 'Inny' | string;
  rozlacznik_niestandardowy_opis: string;
  typ_pola_odplywowego?: string;
  przydzial_630a: string;
  przydzial_400a: string;
  technologia_smart: boolean;
  custom_punkty: CustomLvPoint[];
  pola: LvPole[];
}

export interface TelemechanicsSpec {
  wlaczone: boolean;
  wariant?:
    | 'Szafa telemechaniki - ze sterownikiem'
    | 'Szafa telemechaniki - ze sterownikiem RTU'
    | 'Szafa telemechaniki - ze sterownikiem BTC'
    | 'Szafa telemechaniki - bez sterownika'
    | 'Szafa telemechaniki - Rezerwa miejsca'
    | 'Własny opis'
    | string;
  sterownik: string;
  sensory: string;
}

export interface CableConnectionsSpec {
  most_sn: string;
  most_nn: string;
  inne: string;
}

export interface ScopeListItem {
  id: string;
  tekst: string;
  autoSource?: 'telemechanika';
}

export interface ChecklistSection {
  items?: ScopeListItem[];
  selected: string[];
  custom: string;
}

export interface PricingSpec {
  cena_netto: string;
  cena_brutto: string;
  waluta: string;
  etykieta_ceny?: string;
  opis_ceny?: string;
}

export interface AuxiliaryPowerSpec {
  wlaczone: boolean;
  opis: string;
}

export const DEFAULT_AUXILIARY_POWER_DESCRIPTION =
  'Rozdzielnica potrzeb własnych wraz z transformatorem potrzeb własnych';

export interface StationItem {
  id: string;
  post_temat: string;
  offer_type: StationTemplateType;
  budynek: BuildingSpec;
  budynki?: BuildingSpec[];
  rozdzielnica_sn: MvSwitchgearSpec;
  rozdzielnice_sn?: MvSwitchgearSpec[];
  rozdzielnica_nn: LvSwitchgearSpec;
  rozdzielnice_nn?: LvSwitchgearSpec[];
  telemechanika: TelemechanicsSpec;
  potrzeby_wlasne?: AuxiliaryPowerSpec;
  polaczenia_kablowe: CableConnectionsSpec;
  dodatkowe_elementy: ChecklistSection;
  dostawa_nie_obejmuje: ChecklistSection;
  cena: PricingSpec;

  // Section omission flags
  pomin_budynek_stacji: boolean;
  pomin_rozdzielnice_SN: boolean;
  pomin_rozdzielnice_NN: boolean;
  pomin_telemechanike: boolean;
  pomin_polaczenia_kablowe: boolean;
  pomin_tablice_licznikowa: boolean;

  // Optional station-specific titles/overrides
  naglowek_stacji_tekst?: string;
  tablica_licznikowa_tytul?: string;
  tablica_licznikowa_tekst?: string;
  documentConfig?: OfferDocumentConfig;
}

export type PatternStationType = 'NZ' | 'BEK' | 'ZKSN';

export type StationSectionOrderKey =
  | 'building'
  | 'sn'
  | 'nn'
  | 'metering'
  | 'auxpower'
  | 'tele'
  | 'cables'
  | 'extras'
  | 'exclusions'
  | 'price';

export type ClosingSectionOrderKey = 'summary' | 'commercial_terms' | 'authorization';

export interface DocumentFooterSettings {
  companyName: string;
  shortName: string;
  address: string;
  nip: string;
  regon: string;
  phone: string;
  email: string;
  website: string;
  pageLabel: string;
}

export interface DocumentHeadingsConfig {
  buildingTitle: string;
  buildingMultiTitle: string;
  snTitle: string;
  snMultiTitle: string;
  snExtrasTitle: string;
  nnTitle: string;
  nnMultiTitle: string;
  meteringTitle: string;
  auxpowerTitle: string;
  teleTitle: string;
  cablesTitle: string;
  extrasTitle: string;
  exclusionsTitle: string;
  summaryHeading: string;
  commercialTermsHeading: string;
  authorizationHeading: string;
  preparerHeading?: string;
}

export interface DocumentStaticTextsConfig {
  headerDocType: string;
  coverBuyerLabel: string;
  coverSubjectLabel: string;
  offerTitleDefault: string;
  introTextDefault: string;
  buildingFoundationLabel: string;
  buildingFoundationText: string;
  showBuildingFoundation: boolean;
  buildingInternalInstText: string;
  showBuildingInternalInst: boolean;
  buildingAntigraffitiText: string;
  buildingConduitsHeading: string;
  buildingRalHeading: string;
  buildingDoorsHeading: string;
  meteringDefaultText: string;
  commercialClosingNote: string;
  authStampLabel: string;
  authSignatureLabel: string;
  itemPriceLabelDefault: string;
  totalsNettoLabelDefault: string;
  totalsMultiNettoLabelDefault: string;
}

export interface OfferDocumentConfig {
  stationSectionOrder: StationSectionOrderKey[];
  closingSectionOrder: ClosingSectionOrderKey[];
  headings: DocumentHeadingsConfig;
  staticTexts: DocumentStaticTextsConfig;
  footer: DocumentFooterSettings;
}

export interface PatternOfferDefaults {
  tytul_oferty: string;
  dot_tekst: string;
  wstep_tekst: string;
  cena_netto_etykieta: string;
  termin_dostawy: string;
  warunki_dostawy: string;
  warunki_gwarancji: string;
  warunki_platnosci: string;
  waznosc_oferty: string;
  uwagi_handlowe: string;
  pokaz_autoryzacje?: boolean;
  osoba_zatwierdzajaca: string;
  osoba_zatwierdzajaca_stanowisko: string;
  osoba_zatwierdzajaca_telefon: string;
  osoba_zatwierdzajaca_email: string;
  pokaz_przygotowal?: boolean;
  osoba_przygotowujaca?: string;
  osoba_przygotowujaca_stanowisko?: string;
  osoba_przygotowujaca_telefon?: string;
  osoba_przygotowujaca_email?: string;
}

export interface StationPatternRecord {
  stationType: PatternStationType;
  stationDefaults: StationItem;
  offerDefaults: PatternOfferDefaults;
  documentConfig: OfferDocumentConfig;
  updatedAt?: string;
}

export interface StationPatternsStore {
  NZ: StationPatternRecord;
  BEK: StationPatternRecord;
  ZKSN: StationPatternRecord;
}

// --- Live Document Block Model ---

export type DocumentBlockKind =
  | 'cover'
  | 'station_banner'
  | 'heading'
  | 'paragraph'
  | 'bullet_list'
  | 'table'
  | 'price_box'
  | 'totals_box'
  | 'commercial_terms'
  | 'authorization'
  | 'image'
  | 'page_break';

export interface DocumentBulletItem {
  id: string;
  label?: string;
  text: string;
  level?: 0 | 1;
  accent?: 'neutral' | 'blue' | 'emerald' | 'rose';
}

export interface CoverPayload {
  numer_oferty: string;
  data_oferty: string;
  klient_nazwa: string;
  klient_adres: string;
  klient_miejscowosc_kod: string;
  klient_osoba_kontaktowa: string;
  klient_telefon: string;
  klient_email: string;
  dot_tekst: string;
  tytul_oferty: string;
  wstep_tekst: string;
  summaryRows?: Array<{ label: string; value: string }>;
  totalNettoFormatted?: string;
  totalVatFormatted?: string;
  totalBruttoFormatted?: string;
  waznosc_oferty: string;
  buyer_label?: string;
  subject_label?: string;
}

export interface TablePayload {
  title?: string;
  headers: string[];
  rows: string[][];
  columnAligns?: Array<'left' | 'right' | 'center'>;
  hideHeader?: boolean;
}

export interface PriceBoxPayload {
  label: string;
  subLabel: string;
  nettoFormatted: string;
  bruttoFormatted?: string;
}

export interface TotalsBoxPayload {
  label: string;
  nettoFormatted: string;
  vatFormatted?: string;
  bruttoFormatted?: string;
}

export interface CommercialTermsPayload {
  heading: string;
  items: Array<{ label: string; value: string }>;
  closingNote: string;
}

export interface AuthorizationPayload {
  showAuthorizer?: boolean;
  showPreparer?: boolean;
  heading: string;
  person: string;
  role?: string;
  phone: string;
  email: string;
  preparerHeading?: string;
  preparerPerson?: string;
  preparerRole?: string;
  preparerPhone?: string;
  preparerEmail?: string;
  stampLabel: string;
  signatureLabel?: string;
}

export interface ImagePayload {
  src: string;
  caption: string;
  widthPercent: number; // 30..100
  aspectRatio?: number;
}

export interface DocumentBlock {
  id: string;
  kind: DocumentBlockKind;
  sourceKey?: string;
  lastSyncedHash?: string;
  isManuallyEdited: boolean;
  pageBreakBefore: boolean;
  keepWithNext: boolean;

  // Kind-specific payloads
  title?: string;
  subtitle?: string;
  level?: 1 | 2 | 3;
  text?: string;
  tone?: 'default' | 'info' | 'warning' | 'muted';
  items?: DocumentBulletItem[];
  cover?: CoverPayload;
  table?: TablePayload;
  priceBox?: PriceBoxPayload;
  totalsBox?: TotalsBoxPayload;
  commercialTerms?: CommercialTermsPayload;
  authorization?: AuthorizationPayload;
  image?: ImagePayload;
}

export interface OfferDocumentState {
  blocks: DocumentBlock[];
}

export interface UnifiedOffer {
  id: string;
  offerName?: string;
  offer_type: StationTemplateType;
  numer_oferty: string;
  tytul_oferty: string;
  data_oferty: string;
  wersja?: string;
  post_temat: string;
  klient_nazwa: string;
  klient_adres: string;
  klient_miejscowosc_kod: string;
  klient_nip?: string;
  klient_osoba_kontaktowa: string;
  klient_stanowisko?: string;
  klient_telefon: string;
  klient_email: string;
  inwestycja_nazwa?: string;
  inwestycja_lokalizacja?: string;

  dot_tekst?: string;
  wstep_tekst?: string;
  cena_netto_etykieta?: string;

  termin_dostawy: string;
  warunki_dostawy: string;
  warunki_gwarancji: string;
  warunki_platnosci: string;
  waznosc_oferty: string;
  uwagi_handlowe?: string;

  pokaz_autoryzacje?: boolean;
  osoba_zatwierdzajaca: string;
  osoba_zatwierdzajaca_stanowisko?: string;
  osoba_zatwierdzajaca_telefon: string;
  osoba_zatwierdzajaca_email: string;
  pokaz_przygotowal?: boolean;
  osoba_przygotowujaca?: string;
  osoba_przygotowujaca_stanowisko?: string;
  osoba_przygotowujaca_telefon?: string;
  osoba_przygotowujaca_email?: string;

  stations: StationItem[];
  documentState: OfferDocumentState;
  documentConfig?: OfferDocumentConfig;
  updatedAt?: string;
}

export interface ClientRecord {
  id: string;
  nazwa: string;
  adres: string;
  miejscowosc_kod: string;
  nip?: string;
  osoba_kontaktowa: string;
  stanowisko?: string;
  telefon: string;
  email: string;
  notatki?: string;
  updatedAt?: string;
}

export interface AuthorizerRecord {
  id: string;
  imie_nazwisko: string;
  stanowisko: string;
  telefon: string;
  email: string;
  notatki?: string;
  updatedAt?: string;
}

export type FavoriteStationType = 'NZ' | 'BEK' | 'ZKSN';

export interface StationFavorite {
  id: string;
  name: string;
  stationType: FavoriteStationType;
  isDefault: boolean;
  description?: string;
  station: StationItem;
  createdAt?: string;
  updatedAt?: string;
}

export interface StorageFileEntry {
  key: 'constants' | 'clients' | 'authorizers' | 'favorites' | 'patterns' | 'offers' | 'templates';
  label: string;
  description: string;
  filePath: string;
  relativePath: string;
  exists: boolean;
  recordCount: number;
  sizeBytes: number;
  updatedAt: string | null;
}

export interface StorageInfoResponse {
  dataDir: string;
  databasesDir: string;
  offersDir: string;
  envSource: 'ENCO_DATA_DIR' | 'DATA_DIR' | 'default';
  isExternalDir: boolean;
  files: StorageFileEntry[];
}

export interface FullBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  constants: Record<string, string[]>;
  clients: ClientRecord[];
  authorizers: AuthorizerRecord[];
  favorites?: StationFavorite[];
  patterns?: StationPatternsStore;
  templates: Record<string, UnifiedOffer>;
  offers: UnifiedOffer[];
}

export const DEFAULT_MV_POLES: MvPole[] = [
  {
    id: 'sn-pole-1',
    nazwa: 'Pole liniowe',
    ilosc: '3',
    wyposazenie:
      'rozłącznik z uziemnikiem, napęd silnikowy 24 V DC, wskaźnik obecności napięcia, styki pomocnicze, przełączniki sterowania, wskaźniki przepływu prądu zwarciowego CPZ-4s',
  },
  {
    id: 'sn-pole-2',
    nazwa: 'Pole transformatorowe',
    ilosc: '1',
    wyposazenie:
      'rozłącznik z uziemnikiem i bezpiecznikami, napęd ręczny, wskaźnik obecności napięcia, styki pomocnicze',
  },
];

export const DEFAULT_MV_EXTRA: string[] = [
  'czujnik ciśnienia gazu ze stykiem',
  'uzgadniacz faz',
];

export const DEFAULT_LV_POLES: LvPole[] = [
  {
    id: 'nn-pole-1',
    nazwa: 'Pole zasilające',
    parametry: 'Rozłącznik: SIRCO 1250A',
    ilosc: '1',
  },
  {
    id: 'nn-pole-2',
    nazwa: 'Pola odpływowe (bez wkładek bezpiecznikowych)',
    parametry: 'ARS2 400A',
    ilosc: '12',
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

export function createDefaultLvPoles(outgoingCount: string | number = '12'): LvPole[] {
  return DEFAULT_LV_POLES.map((pole) => ({
    ...pole,
    ilosc: /odpływ|odplyw/i.test(pole.nazwa) ? String(outgoingCount) : pole.ilosc,
  }));
}

export const DEFAULT_AUTHORIZER_PERSON = {
  imie_nazwisko: 'Barbara Baprawska',
  stanowisko: 'Specjalista ds. Ofertowania',
  telefon: 'tel. (22) 543 72 31; kom. 602 511 977',
  email: 'bbaprawska@grupaenco.pl',
} as const;

export const DEFAULT_PREPARER_PERSON = {
  imie_nazwisko: 'Aleksander Loghmari',
  stanowisko: '',
  telefon: 'tel. (22) 543 72 25; kom. 512 346 797',
  email: 'dh@grupaenco.pl',
} as const;
