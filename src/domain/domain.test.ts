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
  ensureHeadingWithColon,
  formatAuthEmailLine,
  formatAuthPhoneLine,
  formatBuildingHeadingBadge,
  generateDocumentBlocksFromOffer,
  hasPositiveConduitCount,
  isColorSelected,
  parseMetersToCentimeters,
  refreshBlockFromUpstream,
  resolveAuthorizationParties,
  syncDocumentWithOffer,
} from './documentGenerator';
import { DEFAULT_AUTHORIZER_PERSON, DEFAULT_PREPARER_PERSON } from './types';
import { buildDocxDocument } from '../exporters/docxExporter';
import { buildOfferPdf } from '../exporters/pdfExporter';
import { validateOfferForExport } from './validation';
import {
  applyLvOutgoingVariant,
  countLvOutgoingPoles,
  countLvRegularOutgoingPoles,
  countLvThreeSlotGeneratorPoles,
  countLvTotalPoles,
  countMvLinearPoles,
  countMvOtherCustomPoles,
  countMvTransformerPoles,
  DEFAULT_LV_OUTGOING_VARIANT,
  getLvOutgoingVariantDisplay,
  getLvPoleSlotMultiplier,
  isLvThreeSlotGeneratorPole,
  LV_OUTGOING_VARIANTS,
  moveLvPoleDown,
  moveLvPoleUp,
  reorderLvPoles,
  syncLvOutgoingWithCount,
  syncMvLinearPoleCount,
  syncMvPolesWithTotalCount,
  syncMvTransformerPoleCount,
} from './switchgear';
import {
  applyTelemechanicsVariant,
  DEFAULT_TELEMECHANICS_VARIANT,
  formatTelemechanicsDocumentText,
  resolveTelemechanicsScopeRule,
  resolveTelemechanicsVariant,
  TELEMECHANICS_SCOPE_TEXT_CABINET,
  TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS,
  TELEMECHANICS_SCOPE_TEXT_RESERVE,
  updateStationTelemechanics,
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
import { DEFAULT_AUXILIARY_POWER_DESCRIPTION, StationFavorite } from './types';
import {
  addScopeItem,
  addScopeItemFromDictionary,
  filterScopeDictionary,
  getScopeSectionDocumentTexts,
  getScopeSectionItems,
  moveScopeItemDown,
  moveScopeItemUp,
  removeScopeItem,
  reorderScopeItems,
  updateScopeItemText,
} from './scopeLists';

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
  assert.equal(nnHeading?.subtitle, undefined);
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
  assert.equal(lvHeading?.subtitle, 'Ilość: 2 kpl.');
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

test('SL3-3-3: 910A generator feed bay occupies 3 NN bays per 1 unit in totals, sync, and document output', () => {
  assert.equal(
    isLvThreeSlotGeneratorPole({
      id: 'g1',
      nazwa: 'Zasilanie agregatu',
      parametry: 'SL3-3-3: 910A (zasilanie agregatu)',
      ilosc: '1',
    }),
    true
  );
  assert.equal(
    getLvPoleSlotMultiplier({
      id: 'g2',
      nazwa: 'Pola odpływowe',
      parametry: 'SL3-3-3: 910A (zasilanie agregatu)',
      ilosc: '1',
    }),
    3
  );
  // Single-module SL3 630A must continue to occupy 1 slot
  assert.equal(
    isLvThreeSlotGeneratorPole({
      id: 's1',
      nazwa: 'Pola odpływowe',
      parametry: 'SL3 630A',
      ilosc: '2',
    }),
    false
  );

  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 930/12/26');
  offer.stations[0].rozdzielnica_nn.pola = [
    { id: 'n1', nazwa: 'Pole zasilające', parametry: 'Rozłącznik: SIRCO 1250A', ilosc: '1' },
    { id: 'n2', nazwa: 'Pola odpływowe (bez wkładek bezpiecznikowych)', parametry: 'ARS3 Smart Pro 630A', ilosc: '9' },
    { id: 'n3', nazwa: 'Zasilanie agregatu', parametry: 'SL3-3-3: 910A (zasilanie agregatu)', ilosc: '1' },
    { id: 'n4', nazwa: 'Przekładniki prądowe', parametry: 'wzorcowane do układu pomiarowego', ilosc: '1 kpl.' },
  ];

  assert.equal(countLvRegularOutgoingPoles(offer.stations[0].rozdzielnica_nn.pola), 9);
  assert.equal(countLvThreeSlotGeneratorPoles(offer.stations[0].rozdzielnica_nn.pola), 3);
  assert.equal(countLvTotalPoles(offer.stations[0].rozdzielnica_nn.pola), 12);
  assert.equal(countLvOutgoingPoles(offer.stations[0].rozdzielnica_nn.pola), 12);

  // Also counts 2 units of SL3-3-3 as 6 bays
  const withTwoUnits = [
    ...offer.stations[0].rozdzielnica_nn.pola.slice(0, 2),
    { id: 'n3', nazwa: 'Zasilanie agregatu', parametry: 'SL3-3-3: 910A (zasilanie agregatu)', ilosc: '2' },
  ];
  assert.equal(countLvTotalPoles(withTwoUnits), 15);

  // Syncing total NN count to 14 preserves SL3-3-3 (3 slots) and adjusts regular outgoing bays to 11
  const synced14 = syncLvOutgoingWithCount(offer.stations[0].rozdzielnica_nn, '14');
  assert.equal(countLvRegularOutgoingPoles(synced14.pola), 11);
  assert.equal(countLvThreeSlotGeneratorPoles(synced14.pola), 3);
  assert.equal(countLvTotalPoles(synced14.pola), 14);
  assert.equal(synced14.pola.find((p) => p.id === 'n3')?.ilosc, '1');

  // Changing regular outgoing apparatus variant preserves SL3-3-3 row intact
  const withVariant = applyLvOutgoingVariant(synced14, 'ARS2 400A');
  assert.equal(withVariant.pola.find((p) => p.id === 'n3')?.parametry, 'SL3-3-3: 910A (zasilanie agregatu)');
  assert.equal(getLvOutgoingVariantDisplay(withVariant), 'ARS2 400A');

  // Document heading counts 12 pól while keeping '1' in the SL3-3-3 table row
  const blocks = generateDocumentBlocksFromOffer(offer);
  const nnHeading = blocks.find((b) => b.sourceKey?.endsWith(':nn:heading'));
  const nnTable = blocks.find((b) => b.sourceKey?.endsWith(':nn:table'));
  assert.ok(nnHeading?.title?.includes('ROZDZIELNICA nN (12 pól)'));
  assert.ok(
    nnTable?.table?.rows.some(
      (row) => row[1] === 'SL3-3-3: 910A (zasilanie agregatu)' && row[2] === '1'
    )
  );
});

test('migrateLegacyOffer preserves legacy 9x ARS + 1x SL3-3-3: 910A as 12 NN bays total', () => {
  const migrated = migrateLegacyOffer({
    id: 'seed-sl333',
    offer_type: 'stacja_nz',
    numer_oferty: 'L. Dz. 154/06/26',
    rozdzielnica_nn: {
      ilosc_pol: '12',
      rozlacznik_zasilajacy: '1250A',
      rozlacznik_niestandardowy_opis: 'SIRCO 1250A',
      przydzial_630a: '9 x ARS3 Smart pro 630A',
      przydzial_400a: '1 x SL3-3-3: 910A (zasilanie agregatu)',
    },
  });

  const nn = migrated.stations[0].rozdzielnica_nn;
  assert.equal(countLvRegularOutgoingPoles(nn.pola), 9);
  assert.equal(countLvThreeSlotGeneratorPoles(nn.pola), 3);
  assert.equal(countLvTotalPoles(nn.pola), 12);
});

test('potrzeby wlasne defaults to NIE, keeps legacy compatibility, and renders exact user description only when TAK', () => {
  // 1. New default offers (NZ, BEK, komponenty) default to NIE and exclude the section from generated documents
  for (const tplType of ['stacja_nz', 'stacja_bek', 'komponenty'] as const) {
    const offer = createDefaultUnifiedOffer(tplType, 'L. Dz. 940/12/26');
    assert.equal(offer.stations[0].potrzeby_wlasne?.wlaczone, false);
    assert.equal(offer.stations[0].potrzeby_wlasne?.opis, DEFAULT_AUXILIARY_POWER_DESCRIPTION);

    const blocks = generateDocumentBlocksFromOffer(offer);
    assert.equal(
      blocks.some((b) => b.sourceKey?.includes(':auxpower:')),
      false,
      `${tplType} default offer must omit auxiliary power section when NIE`
    );
  }

  // 2. Legacy offers missing potrzeby_wlasne migrate safely to NIE without altering document output
  const legacyOffer = migrateLegacyOffer({
    id: 'legacy-no-aux',
    offer_type: 'stacja_nz',
    numer_oferty: 'L. Dz. 101/01/25',
    klient_nazwa: 'KLIENT HISTORYCZNY',
  });
  assert.equal(legacyOffer.stations[0].potrzeby_wlasne?.wlaczone, false);
  assert.equal(legacyOffer.stations[0].potrzeby_wlasne?.opis, DEFAULT_AUXILIARY_POWER_DESCRIPTION);
  assert.equal(
    generateDocumentBlocksFromOffer(legacyOffer).some((b) => b.sourceKey?.includes(':auxpower:')),
    false
  );

  // 3. Enabling TAK passes exact multi-line custom text to document and syncs cleanly without overwriting on reload
  const offerTak = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 941/12/26');
  const customDesc =
    'Rozdzielnica potrzeb własnych RPW 230/400V z ochronnikiem B+C.\nTransformator potrzeb własnych TPW 63 kVA 15/0,4 kV Dyn5.';
  offerTak.stations[0].potrzeby_wlasne = {
    wlaczone: true,
    opis: customDesc,
  };

  const blocksTak = generateDocumentBlocksFromOffer(offerTak);
  const auxHeading = blocksTak.find((b) => b.sourceKey?.endsWith(':auxpower:heading'));
  const auxBody = blocksTak.find((b) => b.sourceKey?.endsWith(':auxpower:body'));
  assert.ok(auxHeading?.title?.includes('ROZDZIELNICA POTRZEB WŁASNYCH + TRANSFORMATOR POTRZEB WŁASNYCH'));
  assert.equal(auxBody?.text, customDesc);

  // Save/reload round-trip must preserve custom text (and even an intentionally cleared string) without overwriting
  const reloadedTak = migrateLegacyOffer(JSON.parse(JSON.stringify(offerTak)));
  assert.equal(reloadedTak.stations[0].potrzeby_wlasne?.wlaczone, true);
  assert.equal(reloadedTak.stations[0].potrzeby_wlasne?.opis, customDesc);

  const clearedOpisOffer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 942/12/26');
  clearedOpisOffer.stations[0].potrzeby_wlasne = { wlaczone: false, opis: '' };
  const reloadedCleared = migrateLegacyOffer(JSON.parse(JSON.stringify(clearedOpisOffer)));
  assert.equal(reloadedCleared.stations[0].potrzeby_wlasne?.opis, '');

  // 4. SyncDocumentWithOffer inserts auxpower when toggled TAK and removes it when toggled back to NIE
  const initialSynced = syncDocumentWithOffer(createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 943/12/26')).offer;
  assert.equal(
    initialSynced.documentState?.blocks.some((b) => b.sourceKey?.includes(':auxpower:')),
    false
  );
  initialSynced.stations[0].potrzeby_wlasne = { wlaczone: true, opis: customDesc };
  const afterTakSynced = syncDocumentWithOffer(initialSynced).offer;
  assert.equal(
    afterTakSynced.documentState?.blocks.find((b) => b.sourceKey?.endsWith(':auxpower:body'))?.text,
    customDesc
  );
  afterTakSynced.stations[0].potrzeby_wlasne = { wlaczone: false, opis: customDesc };
  const afterNieSynced = syncDocumentWithOffer(afterTakSynced).offer;
  assert.equal(
    afterNieSynced.documentState?.blocks.some((b) => b.sourceKey?.includes(':auxpower:')),
    false
  );

  // 5. Favorites save & instantiation preserve both wlaczone and opis independently
  const fav: StationFavorite = {
    id: 'fav-aux-test',
    name: 'NZ z potrzebami własnymi',
    stationType: 'NZ',
    isDefault: false,
    station: sanitizeStationForFavorite(offerTak.stations[0], 'NZ'),
  };
  assert.equal(fav.station.potrzeby_wlasne?.wlaczone, true);
  assert.equal(fav.station.potrzeby_wlasne?.opis, customDesc);

  const instantiated = instantiateStationFromFavorite(fav, 0);
  assert.equal(instantiated.potrzeby_wlasne?.wlaczone, true);
  assert.equal(instantiated.potrzeby_wlasne?.opis, customDesc);

  // Editing instantiated offer must not mutate favorite
  instantiated.potrzeby_wlasne!.opis = 'Zmieniony opis tylko w ofercie';
  assert.equal(fav.station.potrzeby_wlasne?.opis, customDesc);
});

test('dynamic dodatkowe_elementy and dostawa_nie_obejmuje migrate legacy offers, preserve order, skip blanks, and isolate edits/favorites', () => {
  // 1. Legacy offer shape ({ selected, custom } without items) upgrades transparently in exact order
  const legacyOffer = migrateLegacyOffer({
    id: 'legacy-scope-1',
    offer_type: 'stacja_nz',
    numer_oferty: 'L. Dz. 950/12/26',
    dodatkowe_elementy: {
      selected: ['Pozycja A', 'Pozycja B'],
      custom: 'Opis własny C',
    },
    dostawa_nie_obejmuje: {
      selected: ['Wyłączenie 1'],
      custom: 'Wyłączenie własne 2',
    },
  });

  const legacyExtras = getScopeSectionItems(legacyOffer.stations[0].dodatkowe_elementy);
  const legacyExcls = getScopeSectionItems(legacyOffer.stations[0].dostawa_nie_obejmuje);
  assert.deepEqual(
    legacyExtras.map((i) => i.tekst),
    ['Pozycja A', 'Pozycja B', 'Opis własny C']
  );
  assert.deepEqual(
    legacyExcls.map((i) => i.tekst),
    ['Wyłączenie 1', 'Wyłączenie własne 2']
  );

  // 2. Dynamic add / edit / remove / reorder work independently on each section
  let extras = addScopeItem(legacyOffer.stations[0].dodatkowe_elementy, 'ext-new-1', 'Pozycja D');
  extras = updateScopeItemText(extras, legacyExtras[1].id, 'Pozycja B (zmieniona)');
  extras = addScopeItem(extras, 'ext-blank', '   '); // whitespace-only field
  extras = removeScopeItem(extras, legacyExtras[0].id); // delete 'Pozycja A'
  extras = moveScopeItemDown(extras, 0); // swap B(zmieniona) with C
  extras = moveScopeItemUp(extras, 2); // move D up
  extras = reorderScopeItems(extras, 1, 0); // place D first -> ['Pozycja D', 'Opis własny C', 'Pozycja B (zmieniona)', '   ']

  legacyOffer.stations[0].dodatkowe_elementy = extras;
  // Removing or editing in extras must NOT touch dostawa_nie_obejmuje
  assert.deepEqual(
    getScopeSectionItems(legacyOffer.stations[0].dostawa_nie_obejmuje).map((i) => i.tekst),
    ['Wyłączenie 1', 'Wyłączenie własne 2']
  );

  // Document skips blank field ('   ') while preserving exact order of non-empty items
  const docBlocks = generateDocumentBlocksFromOffer(legacyOffer);
  const extrasHeading = docBlocks.find((b) => b.sourceKey?.endsWith(':extras:heading'));
  const extrasList = docBlocks.find((b) => b.sourceKey?.endsWith(':extras:list'));
  const exclHeading = docBlocks.find((b) => b.sourceKey?.endsWith(':exclusions:heading'));
  assert.ok(extrasHeading?.title?.endsWith('— DOSTAWA OBEJMUJE'));
  assert.equal(exclHeading?.title, 'DOSTAWA NIE OBEJMUJE');
  assert.deepEqual(
    (extrasList?.items || []).map((i) => i.text),
    ['Pozycja D', 'Opis własny C', 'Pozycja B (zmieniona)']
  );

  // 3. Reloading saved offer restores exact list including blank draft row and never resurrects deleted legacy items
  const reloaded = migrateLegacyOffer(JSON.parse(JSON.stringify(legacyOffer)));
  assert.deepEqual(
    getScopeSectionItems(reloaded.stations[0].dodatkowe_elementy).map((i) => i.tekst),
    ['Pozycja D', 'Opis własny C', 'Pozycja B (zmieniona)', '   ']
  );

  // 4. Empty or all-blank sections emit zero heading/list blocks and stay empty across save/reload
  reloaded.stations[0].dodatkowe_elementy = { items: [], selected: [], custom: '' };
  reloaded.stations[0].dostawa_nie_obejmuje = {
    items: [{ id: 'exc-empty', tekst: '   ' }],
    selected: [],
    custom: '',
  };
  assert.deepEqual(getScopeSectionDocumentTexts(reloaded.stations[0].dodatkowe_elementy), []);
  assert.deepEqual(getScopeSectionDocumentTexts(reloaded.stations[0].dostawa_nie_obejmuje), []);

  const emptyReloaded = migrateLegacyOffer(JSON.parse(JSON.stringify(reloaded)));
  assert.deepEqual(getScopeSectionItems(emptyReloaded.stations[0].dodatkowe_elementy), []);
  const emptyDocBlocks = generateDocumentBlocksFromOffer(emptyReloaded);
  assert.equal(emptyDocBlocks.some((b) => b.sourceKey?.includes(':extras:')), false);
  assert.equal(emptyDocBlocks.some((b) => b.sourceKey?.includes(':exclusions:')), false);

  // 5. Favorites save & instantiate preserve exact dynamic order with isolated fresh IDs
  const favSource = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 951/12/26').stations[0];
  favSource.dodatkowe_elementy = {
    items: [
      { id: 'f-e1', tekst: 'Pierwszy element z ulubionej' },
      { id: 'f-e2', tekst: 'Drugi element z ulubionej' },
    ],
    selected: [],
    custom: '',
  };
  favSource.dostawa_nie_obejmuje = {
    items: [{ id: 'f-x1', tekst: 'Wyłączenie z ulubionej' }],
    selected: [],
    custom: '',
  };
  const fav: StationFavorite = {
    id: 'fav-scope-dyn',
    name: 'NZ dynamiczny zakres',
    stationType: 'NZ',
    isDefault: false,
    station: sanitizeStationForFavorite(favSource, 'NZ'),
  };
  const instantiated = instantiateStationFromFavorite(fav, 0);
  assert.deepEqual(
    getScopeSectionItems(instantiated.dodatkowe_elementy).map((i) => i.tekst),
    ['Pierwszy element z ulubionej', 'Drugi element z ulubionej']
  );
  assert.deepEqual(
    getScopeSectionItems(instantiated.dostawa_nie_obejmuje).map((i) => i.tekst),
    ['Wyłączenie z ulubionej']
  );
  assert.notEqual(
    getScopeSectionItems(instantiated.dodatkowe_elementy)[0].id,
    getScopeSectionItems(fav.station.dodatkowe_elementy)[0].id
  );
});

test('delivery items dictionary supports diacritic-insensitive search, multi-offer reuse, and strict isolation from dictionary deletions/edits', () => {
  const dictionary = [
    'Dostawa stacji na plac budowy',
    'Podkładki antywibracyjne pod transformator (1 kpl.)',
    'Szafa telemechaniki, sensory prądowe i napięciowe',
    'Uzgadniacz faz do rozdzielnicy SN',
  ];

  // 1. Filtering handles empty query, Polish diacritics (ł, ą, ę, ś), and multi-token search
  assert.deepEqual(filterScopeDictionary(dictionary, ''), dictionary);
  assert.deepEqual(filterScopeDictionary(dictionary, 'podkladki trafo'), []);
  assert.deepEqual(filterScopeDictionary(dictionary, 'podkladki transformator'), [
    'Podkładki antywibracyjne pod transformator (1 kpl.)',
  ]);
  assert.deepEqual(filterScopeDictionary(dictionary, 'pradowe szafa'), [
    'Szafa telemechaniki, sensory prądowe i napięciowe',
  ]);
  assert.deepEqual(filterScopeDictionary(dictionary, 'uzgadniacz'), [
    'Uzgadniacz faz do rozdzielnicy SN',
  ]);

  // 2. Selecting items into Offer A & reusing the exact same dictionary item in Offer B
  const offerA = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 960/12/26');
  offerA.stations[0].dodatkowe_elementy = { items: [], selected: [], custom: '' };
  offerA.stations[0].dodatkowe_elementy = addScopeItemFromDictionary(
    offerA.stations[0].dodatkowe_elementy,
    'ext-a-1',
    dictionary[1]
  );
  offerA.stations[0].dodatkowe_elementy = addScopeItemFromDictionary(
    offerA.stations[0].dodatkowe_elementy,
    'ext-a-2',
    dictionary[3]
  );

  const offerB = createDefaultUnifiedOffer('stacja_bek', 'L. Dz. 961/12/26');
  offerB.stations[0].dodatkowe_elementy = { items: [], selected: [], custom: '' };
  offerB.stations[0].dodatkowe_elementy = addScopeItemFromDictionary(
    offerB.stations[0].dodatkowe_elementy,
    'ext-b-1',
    dictionary[1]
  );

  // 3. Mutating/deleting the dictionary afterward does NOT change saved offers A or B
  dictionary.splice(1, 1); // Delete 'Podkładki antywibracyjne...' from dictionary
  dictionary[0] = 'Zmieniony wpis słownikowy w przyszłości';

  const reloadedOfferA = migrateLegacyOffer(JSON.parse(JSON.stringify(offerA)));
  const reloadedOfferB = migrateLegacyOffer(JSON.parse(JSON.stringify(offerB)));

  assert.deepEqual(
    getScopeSectionDocumentTexts(reloadedOfferA.stations[0].dodatkowe_elementy),
    [
      'Podkładki antywibracyjne pod transformator (1 kpl.)',
      'Uzgadniacz faz do rozdzielnicy SN',
    ]
  );
  assert.deepEqual(
    getScopeSectionDocumentTexts(reloadedOfferB.stations[0].dodatkowe_elementy),
    ['Podkładki antywibracyjne pod transformator (1 kpl.)']
  );

  // 4. Editing or deleting inside Offer A does not alter Offer B
  reloadedOfferA.stations[0].dodatkowe_elementy = updateScopeItemText(
    reloadedOfferA.stations[0].dodatkowe_elementy,
    'ext-a-1',
    'Podkładki antywibracyjne typ ciężki (2 kpl.)'
  );
  assert.deepEqual(
    getScopeSectionDocumentTexts(reloadedOfferB.stations[0].dodatkowe_elementy),
    ['Podkładki antywibracyjne pod transformator (1 kpl.)']
  );
});

test('syncMvLinearPoleCount and syncMvTransformerPoleCount keep sn.pola and total ilosc_pol synchronized while preserving custom bays', () => {
  const st = createDefaultStation('stacja_nz', 0, 'ST-MV-SYNC');
  st.rozdzielnica_sn.ilosc_pol = '5-polowa';
  st.rozdzielnica_sn.pola = [
    { id: 'p1', nazwa: 'Pole liniowe', ilosc: '2', wyposazenie: 'linia' },
    { id: 'p2', nazwa: 'Pole transformatorowe', ilosc: '2', wyposazenie: 'trafo' },
    { id: 'p3', nazwa: 'Pole pomiarowe', ilosc: '1', wyposazenie: 'pomiar' },
  ];

  // Increase linear bays from 2 to 4 -> total becomes 4 + 2 + 1 = 7-polowa
  const afterLinear = syncMvLinearPoleCount(st.rozdzielnica_sn, '4');
  assert.equal(countMvLinearPoles(afterLinear.pola), 4);
  assert.equal(countMvTransformerPoles(afterLinear.pola), 2);
  assert.equal(countMvOtherCustomPoles(afterLinear.pola), 1);
  assert.equal(afterLinear.ilosc_pol, '7-polowa');

  // Decrease transformer bays from 2 to 1 -> total becomes 4 + 1 + 1 = 6-polowa
  const afterTrafo = syncMvTransformerPoleCount(afterLinear, '1');
  assert.equal(countMvLinearPoles(afterTrafo.pola), 4);
  assert.equal(countMvTransformerPoles(afterTrafo.pola), 1);
  assert.equal(countMvOtherCustomPoles(afterTrafo.pola), 1);
  assert.equal(afterTrafo.ilosc_pol, '6-polowa');

  // Custom non-linear measurement bay stays untouched
  const measurement = afterTrafo.pola.find((p) => p.id === 'p3');
  assert.equal(measurement?.ilosc, '1');
  assert.equal(measurement?.wyposazenie, 'pomiar');
});

test('authorization and preparer defaults, independent visibility toggles, helper formatting, and PDF/DOCX export', async () => {
  // 1. Helpers prevent duplicate tel./e-mail:/colon prefixes
  assert.equal(formatAuthPhoneLine('tel. (22) 543 72 31; kom. 602 511 977'), 'tel. (22) 543 72 31; kom. 602 511 977');
  assert.equal(formatAuthPhoneLine('512 346 797'), 'tel. 512 346 797');
  assert.equal(formatAuthPhoneLine(''), '');
  assert.equal(formatAuthEmailLine('e-mail: dh@grupaenco.pl'), 'e-mail: dh@grupaenco.pl');
  assert.equal(formatAuthEmailLine('dh@grupaenco.pl'), 'e-mail: dh@grupaenco.pl');
  assert.equal(formatAuthEmailLine('  '), '');
  assert.equal(ensureHeadingWithColon('Ofertę przygotował:', 'Fallback'), 'Ofertę przygotował:');
  assert.equal(ensureHeadingWithColon('Ofertę przygotował', 'Fallback'), 'Ofertę przygotował:');

  // 2. Default new offer has both Authorizer (Barbara Baprawska) and Preparer (Aleksander Loghmari) enabled
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 970/12/26');
  assert.equal(offer.pokaz_autoryzacje, true);
  assert.equal(offer.osoba_zatwierdzajaca, DEFAULT_AUTHORIZER_PERSON.imie_nazwisko);
  assert.equal(offer.osoba_zatwierdzajaca_email, DEFAULT_AUTHORIZER_PERSON.email);
  assert.equal(offer.pokaz_przygotowal, true);
  assert.equal(offer.osoba_przygotowujaca, DEFAULT_PREPARER_PERSON.imie_nazwisko);
  assert.equal(offer.osoba_przygotowujaca_telefon, DEFAULT_PREPARER_PERSON.telefon);
  assert.equal(offer.osoba_przygotowujaca_email, DEFAULT_PREPARER_PERSON.email);

  const bothBlocks = generateDocumentBlocksFromOffer(offer);
  const bothAuth = bothBlocks.find((b) => b.sourceKey === 'closing:auth');
  assert.ok(bothAuth?.authorization);
  assert.deepEqual(resolveAuthorizationParties(bothAuth.authorization), {
    showAuthorizer: true,
    showPreparer: true,
  });
  assert.equal(bothAuth.authorization.person, 'Barbara Baprawska');
  assert.equal(bothAuth.authorization.preparerPerson, 'Aleksander Loghmari');
  assert.equal(bothAuth.authorization.preparerPhone, 'tel. (22) 543 72 25; kom. 512 346 797');
  assert.equal(bothAuth.authorization.preparerEmail, 'dh@grupaenco.pl');

  // 3. Disable Authorizer -> keep only Preparer
  offer.pokaz_autoryzacje = false;
  offer.pokaz_przygotowal = true;
  const prepOnlyBlocks = generateDocumentBlocksFromOffer(offer);
  const prepOnlyAuth = prepOnlyBlocks.find((b) => b.sourceKey === 'closing:auth');
  assert.ok(prepOnlyAuth?.authorization);
  assert.deepEqual(resolveAuthorizationParties(prepOnlyAuth.authorization), {
    showAuthorizer: false,
    showPreparer: true,
  });

  // 4. Enable Authorizer, disable Preparer -> keep only Authorizer
  offer.pokaz_autoryzacje = true;
  offer.pokaz_przygotowal = false;
  const authOnlyBlocks = generateDocumentBlocksFromOffer(offer);
  const authOnlyAuth = authOnlyBlocks.find((b) => b.sourceKey === 'closing:auth');
  assert.ok(authOnlyAuth?.authorization);
  assert.deepEqual(resolveAuthorizationParties(authOnlyAuth.authorization), {
    showAuthorizer: true,
    showPreparer: false,
  });

  // 5. Disable both -> closing:auth omitted completely from blocks, DOCX & PDF succeed cleanly
  offer.pokaz_autoryzacje = false;
  offer.pokaz_przygotowal = false;
  const noneBlocks = generateDocumentBlocksFromOffer(offer);
  assert.equal(noneBlocks.some((b) => b.kind === 'authorization'), false);

  const syncedNone = syncDocumentWithOffer({
    ...offer,
    documentState: { blocks: bothBlocks },
  }).offer;
  assert.equal(
    syncedNone.documentState.blocks.some((b) => b.kind === 'authorization'),
    false
  );

  // DOCX & PDF compile cleanly in both states (both active & both disabled)
  assert.ok(buildDocxDocument(syncedNone));
  const pdfNone = await buildOfferPdf(syncedNone);
  assert.ok(pdfNone.pageCount >= 1);

  offer.pokaz_autoryzacje = true;
  offer.pokaz_przygotowal = true;
  const syncedBoth = syncDocumentWithOffer(offer).offer;
  assert.ok(buildDocxDocument(syncedBoth));
  const pdfBoth = await buildOfferPdf(syncedBoth);
  assert.ok(pdfBoth.pageCount >= 1);
});

test('unselected RAL colors and zero-count conduits automatically hide from building list and persist on migration', () => {
  assert.equal(hasPositiveConduitCount('0'), false);
  assert.equal(hasPositiveConduitCount('0 szt.'), false);
  assert.equal(hasPositiveConduitCount(''), false);
  assert.equal(hasPositiveConduitCount('brak'), false);
  assert.equal(hasPositiveConduitCount('12'), true);
  assert.equal(hasPositiveConduitCount('2 szt.'), true);

  assert.equal(isColorSelected(''), false);
  assert.equal(isColorSelected('   '), false);
  assert.equal(isColorSelected('brak'), false);
  assert.equal(isColorSelected('Brak koloru'), false);
  assert.equal(isColorSelected('RAL 7035 (szary)'), true);

  // 1. Partial hiding: only SN conduit > 0 and only Obudowa color selected
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 910/12/26');
  offer.stations[0].budynek.przepusty_nn = '0';
  offer.stations[0].budynek.przepusty_sn = '4';
  offer.stations[0].budynek.przepusty_uziemienie = '';
  offer.stations[0].budynek.kolor_obudowa = 'RAL 7035 (szary)';
  offer.stations[0].budynek.kolor_slusarka = '';
  offer.stations[0].budynek.kolor_dach = 'brak';

  const partialBlocks = generateDocumentBlocksFromOffer(offer);
  const partialList = partialBlocks.find((b) => b.sourceKey?.endsWith(':building:list'));
  assert.ok(partialList?.items);
  const partialIds = partialList.items.map((it) => it.id);
  assert.equal(partialIds.includes('b-conduits-heading'), true);
  assert.equal(partialIds.includes('b-conduits-nn'), false);
  assert.equal(partialIds.includes('b-conduits-sn'), true);
  assert.equal(partialIds.includes('b-conduits-earth'), false);

  assert.equal(partialIds.includes('b-ral-heading'), true);
  assert.equal(partialIds.includes('b-ral-obudowa'), true);
  assert.equal(partialIds.includes('b-ral-stolarka'), false);
  assert.equal(partialIds.includes('b-ral-dach'), false);

  // 2. Migration preserves explicit empty strings for colors and '0' for conduits
  const migrated = migrateLegacyOffer(JSON.parse(JSON.stringify(offer)));
  assert.equal(migrated.stations[0].budynek.przepusty_nn, '0');
  assert.equal(migrated.stations[0].budynek.kolor_slusarka, '');
  assert.equal(migrated.stations[0].budynek.kolor_dach, 'brak');

  // 3. Full hiding: all conduits = 0/empty and all colors unselected/brak -> parent headings also hide
  offer.stations[0].budynek.przepusty_sn = '0';
  offer.stations[0].budynek.kolor_obudowa = '';
  const hiddenBlocks = generateDocumentBlocksFromOffer(offer);
  const hiddenList = hiddenBlocks.find((b) => b.sourceKey?.endsWith(':building:list'));
  assert.ok(hiddenList?.items);
  const hiddenIds = hiddenList.items.map((it) => it.id);
  assert.equal(hiddenIds.includes('b-conduits-heading'), false);
  assert.equal(hiddenIds.includes('b-conduits-nn'), false);
  assert.equal(hiddenIds.includes('b-conduits-sn'), false);
  assert.equal(hiddenIds.includes('b-conduits-earth'), false);
  assert.equal(hiddenIds.includes('b-ral-heading'), false);
  assert.equal(hiddenIds.includes('b-ral-obudowa'), false);
  assert.equal(hiddenIds.includes('b-ral-stolarka'), false);
  assert.equal(hiddenIds.includes('b-ral-dach'), false);
});

test('BEK and NZ building headings format dimensions in integer centimeters inside parentheses and auto-update via syncDocumentWithOffer', () => {
  // 1. Meter-to-centimeter conversion (dot, comma, IEEE float edge cases, invalid values)
  assert.equal(parseMetersToCentimeters('2.50'), 250);
  assert.equal(parseMetersToCentimeters('4,20'), 420);
  assert.equal(parseMetersToCentimeters('2.10'), 210);
  assert.equal(parseMetersToCentimeters('2.90'), 290);
  assert.equal(parseMetersToCentimeters('2.55'), 255);
  assert.equal(parseMetersToCentimeters('4,70 m'), 470);
  assert.equal(parseMetersToCentimeters('0'), null);
  assert.equal(parseMetersToCentimeters(''), null);
  assert.equal(parseMetersToCentimeters('abc'), null);

  // 2. Prompt examples for BEK and NZ
  assert.equal(
    formatBuildingHeadingBadge({ typ_budynku: 'BEK', wymiary_dlugosc: '2.50', wymiary_szerokosc: '4.20' }),
    'BEK 250/420'
  );
  assert.equal(
    formatBuildingHeadingBadge({ typ_budynku: 'NZ', wymiary_dlugosc: '2.10', wymiary_szerokosc: '2.90' }),
    'NZ 210/290'
  );
  assert.equal(
    formatBuildingHeadingBadge({ typ_budynku: 'BEK', wymiary_dlugosc: '2,50', wymiary_szerokosc: '4,70' }),
    'BEK 250/470'
  );

  // 3. ZKSN must NOT assume NZ dimensions and keeps "(ZKSN)"
  assert.equal(
    formatBuildingHeadingBadge({ typ_budynku: 'ZKSN', wymiary_dlugosc: '2.10', wymiary_szerokosc: '2.90' }),
    'ZKSN'
  );
  // Missing/invalid dimension falls back cleanly to bare type
  assert.equal(
    formatBuildingHeadingBadge({ typ_budynku: 'BEK', wymiary_dlugosc: '', wymiary_szerokosc: '4.20' }),
    'BEK'
  );

  // 4. End-to-end document sync on length, width, and type changes without manual refresh
  let offer = createDefaultUnifiedOffer('stacja_bek', 'L. Dz. 950/12/26');
  offer.stations[0] = withStationBuildings(offer.stations[0], [
    { ...offer.stations[0].budynek, typ_budynku: 'BEK', wymiary_dlugosc: '2.50', wymiary_szerokosc: '4.20' },
  ]);
  offer = syncDocumentWithOffer(offer).offer;

  const getHeadingTitle = (o: typeof offer) =>
    o.documentState.blocks.find((b) => b.sourceKey?.endsWith(':building:heading'))?.title;

  assert.equal(getHeadingTitle(offer), '01 — OBUDOWA / BUDYNEK STACJI (BEK 250/420)');

  // Change width -> updates automatically
  offer.stations[0] = withStationBuildings(offer.stations[0], [
    { ...offer.stations[0].budynek, wymiary_szerokosc: '4.70' },
  ]);
  offer = syncDocumentWithOffer(offer).offer;
  assert.equal(getHeadingTitle(offer), '01 — OBUDOWA / BUDYNEK STACJI (BEK 250/470)');

  // Change length -> updates automatically
  offer.stations[0] = withStationBuildings(offer.stations[0], [
    { ...offer.stations[0].budynek, wymiary_dlugosc: '2.10', wymiary_szerokosc: '2.90' },
  ]);
  offer = syncDocumentWithOffer(offer).offer;
  assert.equal(getHeadingTitle(offer), '01 — OBUDOWA / BUDYNEK STACJI (BEK 210/290)');

  // Change type from BEK to NZ -> updates automatically
  offer.stations[0] = withStationBuildings(offer.stations[0], [
    { ...offer.stations[0].budynek, typ_budynku: 'NZ' },
  ]);
  offer = syncDocumentWithOffer(offer).offer;
  assert.equal(getHeadingTitle(offer), '01 — OBUDOWA / BUDYNEK STACJI (NZ 210/290)');

  // Multi-building subheadings include dimensions per module while preserving quantities
  offer.stations[0] = withStationBuildings(offer.stations[0], [
    { ...offer.stations[0].budynek, id: 'm1', nazwa: 'Moduł A', typ_budynku: 'NZ', wymiary_dlugosc: '2.10', wymiary_szerokosc: '2.90', ilosc_sztuk: '1' },
    { ...offer.stations[0].budynek, id: 'm2', nazwa: 'Moduł B', typ_budynku: 'BEK', wymiary_dlugosc: '2.50', wymiary_szerokosc: '4.20', ilosc_sztuk: '2' },
  ]);
  offer = syncDocumentWithOffer(offer).offer;
  const b0Heading = offer.documentState.blocks.find((b) => b.sourceKey?.endsWith(':building:0:heading'));
  const b1Heading = offer.documentState.blocks.find((b) => b.sourceKey?.endsWith(':building:1:heading'));
  assert.equal(b0Heading?.title, '01.1 — Moduł A (NZ 210/290)');
  assert.equal(b1Heading?.title, '01.2 — Moduł B (BEK 250/420 · 2 szt.)');

  // Komponenty remains unaffected
  const compOffer = syncDocumentWithOffer(createDefaultUnifiedOffer('komponenty', 'L. Dz. 951/12/26')).offer;
  assert.equal(compOffer.stations[0].budynek.typ_budynku, 'komponenty');
  assert.equal(
    compOffer.documentState.blocks.some((b) => b.sourceKey?.endsWith(':building:heading')),
    false
  );
  assert.equal(
    compOffer.documentState.blocks.find((b) => b.kind === 'station_banner')?.title,
    'OPIS TECHNICZNY DLA POZYCJI 1: KOMPONENTY (ZESTAW KOMPONENTÓW 1)'
  );
});

test('dynamic telemechanics variants manage DOSTAWA OBEJMUJE and DOSTAWA NIE OBEJMUJE without duplicating or losing manual items', async () => {
  const getTexts = (offer: ReturnType<typeof createDefaultUnifiedOffer>) => {
    const blocks = generateDocumentBlocksFromOffer(offer);
    const extras = blocks.find((b) => b.sourceKey?.endsWith(':extras:list'))?.items?.map((i) => i.text) || [];
    const excls = blocks.find((b) => b.sourceKey?.endsWith(':exclusions:list'))?.items?.map((i) => i.text) || [];
    return { extras, excls };
  };

  // Start from fresh NZ offer -> default Variant I (ze sterownikiem)
  let offer = syncDocumentWithOffer(createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 980/12/26')).offer;
  // Clear non-tele defaults and keep explicit manual points in both sections to isolate verification
  offer.stations[0].dodatkowe_elementy = {
    items: [
      { id: 'manual-ext-1', tekst: 'Dostawa stacji na plac budowy' },
      { id: 'auto-tele-ext-1', tekst: TELEMECHANICS_SCOPE_TEXT_CABINET, autoSource: 'telemechanika' },
      { id: 'auto-tele-ext-2', tekst: TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS, autoSource: 'telemechanika' },
      { id: 'manual-ext-2', tekst: 'Ręczny punkt zamawiającego A' },
    ],
    selected: [],
    custom: '',
  };
  offer.stations[0].dostawa_nie_obejmuje = {
    items: [
      { id: 'manual-exc-1', tekst: 'Dostawy i montażu transformatora' },
    ],
    selected: [],
    custom: '',
  };

  // Scenario 1: Szafa ze sterownikiem -> both in DOSTAWA OBEJMUJE, none in NIE OBEJMUJE
  assert.deepEqual(resolveTelemechanicsScopeRule(offer.stations[0]), {
    active: true,
    included: [TELEMECHANICS_SCOPE_TEXT_CABINET, TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS],
    notIncluded: [],
  });
  assert.deepEqual(getTexts(offer), {
    extras: [
      'Dostawa stacji na plac budowy',
      TELEMECHANICS_SCOPE_TEXT_CABINET,
      TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS,
      'Ręczny punkt zamawiającego A',
    ],
    excls: ['Dostawy i montażu transformatora'],
  });

  // Scenario 2: BTC and RTU behave identically to Szafa ze sterownikiem
  for (const variant of [
    'Szafa telemechaniki - ze sterownikiem BTC',
    'Szafa telemechaniki - ze sterownikiem RTU',
  ] as const) {
    offer.stations[0] = updateStationTelemechanics(
      offer.stations[0],
      applyTelemechanicsVariant(offer.stations[0].telemechanika, variant),
      false
    );
    offer = syncDocumentWithOffer(offer).offer;
    assert.deepEqual(getTexts(offer), {
      extras: [
        'Dostawa stacji na plac budowy',
        TELEMECHANICS_SCOPE_TEXT_CABINET,
        TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS,
        'Ręczny punkt zamawiającego A',
      ],
      excls: ['Dostawy i montażu transformatora'],
    });
  }

  // Scenario 3: Szafa bez sterownika -> cabinet included, channel+tests NOT included
  offer.stations[0] = updateStationTelemechanics(
    offer.stations[0],
    applyTelemechanicsVariant(offer.stations[0].telemechanika, 'Szafa telemechaniki - bez sterownika'),
    false
  );
  offer = syncDocumentWithOffer(offer).offer;
  assert.deepEqual(getTexts(offer), {
    extras: [
      'Dostawa stacji na plac budowy',
      TELEMECHANICS_SCOPE_TEXT_CABINET,
      'Ręczny punkt zamawiającego A',
    ],
    excls: [
      'Dostawy i montażu transformatora',
      TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS,
    ],
  });

  // Scenario 4: Rezerwa miejsca -> empty in DOSTAWA OBEJMUJE, reserve + channel tests in NIE OBEJMUJE
  offer.stations[0] = updateStationTelemechanics(
    offer.stations[0],
    applyTelemechanicsVariant(offer.stations[0].telemechanika, 'Szafa telemechaniki - Rezerwa miejsca'),
    false
  );
  offer = syncDocumentWithOffer(offer).offer;
  assert.deepEqual(getTexts(offer), {
    extras: [
      'Dostawa stacji na plac budowy',
      'Ręczny punkt zamawiającego A',
    ],
    excls: [
      'Dostawy i montażu transformatora',
      TELEMECHANICS_SCOPE_TEXT_RESERVE,
      TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS,
    ],
  });

  // Scenario 5: Brak telemechaniki -> no auto points anywhere, manual points intact
  offer.stations[0] = updateStationTelemechanics(
    offer.stations[0],
    { ...offer.stations[0].telemechanika, wlaczone: false },
    true
  );
  offer = syncDocumentWithOffer(offer).offer;
  assert.deepEqual(getTexts(offer), {
    extras: [
      'Dostawa stacji na plac budowy',
      'Ręczny punkt zamawiającego A',
    ],
    excls: ['Dostawy i montażu transformatora'],
  });
  assert.equal(
    offer.documentState.blocks.some((b) => b.sourceKey?.includes(':tele:')),
    false
  );

  // Rapid repeated switching back and forth must never create duplicates or leave stale points
  const cycleOrder = [
    'Szafa telemechaniki - ze sterownikiem RTU',
    'Szafa telemechaniki - Rezerwa miejsca',
    'Szafa telemechaniki - bez sterownika',
    'Szafa telemechaniki - ze sterownikiem BTC',
    'Szafa telemechaniki - bez sterownika',
    'Szafa telemechaniki - Rezerwa miejsca',
    'Szafa telemechaniki - ze sterownikiem',
  ] as const;

  for (const variant of cycleOrder) {
    offer.stations[0] = updateStationTelemechanics(
      offer.stations[0],
      applyTelemechanicsVariant(offer.stations[0].telemechanika, variant),
      false
    );
    offer = syncDocumentWithOffer(offer).offer;
  }
  assert.deepEqual(getTexts(offer), {
    extras: [
      'Dostawa stacji na plac budowy',
      'Ręczny punkt zamawiającego A',
      TELEMECHANICS_SCOPE_TEXT_CABINET,
      TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS,
    ],
    excls: ['Dostawy i montażu transformatora'],
  });

  // Legacy offer upgrade when switching telemechanics replaces old legacy seed strings without leaving duplicates
  const legacyOffer = migrateLegacyOffer({
    id: 'legacy-tele-1',
    offer_type: 'stacja_bek',
    numer_oferty: 'L. Dz. 981/12/26',
    telemechanika: { wlaczone: true, wariant: 'Szafa telemechaniki - ze sterownikiem', sterownik: 'Szafa telemechaniki - ze sterownikiem', sensory: '' },
    dodatkowe_elementy: {
      selected: [
        'Dostawa stacji na plac budowy',
        'Szafa telemechaniki, sensory prądowe i napięciowe',
        'Edycja kanału i testy telemechaniki',
      ],
      custom: 'Zewnętrzny maszt antenowy',
    },
    dostawa_nie_obejmuje: { selected: ['Wykonania otoku uziemiającego'], custom: '' },
  });
  legacyOffer.stations[0] = updateStationTelemechanics(
    legacyOffer.stations[0],
    applyTelemechanicsVariant(legacyOffer.stations[0].telemechanika, 'Szafa telemechaniki - Rezerwa miejsca'),
    false
  );
  const syncedLegacy = syncDocumentWithOffer(legacyOffer).offer;
  assert.deepEqual(getTexts(syncedLegacy), {
    extras: ['Dostawa stacji na plac budowy', 'Zewnętrzny maszt antenowy'],
    excls: [
      'Wykonania otoku uziemiającego',
      TELEMECHANICS_SCOPE_TEXT_RESERVE,
      TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS,
    ],
  });

  // If user manually edits text of an auto item in Detailed Mode, it becomes a manual item and stays preserved across variant switches
  const editedTargetId = getScopeSectionItems(syncedLegacy.stations[0].dostawa_nie_obejmuje).find(
    (i) => i.tekst === TELEMECHANICS_SCOPE_TEXT_RESERVE
  )?.id;
  assert.ok(editedTargetId);
  syncedLegacy.stations[0].dostawa_nie_obejmuje = updateScopeItemText(
    syncedLegacy.stations[0].dostawa_nie_obejmuje,
    editedTargetId,
    'Własna uwaga użytkownika dot. rezerwy'
  );
  syncedLegacy.stations[0] = updateStationTelemechanics(
    syncedLegacy.stations[0],
    { ...syncedLegacy.stations[0].telemechanika, wlaczone: false },
    true
  );
  assert.deepEqual(getTexts(syncDocumentWithOffer(syncedLegacy).offer).excls, [
    'Wykonania otoku uziemiającego',
    'Własna uwaga użytkownika dot. rezerwy',
  ]);
  // Re-enabling Rezerwa after manual edit must assign fresh non-colliding IDs to newly generated auto items
  syncedLegacy.stations[0] = updateStationTelemechanics(
    syncedLegacy.stations[0],
    applyTelemechanicsVariant(syncedLegacy.stations[0].telemechanika, 'Szafa telemechaniki - Rezerwa miejsca'),
    false
  );
  const reenabledExclItems = getScopeSectionItems(syncedLegacy.stations[0].dostawa_nie_obejmuje);
  const exclIds = reenabledExclItems.map((i) => i.id);
  assert.equal(new Set(exclIds).size, exclIds.length);
  assert.deepEqual(
    reenabledExclItems.map((i) => i.tekst),
    [
      'Wykonania otoku uziemiającego',
      'Własna uwaga użytkownika dot. rezerwy',
      TELEMECHANICS_SCOPE_TEXT_RESERVE,
      TELEMECHANICS_SCOPE_TEXT_CHANNEL_TESTS,
    ]
  );

  // Persistence roundtrip + DOCX & PDF generation
  const reopened = migrateLegacyOffer(JSON.parse(JSON.stringify(offer)));
  assert.deepEqual(getTexts(reopened), getTexts(offer));
  assert.ok(buildDocxDocument(syncDocumentWithOffer(reopened).offer));
  const pdf = await buildOfferPdf(syncDocumentWithOffer(reopened).offer);
  assert.ok(pdf.pageCount >= 1);
});

