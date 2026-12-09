/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isZksnType,
  resolveBuildingTypeForObject,
  resolveCanonicalObjectKind,
  resolveDefaultPatternKeyForObjectType,
  resolveOfferTypeForObject,
} from './objectTypes';
import {
  applyPatternSwitchToExistingStation,
  buildOfferFromPattern,
  buildPreviewOfferForPattern,
  buildStationFromPattern,
  createFactoryPatternRecord,
  createFactoryPatternsStore,
  normalizePatternsStore,
  resolvePatternType,
  switchStationTypeOnly,
  validateStationPatternRecord,
} from './patterns';
import { createDefaultStation, migrateLegacyOffer } from './migration';
import { Packer } from 'docx';
import { generateDocumentBlocksFromOffer } from './documentGenerator';
import { buildDocxDocument } from '../exporters/docxExporter';
import { buildOfferPdf } from '../exporters/pdfExporter';
import {
  instantiateStationFromFavorite,
  resolveStationFavoriteGroup,
  sanitizeStationForFavorite,
  sortFavoritesList,
} from './favorites';

test('ZKSN is recognized as an independent object type with its own ZKSN pattern key', () => {
  assert.equal(isZksnType('zksn'), true);
  assert.equal(isZksnType('ZKSN'), true);
  assert.equal(isZksnType('stacja_nz'), false);
  assert.equal(isZksnType('stacja_bek'), false);

  assert.equal(resolveCanonicalObjectKind('zksn'), 'ZKSN');
  assert.equal(resolveOfferTypeForObject('ZKSN'), 'zksn');
  assert.equal(resolveBuildingTypeForObject('zksn'), 'ZKSN');

  assert.equal(resolveDefaultPatternKeyForObjectType('zksn'), 'ZKSN');
  assert.equal(resolvePatternType('zksn'), 'ZKSN');
  assert.equal(resolvePatternType('ZKSN'), 'ZKSN');
  assert.equal(resolvePatternType('stacja_nz'), 'NZ');
  assert.equal(resolvePatternType('stacja_bek'), 'BEK');
  assert.equal(resolvePatternType('komponenty'), null);
});

test('buildOfferFromPattern("zksn") uses dedicated patterns.ZKSN independently of NZ and BEK', () => {
  const patterns = createFactoryPatternsStore();
  patterns.ZKSN.documentConfig.headings.buildingTitle = 'OBUDOWA ZŁĄCZA ZKSN';
  patterns.ZKSN.documentConfig.footer.companyName = 'ENCO ZKSN SP. Z O.O.';
  patterns.ZKSN.stationDefaults.post_temat = 'ZKSN-WZOR-01';
  patterns.NZ.documentConfig.headings.buildingTitle = 'TYLKO NZ NAGŁÓWEK';
  patterns.BEK.documentConfig.headings.buildingTitle = 'TYLKO BEK NAGŁÓWEK';

  const offer = buildOfferFromPattern('zksn', patterns, 'L. Dz. 500/12/26');

  assert.equal(offer.offer_type, 'zksn');
  assert.equal(offer.stations.length, 1);
  assert.equal(offer.stations[0].offer_type, 'zksn');
  assert.equal(offer.stations[0].budynek.typ_budynku, 'ZKSN');
  assert.equal(offer.stations[0].post_temat, 'ZKSN-WZOR-01');

  // Uses ZKSN pattern config, NOT NZ or BEK
  assert.equal(offer.documentConfig?.headings.buildingTitle, 'OBUDOWA ZŁĄCZA ZKSN');
  assert.equal(offer.documentConfig?.footer.companyName, 'ENCO ZKSN SP. Z O.O.');
  assert.equal(
    offer.stations[0].documentConfig?.headings.buildingTitle,
    'OBUDOWA ZŁĄCZA ZKSN'
  );
  // NZ and BEK patterns remain untouched
  assert.equal(patterns.NZ.stationDefaults.offer_type, 'stacja_nz');
  assert.equal(patterns.NZ.stationDefaults.budynek.typ_budynku, 'NZ');
  assert.equal(patterns.NZ.documentConfig.headings.buildingTitle, 'TYLKO NZ NAGŁÓWEK');
  assert.equal(patterns.BEK.documentConfig.headings.buildingTitle, 'TYLKO BEK NAGŁÓWEK');
});

