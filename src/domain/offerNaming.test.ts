/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getOfferDisplayName,
  hasExplicitOfferName,
  normalizeOfferName,
  validateOfferName,
} from './offerNaming';
import { createDefaultUnifiedOffer, migrateLegacyOffer } from './migration';
import { generateDocumentBlocksFromOffer } from './documentGenerator';

test('normalizeOfferName trims whitespace and maps blank strings to undefined', () => {
  assert.equal(normalizeOfferName('  BEK 300/400  '), 'BEK 300/400');
  assert.equal(normalizeOfferName('   '), undefined);
  assert.equal(normalizeOfferName(''), undefined);
  assert.equal(normalizeOfferName(null), undefined);
  assert.equal(normalizeOfferName(123), undefined);
});

test('validateOfferName rejects empty or whitespace-only input', () => {
  assert.deepEqual(validateOfferName(''), {
    ok: false,
    error: 'Nazwa oferty jest wymagana i nie może być pusta.',
  });
  assert.deepEqual(validateOfferName('    \t  '), {
    ok: false,
    error: 'Nazwa oferty jest wymagana i nie może być pusta.',
  });
  assert.deepEqual(validateOfferName('  POST 3333 Wincentów  '), {
    ok: true,
    value: 'POST 3333 Wincentów',
  });
});

test('getOfferDisplayName prioritizes offerName and never uses dot_tekst as fallback', () => {
  assert.equal(
    getOfferDisplayName({
      offerName: 'Wincentów',
      klient_nazwa: 'Klient ABC',
      numer_oferty: 'L. Dz. 10/01/26',
    }),
    'Wincentów'
  );

  // Legacy offer without offerName falls back safely to client name or offer number
  assert.equal(
    getOfferDisplayName({
      offerName: undefined,
      klient_nazwa: 'ELEKTRO-SILVER Sp. z o.o.',
      numer_oferty: 'L. Dz. 154/06/26',
    }),
    'ELEKTRO-SILVER Sp. z o.o.'
  );

  assert.equal(
    getOfferDisplayName({
      offerName: '   ',
      klient_nazwa: '',
      numer_oferty: 'L. Dz. 154/06/26',
    }),
    'L. Dz. 154/06/26'
  );

  const legacyOfferWithDot = migrateLegacyOffer({
    id: 'legacy-1',
    numer_oferty: 'L. Dz. 154/06/26',
    klient_nazwa: '',
    dot_tekst: 'Dot. dostawy stacji transformatorowej do POST 999',
  });
  assert.equal(hasExplicitOfferName(legacyOfferWithDot), false);
  assert.equal(getOfferDisplayName(legacyOfferWithDot), 'L. Dz. 154/06/26');
  assert.equal(
    legacyOfferWithDot.dot_tekst,
    'Dot. dostawy stacji transformatorowej do POST 999'
  );
});

test('migrateLegacyOffer preserves offerName without affecting new default offers', () => {
  const migratedNamed = migrateLegacyOffer({
    id: 'offer-named',
    offerName: '  POST 3333 Wincentów ',
    dot_tekst: 'Dot. formalnego przedmiotu',
  });
  assert.equal(migratedNamed.offerName, 'POST 3333 Wincentów');
  assert.equal(migratedNamed.dot_tekst, 'Dot. formalnego przedmiotu');
  assert.equal(hasExplicitOfferName(migratedNamed), true);

  const freshOffer = createDefaultUnifiedOffer('stacja_nz');
  assert.equal(freshOffer.offerName, undefined);
  assert.equal(hasExplicitOfferName(freshOffer), false);
});

test('createDefaultUnifiedOffer from a saved template does not inherit template offerName', () => {
  const tpl = migrateLegacyOffer({
    id: 'tpl-1',
    offerName: 'Stara nazwa szablonu',
    numer_oferty: 'L. Dz. 10/01/26',
  });
  const created = createDefaultUnifiedOffer('stacja_nz', undefined, tpl);
  assert.equal(created.offerName, undefined);
  assert.equal(hasExplicitOfferName(created), false);
});

test('changing offerName does not change generated document blocks or dot_tekst', () => {
  const offerA = createDefaultUnifiedOffer('stacja_nz');
  offerA.dot_tekst = 'Dot. dostawy stacji NZ dla Inwestora X';
  offerA.offerName = 'Nazwa robocza 1';

  const offerB = {
    ...offerA,
    offerName: 'Zupełnie inna nazwa oferty 2',
  };

  const blocksA = generateDocumentBlocksFromOffer(offerA).map(({ id, ...rest }) => rest);
  const blocksB = generateDocumentBlocksFromOffer(offerB).map(({ id, ...rest }) => rest);

  assert.deepEqual(blocksA, blocksB);
  assert.equal(offerB.dot_tekst, 'Dot. dostawy stacji NZ dla Inwestora X');
});
