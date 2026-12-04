/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePrice, computeBruttoStringFromNetto, computeOfferTotals, formatPLN } from './pricing';
import { generateNextOfferNumber, extractOfferNumber, sortOffersNewestFirst } from './numbering';
import {
  migrateLegacyOffer,
  createDefaultUnifiedOffer,
  createDefaultStation,
  splitDoorAndVentilationLines,
} from './migration';
import {
  generateDocumentBlocksFromOffer,
  syncDocumentWithOffer,
  refreshBlockFromUpstream,
} from './documentGenerator';
import { validateOfferForExport } from './validation';
import {
  applyLvOutgoingVariant,
  countLvOutgoingPoles,
  countMvLinearPoles,
  DEFAULT_LV_OUTGOING_VARIANT,
  getLvOutgoingVariantDisplay,
  LV_OUTGOING_VARIANTS,
  moveLvPoleDown,
  moveLvPoleUp,
  reorderLvPoles,
  syncLvOutgoingWithCount,
  syncMvPolesWithTotalCount,
} from './switchgear';
import {
  applyTelemechanicsVariant,
  DEFAULT_TELEMECHANICS_VARIANT,
  formatTelemechanicsDocumentText,
  resolveTelemechanicsVariant,
} from './telemechanics';
import {
  getDefaultTemplateKeyForType,
  GLOBAL_DEFAULT_TEMPLATE_KEY,
  isDefaultTemplateKey,
  prepareOfferAsDefaultTemplate,
  resolveDefaultOfferTemplate,
} from './defaults';
import {
  countTotalBuildingUnits,
  countTotalLvUnits,
  countTotalMvUnits,
  formatStationBuildingsSummaryCell,
  getStationBuildings,
  getStationLvSwitchgears,
  getStationMvSwitchgears,
  withStationBuildings,
  withStationLvSwitchgears,
  withStationMvSwitchgears,
} from './multiUnit';
import {
  buildStationFromDefaultsOrFavorite,
  enforceSingleDefaultPerGroup,
  instantiateStationFromFavorite,
  migrateLegacyDefaultTemplatesToFavorites,
  resolveDefaultFavorite,
  resolveStationFavoriteGroup,
  sanitizeStationForFavorite,
} from './favorites';
import { DEFAULT_CONSTANT_LISTS } from './constants';
import {
  classifyLegacyMvDescription,
  classifyMvPoleKind,
  getMvPoleDictionaryKey,
  needsLegacyMvDictionaryMigration,
  normalizeAndMigrateConstants,
} from './mvDictionaries';
import { StationFavorite } from './types';

test('pricing parses Polish and international formats accurately', () => {
  assert.equal(parsePrice('304 000 zł'), 304000);
  assert.equal(parsePrice('304.000,50'), 304000.5);
  assert.equal(parsePrice('125000.00'), 125000);
  assert.equal(parsePrice(''), 0);
  assert.equal(computeBruttoStringFromNetto('100000'), '123000');
  assert.equal(computeBruttoStringFromNetto('do uzgodnienia'), 'do uzgodnienia');
  assert.ok(formatPLN(304000).includes('304'));
});

test('computeOfferTotals sums multiple stations cleanly', () => {
  const s1 = createDefaultStation('stacja_nz', 0, 'ST-1');
  s1.cena.cena_netto = '100000';
  s1.cena.cena_brutto = '123000';
  const s2 = createDefaultStation('stacja_bek', 1, 'ST-2');
  s2.cena.cena_netto = '200000';
  s2.cena.cena_brutto = '0'; // falls back to 1.23x

  const totals = computeOfferTotals([s1, s2]);
  assert.equal(totals.totalNetto, 300000);
  assert.equal(totals.totalBrutto, 369000);
  assert.equal(totals.totalVat, 69000);
});

test('numbering extracts and increments ENCO offer numbers', () => {
  assert.equal(extractOfferNumber('L. Dz. 154/06/26'), 154);
  const next = generateNextOfferNumber('L. Dz. 154/06/26');
  assert.equal(next, 'L. Dz. 155/06/26');

  const padded = generateNextOfferNumber('ENCO/009/26');
  assert.equal(padded, 'ENCO/010/26');

  const sorted = sortOffersNewestFirst([
    { numer_oferty: 'L. Dz. 150/06/26' },
    { numer_oferty: 'L. Dz. 162/06/26' },
    { numer_oferty: 'L. Dz. 154/06/26' },
  ]);
  assert.equal(sorted[0].numer_oferty, 'L. Dz. 162/06/26');
  assert.equal(sorted[2].numer_oferty, 'L. Dz. 150/06/26');
});

test('migrateLegacyOffer upgrades legacy offers.json shape into UnifiedOffer', () => {
  const legacyRaw = {
    id: 'enco-sample-stacja-1',
    offer_type: 'stacja_nz',
    numer_oferty: 'L. Dz. 154/06/26',
    data_oferty: '05.06.2026',
    post_temat: 'POST 01071',
    klient_nazwa: 'ELEKTRO-SILVER Sp. z o.o.',
    budynek: {
      typ_budynku: 'NZ',
      wymiary_dlugosc: '2.1',
      wymiary_szerokosc: '2.9',
      wymiary_wysokosc: '2.66',
    },
    rozdzielnica_sn: {
      typ: 'AirSet',
      ilosc_pol: '3',
    },
    rozdzielnica_nn: {
      ilosc_pol: '12',
    },
    telemechanika: {
      wlaczone: true,
      sterownik: 'RTU7M',
    },
    cena: {
      cena_netto: '304000',
      cena_brutto: '373920',
      waluta: 'PLN',
    },
  };

  const unified = migrateLegacyOffer(legacyRaw);
  assert.equal(unified.id, 'enco-sample-stacja-1');
  assert.equal(unified.stations.length, 1);
  assert.equal(unified.stations[0].post_temat, 'POST 01071');
  assert.equal(unified.stations[0].budynek.wymiary_dlugosc, '2.1');
  assert.equal(unified.stations[0].cena.cena_netto, '304000');
  assert.ok(Array.isArray(unified.documentState.blocks));
});

