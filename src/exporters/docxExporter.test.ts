/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { Packer } from 'docx';
import { buildDocxDocument } from './docxExporter';
import { createDefaultUnifiedOffer } from '../domain/migration';
import { syncDocumentWithOffer } from '../domain/documentGenerator';

test('buildDocxDocument produces a valid DOCX archive from UnifiedOffer', async () => {
  const offer = createDefaultUnifiedOffer('stacja_bek', 'L. Dz. 305/06/26');
  offer.stations[0].cena.cena_netto = '350000';
  const synced = syncDocumentWithOffer(offer).offer;

  // Add a custom edited paragraph and a tiny 1x1 PNG image block
  synced.documentState.blocks.push({
    id: 'img-test',
    kind: 'image',
    isManuallyEdited: true,
    pageBreakBefore: false,
    keepWithNext: false,
    image: {
      src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      caption: 'Schemat testowy',
      widthPercent: 60,
      aspectRatio: 1,
    },
  });

  const doc = buildDocxDocument(synced);
  const buffer = await Packer.toBuffer(doc);
  assert.ok(buffer.byteLength > 2000, 'DOCX output should be non-empty');
  // ZIP magic header 'PK'
  assert.equal(buffer[0], 0x50);
  assert.equal(buffer[1], 0x4b);
});