test('ZKSN pattern validation, preview generation, type switch, and legacy store migration work cleanly', () => {
  const factoryZksn = createFactoryPatternRecord('ZKSN');
  assert.equal(factoryZksn.stationType, 'ZKSN');
  assert.equal(factoryZksn.stationDefaults.offer_type, 'zksn');
  assert.equal(factoryZksn.stationDefaults.budynek.typ_budynku, 'ZKSN');
  assert.equal(factoryZksn.stationDefaults.post_temat, 'ZKSN-1');
  assert.deepEqual(validateStationPatternRecord(factoryZksn), { ok: true });

  factoryZksn.documentConfig.headings.buildingTitle = 'KOMORA ZŁĄCZOWA ZKSN';
  const preview = buildPreviewOfferForPattern(factoryZksn);
  assert.equal(preview.offer_type, 'zksn');
  assert.equal(preview.stations[0].budynek.typ_budynku, 'ZKSN');
  assert.equal(preview.documentConfig?.headings.buildingTitle, 'KOMORA ZŁĄCZOWA ZKSN');

  // Legacy store without ZKSN key seeds ZKSN from NZ while keeping ZKSN identity
  const legacyRaw = {
    NZ: {
      ...createFactoryPatternRecord('NZ'),
      documentConfig: {
        ...createFactoryPatternRecord('NZ').documentConfig,
        footer: {
          ...createFactoryPatternRecord('NZ').documentConfig.footer,
          companyName: 'LEGACY NZ BASE',
        },
      },
    },
    BEK: createFactoryPatternRecord('BEK'),
  };
  const migratedStore = normalizePatternsStore(legacyRaw);
  assert.equal(migratedStore.ZKSN.stationType, 'ZKSN');
  assert.equal(migratedStore.ZKSN.stationDefaults.offer_type, 'zksn');
  assert.equal(migratedStore.ZKSN.stationDefaults.budynek.typ_budynku, 'ZKSN');
  assert.equal(migratedStore.ZKSN.stationDefaults.post_temat, 'ZKSN-1');
  assert.equal(migratedStore.ZKSN.documentConfig.footer.companyName, 'LEGACY NZ BASE');

  // Switching an existing BEK station to ZKSN applies patterns.ZKSN when requested
  migratedStore.ZKSN.documentConfig.headings.buildingTitle = 'DEDYKOWANY ZKSN';
  const switched = applyPatternSwitchToExistingStation(
    createDefaultStation('stacja_bek', 0, 'MOJE-ZKSN'),
    'ZKSN',
    migratedStore,
    0,
    'ZKSN'
  );
  assert.equal(switched.offer_type, 'zksn');
  assert.equal(switched.budynek.typ_budynku, 'ZKSN');
  assert.equal(switched.post_temat, 'MOJE-ZKSN');
  assert.equal(switched.documentConfig?.headings.buildingTitle, 'DEDYKOWANY ZKSN');
});

