/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Check, RotateCcw, Star, Trash2, X } from 'lucide-react';
import {
  DEFAULT_TEMPLATE_PREFIX,
  GLOBAL_DEFAULT_TEMPLATE_KEY,
  getDefaultTemplateKeyForType,
  getStationTypeDisplayLabel,
} from '../domain/defaults';
import { UnifiedOffer } from '../domain/types';

interface SaveDefaultOfferModalProps {
  activeOffer: UnifiedOffer;
  templates: Record<string, UnifiedOffer>;
  saving?: boolean;
  onSaveDefault: (targetKey: string, scopeLabel: string) => Promise<void>;
  onResetDefault: (targetKey: string) => Promise<void>;
  onClose: () => void;
}

const KNOWN_TYPE_KEYS = ['stacja_nz', 'stacja_bek', 'komponenty'] as const;

export default function SaveDefaultOfferModal({
  activeOffer,
  templates,
  saving = false,
  onSaveDefault,
  onResetDefault,
  onClose,
}: SaveDefaultOfferModalProps) {
  const offerTypeKey = getDefaultTemplateKeyForType(activeOffer.offer_type);
  const [selectedScope, setSelectedScope] = useState<'type' | 'global'>('type');

  const activeDefaultEntries = Object.entries(templates || {}).filter(([k]) =>
    k.startsWith(DEFAULT_TEMPLATE_PREFIX)
  );

  const handleConfirm = async () => {
    if (selectedScope === 'type') {
      await onSaveDefault(
        offerTypeKey,
        `typ „${getStationTypeDisplayLabel(activeOffer.offer_type)}”`
      );
    } else {
      await onSaveDefault(GLOBAL_DEFAULT_TEMPLATE_KEY, 'wszystkie nowe oferty (globalna)');
    }
    onClose();
  };

  const formatDefaultKeyLabel = (key: string) => {
    if (key === GLOBAL_DEFAULT_TEMPLATE_KEY) return 'Globalny wzór domyślny';
    const rawType = key.slice(DEFAULT_TEMPLATE_PREFIX.length);
    return `Domyślna: ${getStationTypeDisplayLabel(rawType)}`;
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-default-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Star className="h-5 w-5 text-[#004a99]" />
            <div>
              <h2 id="save-default-modal-title" className="text-base font-bold text-slate-900">
                Zapisz ofertę jako domyślną
              </h2>
              <p className="text-xs text-slate-500">
                Kolejne nowe oferty automatycznie przejmą zapisaną konfigurację, OWH i autoryzację.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Zamknij okno oferty domyślnej"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="space-y-2.5">
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                selectedScope === 'type'
                  ? 'border-[#004a99] bg-blue-50/50'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="default-offer-scope"
                checked={selectedScope === 'type'}
                onChange={() => setSelectedScope('type')}
                className="mt-0.5 h-4 w-4 text-[#004a99]"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900">
                  Domyślna dla typu: {getStationTypeDisplayLabel(activeOffer.offer_type)}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Używana automatycznie podczas tworzenia nowych ofert tego typu stacji / zestawu.
                </p>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                selectedScope === 'global'
                  ? 'border-[#004a99] bg-blue-50/50'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="default-offer-scope"
                checked={selectedScope === 'global'}
                onChange={() => setSelectedScope('global')}
                className="mt-0.5 h-4 w-4 text-[#004a99]"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900">
                  Globalna domyślna dla wszystkich nowych ofert
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Używana jako wzór bazowy dla każdego typu oferty (chyba że dany typ ma własny wzór).
                </p>
              </div>
            </label>
          </div>

          {activeDefaultEntries.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                <span>Aktywne wzory domyślne ({activeDefaultEntries.length})</span>
              </div>
              <div className="space-y-1.5">
                {activeDefaultEntries.map(([key, tpl]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800">
                        {formatDefaultKeyLabel(key)}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {tpl.klient_nazwa || 'Klient'} · {tpl.osoba_zatwierdzajaca || 'Autoryzacja'}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Przywróć ustawienia fabryczne dla ${formatDefaultKeyLabel(key)}`}
                      onClick={() => onResetDefault(key)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Usuń wzór</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Anuluj
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-4 py-2 text-xs font-semibold text-white hover:bg-[#003773] disabled:opacity-60"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{saving ? 'Zapisywanie...' : 'Zapisz jako domyślną'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
