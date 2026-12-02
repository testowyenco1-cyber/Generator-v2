/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface PromptOptions {
  title: string;
  message?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface DialogContextValue {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  prompt: (opts: PromptOptions) => Promise<string | null>;
  toast: (message: string, type?: ToastType) => void;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used within DialogProvider');
  }
  return ctx;
}

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [confirmState, setConfirmState] = useState<
    (ConfirmOptions & { resolve: (val: boolean) => void }) | null
  >(null);
  const [promptState, setPromptState] = useState<
    (PromptOptions & { resolve: (val: string | null) => void }) | null
  >(null);
  const [promptValue, setPromptValue] = useState('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastCounter = useRef(0);

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ ...opts, resolve });
    });
  }, []);

  const prompt = useCallback((opts: PromptOptions) => {
    setPromptValue(opts.defaultValue || '');
    return new Promise<string | null>((resolve) => {
      setPromptState({ ...opts, resolve });
    });
  }, []);

  const toast = useCallback((message: string, type: ToastType = 'info') => {
    const id = `toast-${++toastCounter.current}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const closeConfirm = (result: boolean) => {
    if (confirmState) {
      confirmState.resolve(result);
      setConfirmState(null);
    }
  };

  const closePrompt = (result: string | null) => {
    if (promptState) {
      promptState.resolve(result);
      setPromptState(null);
    }
  };

  return (
    <DialogContext.Provider value={{ confirm, prompt, toast }}>
      {children}

      {/* Confirm Modal */}
      {confirmState && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="enco-confirm-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 rounded-lg p-2 ${
                  confirmState.danger ? 'bg-rose-50 text-rose-700' : 'bg-blue-50 text-[#004a99]'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h3 id="enco-confirm-title" className="text-base font-semibold text-slate-900">
                  {confirmState.title}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  {confirmState.message}
                </p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => closeConfirm(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                {confirmState.cancelLabel || 'Anuluj'}
              </button>
              <button
                type="button"
                onClick={() => closeConfirm(true)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors ${
                  confirmState.danger
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#004a99] hover:bg-[#003773]'
                }`}
              >
                {confirmState.confirmLabel || 'Potwierdź'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prompt Modal */}
      {promptState && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="enco-prompt-title"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              closePrompt(promptValue.trim() ? promptValue.trim() : null);
            }}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg"
          >
            <h3 id="enco-prompt-title" className="text-base font-semibold text-slate-900">
              {promptState.title}
            </h3>
            {promptState.message && (
              <p className="mt-1 text-sm text-slate-600">{promptState.message}</p>
            )}
            <div className="mt-4">
              <label htmlFor="enco-prompt-input" className="sr-only">
                {promptState.title}
              </label>
              <input
                id="enco-prompt-input"
                type="text"
                autoFocus
                value={promptValue}
                onChange={(e) => setPromptValue(e.target.value)}
                placeholder={promptState.placeholder || 'Wpisz wartość...'}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none focus:ring-2 focus:ring-[#004a99]/20"
              />
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => closePrompt(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                {promptState.cancelLabel || 'Anuluj'}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#004a99] px-4 py-2 text-sm font-semibold text-white hover:bg-[#003773] transition-colors"
              >
                {promptState.confirmLabel || 'Zapisz'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div
          className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm font-medium shadow-md ${
                t.type === 'success'
                  ? 'border-emerald-200 bg-white text-emerald-900'
                  : t.type === 'error'
                  ? 'border-rose-200 bg-white text-rose-900'
                  : 'border-slate-200 bg-white text-slate-900'
              }`}
            >
              {t.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
              {t.type === 'error' && <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />}
              {t.type === 'info' && <Info className="h-4 w-4 shrink-0 text-[#004a99]" />}
              <span className="flex-1">{t.message}</span>
              <button
                type="button"
                aria-label="Zamknij powiadomienie"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </DialogContext.Provider>
  );
}
