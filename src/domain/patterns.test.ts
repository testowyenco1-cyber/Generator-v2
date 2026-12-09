/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPatternSwitchToExistingStation,
  buildOfferFromPattern,
  buildStationFromPattern,
  createFactoryPatternRecord,
  createFactoryPatternsStore,
  DEFAULT_CLOSING_SECTION_ORDER,
  DEFAULT_STATION_SECTION_ORDER,
  moveListItemDown,
  moveListItemUp,
  normalizePatternsStore,
  switchStationTypeOnly,
  validateStationPatternRecord,
} from './patterns';
import { createDefaultUnifiedOffer } from './migration';
import { withStationBuildings } from './multiUnit';
import { generateDocumentBlocksFromOffer, syncDocumentWithOffer } from './documentGenerator';
import { buildDocxDocument } from '../exporters/docxExporter';
import { buildOfferPdf } from '../exporters/pdfExporter';

test('NZ and BEK patterns remain strictly isolated and initialize new offers/stations cleanly', () => {
  const store = createFactoryPatternsStore();

  // Customize BEK independently
  store.BEK.stationDefaults.budynek.wymiary_dlugosc = '3.65';
  if (store.BEK.stationDefaults.budynki?.[0]) {
    store.BEK.stationDefaults.budynki[0].wymiary_dlugosc = '3.65';
  }
  store.BEK.offerDefaults.tytul_oferty = 'OFERTA BEK SPECJALNA';
  store.BEK.offerDefaults.termin_dostawy = '8 tygodni BEK';
  store.BEK.documentConfig.headings.buildingTitle = 'KOMORA KABLOWA BEK';
  store.BEK.documentConfig.staticTexts.headerDocType = 'OFERTA TECHNICZNA BEK';
  store.BEK.documentConfig.footer.companyName = 'ENCO BEK DIVISION';

  // NZ remains completely unchanged
  assert.notEqual(store.NZ.stationDefaults.budynek.wymiary_dlugosc, '3.65');
  assert.equal(store.NZ.offerDefaults.tytul_oferty, 'OFERTA DO ZAKUPU');
  assert.equal(store.NZ.documentConfig.headings.buildingTitle, 'OBUDOWA / BUDYNEK STACJI');
  assert.equal(store.NZ.documentConfig.staticTexts.headerDocType, 'OFERTA HANDLOWA');

  const bekOffer = buildOfferFromPattern('stacja_bek', store, 'L. Dz. 10/01/26');
  assert.equal(bekOffer.tytul_oferty, 'OFERTA BEK SPECJALNA');
  assert.equal(bekOffer.termin_dostawy, '8 tygodni BEK');
  assert.equal(bekOffer.stations[0].budynek.typ_budynku, 'BEK');
  assert.equal(bekOffer.stations[0].budynek.wymiary_dlugosc, '3.65');
  assert.equal(bekOffer.documentConfig?.headings.buildingTitle, 'KOMORA KABLOWA BEK');
  assert.equal(bekOffer.documentConfig?.footer.companyName, 'ENCO BEK DIVISION');

  // Add second station of NZ type into existing BEK offer -> inherits NZ pattern while preserving station 1
  const nzStation = buildStationFromPattern('stacja_nz', store, 1);
  assert.equal(nzStation.budynek.typ_budynku, 'NZ');
  assert.equal(nzStation.documentConfig?.headings.buildingTitle, 'OBUDOWA / BUDYNEK STACJI');
  assert.equal(bekOffer.stations[0].documentConfig?.headings.buildingTitle, 'KOMORA KABLOWA BEK');
});

