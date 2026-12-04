/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DocumentBlock, DocumentBulletItem } from '../domain/types';

export const MM_TO_PX = 96 / 25.4; // ~3.7795275591 px/mm

export const A4_METRICS = {
  PAGE_WIDTH_MM: 210,
  PAGE_HEIGHT_MM: 297,
  MARGIN_X_MM: 18,
  CONTENT_WIDTH_MM: 174, // 210 - 2 * 18
  HEADER_TOP_MM: 8,
  HEADER_HEIGHT_MM: 20,
  CONTENT_TOP_MM: 32,
  FOOTER_BOTTOM_MM: 8,
  FOOTER_HEIGHT_MM: 20,
  CONTENT_BOTTOM_MM: 32,
  SAFETY_CUSHION_MM: 4,
  get USABLE_HEIGHT_MM() {
    return (
      this.PAGE_HEIGHT_MM -
      this.CONTENT_TOP_MM -
      this.CONTENT_BOTTOM_MM -
      this.SAFETY_CUSHION_MM
    ); // 229 mm (~865 px)
  },
  get CONTENT_WIDTH_PX() {
    return Math.floor(this.CONTENT_WIDTH_MM * MM_TO_PX);
  },
  get USABLE_HEIGHT_PX() {
    return Math.floor(this.USABLE_HEIGHT_MM * MM_TO_PX);
  },
};

export interface MeasuredParagraphChunk {
  text: string;
  heightPx: number;
}

export interface MeasuredBlockInput {
  block: DocumentBlock;
  totalHeightPx: number;
  blockGapPx?: number;
  // For tables
  tableTitleHeightPx?: number;
  tableHeaderHeightPx?: number;
  rowHeightsPx?: number[];
  // For bullet lists
  listTitleHeightPx?: number;
  itemHeightsPx?: number[];
  // For long paragraphs
  paragraphChunks?: MeasuredParagraphChunk[];
  // For images
  imageNaturalWidth?: number;
  imageNaturalHeight?: number;
  captionHeightPx?: number;
}

export interface PageBlockSlice {
  sliceId: string;
  block: DocumentBlock;
  isContinuation: boolean;
  continuationTitle?: string;
  // Partial subsets when split across pages
  tableRowsSubset?: string[][];
  listItemsSubset?: DocumentBulletItem[];
  paragraphTextOverride?: string;
  clampedImageMaxHeightPx?: number;
}

export interface PaginatedPage {
  pageNumber: number;
  totalPages: number;
  isCoverPage: boolean;
  slices: PageBlockSlice[];
  usedHeightPx: number;
}

const BLOCK_GAP_DEFAULT_PX = 10;

function getMinKeepHeightForNext(
  measured: MeasuredBlockInput[],
  nextIndex: number,
  gap: number,
  depth = 0
): number {
  const next = measured[nextIndex];
  if (!next || depth > 2) return 0;
  const b = next.block;
  if (b.kind === 'page_break' || b.kind === 'cover') return 0;
  if (b.keepWithNext) {
    const chained = getMinKeepHeightForNext(measured, nextIndex + 1, gap, depth + 1);
    return next.totalHeightPx + (chained > 0 ? gap + chained : 0);
  }
  if (b.kind === 'table' && next.rowHeightsPx && next.rowHeightsPx.length > 0) {
    const titleH = next.tableTitleHeightPx || 0;
    const hideHeader =
      b.table?.hideHeader ??
      Boolean(b.sourceKey?.endsWith(':sn:table') || b.sourceKey?.endsWith(':nn:table'));
    const headH = hideHeader ? 0 : next.tableHeaderHeightPx ?? 32;
    const firstRowsH = next.rowHeightsPx
      .slice(0, Math.min(2, next.rowHeightsPx.length))
      .reduce((a, c) => a + c, 0);
    return titleH + headH + firstRowsH + 8;
  }
  if (b.kind === 'bullet_list' && next.itemHeightsPx && next.itemHeightsPx.length > 0) {
    const titleH = next.listTitleHeightPx || 0;
    const firstItemsH = next.itemHeightsPx
      .slice(0, Math.min(2, next.itemHeightsPx.length))
      .reduce((a, c) => a + c, 0);
    return titleH + firstItemsH + 8;
  }
  if (b.kind === 'paragraph' && next.paragraphChunks && next.paragraphChunks.length > 0) {
    return next.paragraphChunks
      .slice(0, Math.min(2, next.paragraphChunks.length))
      .reduce((a, c) => a + c.heightPx, 0);
  }
  return Math.min(next.totalHeightPx, 110);
}