test('syncDocumentWithOffer preserves manual edits and flags upstream conflicts', () => {
  const baseOffer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 200/06/26');
  const firstSync = syncDocumentWithOffer(baseOffer);
  let offer = firstSync.offer;
  assert.ok(offer.documentState.blocks.length > 5);

  // Locate metering body block and cover/commercial terms
  const meteringIdx = offer.documentState.blocks.findIndex(
    (b) => b.sourceKey?.endsWith(':metering:body')
  );
  assert.ok(meteringIdx >= 0);
  const meteringBlockId = offer.documentState.blocks[meteringIdx].id;

  // Manually edit metering body in Mode 3 and insert a custom paragraph
  const editedBlocks = [...offer.documentState.blocks];
  editedBlocks[meteringIdx] = {
    ...editedBlocks[meteringIdx],
    isManuallyEdited: true,
    text: 'RĘCZNIE ZMIENIONA TABLICA LICZNIKOWA ZE SPECJALNYM MODEMEM',
  };
  editedBlocks.splice(meteringIdx + 1, 0, {
    id: 'custom-user-block-1',
    kind: 'paragraph',
    isManuallyEdited: true,
    pageBreakBefore: false,
    keepWithNext: false,
    text: 'Własny akapit dodany przez użytkownika.',
  });
  offer = { ...offer, documentState: { blocks: editedBlocks } };

  // Now edit upstream in Mode 2: change client name AND metering text
  const updatedOffer = {
    ...offer,
    klient_nazwa: 'NOWY INWESTOR ENERGIA S.A.',
    stations: offer.stations.map((st, idx) =>
      idx === 0
        ? { ...st, tablica_licznikowa_tekst: 'Zmiana z formularza Trybu 2' }
        : st
    ),
  };

  const res = syncDocumentWithOffer(updatedOffer);

  // Untouched cover block updated automatically
  const coverBlock = res.offer.documentState.blocks.find((b) => b.sourceKey === 'cover');
  assert.equal(coverBlock?.cover?.klient_nazwa, 'NOWY INWESTOR ENERGIA S.A.');

  // Manually edited metering block preserved its text AND was flagged as conflicted
  const preservedMetering = res.offer.documentState.blocks.find((b) => b.id === meteringBlockId);
  assert.equal(preservedMetering?.text, 'RĘCZNIE ZMIENIONA TABLICA LICZNIKOWA ZE SPECJALNYM MODEMEM');
  assert.ok(res.conflictedBlockIds.includes(meteringBlockId));

  // Custom block remained in place
  const customBlock = res.offer.documentState.blocks.find((b) => b.id === 'custom-user-block-1');
  assert.equal(customBlock?.text, 'Własny akapit dodany przez użytkownika.');

  // Explicit refresh restores upstream text and clears manual flag
  const refreshed = refreshBlockFromUpstream(res.offer, meteringBlockId);
  const restoredMetering = refreshed.documentState.blocks.find((b) => b.id === meteringBlockId);
  assert.equal(restoredMetering?.text, 'Zmiana z formularza Trybu 2');
  assert.equal(restoredMetering?.isManuallyEdited, false);
});

test('validateOfferForExport distinguishes ok, warning, and error states', () => {
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 200/06/26');
  offer.stations[0].cena.cena_netto = '250000';
  const okReport = validateOfferForExport(offer);
  assert.equal(okReport.overall, 'ok');
  assert.equal(okReport.errorCount, 0);

  const missingClient = { ...offer, klient_nazwa: '' };
  const errReport = validateOfferForExport(missingClient);
  assert.equal(errReport.overall, 'error');
  assert.ok(errReport.errorCount >= 1);

  const zeroPrice = {
    ...offer,
    stations: [{ ...offer.stations[0], cena: { ...offer.stations[0].cena, cena_netto: '0' } }],
  };
  const warnReport = validateOfferForExport(zeroPrice);
  assert.equal(warnReport.overall, 'warning');
});

test('generateDocumentBlocksFromOffer handles multi-station offers', () => {
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 210/06/26');
  const st2 = createDefaultStation('stacja_bek', 1, 'POST BEK-2');
  st2.cena.cena_netto = '410000';
  offer.stations.push(st2);

  const blocks = generateDocumentBlocksFromOffer(offer);
  const banners = blocks.filter((b) => b.kind === 'station_banner');
  assert.equal(banners.length, 2);
  const summaryTable = blocks.find((b) => b.sourceKey === 'summary:table');
  assert.equal(summaryTable?.table?.rows.length, 2);
});

test('offer subject (przedmiot oferty) remains independent from station names', () => {
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 300/06/26');
  offer.post_temat = 'POST 7568 Ełk';
  offer.dot_tekst = undefined;
  offer.stations[0].post_temat = 'Kawaleryjska ST01-3342';

  const blocks = generateDocumentBlocksFromOffer(offer);
  const cover = blocks.find((b) => b.sourceKey === 'cover');
  const banner = blocks.find((b) => b.kind === 'station_banner');

  assert.equal(cover?.cover?.dot_tekst, 'Dot. dostawy stacji transformatorowej do POST 7568 Ełk');
  assert.ok(banner?.title?.includes('KAWALERYJSKA ST01-3342'));
  assert.ok(!cover?.cover?.dot_tekst?.includes('Kawaleryjska'));
});

test('Stolarka drzwiowa i kratki wentylacyjne renders each position as an indented sub-bullet on a new line', () => {
  const splitComma = splitDoorAndVentilationLines(
    '1 x drzwi EI 120, 1 x drzwi pomiarowe, 1 x kratka wentylacyjna 400x400'
  );
  assert.deepEqual(splitComma, [
    '1 x drzwi EI 120',
    '1 x drzwi pomiarowe',
    '1 x kratka wentylacyjna 400x400',
  ]);

  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 301/06/26');
  offer.stations[0].budynek.drzwi_typ_ilosc =
    '1 x drzwi EI 120 do komory\n2 x kratka wentylacyjna 500x500';
  const blocks = generateDocumentBlocksFromOffer(offer);
  const buildingList = blocks.find((b) => b.sourceKey?.endsWith(':building:list'));
  assert.ok(buildingList?.items);
  const headingIdx = buildingList.items.findIndex(
    (it) => it.label === 'Stolarka drzwiowa i kratki wentylacyjne'
  );
  assert.ok(headingIdx >= 0);
  assert.equal(buildingList.items[headingIdx].level, 0);
  assert.equal(buildingList.items[headingIdx].text, '');
  assert.equal(buildingList.items[headingIdx + 1].level, 1);
  assert.equal(buildingList.items[headingIdx + 1].text, '1 x drzwi EI 120 do komory');
  assert.equal(buildingList.items[headingIdx + 2].level, 1);
  assert.equal(buildingList.items[headingIdx + 2].text, '2 x kratka wentylacyjna 500x500');

  const conduitsIdx = buildingList.items.findIndex((it) => it.label === 'Przepusty kablowe');
  assert.ok(conduitsIdx >= 0);
  assert.equal(buildingList.items[conduitsIdx].level, 0);
  assert.equal(buildingList.items[conduitsIdx].text, '');
  assert.equal(buildingList.items[conduitsIdx + 1].level, 1);
  assert.equal(buildingList.items[conduitsIdx + 1].label, 'nN');
  assert.equal(buildingList.items[conduitsIdx + 2].level, 1);
  assert.equal(buildingList.items[conduitsIdx + 2].label, 'SN');
  assert.equal(buildingList.items[conduitsIdx + 3].level, 1);
  assert.equal(buildingList.items[conduitsIdx + 3].label, 'Uziemienie');

  const ralIdx = buildingList.items.findIndex((it) => it.label === 'Kolorystyka RAL');
  assert.ok(ralIdx >= 0);
  assert.equal(buildingList.items[ralIdx].level, 0);
  assert.equal(buildingList.items[ralIdx].text, '');
  assert.equal(buildingList.items[ralIdx + 1].level, 1);
  assert.equal(buildingList.items[ralIdx + 1].label, 'Obudowa');
  assert.equal(buildingList.items[ralIdx + 2].level, 1);
  assert.equal(buildingList.items[ralIdx + 2].label, 'Stolarka i drzwi');
  assert.equal(buildingList.items[ralIdx + 3].level, 1);
  assert.equal(buildingList.items[ralIdx + 3].label, 'Dach');
});