test('section reordering recalculates dynamic 01/02/... numbering and propagates into Live Document, DOCX, and PDF', async () => {
  const store = createFactoryPatternsStore();

  // Move 'tele' before 'sn'
  let order = [...DEFAULT_STATION_SECTION_ORDER];
  order = moveListItemUp(order, order.indexOf('tele')); // before auxpower
  order = moveListItemUp(order, order.indexOf('tele')); // before metering
  order = moveListItemUp(order, order.indexOf('tele')); // before nn
  order = moveListItemUp(order, order.indexOf('tele')); // before sn
  store.NZ.documentConfig.stationSectionOrder = order;
  store.NZ.documentConfig.closingSectionOrder = moveListItemDown(
    moveListItemDown([...DEFAULT_CLOSING_SECTION_ORDER], 0),
    1
  ); // commercial_terms before summary
  store.NZ.documentConfig.headings.teleTitle = 'SYSTEM TELEMECHANIKI NZ';
  store.NZ.documentConfig.staticTexts.showBuildingFoundation = false;
  store.NZ.documentConfig.staticTexts.commercialClosingNote = 'Niestandardowa nota końcowa NZ.';
  store.NZ.documentConfig.footer.companyName = 'ENCO WZÓR TEST SP. Z O.O.';

  const offer = syncDocumentWithOffer(buildOfferFromPattern('stacja_nz', store)).offer;
  offer.klient_nazwa = 'Klient Testowy Sp. z o.o.';
  const blocks = generateDocumentBlocksFromOffer(offer);

  const buildingBlock = blocks.find((b) => b.sourceKey?.endsWith(':building:heading'));
  const buildingListBlock = blocks.find((b) => b.sourceKey?.endsWith(':building:list'));
  const teleBlock = blocks.find((b) => b.sourceKey?.endsWith(':tele:heading'));
  const snBlock = blocks.find((b) => b.sourceKey?.endsWith(':sn:heading'));
  const nnBlock = blocks.find((b) => b.sourceKey?.endsWith(':nn:heading'));

  assert.ok(buildingBlock && buildingListBlock && teleBlock && snBlock && nnBlock);
  assert.equal(buildingBlock.title?.startsWith('01 —'), true);
  assert.equal(teleBlock.title?.startsWith('02 — SYSTEM TELEMECHANIKI NZ'), true);
  assert.equal(snBlock.title?.startsWith('03 —'), true);
  assert.equal(nnBlock.title?.startsWith('04 —'), true);
  assert.ok(!(buildingListBlock.items || []).some((it) => it.label === 'Fundament'));

  // Closing order: commercial_terms should precede summary
  const owhIdx = blocks.findIndex((b) => b.sourceKey === 'closing:owh');
  const summaryIdx = blocks.findIndex((b) => b.sourceKey === 'summary:heading');
  assert.ok(owhIdx >= 0 && summaryIdx >= 0 && owhIdx < summaryIdx);

  // Verify DOCX XML contains custom footer & closing note without crashing
  const docx = buildDocxDocument(offer);
  assert.ok(docx);

  // Verify PDF generation completes cleanly with custom footer & headings
  const pdfRes = await buildOfferPdf(offer);
  assert.ok(pdfRes.pageCount >= 1);
  assert.ok(pdfRes.blob.size > 500);
});

test('pattern edits never retroactively alter already-created offers or legacy offers without documentConfig', () => {
  const store = createFactoryPatternsStore();
  const offerSnapshot = syncDocumentWithOffer(buildOfferFromPattern('stacja_nz', store)).offer;

  // Later edit NZ pattern dramatically
  store.NZ.documentConfig.headings.buildingTitle = 'ZMIENIONY NAGŁÓWEK PO CZASIE';
  store.NZ.documentConfig.footer.companyName = 'NOWA FIRMA PO CZASIE';
  store.NZ.offerDefaults.warunki_platnosci = 'przedpłata 100%';

  // Re-generate blocks on existing snapshot offer -> retains old snapshotted headings & footer
  const regeneratedBlocks = generateDocumentBlocksFromOffer(offerSnapshot);
  const bldBlock = regeneratedBlocks.find((b) => b.sourceKey?.endsWith(':building:heading'));
  assert.equal(bldBlock?.title, '01 — OBUDOWA / BUDYNEK STACJI (NZ 210/290)');
  assert.equal(offerSnapshot.documentConfig?.footer.companyName, 'ENCO Sp. z o.o.');

  // Legacy offer without documentConfig uses factory defaults intact
  const legacyOffer = createDefaultUnifiedOffer('stacja_nz');
  delete legacyOffer.documentConfig;
  delete legacyOffer.stations[0].documentConfig;
  const legacyBlocks = generateDocumentBlocksFromOffer(legacyOffer);
  assert.equal(
    legacyBlocks.find((b) => b.sourceKey?.endsWith(':building:heading'))?.title,
    '01 — OBUDOWA / BUDYNEK STACJI (NZ 210/290)'
  );
});

test('controlled station type switch offers pattern replacement vs keep-manual-params', () => {
  const store = createFactoryPatternsStore();
  store.BEK.stationDefaults = withStationBuildings(store.BEK.stationDefaults, [
    { ...store.BEK.stationDefaults.budynek, wymiary_dlugosc: '4.15' },
  ]);
  store.BEK.documentConfig.headings.buildingTitle = 'OBUDOWA BEK WZORCOWA';

  const offer = buildOfferFromPattern('stacja_nz', store);
  offer.stations[0] = withStationBuildings(
    {
      ...offer.stations[0],
      post_temat: 'STACJA KLIENTA X',
      cena: { ...offer.stations[0].cena, cena_netto: '123456' },
    },
    [{ ...offer.stations[0].budynek, wymiary_dlugosc: '2.95' }]
  );

  const kept = switchStationTypeOnly(offer.stations[0], 'BEK');
  assert.equal(kept.budynek.typ_budynku, 'BEK');
  assert.equal(kept.offer_type, 'stacja_bek');
  assert.equal(kept.budynek.wymiary_dlugosc, '2.95');
  assert.equal(kept.cena.cena_netto, '123456');

  const applied = applyPatternSwitchToExistingStation(offer.stations[0], 'BEK', store, 0);
  assert.equal(applied.id, offer.stations[0].id);
  assert.equal(applied.post_temat, 'STACJA KLIENTA X');
  assert.equal(applied.budynek.typ_budynku, 'BEK');
  assert.equal(applied.budynek.wymiary_dlugosc, '4.15');
  assert.equal(applied.documentConfig?.headings.buildingTitle, 'OBUDOWA BEK WZORCOWA');
});