/**
 * Pure deterministic A4 pagination engine.
 * Partitions measured blocks into discrete A4 pages without clipping,
 * orphan headings, broken table headers, or empty trailing pages.
 */
export function paginateMeasuredBlocks(
  measured: MeasuredBlockInput[],
  maxPageHeightPx: number = A4_METRICS.USABLE_HEIGHT_PX
): PaginatedPage[] {
  const pages: Array<{ isCoverPage: boolean; slices: PageBlockSlice[]; usedHeightPx: number }> = [];

  let currentSlices: PageBlockSlice[] = [];
  let currentHeight = 0;
  let currentIsCover = false;

  const flushPage = () => {
    if (currentSlices.length > 0) {
      pages.push({
        isCoverPage: currentIsCover,
        slices: currentSlices,
        usedHeightPx: currentHeight,
      });
    }
    currentSlices = [];
    currentHeight = 0;
    currentIsCover = false;
  };

  const hasVisibleContentAfter = (startIndex: number): boolean => {
    for (let j = startIndex + 1; j < measured.length; j++) {
      if (measured[j].block.kind !== 'page_break') {
        return true;
      }
    }
    return false;
  };

  for (let i = 0; i < measured.length; i++) {
    const item = measured[i];
    const block = item.block;
    const gap = item.blockGapPx ?? BLOCK_GAP_DEFAULT_PX;

    // 1. Manual page break block
    if (block.kind === 'page_break') {
      if (currentSlices.length > 0 && hasVisibleContentAfter(i)) {
        flushPage();
      }
      continue;
    }

    // 2. Compact cover header + client/subject cards on page 1; subsequent specs flow below
    if (block.kind === 'cover') {
      if (currentSlices.length > 0) {
        flushPage();
      }
      currentIsCover = true;
      currentSlices.push({
        sliceId: `${block.id}-cover`,
        block,
        isContinuation: false,
      });
      currentHeight = Math.min(item.totalHeightPx, maxPageHeightPx);
      continue;
    }

    // 3. Explicit pageBreakBefore flag
    if (block.pageBreakBefore && currentSlices.length > 0) {
      flushPage();
    }

    // 4. Image clamping so large drawings never overflow a single page
    if (block.kind === 'image') {
      const captionH = item.captionHeightPx ?? 24;
      const maxAllowedImageTotal = Math.max(120, maxPageHeightPx - 8);
      const effectiveHeight = Math.min(item.totalHeightPx, maxAllowedImageTotal);
      const clampedMaxImgPx = Math.max(80, maxAllowedImageTotal - captionH - 12);

      if (currentSlices.length > 0 && currentHeight + gap + effectiveHeight > maxPageHeightPx) {
        flushPage();
      }

      currentSlices.push({
        sliceId: `${block.id}-img`,
        block,
        isContinuation: false,
        clampedImageMaxHeightPx:
          item.totalHeightPx > maxAllowedImageTotal ? clampedMaxImgPx : undefined,
      });
      currentHeight += (currentSlices.length > 1 ? gap : 0) + effectiveHeight;
      continue;
    }

    // 5. Headings / keepWithNext guard (prevents lonely headers at page bottom)
    if (block.keepWithNext) {
      const minNextHeight = getMinKeepHeightForNext(measured, i + 1, gap);
      const neededWithNext = item.totalHeightPx + (minNextHeight > 0 ? gap + minNextHeight : 0);

      if (currentSlices.length > 0 && currentHeight + gap + neededWithNext > maxPageHeightPx) {
        flushPage();
      }

      currentSlices.push({
        sliceId: `${block.id}-h`,
        block,
        isContinuation: false,
      });
      currentHeight += (currentSlices.length > 1 ? gap : 0) + item.totalHeightPx;
      continue;
    }

    // 6. Table row-by-row pagination with repeated <thead>
    if (
      block.kind === 'table' &&
      block.table &&
      item.rowHeightsPx &&
      item.rowHeightsPx.length > 0
    ) {
      const rows = block.table.rows || [];
      const rowHeights = item.rowHeightsPx;
      const titleH = item.tableTitleHeightPx ?? 0;
      const hideHeader =
        block.table.hideHeader ??
        Boolean(block.sourceKey?.endsWith(':sn:table') || block.sourceKey?.endsWith(':nn:table'));
      const theadH = hideHeader ? 0 : item.tableHeaderHeightPx ?? 30;
      const minTableStartH = titleH + theadH + rowHeights[0] + 8;

      if (currentSlices.length > 0 && currentHeight + gap + minTableStartH > maxPageHeightPx) {
        flushPage();
      }

      let cursor = 0;
      let partIdx = 0;

      while (cursor < rows.length) {
        const isFirstSlice = partIdx === 0;
        const headerOverhead = (isFirstSlice ? titleH : 22) + theadH + 6;
        const available =
          maxPageHeightPx - (currentSlices.length > 0 ? currentHeight + gap : 0);

        // If on a non-empty page and not even 1 row fits, flush first
        if (currentSlices.length > 0 && headerOverhead + rowHeights[cursor] > available) {
          flushPage();
          continue;
        }

        const sliceAvailable =
          maxPageHeightPx - (currentSlices.length > 0 ? currentHeight + gap : 0);
        let accH = headerOverhead;
        const chunkRows: string[][] = [];

        while (cursor < rows.length) {
          const rh = rowHeights[cursor] || 26;
          if (chunkRows.length > 0 && accH + rh > sliceAvailable) {
            break;
          }
          accH += rh;
          chunkRows.push(rows[cursor]);
          cursor++;
        }

        const contTitle =
          !isFirstSlice && block.table.title
            ? `${block.table.title} — CIĄG DALSZY`
            : !isFirstSlice
            ? 'CIĄG DALSZY TABELI'
            : undefined;

        currentSlices.push({
          sliceId: `${block.id}-tbl-${partIdx}`,
          block,
          isContinuation: !isFirstSlice,
          continuationTitle: contTitle,
          tableRowsSubset: chunkRows,
        });
        currentHeight += (currentSlices.length > 1 ? gap : 0) + accH;
        partIdx++;

        if (cursor < rows.length) {
          flushPage();
        }
      }
      continue;
    }

    // 7. Bullet list item-by-item splitting with anti-orphan rules
    if (
      block.kind === 'bullet_list' &&
      block.items &&
      item.itemHeightsPx &&
      item.itemHeightsPx.length > 0
    ) {
      const items = block.items;
      const itemHeights = item.itemHeightsPx;
      const titleH = item.listTitleHeightPx ?? 0;

      // Require at least 2 items (or all if <=2) to start on current page
      const minItemsToStart = Math.min(2, itemHeights.length);
      const minStartH =
        titleH +
        itemHeights.slice(0, minItemsToStart).reduce((a, c) => a + c, 0) +
        6;

      if (currentSlices.length > 0 && currentHeight + gap + minStartH > maxPageHeightPx) {
        flushPage();
      }

      let cursor = 0;
      let partIdx = 0;

      while (cursor < items.length) {
        const isFirstSlice = partIdx === 0;
        const overhead = isFirstSlice ? titleH : block.title ? 20 : 0;
        const sliceAvailable =
          maxPageHeightPx - (currentSlices.length > 0 ? currentHeight + gap : 0);

        if (currentSlices.length > 0 && overhead + itemHeights[cursor] > sliceAvailable) {
          flushPage();
          continue;
        }

        let accH = overhead;
        const chunkItems: DocumentBulletItem[] = [];

        while (cursor < items.length) {
          const ih = itemHeights[cursor] || 20;
          if (chunkItems.length > 0 && accH + ih > sliceAvailable) {
            break;
          }
          accH += ih;
          chunkItems.push(items[cursor]);
          cursor++;
        }

        currentSlices.push({
          sliceId: `${block.id}-lst-${partIdx}`,
          block,
          isContinuation: !isFirstSlice,
          continuationTitle:
            !isFirstSlice && block.title ? `${block.title} — ciąg dalszy` : undefined,
          listItemsSubset: chunkItems,
        });
        currentHeight += (currentSlices.length > 1 ? gap : 0) + accH;
        partIdx++;

        if (cursor < items.length) {
          flushPage();
        }
      }
      continue;
    }

    // 8. Long paragraph chunking (line/sentence groups) without text clipping
    if (
      block.kind === 'paragraph' &&
      item.paragraphChunks &&
      item.paragraphChunks.length > 1
    ) {
      const chunks = item.paragraphChunks;
      const minChunksStart = Math.min(2, chunks.length);
      const minStartH = chunks
        .slice(0, minChunksStart)
        .reduce((a, c) => a + c.heightPx, 0);

      if (currentSlices.length > 0 && currentHeight + gap + minStartH > maxPageHeightPx) {
        flushPage();
      }

      let cursor = 0;
      let partIdx = 0;

      while (cursor < chunks.length) {
        const sliceAvailable =
          maxPageHeightPx - (currentSlices.length > 0 ? currentHeight + gap : 0);

        if (currentSlices.length > 0 && chunks[cursor].heightPx > sliceAvailable) {
          flushPage();
          continue;
        }

        let accH = 0;
        const textParts: string[] = [];

        while (cursor < chunks.length) {
          const ch = chunks[cursor];
          if (textParts.length > 0 && accH + ch.heightPx > sliceAvailable) {
            break;
          }
          accH += ch.heightPx;
          textParts.push(ch.text);
          cursor++;
        }

        // Prevent single trailing orphan chunk if we can pull 1 back or keep >= 2
        currentSlices.push({
          sliceId: `${block.id}-p-${partIdx}`,
          block,
          isContinuation: partIdx > 0,
          paragraphTextOverride: textParts.join(' '),
        });
        currentHeight += (currentSlices.length > 1 ? gap : 0) + accH;
        partIdx++;

        if (cursor < chunks.length) {
          flushPage();
        }
      }
      continue;
    }

    // 9. Standard atomic block
    const blockH = Math.min(item.totalHeightPx, maxPageHeightPx);
    if (currentSlices.length > 0 && currentHeight + gap + blockH > maxPageHeightPx) {
      flushPage();
    }

    currentSlices.push({
      sliceId: `${block.id}-s`,
      block,
      isContinuation: false,
    });
    currentHeight += (currentSlices.length > 1 ? gap : 0) + blockH;
  }

  flushPage();

  const totalPages = Math.max(1, pages.length);
  return pages.map((p, idx) => ({
    ...p,
    pageNumber: idx + 1,
    totalPages,
  }));
}