test('syncMvPolesWithTotalCount adjusts linear poles while accounting for non-linear poles', () => {
  const station = createDefaultStation('stacja_nz', 0, 'ST-SYNC');
  // Default has 3 linear + 1 transformer = 4 total
  assert.equal(countMvLinearPoles(station.rozdzielnica_sn.pola), 3);

  const updated5 = syncMvPolesWithTotalCount(station.rozdzielnica_sn, '5-polowa');
  assert.equal(countMvLinearPoles(updated5.pola), 4);
  assert.equal(updated5.ilosc_pol, '5-polowa');

  const updated2 = syncMvPolesWithTotalCount(updated5, '2');
  assert.equal(countMvLinearPoles(updated2.pola), 1);

  // If total <= non-linear count, linear clamps to 0
  const updated1 = syncMvPolesWithTotalCount(updated2, '1');
  assert.equal(countMvLinearPoles(updated1.pola), 0);
});

test('syncLvOutgoingWithCount and applyLvOutgoingVariant sync config and document output', () => {
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 400/06/26');
  const st = offer.stations[0];

  // New station defaults to ARS2 400A and 12 outgoing poles
  assert.equal(DEFAULT_LV_OUTGOING_VARIANT, 'ARS2 400A');
  assert.equal(getLvOutgoingVariantDisplay(st.rozdzielnica_nn), 'ARS2 400A');
  assert.equal(countLvOutgoingPoles(st.rozdzielnica_nn.pola), 12);

  // Sync outgoing count to 16
  let nn = syncLvOutgoingWithCount(st.rozdzielnica_nn, '16');
  assert.equal(countLvOutgoingPoles(nn.pola), 16);
  assert.equal(getLvOutgoingVariantDisplay(nn), 'ARS2 400A');

  // Apply each canonical variant and confirm it transfers to config and doc
  assert.deepEqual([...LV_OUTGOING_VARIANTS], [
    'ARS2 400A',
    'ARS2 Smart Pro 400A',
    'AR3 630A',
    'ARS3 Smart Pro 630A',
  ]);
  nn = applyLvOutgoingVariant(nn, 'ARS3 Smart Pro 630A');
  assert.equal(nn.typ_pola_odplywowego, 'ARS3 Smart Pro 630A');
  assert.equal(getLvOutgoingVariantDisplay(nn), 'ARS3 Smart Pro 630A');
  assert.equal(countLvOutgoingPoles(nn.pola), 16);

  const defaultSnBlocks = generateDocumentBlocksFromOffer(
    createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 401/06/26')
  );
  const defaultSnHeading = defaultSnBlocks.find((b) => b.sourceKey?.endsWith(':sn:heading'));
  assert.ok(defaultSnHeading?.title?.includes('ROZDZIELNICA SN (4 pola)'));

  offer.stations[0].rozdzielnica_sn = syncMvPolesWithTotalCount(
    offer.stations[0].rozdzielnica_sn,
    '6'
  );
  offer.stations[0].rozdzielnica_nn = nn;

  const blocks = generateDocumentBlocksFromOffer(offer);
  const snHeading = blocks.find((b) => b.sourceKey?.endsWith(':sn:heading'));
  const nnHeading = blocks.find((b) => b.sourceKey?.endsWith(':nn:heading'));
  const nnTable = blocks.find((b) => b.sourceKey?.endsWith(':nn:table'));

  assert.ok(snHeading?.title?.includes('ROZDZIELNICA SN (6 pól)'));
  assert.ok(nnHeading?.title?.includes('16 pól odpływowych'));
  assert.ok(
    nnTable?.table?.rows.some(
      (row) => row[1] === 'ARS3 Smart Pro 630A' && row[2] === '16'
    )
  );
});

test('legacy offers preserve existing NN apparatus types instead of overwriting with ARS2 400A', () => {
  const legacyRaw = {
    id: 'legacy-nsl-1',
    offer_type: 'stacja_nz',
    numer_oferty: 'L. Dz. 154/06/26',
    klient_nazwa: 'STARY KLIENT S.A.',
    rozdzielnica_sn: {
      typ: 'AirSet',
      ilosc_pol: '3',
    },
    rozdzielnica_nn: {
      ilosc_pol: '12',
      pola: [
        { id: 'p1', nazwa: 'Pole zasilające', parametry: 'SIRCO 1250A', ilosc: '1' },
        { id: 'p2', nazwa: 'Pola odpływowe', parametry: 'NSL2 400A', ilosc: '10' },
        { id: 'p3', nazwa: 'Pola odpływowe', parametry: 'SL3 630A', ilosc: '2' },
      ],
    },
  };

  const migrated = migrateLegacyOffer(legacyRaw);
  const nn = migrated.stations[0].rozdzielnica_nn;
  assert.equal(nn.typ_pola_odplywowego, undefined);
  assert.equal(getLvOutgoingVariantDisplay(nn), 'NSL2 400A, SL3 630A');
  assert.equal(countLvOutgoingPoles(nn.pola), 12);
  assert.equal(nn.pola[1].parametry, 'NSL2 400A');
  assert.equal(nn.pola[2].parametry, 'SL3 630A');
  assert.equal(countMvLinearPoles(migrated.stations[0].rozdzielnica_sn.pola), 2);
});

