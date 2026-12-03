/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOfferPdf, computePdfTableColumnWidths } from './pdfExporter';
import { createDefaultUnifiedOffer } from '../domain/migration';
import { syncDocumentWithOffer } from '../domain/documentGenerator';

test('computePdfTableColumnWidths assigns distinct widths to SN, NN, and Summary tables', () => {
  const snWidths = computePdfTableColumnWidths(
    ['Nazwa pola SN', 'Ilość', 'Wyposażenie i parametry aparatu'],
    174
  );
  assert.equal(snWidths.length, 3);
  assert.ok(snWidths[1] <= 22, `SN quantity col should be narrow, got ${snWidths[1]}`);
  assert.ok(snWidths[2] >= 100, `SN equipment col should be wide, got ${snWidths[2]}`);

  const nnWidths = computePdfTableColumnWidths(
    ['Sekcja / Pole nN', 'Aparatura / Parametry', 'Ilość'],
    174
  );
  assert.equal(nnWidths.length, 3);
  assert.ok(nnWidths[1] >= 90, `NN Aparatura col should be wide, got ${nnWidths[1]}`);
  assert.ok(nnWidths[2] <= 23, `NN quantity col should be narrow, got ${nnWidths[2]}`);

  const summaryWidths = computePdfTableColumnWidths(
    ['Lp.', 'Pozycja / Oznaczenie stacji', 'Typ i wymiary', 'Wartość netto'],
    174
  );
  assert.ok(summaryWidths[1] >= 70, `Summary position col should be wide, got ${summaryWidths[1]}`);
  assert.ok(summaryWidths[2] >= 45, `Summary dimensions col should be >= 45mm, got ${summaryWidths[2]}`);
  assert.ok(summaryWidths[3] >= 30 && summaryWidths[3] <= 40, `Summary price col should be ~34mm, got ${summaryWidths[3]}`);
});

test('buildOfferPdf produces a valid multi-page %PDF-1.x document', async () => {
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 401/06/26');
  offer.stations[0].cena.cena_netto = '310000';
  const synced = syncDocumentWithOffer(offer).offer;

  const coverBlock = synced.documentState.blocks.find((b) => b.sourceKey === 'cover');
  const snTable = synced.documentState.blocks.find((b) => b.sourceKey?.endsWith(':sn:table'));
  const nnTable = synced.documentState.blocks.find((b) => b.sourceKey?.endsWith(':nn:table'));
  const summaryTable = synced.documentState.blocks.find((b) => b.sourceKey === 'summary:table');
  assert.equal(coverBlock?.cover?.summaryRows?.length ?? 0, 0);
  assert.equal(snTable?.table?.hideHeader, true);
  assert.equal(snTable?.table?.headers.length, 3);
  assert.equal(nnTable?.table?.hideHeader, true);
  assert.equal(nnTable?.table?.headers.length, 3);
  assert.notEqual(summaryTable?.table?.hideHeader, true);
  assert.equal(summaryTable?.table?.headers[0], 'Lp.');

  const result = await buildOfferPdf(synced);
  assert.ok(result.pageCount >= 2, 'Should generate multi-page PDF with specs starting on page 1');
  assert.ok(result.arrayBuffer.byteLength > 2000, 'PDF output should be non-empty');

  const header = new TextDecoder().decode(new Uint8Array(result.arrayBuffer.slice(0, 8)));
  assert.ok(header.startsWith('%PDF-'), `Expected %PDF- header, got: ${header}`);
  assert.ok(result.filename.endsWith('.pdf'));
});
