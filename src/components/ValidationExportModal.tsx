/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  X,
} from 'lucide-react';
import { ValidationReport } from '../domain/validation';

interface ValidationExportModalProps {
  report: ValidationReport;
  generatingPdf?: boolean;
  onClose: () => void;
  onConfirmDownloadPdf: () => void;
  onConfirmPreviewPdf: () => void;
  onConfirmExportDocx: () => void;
}

export default function ValidationExportModal({
  report,
  generatingPdf = false,
  onClose,
  onConfirmDownloadPdf,
  onConfirmPreviewPdf,
  onConfirmExportDocx,
}: ValidationExportModalProps) {
  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="val-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 id="val-modal-title" className="text-base font-bold text-slate-900">
              Weryfikacja kompletności oferty przed eksportem
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Sprawdź wymagane dane przed wygenerowaniem wektorowego pliku PDF lub dokumentu DOCX.
            </p>
          </div>
          <button
            type="button"
            aria-label="Zamknij okno weryfikacji"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-2 max-h-[55vh] overflow-y-auto pr-1">
          {report.checks.map((chk) => (
            <div
              key={chk.id}
              className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5"
            >
              {chk.severity === 'ok' && (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              )}
              {chk.severity === 'warning' && (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              )}
              {chk.severity === 'error' && (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">{chk.label}</span>
                  <span
                    className={`text-[11px] font-semibold ${
                      chk.severity === 'ok'
                        ? 'text-emerald-700'
                        : chk.severity === 'warning'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {chk.severity === 'ok'
                      ? 'Kompletne'
                      : chk.severity === 'warning'
                      ? 'Wymaga sprawdzenia'
                      : 'Brak wymaganych danych'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">{chk.message}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Wróć do edycji
          </button>
          <button
            type="button"
            onClick={onConfirmExportDocx}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5 text-[#004a99]" />
            <span>Pobierz DOCX</span>
          </button>
          <button
            type="button"
            disabled={generatingPdf}
            onClick={onConfirmPreviewPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#004a99]/40 bg-blue-50/70 px-3.5 py-2 text-xs font-semibold text-[#004a99] hover:bg-blue-100 disabled:opacity-50"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{generatingPdf ? 'Generowanie...' : 'Otwórz podgląd PDF'}</span>
          </button>
          <button
            type="button"
            disabled={generatingPdf}
            onClick={onConfirmDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-4 py-2 text-xs font-semibold text-white hover:bg-[#003773] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{generatingPdf ? 'Generowanie PDF...' : 'Generuj i pobierz PDF'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