test('SN and NN configuration tables omit Lp. column while Summary table retains Lp.', () => {
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 450/06/26');
  const blocks = generateDocumentBlocksFromOffer(offer);

  const snTable = blocks.find((b) => b.sourceKey?.endsWith(':sn:table'));
  const nnTable = blocks.find((b) => b.sourceKey?.endsWith(':nn:table'));
  const summaryTable = blocks.find((b) => b.sourceKey === 'summary:table');

  assert.equal(snTable?.table?.headers.length, 3);
  assert.equal(snTable?.table?.headers.includes('Lp.'), false);
  assert.equal(snTable?.table?.rows[0]?.length, 3);

  assert.equal(nnTable?.table?.headers.length, 3);
  assert.equal(nnTable?.table?.headers.includes('Lp.'), false);
  assert.equal(nnTable?.table?.rows[0]?.length, 3);

  assert.equal(summaryTable?.table?.headers[0], 'Lp.');
  assert.equal(summaryTable?.table?.rows[0]?.[0], '1');
});

test('telemechanics defaults to concise Szafa telemechaniki - ze sterownikiem and supports all 5 presets plus custom text', () => {
  const nzOffer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 460/06/26');
  const bekStation = createDefaultStation('stacja_bek', 0, 'ST-BEK');

  assert.equal(DEFAULT_TELEMECHANICS_VARIANT, 'Szafa telemechaniki - ze sterownikiem');
  assert.equal(nzOffer.stations[0].telemechanika.wariant, 'Szafa telemechaniki - ze sterownikiem');
  assert.equal(bekStation.telemechanika.wariant, 'Szafa telemechaniki - ze sterownikiem');
  assert.equal(nzOffer.stations[0].telemechanika.sensory, '');
  assert.equal(bekStation.telemechanika.sensory, '');
  assert.equal(
    resolveTelemechanicsVariant(nzOffer.stations[0].telemechanika),
    'Szafa telemechaniki - ze sterownikiem'
  );

  const defaultBlocks = generateDocumentBlocksFromOffer(nzOffer);
  const teleHeading = defaultBlocks.find((b) => b.sourceKey?.endsWith(':tele:heading'));
  const teleBody = defaultBlocks.find((b) => b.sourceKey?.endsWith(':tele:body'));
  assert.equal(teleHeading?.title?.includes('RTU'), false);
  assert.equal(teleBody?.text, 'Szafa telemechaniki - ze sterownikiem');

  const rtuSpec = applyTelemechanicsVariant(
    nzOffer.stations[0].telemechanika,
    'Szafa telemechaniki - ze sterownikiem RTU'
  );
  assert.equal(formatTelemechanicsDocumentText(rtuSpec), 'Szafa telemechaniki - ze sterownikiem RTU');

  const btcSpec = applyTelemechanicsVariant(
    rtuSpec,
    'Szafa telemechaniki - ze sterownikiem BTC'
  );
  assert.equal(formatTelemechanicsDocumentText(btcSpec), 'Szafa telemechaniki - ze sterownikiem BTC');

  const noCtrlSpec = applyTelemechanicsVariant(
    btcSpec,
    'Szafa telemechaniki - bez sterownika'
  );
  assert.equal(formatTelemechanicsDocumentText(noCtrlSpec), 'Szafa telemechaniki - bez sterownika');

  const reserveSpec = applyTelemechanicsVariant(
    noCtrlSpec,
    'Szafa telemechaniki - Rezerwa miejsca'
  );
  assert.equal(formatTelemechanicsDocumentText(reserveSpec), 'Szafa telemechaniki - Rezerwa miejsca');

  const customSpec = applyTelemechanicsVariant(reserveSpec, 'Własny opis');
  customSpec.sterownik = 'Szafa telemechaniki wg projektu wykonawczego';
  assert.equal(formatTelemechanicsDocumentText(customSpec), 'Szafa telemechaniki wg projektu wykonawczego');

  // Legacy offer with RTU7M migrates to RTU variant while preserving specific model
  const legacyMigrated = migrateLegacyOffer({
    id: 'legacy-rtu',
    offer_type: 'stacja_nz',
    numer_oferty: 'L. Dz. 10/01/26',
    telemechanika: { wlaczone: true, sterownik: 'RTU7M' },
  });
  assert.equal(
    legacyMigrated.stations[0].telemechanika.wariant,
    'Szafa telemechaniki - ze sterownikiem RTU'
  );
  assert.equal(legacyMigrated.stations[0].telemechanika.sterownik, 'RTU7M');
  assert.equal(
    formatTelemechanicsDocumentText(legacyMigrated.stations[0].telemechanika),
    'Szafa telemechaniki - ze sterownikiem RTU (RTU7M)'
  );
});

test('default offer templates resolve per-type precedence over global and hydrate fresh offers', () => {
  const sourceOffer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 500/06/26');
  sourceOffer.osoba_zatwierdzajaca = 'Marek Testowy';
  sourceOffer.osoba_zatwierdzajaca_email = 'mtestowy@grupaenco.pl';
  sourceOffer.warunki_gwarancji = '60 miesięcy na obudowę';

  const defaultTpl = prepareOfferAsDefaultTemplate(sourceOffer);
  const templates = {
    [GLOBAL_DEFAULT_TEMPLATE_KEY]: defaultTpl,
    [getDefaultTemplateKeyForType('stacja_bek')]: {
      ...defaultTpl,
      offer_type: 'stacja_bek' as const,
      osoba_zatwierdzajaca: 'Anna BEK',
    },
    'Regularny szablon': defaultTpl,
  };

  assert.equal(isDefaultTemplateKey(GLOBAL_DEFAULT_TEMPLATE_KEY), true);
  assert.equal(isDefaultTemplateKey('Regularny szablon'), false);

  const bekResolved = resolveDefaultOfferTemplate(templates, 'stacja_bek');
  assert.equal(bekResolved?.scope, 'type');
  assert.equal(bekResolved?.template.osoba_zatwierdzajaca, 'Anna BEK');

  const nzResolved = resolveDefaultOfferTemplate(templates, 'stacja_nz');
  assert.equal(nzResolved?.scope, 'global');

  const newFromDefault = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 505/06/26', nzResolved?.template);
  assert.equal(newFromDefault.numer_oferty, 'L. Dz. 506/06/26');
  assert.equal(newFromDefault.osoba_zatwierdzajaca, 'Marek Testowy');
  assert.equal(newFromDefault.warunki_gwarancji, '60 miesięcy na obudowę');
});

