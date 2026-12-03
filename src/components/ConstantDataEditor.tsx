/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { BookOpen, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { ConstantLists, DEFAULT_CONSTANT_LISTS } from '../domain/constants';
import { useDialog } from './ui/DialogProvider';

interface ConstantDataEditorProps {
  constants: ConstantLists;
  storagePath?: string;
  onSaveConstants: (next: ConstantLists) => Promise<void>;
  onClose: () => void;
}

const CATEGORY_LABELS: Array<{ key: keyof ConstantLists; label: string }> = [
  { key: 'typy_stacji', label: 'Typy stacji / obudów' },
  { key: 'typy_rozdzielnic_sn', label: 'Producenci / typy rozdzielnic SN' },
  { key: 'szczegolowe_opisy_sn', label: 'Szczegółowe opisy układów SN' },
  { key: 'parametry_rozdzielnic_sn', label: 'Parametry znamionowe SN' },
  { key: 'nazwy_pol_sn', label: 'Nazwy pól SN' },
  { key: 'wyposazenie_pol_sn', label: 'Wyposażenie aparatów SN' },
  { key: 'typy_aparatow_nn', label: 'Aparatura i pola nN' },
  { key: 'kolory_ral', label: 'Paleta kolorów RAL' },
  { key: 'konstrukcje_budynku', label: 'Konstrukcje budynków' },
  { key: 'typy_dachow', label: 'Typy dachów' },
  { key: 'typy_przepustow', label: 'Typy przepustów kablowych' },
  { key: 'typy_telemechaniki', label: 'Sterowniki telemechaniki RTU' },
  { key: 'typy_polaczen_kablowych', label: 'Mosty i połączenia kablowe' },
  { key: 'dodatkowe_elementy', label: 'Elementy dodatkowe (zakres dostawy)' },
  { key: 'dostawa_nie_obejmuje', label: 'Wyłączenia z dostawy' },
  { key: 'etykiety_ceny_pozycji', label: 'Etykiety ceny pozycji' },
  { key: 'opisy_ceny_pozycji', label: 'Dopiski do ceny pozycji' },
];

export default function ConstantDataEditor({
  constants,
  storagePath,
  onSaveConstants,
  onClose,
}: ConstantDataEditorProps) {
  const [draft, setDraft] = useState<ConstantLists>(() => ({ ...constants }));
  const [activeKey, setActiveKey] = useState<keyof ConstantLists>('typy_rozdzielnic_sn');
  const [newEntry, setNewEntry] = useState('');
  const [saving, setSaving] = useState(false);
  const { confirm, toast } = useDialog();

  const items = draft[activeKey] || [];

  const handleAdd = () => {
    const clean = newEntry.trim();
    if (!clean) return;
    if (items.includes(clean)) {
      toast('Ta pozycja już istnieje w słowniku.', 'info');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      [activeKey]: [...(prev[activeKey] || []), clean],
    }));
    setNewEntry('');
  };

  const handleRemove = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      [activeKey]: (prev[activeKey] || []).filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveConstants(draft);
      toast('Słowniki techniczne ENCO zostały zapisane na serwerze.', 'success');
      onClose();
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zapisać słowników.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    const ok = await confirm({
      title: 'Przywróć domyślne słowniki ENCO',
      message: 'Czy przywrócić fabryczną listę podpowiedzi technicznych?',
      danger: true,
      confirmLabel: 'Przywróć domyślne',
    });
    if (ok) {
      setDraft({ ...DEFAULT_CONSTANT_LISTS });
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dict-modal-title"
    >
      <div className="flex h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#004a99]" />
            <div>
              <h2 id="dict-modal-title" className="text-base font-bold text-slate-900">
                Słowniki techniczne ENCO (zapis serwerowy)
              </h2>
              <p className="text-xs text-slate-500">
                Zarządzaj listami wyboru używanymi w edytorze tabelarycznym oraz konfiguratorze.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Zamknij edytor słowników"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-1 overflow-hidden">
          {/* Category list */}
          <nav className="w-64 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50 p-3 space-y-1">
            {CATEGORY_LABELS.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setActiveKey(cat.key)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  activeKey === cat.key
                    ? 'bg-[#004a99] text-white'
                    : 'text-slate-700 hover:bg-slate-200/60'
                }`}
              >
                <span className="truncate">{cat.label}</span>
                <span className="ml-2 font-mono text-[11px] opacity-80 tabular-nums">
                  {(draft[cat.key] || []).length}
                </span>
              </button>
            ))}
          </nav>

          {/* Items editor */}
          <div className="flex flex-1 flex-col overflow-hidden p-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAdd();
              }}
              className="flex items-center gap-2"
            >
              <label htmlFor="dict-new-entry" className="sr-only">
                Nowa pozycja słownika
              </label>
              <input
                id="dict-new-entry"
                type="text"
                value={newEntry}
                onChange={(e) => setNewEntry(e.target.value)}
                placeholder="Dodaj nową pozycję do wybranego słownika..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#004a99] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-4 py-2 text-sm font-semibold text-white hover:bg-[#003773]"
              >
                <Plus className="h-4 w-4" />
                <span>Dodaj</span>
              </button>
            </form>

            <div className="mt-4 flex-1 overflow-y-auto space-y-2 pr-1">
              {items.map((item, idx) => (
                <div
                  key={`${idx}-${item}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-800"
                >
                  <span className="flex-1">{item}</span>
                  <button
                    type="button"
                    aria-label={`Usuń pozycję ${item}`}
                    onClick={() => handleRemove(idx)}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Przywróć domyślne</span>
            </button>
            {storagePath && (
              <span className="text-[11px] text-slate-500">
                Plik na serwerze:{' '}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-700 border border-slate-200">
                  {storagePath}
                </code>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Anuluj
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-4 py-2 text-sm font-semibold text-white hover:bg-[#003773] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Zapisywanie...' : 'Zapisz słowniki'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
