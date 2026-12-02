/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DocumentBlock, UnifiedOffer } from '../../domain/types';
import {
  A4_METRICS,
  PaginatedPage,
  PageBlockSlice,
  estimateBlockMeasurements,
  measureBlocksInDom,
  paginateMeasuredBlocks,
} from '../../pagination/paginator';
import { A4SheetFrame, StaticBlockView } from './A4Sheet';

interface A4PaginatorViewProps {
  offer: UnifiedOffer;
  scale?: number | 'auto';
  printRoot?: boolean;
  renderInteractiveSlice?: (slice: PageBlockSlice, page: PaginatedPage) => React.ReactNode;
  onPageCountChange?: (count: number) => void;
}

// 210mm in CSS px at 96 DPI (~793.7px)
const A4_WIDTH_PX = (210 * 96) / 25.4;

export default function A4PaginatorView({
  offer,
  scale = 1,
  printRoot = true,
  renderInteractiveSlice,
  onPageCountChange,
}: A4PaginatorViewProps) {
  const blocks = offer.documentState?.blocks || [];
  const probeRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [autoScale, setAutoScale] = useState<number>(1);

  useEffect(() => {
    if (scale !== 'auto') return;
    const node = containerRef.current;
    if (!node) return;

    const updateScale = () => {
      const avail = node.clientWidth;
      if (avail <= 0) return;
      const computed = Math.min(1, Math.max(0.35, (avail - 16) / A4_WIDTH_PX));
      setAutoScale(Number(computed.toFixed(3)));
    };

    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateScale);
      ro.observe(node);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [scale]);

  const effectiveScale = scale === 'auto' ? autoScale : scale;

  // Initial deterministic fallback before first layout effect measurement
  const [pages, setPages] = useState<PaginatedPage[]>(() =>
    paginateMeasuredBlocks(
      blocks.map((b) => estimateBlockMeasurements(b)),
      A4_METRICS.USABLE_HEIGHT_PX
    )
  );

  const blocksSignature = useMemo(() => JSON.stringify(blocks), [blocks]);

  useLayoutEffect(() => {
    const measureAndPaginate = () => {
      const measured = measureBlocksInDom(blocks, probeRef.current);
      const nextPages = paginateMeasuredBlocks(measured, A4_METRICS.USABLE_HEIGHT_PX);
      setPages(nextPages);
      onPageCountChange?.(nextPages.length);
    };

    measureAndPaginate();

    // Re-measure when images load inside probe
    const imgs = probeRef.current?.querySelectorAll('img') || [];
    const handlers: Array<() => void> = [];
    imgs.forEach((img) => {
      if (!img.complete) {
        const fn = () => measureAndPaginate();
        img.addEventListener('load', fn);
        handlers.push(() => img.removeEventListener('load', fn));
      }
    });

    return () => {
      handlers.forEach((off) => off());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocksSignature]);

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Offscreen Measurement Probe matching exact A4 body width & print typography */}
      <div
        ref={probeRef}
        aria-hidden="true"
        className="no-print pointer-events-none fixed -left-[9999px] top-0 opacity-0"
        style={{
          width: `${A4_METRICS.CONTENT_WIDTH_MM}mm`,
          fontFamily: '"Public Sans", ui-sans-serif, system-ui, sans-serif',
        }}
      >
        {blocks.map((blk: DocumentBlock) => (
          <div
            key={blk.id}
            data-probe-block-id={blk.id}
            className="w-full"
          >
            <StaticBlockView
              slice={{ sliceId: `probe-${blk.id}`, block: blk, isContinuation: false }}
              isProbe
            />
          </div>
        ))}
      </div>

      {/* Actual Paginated A4 Sheets (also used verbatim by @media print) */}
      <div
        id={printRoot ? 'a4-print-root' : undefined}
        data-testid={printRoot ? 'a4-print-root' : undefined}
        className="flex w-full flex-col items-center gap-6 py-2"
      >
        {pages.map((page) => (
          <div
            key={`page-${page.pageNumber}`}
            className="a4-sheet-wrapper overflow-hidden print:overflow-visible shadow-md border border-slate-200 bg-white print:border-0 print:shadow-none shrink-0"
            style={
              effectiveScale !== 1
                ? {
                    width: `calc(210mm * ${effectiveScale})`,
                    height: `calc(297mm * ${effectiveScale})`,
                  }
                : undefined
            }
          >
            <div
              className="a4-sheet-scale-inner"
              style={
                effectiveScale !== 1
                  ? {
                      transform: `scale(${effectiveScale})`,
                      transformOrigin: 'top left',
                    }
                  : undefined
              }
            >
              <A4SheetFrame
                offer={offer}
                pageNumber={page.pageNumber}
                totalPages={page.totalPages}
                isCoverPage={page.isCoverPage}
              >
                {page.slices.map((slice) =>
                  renderInteractiveSlice ? (
                    <React.Fragment key={slice.sliceId}>
                      {renderInteractiveSlice(slice, page)}
                    </React.Fragment>
                  ) : (
                    <React.Fragment key={slice.sliceId}>
                      <StaticBlockView slice={slice} />
                    </React.Fragment>
                  )
                )}
              </A4SheetFrame>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