test('multi-unit multipliers (e.g. double 300x1000 station = 2x 3.0x5.0 + 2x SN + 2x NN) reflect in document and summary', () => {
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 600/06/26');
  let st = offer.stations[0];
  st = withStationBuildings(st, [
    {
      ...st.budynek,
      ilosc_sztuk: '2',
      wymiary_dlugosc: '3.0',
      wymiary_szerokosc: '5.0',
      wymiary_wysokosc: '2.66',
    },
  ]);
  st = withStationMvSwitchgears(st, [
    {
      ...st.rozdzielnica_sn,
      ilosc_sztuk: '2',
    },
  ]);
  st = withStationLvSwitchgears(st, [
    {
      ...st.rozdzielnica_nn,
      ilosc_sztuk: '2',
    },
  ]);
  offer.stations[0] = st;

  assert.equal(countTotalBuildingUnits(st), 2);
  assert.equal(countTotalMvUnits(st), 2);
  assert.equal(countTotalLvUnits(st), 2);
  assert.equal(formatStationBuildingsSummaryCell(st), 'NZ · 2× (3.0×5.0×2.66 m)');

  const blocks = generateDocumentBlocksFromOffer(offer);
  const buildingHeading = blocks.find((b) => b.sourceKey === `station:${st.id}:building:heading`);
  const buildingList = blocks.find((b) => b.sourceKey === `station:${st.id}:building:list`);
  const mvHeading = blocks.find((b) => b.sourceKey === `station:${st.id}:sn:heading`);
  const mvTable = blocks.find((b) => b.sourceKey === `station:${st.id}:sn:table`);
  const lvHeading = blocks.find((b) => b.sourceKey === `station:${st.id}:nn:heading`);
  const lvTable = blocks.find((b) => b.sourceKey === `station:${st.id}:nn:table`);
  const summaryTable = blocks.find((b) => b.sourceKey === 'summary:table');

  assert.ok(buildingHeading?.title?.includes('2× NZ'));
  assert.ok(buildingList?.items?.some((it) => it.label === 'Liczba budynków / modułów' && it.text.includes('2 budynki')));
  assert.ok(mvHeading?.title?.includes('ROZDZIELNICE SN (2 kpl. ×'));
  assert.ok(mvHeading?.subtitle?.includes('Ilość: 2 kpl.'));
  assert.ok(mvTable);
  assert.ok(lvHeading?.title?.includes('ROZDZIELNICE nN (2 kpl. ×'));
  assert.ok(lvHeading?.subtitle?.includes('Ilość: 2 kpl.'));
  assert.ok(lvTable);
  assert.equal(summaryTable?.table?.rows[0]?.[2], 'NZ · 2× (3.0×5.0×2.66 m)');
});

test('distinct multi-building, multi-SN, and multi-NN entries emit ordered subsections and sync preserves order', () => {
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 610/06/26');
  // Initial sync at 1 unit each
  const synced1 = syncDocumentWithOffer(offer);
  const st0 = synced1.offer.stations[0];

  // Now expand to 2 distinct buildings, 2 distinct SN, 2 distinct NN
  let updatedSt = withStationBuildings(st0, [
    { ...st0.budynek, id: 'b-1', nazwa: 'Moduł SN', ilosc_sztuk: '1', wymiary_dlugosc: '3.0', wymiary_szerokosc: '5.0' },
    { ...st0.budynek, id: 'b-2', nazwa: 'Moduł Trafo/nN', ilosc_sztuk: '1', wymiary_dlugosc: '3.0', wymiary_szerokosc: '5.5' },
  ]);
  updatedSt = withStationMvSwitchgears(updatedSt, [
    { ...st0.rozdzielnica_sn, id: 'sn-1', nazwa: 'Rozdzielnica SN Sekcja I', ilosc_sztuk: '1' },
    { ...st0.rozdzielnica_sn, id: 'sn-2', nazwa: 'Rozdzielnica SN Sekcja II', ilosc_sztuk: '1' },
  ]);
  updatedSt = withStationLvSwitchgears(updatedSt, [
    { ...st0.rozdzielnica_nn, id: 'nn-1', nazwa: 'Rozdzielnica nN-1', ilosc_sztuk: '1' },
    { ...st0.rozdzielnica_nn, id: 'nn-2', nazwa: 'Rozdzielnica nN-2', ilosc_sztuk: '1' },
  ]);

  const synced2 = syncDocumentWithOffer({
    ...synced1.offer,
    stations: [updatedSt],
  });
  const blocks = synced2.offer.documentState?.blocks || [];
  const sourceKeys = blocks.map((b) => b.sourceKey).filter(Boolean) as string[];

  const bHeadingIdx = sourceKeys.indexOf(`station:${updatedSt.id}:building:heading`);
  const b0HeadingIdx = sourceKeys.indexOf(`station:${updatedSt.id}:building:0:heading`);
  const b1HeadingIdx = sourceKeys.indexOf(`station:${updatedSt.id}:building:1:heading`);
  const snHeadingIdx = sourceKeys.indexOf(`station:${updatedSt.id}:sn:heading`);
  const sn0TableIdx = sourceKeys.indexOf(`station:${updatedSt.id}:sn-u0:sn:table`);
  const sn1TableIdx = sourceKeys.indexOf(`station:${updatedSt.id}:sn-u1:sn:table`);
  const nnHeadingIdx = sourceKeys.indexOf(`station:${updatedSt.id}:nn:heading`);
  const nn0TableIdx = sourceKeys.indexOf(`station:${updatedSt.id}:nn-u0:nn:table`);
  const nn1TableIdx = sourceKeys.indexOf(`station:${updatedSt.id}:nn-u1:nn:table`);

  assert.ok(bHeadingIdx >= 0);
  assert.ok(b0HeadingIdx > bHeadingIdx && b1HeadingIdx > b0HeadingIdx && b1HeadingIdx < snHeadingIdx);
  assert.ok(sn0TableIdx > snHeadingIdx && sn1TableIdx > sn0TableIdx && sn1TableIdx < nnHeadingIdx);
  assert.ok(nn0TableIdx > nnHeadingIdx && nn1TableIdx > nn0TableIdx);

  // Also ensure SN/NN table suffix conventions remain intact for PDF/DOCX exporters
  assert.ok(sourceKeys[sn0TableIdx].endsWith(':sn:table'));
  assert.ok(sourceKeys[sn1TableIdx].endsWith(':sn:table'));
  assert.ok(sourceKeys[nn0TableIdx].endsWith(':nn:table'));
  assert.ok(sourceKeys[nn1TableIdx].endsWith(':nn:table'));

  // Validation checks all distinct buildings when dims are missing
  const invalidSt = withStationBuildings(updatedSt, [
    updatedSt.budynki![0],
    { ...updatedSt.budynki![1], wymiary_dlugosc: '' },
  ]);
  const report = validateOfferForExport({ ...synced2.offer, stations: [invalidSt] });
  const paramCheck = report.checks.find((c) => c.id === 'station-params');
  assert.equal(paramCheck?.severity, 'warning');
});

