/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { CheckCircle2, Download, Printer, X } from 'lucide-react';
import { UnifiedOffer } from '../domain/types';
import A4PaginatorView from './document/A4PaginatorView';

interface PdfPreviewModalProps {
  offer: UnifiedOffer;
  filename: string;
  pageCount: number;
  sizeBytes: number;
  onClose: () => void;
  onDownload: () => void;
  onSystemPrint: () => void;
}

export default function PdfPreviewModal({
  offer,
  filename,
  pageCount,
  sizeBytes,
  onClose,
  onDownload,
  onSystemPrint,
}: PdfPreviewModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const sizeKb = Math.max(1, Math.round(sizeBytes / 1024));

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-viewer-title"
    >
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div className="min-w-0">
            <h2 id="pdf-viewer-title" className="truncate text-sm font-bold text-slate-900">
              Podgląd dokumentu PDF — {filename}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Plik PDF gotowy do pobrania</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>Stron A4 w pliku PDF: {pageCount}</span>
              <span aria-hidden="true">·</span>
              <span>Rozmiar: {sizeKb} KB</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#003773]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Pobierz PDF</span>
            </button>
            <button
              type="button"
              onClick={onSystemPrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5 text-slate-600" />
              <span>Drukuj systemowo</span>
            </button>
            <button
              type="button"
              aria-label="Zamknij podgląd PDF"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-200/80 p-4 md:p-6">
          <div className="mx-auto max-w-[220mm]">
            <A4PaginatorView offer={offer} scale="auto" printRoot={false} />
          </div>
        </div>
      </div>
    </div>
  );
}
