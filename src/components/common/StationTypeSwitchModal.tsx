/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { PatternStationType } from '../../domain/types';

interface StationTypeSwitchModalProps {
  stationName: string;
  fromType: PatternStationType;
  toType: PatternStationType;
  onApplyPattern: () => void;
  onKeepManualParams: () => void;
  onCancel: () => void;
}

export default function StationTypeSwitchModal({
  stationName,
  fromType,
  toType,
  onApplyPattern,
  onKeepManualParams,
  onCancel,
}: StationTypeSwitchModalProps) {
  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="station-switch-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h3
                id="station-switch-modal-title"
                className="text-sm font-bold text-slate-900"
              >
                Zmiana typu stacji z {fromType} na {toType}
              </h3>
              <p className="text-xs text-slate-500">
                Pozycja: <strong className="text-slate-700">{stationName || 'Stacja'}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Anuluj zmianę typu stacji"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-xs leading-relaxed text-slate-700">
          <p>
            Typ <strong>{toType}</strong> posiada własny zapisany wzór dokumentu i domyślną konfigurację techniczną. Wybierz sposób postępowania dla tej pozycji:
          </p>
          <ul className="list-disc space-y-1 pl-4 text-slate-600">
            <li>
              <strong>Zastosuj wzór {toType}:</strong> wczyta domyślną obudowę, rozdzielnice SN/nN, zakres dostawy oraz układ sekcji ze wzoru {toType} (nadpisze obecne parametry tej stacji).
            </li>
            <li>
              <strong>Zmień tylko typ:</strong> zmieni oznaczenie obudowy na {toType} i zachowa wszystkie ręcznie wprowadzone parametry.
            </li>
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Anuluj
          </button>
          <button
            type="button"
            onClick={onKeepManualParams}
            className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            Zmień tylko typ (zachowaj parametry)
          </button>
          <button
            type="button"
            onClick={onApplyPattern}
            className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-lg bg-[#004a99] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#003773]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Zastosuj wzór {toType}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