test('legacy single-unit normalization populates multi-unit arrays with default ilosc_sztuk = 1', () => {
  const legacyMigrated = migrateLegacyOffer({
    id: 'legacy-single',
    offer_type: 'stacja_nz',
    numer_oferty: 'L. Dz. 12/01/26',
  });
  const st = legacyMigrated.stations[0];
  assert.equal(getStationBuildings(st).length, 1);
  assert.equal(getStationMvSwitchgears(st).length, 1);
  assert.equal(getStationLvSwitchgears(st).length, 1);
  assert.equal(getStationBuildings(st)[0].ilosc_sztuk, '1');
  assert.equal(getStationMvSwitchgears(st)[0].ilosc_sztuk, '1');
  assert.equal(getStationLvSwitchgears(st)[0].ilosc_sztuk, '1');
});

test('favorites strictly separate NZ and BEK groups with independent single default per group', () => {
  const nz1Base = createDefaultStation('stacja_nz', 0, 'POST NZ');
  nz1Base.budynek.wymiary_dlugosc = '2.40';
  nz1Base.rozdzielnica_nn.typ_pola_odplywowego = 'ARS2 Smart Pro 400A';

  const nz2Base = createDefaultStation('stacja_nz', 0, 'POST NZ-3DRZWI');
  nz2Base.budynek.wymiary_szerokosc = '3.10';

  const bek1Base = createDefaultStation('stacja_bek', 0, 'STACJA BEK');
  bek1Base.budynek.wymiary_dlugosc = '2.80';

  assert.equal(resolveStationFavoriteGroup(nz1Base), 'NZ');
  assert.equal(resolveStationFavoriteGroup(bek1Base), 'BEK');

  let list: StationFavorite[] = [
    {
      id: 'fav-nz-1',
      name: 'NZ210/240 – standardowa',
      stationType: 'NZ',
      isDefault: true,
      station: sanitizeStationForFavorite(nz1Base, 'NZ'),
    },
    {
      id: 'fav-nz-2',
      name: 'NZ210/290 – 3-drzwiowa',
      stationType: 'NZ',
      isDefault: false,
      station: sanitizeStationForFavorite(nz2Base, 'NZ'),
    },
    {
      id: 'fav-bek-1',
      name: 'BEK – standardowa',
      stationType: 'BEK',
      isDefault: true,
      station: sanitizeStationForFavorite(bek1Base, 'BEK'),
    },
  ];

  // Setting fav-nz-2 as default NZ must unset fav-nz-1 ONLY and leave BEK default untouched
  list = enforceSingleDefaultPerGroup(list, 'fav-nz-2', 'NZ', true);
  assert.equal(resolveDefaultFavorite(list, 'NZ')?.id, 'fav-nz-2');
  assert.equal(list.find((f) => f.id === 'fav-nz-1')?.isDefault, false);
  assert.equal(resolveDefaultFavorite(list, 'BEK')?.id, 'fav-bek-1');

  // Building new stations picks matching default per type
  const builtNz = buildStationFromDefaultsOrFavorite('stacja_nz', 0, list);
  assert.equal(builtNz.usedFavorite?.id, 'fav-nz-2');
  assert.equal(builtNz.station.budynek.wymiary_szerokosc, '3.10');

  const builtBek = buildStationFromDefaultsOrFavorite('stacja_bek', 1, list);
  assert.equal(builtBek.usedFavorite?.id, 'fav-bek-1');
  assert.equal(builtBek.station.budynek.wymiary_dlugosc, '2.80');

  // Empty favorites fall back gracefully to built-in default station
  const builtFallback = buildStationFromDefaultsOrFavorite('stacja_nz', 0, []);
  assert.equal(builtFallback.usedFavorite, null);
  assert.equal(builtFallback.station.budynek.typ_budynku, 'NZ');
});

test('using a favorite produces an independent deep clone with fresh IDs', () => {
  const srcStation = createDefaultStation('stacja_nz', 0, 'POST TEST');
  srcStation.budynek.kolor_obudowa = 'RAL 9002';

  const fav: StationFavorite = {
    id: 'fav-iso-1',
    name: 'NZ izolowana',
    stationType: 'NZ',
    isDefault: true,
    station: sanitizeStationForFavorite(srcStation, 'NZ'),
  };

  const offer = createDefaultUnifiedOffer(
    'stacja_nz',
    'L. Dz. 700/06/26',
    null,
    instantiateStationFromFavorite(fav, 0)
  );
  const inserted = offer.stations[0];
  assert.notEqual(inserted.id, fav.station.id);
  assert.notEqual(inserted.budynek.id, fav.station.budynek.id);

  // Mutating offer station does not alter saved favorite
  inserted.budynek.kolor_obudowa = 'RAL 7016';
  inserted.rozdzielnica_sn.pola[0].ilosc = '99';
  assert.equal(fav.station.budynek.kolor_obudowa, 'RAL 9002');
  assert.notEqual(fav.station.rozdzielnica_sn.pola[0].ilosc, '99');

  // Mutating favorite afterwards does not alter already-created offer
  fav.station.budynek.kolor_obudowa = 'RAL 1013';
  assert.equal(inserted.budynek.kolor_obudowa, 'RAL 7016');
});

