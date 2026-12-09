/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultStation } from './migration';
import { DEFAULT_AUXILIARY_POWER_DESCRIPTION } from './types';
import {
  addCustomScopeItem,
  getTableBuildingTypeOptions,
  removeCustomScopeItem,
  resolveTableBuildingTypeSelectValue,
  splitScopeCustomAndStandard,
  toggleStationAuxPower,
  updateCustomScopeItem,
} from './tableHelpers';

test('getTableBuildingTypeOptions reads dictionary values and preserves custom/komponenty values', () => {
  const opts = getTableBuildingTypeOptions(
    ['NZ', 'BEK', 'ZKSN', 'OBUDOWA', 'KOMPONENTY', 'SPECJALNA'],
    'NIESTANDARD'
  );
  assert.deepEqual(
    opts.map((o) => o.value),
    ['NZ', 'BEK', 'ZKSN', 'OBUDOWA', 'komponenty', 'SPECJALNA', 'NIESTANDARD']
  );
  assert.equal(opts.find((o) => o.value === 'komponenty')?.label, 'Komponenty');

  assert.equal(resolveTableBuildingTypeSelectValue('KOMPONENTY', false), 'komponenty');
  assert.equal(resolveTableBuildingTypeSelectValue('NZ', true), 'komponenty');
  assert.equal(resolveTableBuildingTypeSelectValue('BEK', false), 'BEK');
});

test('toggleStationAuxPower toggles wlaczone and preserves custom or default description', () => {
  const base = createDefaultStation('stacja_nz', 0, 'ST-AUX');
  base.potrzeby_wlasne = { wlaczone: false, opis: '' };

  const turnedOn = toggleStationAuxPower(base, true);
  assert.equal(turnedOn.potrzeby_wlasne?.wlaczone, true);
  assert.equal(turnedOn.potrzeby_wlasne?.opis, DEFAULT_AUXILIARY_POWER_DESCRIPTION);

  turnedOn.potrzeby_wlasne!.opis = 'Własny opis RPW 400V';
  const turnedOff = toggleStationAuxPower(turnedOn, false);
  assert.equal(turnedOff.potrzeby_wlasne?.wlaczone, false);
  assert.equal(turnedOff.potrzeby_wlasne?.opis, 'Własny opis RPW 400V');

  const backOn = toggleStationAuxPower(turnedOff, true);
  assert.equal(backOn.potrzeby_wlasne?.wlaczone, true);
  assert.equal(backOn.potrzeby_wlasne?.opis, 'Własny opis RPW 400V');
});

test('splitScopeCustomAndStandard separates standard dictionary items from custom points without losing standard ones', () => {
  const dict = [
    'Dostawa stacji na plac budowy',
    'Podkładki antywibracyjne pod transformator (1 kpl.)',
  ];

  const section = {
    items: [
      { id: 'ext-1', tekst: 'Dostawa stacji na plac budowy' },
      { id: 'ext-2', tekst: 'Podkładki antywibracyjne pod transformator (1 kpl.)' },
      { id: 'ext-3', tekst: 'Niestandardowy komin wentylacyjny' },
    ],
    selected: [],
    custom: '',
  };

  const split = splitScopeCustomAndStandard(section, dict, 'ext');
  assert.equal(split.standardCount, 2);
  assert.equal(split.customItems.length, 1);
  assert.equal(split.customItems[0].tekst, 'Niestandardowy komin wentylacyjny');

  const added = addCustomScopeItem(section, 'ext-4', 'Czujnik otwarcia drzwi', 'ext');
  const updated = updateCustomScopeItem(added, 'ext-3', 'Zmodyfikowany komin', 'ext');
  const removed = removeCustomScopeItem(updated, 'ext-4', 'ext');

  const afterSplit = splitScopeCustomAndStandard(removed, dict, 'ext');
  assert.equal(afterSplit.standardCount, 2);
  assert.equal(afterSplit.customItems.length, 1);
  assert.equal(afterSplit.customItems[0].tekst, 'Zmodyfikowany komin');
  assert.equal(removed.items?.length, 3);
});

test('splitScopeCustomAndStandard keeps auto-managed telemechanics items out of customItems', () => {
  const section = {
    items: [
      { id: 'auto-tele-ext-1', tekst: 'Szafa telemechaniki.', autoSource: 'telemechanika' as const },
      { id: 'auto-tele-ext-2', tekst: 'Edycja kanału i testy telemechaniki.', autoSource: 'telemechanika' as const },
      { id: 'ext-user-1', tekst: 'Niestandardowy element ręczny' },
    ],
    selected: [],
    custom: '',
  };

  const split = splitScopeCustomAndStandard(section, [], 'ext');
  assert.equal(split.standardCount, 2);
  assert.equal(split.customItems.length, 1);
  assert.equal(split.customItems[0].tekst, 'Niestandardowy element ręczny');
});
