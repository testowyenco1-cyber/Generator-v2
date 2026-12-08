/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Copy, Pencil, Save, X } from 'lucide-react';
import { validateOfferName } from '../domain/offerNaming';

export type OfferNameModalMode = 'first-save' | 'rename' | 'clone';

interface OfferNameModalProps {
  mode: OfferNameModalMode;
  initialValue?: string;
  contextLabel?: string;
  submitting?: boolean;
  onCancel: () => void;
  onConfirm: (offerName: string) => void | Promise<void>;
}

const MODAL_COPY: Record<
  OfferNameModalMode,
  {
    title: string;
    description: string;
    submitLabel: string;
    placeholder: string;
  }
> = {
  'first-save': {
    title: 'Nadaj nazwę ofercie',
    description:
      'Nazwa służy wyłącznie do identyfikacji oferty na liście i w nagłówku aplikacji. Nie zmienia pola „Przedmiot oferty” ani treści dokumentu.',
    submitLabel: 'Zapisz ofertę',
    placeholder: 'np. BEK 300/400, Wincentów, POST 3333',
  },
  rename: {
    title: 'Edytuj nazwę oferty',
    description:
      'Zmiana nazwy aktualizuje identyfikację oferty w aplikacji bez ingerencji w treść dokumentu ani zapisane dane techniczne.',
    submitLabel: 'Zapisz',
    placeholder: 'np. POST 3333 Wincentów',
  },
  clone: {
    title: 'Nadaj nazwę kopii oferty',
    description:
      'Kopia otrzyma własny identyfikator i niezależną nazwę. Oryginalna oferta pozostanie bez zmian.',
    submitLabel: 'Utwórz kopię',
    placeholder: 'np. BEK 300/400 – wariant II',
  },
};

export default function OfferNameModal({
  mode,
  initialValue = '',
  contextLabel,
  submitting = false,
  onCancel,
  onConfirm,
}: OfferNameModalProps) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setValue(initialValue);
    setError(null);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
      if (mode === 'rename' && initialValue) {
        inputRef.current?.select();
      }
    }, 10);
    return () => window.clearTimeout(id);
  }, [mode, initialValue]);

  const copy = MODAL_COPY[mode];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const result = validateOfferName(value);
    if (!result.ok && 'error' in result) {
      setError(result.error);
      inputRef.current?.focus();
      return;
    }
    if (!('value' in result)) return;
    setError(null);
    await onConfirm(result.value);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && !submitting) {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offer-name-modal-title"
      onKeyDown={handleKeyDown}
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#004a99]">
              {mode === 'rename' ? (
                <Pencil className="h-4 w-4" />
              ) : mode === 'clone' ? (
                <Copy className="h-4 w-4" />
              ) : (
                <Save className="h-4 w-4" />
              )}
            </span>
            <div>
              <h2
                id="offer-name-modal-title"
                className="text-base font-bold text-slate-900"
              >
                {copy.title}
              </h2>
              {contextLabel && (
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  {contextLabel}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Zamknij okno nazwy oferty"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-600">
          {copy.description}
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-4">
          <label
            htmlFor="offer-name-modal-input"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            Nazwa oferty <span className="text-rose-600">*</span>
          </label>
          <input
            ref={inputRef}
            id="offer-name-modal-input"
            type="text"
            value={value}
            disabled={submitting}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError(null);
            }}
            placeholder={copy.placeholder}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? 'offer-name-modal-error' : undefined}
            className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none ${
              error
                ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                : 'border-slate-300 bg-white focus:border-[#004a99]'
            }`}
          />
          {error && (
            <p
              id="offer-name-modal-error"
              role="alert"
              className="mt-1.5 text-xs font-medium text-rose-600"
            >
              {error}
            </p>
          )}

          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Anuluj
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#004a99] px-4 py-2 text-xs font-semibold text-white hover:bg-[#003773] disabled:opacity-50"
            >
              {submitting ? 'Zapisywanie...' : copy.submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