test('migrateLegacyDefaultTemplatesToFavorites extracts NZ and BEK defaults cleanly', () => {
  const nzOffer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 1/01/26');
  nzOffer.stations[0].budynek.wymiary_dlugosc = '2.45';
  const bekOffer = createDefaultUnifiedOffer('stacja_bek', 'L. Dz. 2/01/26');
  bekOffer.stations[0].budynek.wymiary_dlugosc = '2.95';

  const migrated = migrateLegacyDefaultTemplatesToFavorites({
    [`${GLOBAL_DEFAULT_TEMPLATE_KEY}`]: nzOffer,
    [getDefaultTemplateKeyForType('stacja_bek')]: bekOffer,
  });

  assert.equal(migrated.length, 2);
  const nzDefault = resolveDefaultFavorite(migrated, 'NZ');
  const bekDefault = resolveDefaultFavorite(migrated, 'BEK');
  assert.equal(nzDefault?.station.budynek.wymiary_dlugosc, '2.45');
  assert.equal(bekDefault?.station.budynek.wymiary_dlugosc, '2.95');
});

test('NN pole reordering moves whole objects cleanly and preserves order across document, reload, and favorites', () => {
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 810/12/26');
  const st = offer.stations[0];

  const basePoles = [
    { id: 'nn-1', nazwa: 'Pole zasilające', parametry: 'Rozłącznik: SIRCO 1250A', ilosc: '1' },
    { id: 'nn-2', nazwa: 'Pola odpływowe A', parametry: 'ARS2 400A', ilosc: '8' },
    { id: 'nn-3', nazwa: 'Pola odpływowe B', parametry: 'AR3 630A', ilosc: '4' },
    { id: 'nn-4', nazwa: 'Przekładniki prądowe', parametry: 'wzorcowane', ilosc: '1 kpl.' },
  ];

  // Out-of-bounds moves are safe no-ops
  assert.deepEqual(moveLvPoleUp(basePoles, 0), basePoles);
  assert.deepEqual(moveLvPoleDown(basePoles, basePoles.length - 1), basePoles);

  // Move pole index 2 up -> index 1
  const movedUp = moveLvPoleUp(basePoles, 2);
  assert.deepEqual(
    movedUp.map((p) => p.id),
    ['nn-1', 'nn-3', 'nn-2', 'nn-4']
  );
  // Original array was not mutated
  assert.deepEqual(
    basePoles.map((p) => p.id),
    ['nn-1', 'nn-2', 'nn-3', 'nn-4']
  );
  // All fields moved with the pole object
  assert.equal(movedUp[1].nazwa, 'Pola odpływowe B');
  assert.equal(movedUp[1].parametry, 'AR3 630A');
  assert.equal(movedUp[1].ilosc, '4');

  // Drag-drop style move: move index 3 ('nn-4') to index 0
  const reordered = reorderLvPoles(movedUp, 3, 0);
  assert.deepEqual(
    reordered.map((p) => p.id),
    ['nn-4', 'nn-1', 'nn-3', 'nn-2']
  );

  // Move down: move index 0 back to index 1
  const movedDown = moveLvPoleDown(reordered, 0);
  assert.deepEqual(
    movedDown.map((p) => p.id),
    ['nn-1', 'nn-4', 'nn-3', 'nn-2']
  );

  // Apply to station (sync both rozdzielnica_nn and rozdzielnice_nn)
  st.rozdzielnica_nn.pola = movedDown;
  st.rozdzielnice_nn = [{ ...st.rozdzielnica_nn, pola: movedDown }];

  // 1. Document blocks match exact order and values
  const blocks = generateDocumentBlocksFromOffer(offer);
  const nnTable = blocks.find((b) => b.sourceKey?.endsWith(':nn:table'));
  assert.deepEqual(nnTable?.table?.rows, [
    ['Pole zasilające', 'Rozłącznik: SIRCO 1250A', '1'],
    ['Przekładniki prądowe', 'wzorcowane', '1 kpl.'],
    ['Pola odpływowe B', 'AR3 630A', '4'],
    ['Pola odpływowe A', 'ARS2 400A', '8'],
  ]);

  // 2. Save & reload (JSON roundtrip + migration normalization) preserves exact order
  const reloaded = migrateLegacyOffer(JSON.parse(JSON.stringify(offer)));
  assert.deepEqual(
    reloaded.stations[0].rozdzielnica_nn.pola.map((p) => [p.nazwa, p.parametry, p.ilosc]),
    [
      ['Pole zasilające', 'Rozłącznik: SIRCO 1250A', '1'],
      ['Przekładniki prądowe', 'wzorcowane', '1 kpl.'],
      ['Pola odpływowe B', 'AR3 630A', '4'],
      ['Pola odpływowe A', 'ARS2 400A', '8'],
    ]
  );

  // 3. Favorites save & load preserves exact NN pole order while generating fresh IDs
  const fav: StationFavorite = {
    id: 'fav-nn-order',
    name: 'NZ kolejność NN',
    stationType: 'NZ',
    isDefault: false,
    station: sanitizeStationForFavorite(st, 'NZ'),
  };
  const fromFav = instantiateStationFromFavorite(fav, 0);
  assert.deepEqual(
    fromFav.rozdzielnica_nn.pola.map((p) => [p.nazwa, p.parametry, p.ilosc]),
    [
      ['Pole zasilające', 'Rozłącznik: SIRCO 1250A', '1'],
      ['Przekładniki prądowe', 'wzorcowane', '1 kpl.'],
      ['Pola odpływowe B', 'AR3 630A', '4'],
      ['Pola odpływowe A', 'ARS2 400A', '8'],
    ]
  );
  assert.notEqual(fromFav.rozdzielnica_nn.pola[0].id, fav.station.rozdzielnica_nn.pola[0].id);
});

test('MV pole classification maps pole names deterministically to independent dictionaries', () => {
  assert.equal(classifyMvPoleKind('Pole transformatorowe'), 'transformatorowe');
  assert.equal(classifyMvPoleKind('Pole transformatorowo-wyłącznikowe'), 'transformatorowe');
  assert.equal(getMvPoleDictionaryKey('Pole transformatorowe'), 'wyposazenie_pol_sn_transformatorowe');

  assert.equal(classifyMvPoleKind('Pole liniowe'), 'liniowe');
  assert.equal(classifyMvPoleKind('Pole liniowo-wyłącznikowe'), 'liniowe');
  assert.equal(classifyMvPoleKind('Pole odpływowe'), 'liniowe');
  assert.equal(getMvPoleDictionaryKey('Pole liniowe'), 'wyposazenie_pol_sn_liniowe');

  assert.equal(classifyMvPoleKind('Pole pomiarowe'), 'pomiarowe');
  assert.equal(classifyMvPoleKind('Pole pomiarowo-rozliczeniowe'), 'pomiarowe');
  assert.equal(getMvPoleDictionaryKey('Pole pomiarowe'), 'wyposazenie_pol_sn_pomiarowe');

  assert.equal(classifyMvPoleKind('Pole sprzęgłowe'), 'inne');
  assert.equal(classifyMvPoleKind('Pole agregatowe'), 'inne');
  assert.equal(getMvPoleDictionaryKey('Pole sprzęgłowe'), 'wyposazenie_pol_sn');

  // Built-in defaults keep the 3 dictionaries non-empty and isolated
  assert.ok(DEFAULT_CONSTANT_LISTS.wyposazenie_pol_sn_transformatorowe.length >= 2);
  assert.ok(DEFAULT_CONSTANT_LISTS.wyposazenie_pol_sn_liniowe.length >= 2);
  assert.ok(DEFAULT_CONSTANT_LISTS.wyposazenie_pol_sn_pomiarowe.length >= 2);
});