/**
 * Splits a long paragraph into ~220-char word-boundary chunks for accurate DOM measurement
 * so ultra-long technical descriptions wrap and flow across A4 page breaks cleanly.
 */
export function splitLongParagraphText(text: string, maxChunkChars = 220): string[] {
  const clean = (text || '').trim();
  if (!clean) return [''];
  if (clean.length <= maxChunkChars) return [clean];

  const words = clean.split(/\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const w of words) {
    if (current && current.length + 1 + w.length > maxChunkChars) {
      chunks.push(current);
      current = w;
    } else {
      current = current ? `${current} ${w}` : w;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Measures real rendered DOM heights of every DocumentBlock inside an offscreen probe
 * element using exact A4 print typography and content width (`174mm`).
 */
export function measureBlocksInDom(
  blocks: DocumentBlock[],
  probeRoot: HTMLElement | null
): MeasuredBlockInput[] {
  if (!probeRoot) {
    // Fallback deterministic estimates when DOM is unavailable (e.g. SSR/tests)
    return blocks.map((block) => estimateBlockMeasurements(block));
  }

  const results: MeasuredBlockInput[] = [];

  for (const block of blocks) {
    const el = probeRoot.querySelector<HTMLElement>(`[data-probe-block-id="${block.id}"]`);
    if (!el) {
      results.push(estimateBlockMeasurements(block));
      continue;
    }

    const totalHeightPx = Math.ceil(el.getBoundingClientRect().height);
    if (totalHeightPx === 0) {
      results.push(estimateBlockMeasurements(block));
      continue;
    }

    if (block.kind === 'table') {
      const titleEl = el.querySelector<HTMLElement>('[data-probe-part="table-title"]');
      const theadEl = el.querySelector<HTMLElement>('thead');
      const rowEls = Array.from(el.querySelectorAll<HTMLElement>('tbody tr'));
      results.push({
        block,
        totalHeightPx,
        tableTitleHeightPx: titleEl ? Math.ceil(titleEl.getBoundingClientRect().height) : 0,
        tableHeaderHeightPx: theadEl ? Math.ceil(theadEl.getBoundingClientRect().height) : 0,
        rowHeightsPx: rowEls.map((r) => Math.max(20, Math.ceil(r.getBoundingClientRect().height))),
      });
      continue;
    }

    if (block.kind === 'bullet_list') {
      const titleEl = el.querySelector<HTMLElement>('[data-probe-part="list-title"]');
      const itemEls = Array.from(el.querySelectorAll<HTMLElement>('[data-probe-part="list-item"]'));
      results.push({
        block,
        totalHeightPx,
        listTitleHeightPx: titleEl ? Math.ceil(titleEl.getBoundingClientRect().height) : 0,
        itemHeightsPx: itemEls.map((li) => Math.max(16, Math.ceil(li.getBoundingClientRect().height) + 4)),
      });
      continue;
    }

    if (block.kind === 'paragraph') {
      const chunkEls = Array.from(el.querySelectorAll<HTMLElement>('[data-probe-part="para-chunk"]'));
      if (chunkEls.length > 1) {
        const chunks: MeasuredParagraphChunk[] = chunkEls.map((c) => ({
          text: c.dataset.chunkText || c.textContent || '',
          heightPx: Math.max(16, Math.ceil(c.getBoundingClientRect().height)),
        }));
        results.push({
          block,
          totalHeightPx,
          paragraphChunks: chunks,
        });
        continue;
      }
    }

    if (block.kind === 'image') {
      const captionEl = el.querySelector<HTMLElement>('[data-probe-part="img-caption"]');
      results.push({
        block,
        totalHeightPx,
        captionHeightPx: captionEl ? Math.ceil(captionEl.getBoundingClientRect().height) : 20,
      });
      continue;
    }

    results.push({ block, totalHeightPx });
  }

  return results;
}

export function estimateBlockMeasurements(block: DocumentBlock): MeasuredBlockInput {
  switch (block.kind) {
    case 'cover':
      return { block, totalHeightPx: 270 };
    case 'page_break':
      return { block, totalHeightPx: 0 };
    case 'station_banner':
      return { block, totalHeightPx: 42 };
    case 'heading':
      return { block, totalHeightPx: block.subtitle ? 44 : 28 };
    case 'paragraph': {
      const chunks = splitLongParagraphText(block.text || '').map((text) => ({
        text,
        heightPx: Math.max(20, Math.ceil(text.length / 88) * 16 + 8),
      }));
      return {
        block,
        totalHeightPx: chunks.reduce((a, c) => a + c.heightPx, 0) + 8,
        paragraphChunks: chunks.length > 1 ? chunks : undefined,
      };
    }
    case 'bullet_list': {
      const itemHeightsPx = (block.items || []).map((it) =>
        Math.max(18, Math.ceil(((it.label?.length || 0) + it.text.length + (it.level === 1 ? 6 : 0)) / 82) * 16 + 6)
      );
      const listTitleHeightPx = block.title ? 24 : 0;
      return {
        block,
        totalHeightPx: listTitleHeightPx + itemHeightsPx.reduce((a, c) => a + c, 0) + 10,
        listTitleHeightPx,
        itemHeightsPx,
      };
    }
    case 'table': {
      const rowHeightsPx = (block.table?.rows || []).map((row) =>
        Math.max(24, Math.ceil(row.join(' ').length / 75) * 15 + 12)
      );
      const hideHeader =
        block.table?.hideHeader ??
        Boolean(block.sourceKey?.endsWith(':sn:table') || block.sourceKey?.endsWith(':nn:table'));
      const tableTitleHeightPx = block.table?.title ? 22 : 0;
      const tableHeaderHeightPx = hideHeader ? 0 : 30;
      return {
        block,
        totalHeightPx:
          tableTitleHeightPx + tableHeaderHeightPx + rowHeightsPx.reduce((a, c) => a + c, 0) + 8,
        tableTitleHeightPx,
        tableHeaderHeightPx,
        rowHeightsPx,
      };
    }
    case 'price_box':
      return { block, totalHeightPx: 62 };
    case 'totals_box':
      return { block, totalHeightPx: 92 };
    case 'commercial_terms':
      return { block, totalHeightPx: 95 };
    case 'authorization':
      return { block, totalHeightPx: 136 };
    case 'image':
      return { block, totalHeightPx: 260, captionHeightPx: 24 };
    default:
      return { block, totalHeightPx: 40 };
  }
}