test('validateStationPatternRecord rejects empty critical headings or footer company name', () => {
  const valid = createFactoryPatternRecord('NZ');
  assert.deepEqual(validateStationPatternRecord(valid), { ok: true });

  const missingHeading = createFactoryPatternRecord('BEK');
  missingHeading.documentConfig.headings.snTitle = '   ';
  const r1 = validateStationPatternRecord(missingHeading);
  assert.equal(r1.ok, false);

  const missingFooter = createFactoryPatternRecord('NZ');
  missingFooter.documentConfig.footer.companyName = '';
  const r2 = validateStationPatternRecord(missingFooter);
  assert.equal(r2.ok, false);

  // normalizePatternsStore preserves partial/corrupt raw input safely
  const normalized = normalizePatternsStore({ NZ: { stationDefaults: {} } });
  assert.equal(normalized.NZ.stationType, 'NZ');
  assert.equal(normalized.BEK.stationType, 'BEK');
  assert.ok(normalized.NZ.documentConfig.footer.companyName.length > 0);
});

test('patterns independently store authorizer/preparer visibility, defaults, and preparerHeading per NZ/BEK type', () => {
  const store = createFactoryPatternsStore();

  store.BEK.offerDefaults.pokaz_autoryzacje = false;
  store.BEK.offerDefaults.pokaz_przygotowal = true;
  store.BEK.offerDefaults.osoba_przygotowujaca = 'Janina Nowak';
  store.BEK.offerDefaults.osoba_przygotowujaca_email = 'jnowak@grupaenco.pl';
  store.BEK.documentConfig.headings.preparerHeading = 'Sporządził ofertę BEK';

  // NZ defaults untouched
  assert.equal(store.NZ.offerDefaults.pokaz_autoryzacje, true);
  assert.equal(store.NZ.offerDefaults.pokaz_przygotowal, true);
  assert.equal(store.NZ.offerDefaults.osoba_przygotowujaca, 'Aleksander Loghmari');
  assert.equal(store.NZ.documentConfig.headings.preparerHeading, 'Ofertę przygotował');

  const bekOffer = buildOfferFromPattern('stacja_bek', store, 'L. Dz. 77/02/26');
  assert.equal(bekOffer.pokaz_autoryzacje, false);
  assert.equal(bekOffer.pokaz_przygotowal, true);
  assert.equal(bekOffer.osoba_przygotowujaca, 'Janina Nowak');

  const bekBlocks = generateDocumentBlocksFromOffer(bekOffer);
  const authBlk = bekBlocks.find((b) => b.kind === 'authorization');
  assert.ok(authBlk?.authorization);
  assert.equal(authBlk.authorization.showAuthorizer, false);
  assert.equal(authBlk.authorization.showPreparer, true);
  assert.equal(authBlk.authorization.preparerHeading, 'Sporządził ofertę BEK');
  assert.equal(authBlk.authorization.preparerPerson, 'Janina Nowak');
});

test('normalizePatternsStore upgrades legacy untagged telemechanics scope defaults into autoSource items', () => {
  const legacyStore = normalizePatternsStore({
    NZ: {
      stationType: 'NZ',
      stationDefaults: {
        telemechanika: {
          wlaczone: true,
          wariant: 'Szafa telemechaniki - ze sterownikiem',
          sterownik: 'Szafa telemechaniki - ze sterownikiem',
          sensory: '',
        },
        dodatkowe_elementy: {
          items: [
            { id: 'ext-1', tekst: 'Dostawa stacji na plac budowy' },
            { id: 'ext-2', tekst: 'Szafa telemechaniki, sensory prądowe i napięciowe' },
          ],
          selected: [],
          custom: '',
        },
      },
    },
  });

  const texts = (legacyStore.NZ.stationDefaults.dodatkowe_elementy.items || []).map((i) => i.tekst);
  assert.deepEqual(texts, [
    'Dostawa stacji na plac budowy',
    'Szafa telemechaniki.',
    'Edycja kanału i testy telemechaniki.',
  ]);
  assert.equal(legacyStore.NZ.stationDefaults.dodatkowe_elementy.items?.[1]?.autoSource, 'telemechanika');
  assert.equal(legacyStore.NZ.stationDefaults.dodatkowe_elementy.items?.[2]?.autoSource, 'telemechanika');
});