test('legacy MV dictionary migration preserves all entries without guessing ambiguous ones', () => {
  const legacyPayload = {
    wyposazenie_pol_sn: [
      'rozłącznik z uziemnikiem, napęd silnikowy 24 V DC, wskaźnik obecności napięcia, styki pomocnicze, przełączniki sterowania, wskaźniki przepływu prądu zwarciowego CPZ-4s',
      'rozłącznik z uziemnikiem i bezpiecznikami, napęd ręczny, wskaźnik obecności napięcia, styki pomocnicze',
      'odłącznik z uziemnikiem, przekładniki napięciowe, bezpieczniki, wskaźnik obecności napięcia, styki pomocnicze',
      'rozłącznik z uziemnikiem, napęd ręczny, wskaźnik obecności napięcia, styki pomocnicze',
      'Własny opis klienta bez jednoznacznej kategorii',
    ],
  };

  assert.equal(needsLegacyMvDictionaryMigration(legacyPayload), true);
  assert.equal(classifyLegacyMvDescription(legacyPayload.wyposazenie_pol_sn[0]), 'liniowe');
  assert.equal(classifyLegacyMvDescription(legacyPayload.wyposazenie_pol_sn[1]), 'transformatorowe');
  assert.equal(classifyLegacyMvDescription(legacyPayload.wyposazenie_pol_sn[2]), 'pomiarowe');
  assert.equal(classifyLegacyMvDescription(legacyPayload.wyposazenie_pol_sn[3]), 'unassigned');
  assert.equal(classifyLegacyMvDescription(legacyPayload.wyposazenie_pol_sn[4]), 'unassigned');

  const migrated = normalizeAndMigrateConstants(legacyPayload);
  assert.deepEqual(migrated.wyposazenie_pol_sn_liniowe, [legacyPayload.wyposazenie_pol_sn[0]]);
  assert.deepEqual(migrated.wyposazenie_pol_sn_transformatorowe, [
    legacyPayload.wyposazenie_pol_sn[1],
  ]);
  assert.deepEqual(migrated.wyposazenie_pol_sn_pomiarowe, [legacyPayload.wyposazenie_pol_sn[2]]);
  assert.deepEqual(migrated.wyposazenie_pol_sn, [
    legacyPayload.wyposazenie_pol_sn[3],
    legacyPayload.wyposazenie_pol_sn[4],
  ]);

  // Already-migrated payloads are not re-migrated even if one category is cleared
  const alreadyMigrated = {
    wyposazenie_pol_sn: ['Pozostały własny opis'],
    wyposazenie_pol_sn_transformatorowe: ['Tylko trafo'],
    wyposazenie_pol_sn_liniowe: [],
    wyposazenie_pol_sn_pomiarowe: ['Tylko pomiar'],
  };
  assert.equal(needsLegacyMvDictionaryMigration(alreadyMigrated), false);
  const reNormalized = normalizeAndMigrateConstants(alreadyMigrated);
  assert.deepEqual(reNormalized.wyposazenie_pol_sn_liniowe, []);
  assert.deepEqual(reNormalized.wyposazenie_pol_sn_transformatorowe, ['Tylko trafo']);
  assert.deepEqual(reNormalized.wyposazenie_pol_sn, ['Pozostały własny opis']);
});

test('existing offers retain original SN pole descriptions untouched', () => {
  const legacyOffer = migrateLegacyOffer({
    id: 'legacy-mv-desc-1',
    offer_type: 'stacja_nz',
    numer_oferty: 'L. Dz. 910/12/26',
    klient_nazwa: 'INWESTOR TEST',
    rozdzielnica_sn: {
      typ: 'AirSet',
      ilosc_pol: '3',
      pola: [
        {
          id: 'p1',
          nazwa: 'Pole liniowe',
          ilosc: '2',
          wyposazenie: 'Historyczny opis pola liniowego klienta',
        },
        {
          id: 'p2',
          nazwa: 'Pole transformatorowe',
          ilosc: '1',
          wyposazenie: 'Historyczny opis pola trafo z 2024 roku',
        },
      ],
    },
  });

  assert.equal(
    legacyOffer.stations[0].rozdzielnica_sn.pola[0].wyposazenie,
    'Historyczny opis pola liniowego klienta'
  );
  assert.equal(
    legacyOffer.stations[0].rozdzielnica_sn.pola[1].wyposazenie,
    'Historyczny opis pola trafo z 2024 roku'
  );
  const blocks = generateDocumentBlocksFromOffer(legacyOffer);
  const snTable = blocks.find((b) => b.sourceKey?.endsWith(':sn:table'));
  assert.equal(snTable?.table?.rows[0]?.[2], 'Historyczny opis pola liniowego klienta');
  assert.equal(snTable?.table?.rows[1]?.[2], 'Historyczny opis pola trafo z 2024 roku');
});

test('authorization block includes physical signature and stamp box caption alongside authorizer details', () => {
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 920/12/26');
  offer.osoba_zatwierdzajaca = 'Jan Kowalski';
  offer.osoba_zatwierdzajaca_stanowisko = 'Kierownik Działu Ofert';
  offer.osoba_zatwierdzajaca_telefon = '600 100 200';
  offer.osoba_zatwierdzajaca_email = 'jkowalski@grupaenco.pl';

  const blocks = generateDocumentBlocksFromOffer(offer);
  const authBlock = blocks.find((b) => b.kind === 'authorization');
  assert.ok(authBlock?.authorization);
  assert.equal(authBlock.authorization.person, 'Jan Kowalski');
  assert.equal(authBlock.authorization.role, 'Kierownik Działu Ofert');
  assert.equal(authBlock.authorization.signatureLabel, 'Podpis i pieczątka');
});

