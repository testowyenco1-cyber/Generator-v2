/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  A4_METRICS,
  MeasuredBlockInput,
  paginateMeasuredBlocks,
  splitLongParagraphText,
} from './paginator';
import { DocumentBlock } from '../domain/types';
import { createDefaultUnifiedOffer } from '../domain/migration';
import { generateDocumentBlocksFromOffer } from '../domain/documentGenerator';

function makeBlock(partial: Partial<DocumentBlock> & { id: string; kind: DocumentBlock['kind'] }): DocumentBlock {
  return {
    isManuallyEdited: false,
    pageBreakBefore: false,
    keepWithNext: false,
    ...partial,
  };
}

test('Scenario 1 & 2: short and medium offers paginate cleanly starting with Cover + specs on page 1', () => {
  const offer = createDefaultUnifiedOffer('stacja_nz', 'L. Dz. 100/06/26');
  const blocks = generateDocumentBlocksFromOffer(offer);
  const measured: MeasuredBlockInput[] = blocks.map((block) => ({
    block,
    totalHeightPx: block.kind === 'cover' ? 270 : 120,
    rowHeightsPx: block.table?.rows.map(() => 28),
    tableHeaderHeightPx: 30,
    itemHeightsPx: block.items?.map(() => 24),
  }));

  const pages = paginateMeasuredBlocks(measured, A4_METRICS.USABLE_HEIGHT_PX);
  assert.ok(pages.length >= 2);
  assert.equal(pages[0].isCoverPage, true);
  assert.equal(pages[0].pageNumber, 1);
  assert.equal(pages[0].slices[0].block.kind, 'cover');
  assert.ok(
    pages[0].slices.some((s) => s.block.kind === 'station_banner'),
    'Technical specification should begin directly on page 1'
  );
  assert.equal(pages[pages.length - 1].pageNumber, pages.length);
  pages.forEach((p) => {
    assert.ok(p.slices.length > 0, 'No empty pages allowed');
    assert.ok(p.usedHeightPx <= A4_METRICS.USABLE_HEIGHT_PX, 'Page content must fit inside usable A4 height');
  });
});

test('Scenario 3: very long paragraph splits across pages without clipping', () => {
  const longText = Array.from({ length: 45 }, (_, i) => `Zdanie techniczne numer ${i + 1} opisujące konstrukcję stacji oraz zabezpieczenia obwodów pomocniczych.`).join(' ');
  const chunks = splitLongParagraphText(longText, 220);
  assert.ok(chunks.length > 5);

  const paraBlock = makeBlock({
    id: 'long-p',
    kind: 'paragraph',
    text: longText,
  });

  const pages = paginateMeasuredBlocks(
    [
      {
        block: paraBlock,
        totalHeightPx: chunks.length * 90,
        paragraphChunks: chunks.map((text) => ({ text, heightPx: 90 })),
      },
    ],
    400
  );

  assert.ok(pages.length >= 3, 'Long paragraph must span multiple pages');
  const reconstructed = pages
    .flatMap((p) => p.slices.map((s) => s.paragraphTextOverride || ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  assert.equal(reconstructed, longText.trim(), 'Zero characters lost during paragraph splitting');
});

test('Scenario 4: long table splits row-by-row with repeated header marker', () => {
  const rows = Array.from({ length: 24 }, (_, i) => [
    String(i + 1),
    `Pole liniowe ${i + 1}`,
    '1 szt.',
    'Rozłącznik z uziemnikiem i napędem silnikowym',
  ]);
  const tableBlock = makeBlock({
    id: 'big-sn-table',
    kind: 'table',
    table: {
      title: 'Zestawienie pól SN',
      headers: ['Lp.', 'Nazwa', 'Ilość', 'Opis'],
      rows,
    },
  });

  const pages = paginateMeasuredBlocks(
    [
      {
        block: tableBlock,
        totalHeightPx: 900,
        tableTitleHeightPx: 24,
        tableHeaderHeightPx: 32,
        rowHeightsPx: rows.map(() => 34),
      },
    ],
    350
  );

  assert.ok(pages.length >= 3, '24-row table should split across multiple pages');
  assert.equal(pages[0].slices[0].isContinuation, false);
  assert.equal(pages[1].slices[0].isContinuation, true);
  assert.ok(pages[1].slices[0].continuationTitle?.includes('CIĄG DALSZY'));
  const totalRenderedRows = pages.reduce(
    (sum, p) => sum + (p.slices[0].tableRowsSubset?.length || 0),
    0
  );
  assert.equal(totalRenderedRows, 24, 'All table rows must be preserved across splits');
});

test('Scenario 5: giant image gets clamped below max usable page height', () => {
  const imgBlock = makeBlock({
    id: 'huge-img',
    kind: 'image',
    image: { src: 'data:image/png;base64,abc', caption: 'Rysunek gabarytowy', widthPercent: 100 },
  });

  const pages = paginateMeasuredBlocks(
    [{ block: imgBlock, totalHeightPx: 2400, captionHeightPx: 24 }],
    860
  );

  assert.equal(pages.length, 1);
  assert.ok(pages[0].slices[0].clampedImageMaxHeightPx !== undefined);
  assert.ok(pages[0].usedHeightPx <= 860);
});

test('Scenario 6: keepWithNext prevents orphan headings and manual page_break avoids blank trailing pages', () => {
  const h = makeBlock({ id: 'h1', kind: 'heading', level: 2, title: '03 — ROZDZIELNICA SN', keepWithNext: true });
  const body = makeBlock({ id: 'b1', kind: 'paragraph', text: 'Opis rozdzielnicy SN.' });
  const filler = makeBlock({ id: 'fill', kind: 'paragraph', text: 'Wypełniacz' });
  const trailingBreak = makeBlock({ id: 'pb-end', kind: 'page_break' });

  const pages = paginateMeasuredBlocks(
    [
      { block: filler, totalHeightPx: 790 },
      { block: h, totalHeightPx: 36 },
      { block: body, totalHeightPx: 90 },
      { block: trailingBreak, totalHeightPx: 0 },
    ],
    860
  );

  assert.equal(pages.length, 2, 'Should produce 2 pages and drop trailing empty page break');
  assert.equal(pages[0].slices.length, 1);
  assert.equal(pages[1].slices.length, 2);
  assert.equal(pages[1].slices[0].block.id, 'h1', 'Heading moved together with its following content');
});