test('ZKSN station can be added to a mixed offer and generates/exports PDF & DOCX cleanly', async () => {
  const patterns = createFactoryPatternsStore();
  const offer = buildOfferFromPattern('stacja_nz', patterns, 'L. Dz. 501/12/26');
  const bekStation = buildStationFromPattern('stacja_bek', patterns, 1);
  const zksnStation = buildStationFromPattern('zksn', patterns, 2);
  const compStation = createDefaultStation('komponenty', 3);

  offer.stations = [offer.stations[0], bekStation, zksnStation, compStation];
  offer.stations[2].cena.cena_netto = '45000';

  assert.equal(zksnStation.offer_type, 'zksn');
  assert.equal(zksnStation.budynek.typ_budynku, 'ZKSN');
  assert.equal(zksnStation.post_temat, 'ZKSN-3');

  const blocks = generateDocumentBlocksFromOffer(offer);
  assert.ok(
    blocks.some(
      (b) => b.kind === 'station_banner' && b.title?.includes('POZYCJI 3: ZKSN')
    )
  );
  assert.ok(
    blocks.some(
      (b) => b.kind === 'heading' && b.title?.includes('(ZKSN)')
    )
  );

  // Migration / persistence roundtrip preserves ZKSN independently
  const persisted = migrateLegacyOffer(JSON.parse(JSON.stringify(offer)));
  assert.equal(persisted.stations[2].offer_type, 'zksn');
  assert.equal(persisted.stations[2].budynek.typ_budynku, 'ZKSN');

  // PDF and DOCX export succeed cleanly
  const pdfResult = await buildOfferPdf(persisted);
  assert.ok(pdfResult.pageCount >= 1);
  assert.ok(pdfResult.blob.size > 1000);

  const docxDoc = buildDocxDocument(persisted);
  const docxBuffer = await Packer.toBuffer(docxDoc);
  assert.ok(docxBuffer.byteLength > 2000);
});

test('switchStationTypeOnly preserves ZKSN offer_type and building type', () => {
  const base = createDefaultStation('stacja_nz', 0, 'OBIEKT-1');
  const switchedToZksn = switchStationTypeOnly(base, 'ZKSN');
  assert.equal(switchedToZksn.offer_type, 'zksn');
  assert.equal(switchedToZksn.budynek.typ_budynku, 'ZKSN');
});

test('buildOfferFromPattern("zksn") temporarily uses NZ pattern when patterns.ZKSN is missing while keeping ZKSN identity', () => {
  const nzPattern = createFactoryPatternRecord('NZ');
  nzPattern.documentConfig.headings.snTitle = 'ROZDZIELNICA SN TYMCZASOWA BAZA NZ';
  nzPattern.offerDefaults.termin_dostawy = '8 tygodni (baza NZ)';
  const partialStore = {
    NZ: nzPattern,
    BEK: createFactoryPatternRecord('BEK'),
  } as any;

  const offer = buildOfferFromPattern('zksn', partialStore, 'L. Dz. 610/12/26');
  assert.equal(offer.offer_type, 'zksn');
  assert.equal(offer.stations[0].offer_type, 'zksn');
  assert.equal(offer.stations[0].budynek.typ_budynku, 'ZKSN');
  assert.equal(offer.stations[0].post_temat, 'ZKSN-1');
  assert.equal(offer.termin_dostawy, '8 tygodni (baza NZ)');
  assert.equal(offer.documentConfig?.headings.snTitle, 'ROZDZIELNICA SN TYMCZASOWA BAZA NZ');
});

test('favorites preserve ZKSN identity independently of NZ and BEK', () => {
  const zksnStation = createDefaultStation('zksn', 0, 'ZKSN-1');
  assert.equal(resolveStationFavoriteGroup(zksnStation), 'ZKSN');

  const sanitized = sanitizeStationForFavorite(zksnStation, 'ZKSN');
  assert.equal(sanitized.offer_type, 'zksn');
  assert.equal(sanitized.budynek.typ_budynku, 'ZKSN');

  const favZksn = {
    id: 'fav-zksn-1',
    name: 'ZKSN Standard',
    stationType: 'ZKSN' as const,
    isDefault: false,
    station: sanitized,
  };
  const instantiated = instantiateStationFromFavorite(favZksn, 2);
  assert.equal(instantiated.offer_type, 'zksn');
  assert.equal(instantiated.budynek.typ_budynku, 'ZKSN');
  assert.equal(instantiated.post_temat, 'ZKSN-3');

  const sorted = sortFavoritesList([
    favZksn,
    { id: 'fav-bek', name: 'BEK 1', stationType: 'BEK', isDefault: false, station: createDefaultStation('stacja_bek') },
    { id: 'fav-nz', name: 'NZ 1', stationType: 'NZ', isDefault: false, station: createDefaultStation('stacja_nz') },
  ]);
  assert.deepEqual(
    sorted.map((f) => f.stationType),
    ['NZ', 'BEK', 'ZKSN']
  );
});
