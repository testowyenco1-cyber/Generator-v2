/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpen, ChevronDown, Plus, Search, Trash2, X } from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import { StationItem } from '../../../domain/types';
import { makeId } from '../../../domain/migration';
import {
  addScopeItem,
  addScopeItemFromDictionary,
  filterScopeDictionary,
  getScopeSectionItems,
  moveScopeItemDown,
  moveScopeItemUp,
  removeScopeItem,
  updateScopeItemText,
} from '../../../domain/scopeLists';

export type ScopeFieldKey = 'dodatkowe_elementy' | 'dostawa_nie_obejmuje';

interface ExpandedScopeListProps {
  station: StationItem;
  stationLabel: string;
  field: ScopeFieldKey;
  title: string;
  placeholder: string;
  constants: ConstantLists;
  onAddConstant?: (listKey: keyof ConstantLists, val: string) => void;
  onChangeStation: (next: StationItem) => void;
}

export default function ExpandedScopeList({
  station,
  stationLabel,
  field,
  title,
  placeholder,
  constants,
  onAddConstant,
  onChangeStation,
}: ExpandedScopeListProps) {
  const uid = useId();
  const prefix = field === 'dodatkowe_elementy' ? 'ext' : 'exc';
  const items = getScopeSectionItems(station[field], prefix);
  const dictionaryEntries = constants[field] || [];

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const inputRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  useEffect(() => {
    if (!pendingFocusId) return;
    const el = inputRefs.current[pendingFocusId];
    if (el) {
      el.focus();
      setPendingFocusId(null);
    }
  }, [pendingFocusId, items.length]);

  useEffect(() => {
    if (!isPickerOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setIsPickerOpen(false);
        setPickerSearch('');
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsPickerOpen(false);
        setPickerSearch('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPickerOpen]);

  const filteredDictionary = isPickerOpen
    ? filterScopeDictionary(dictionaryEntries, pickerSearch)
    : [];

  const addedCounts = new Map<string, number>();
  for (const item of items) {
    const trimmed = item.tekst.trim();
    if (trimmed) {
      addedCounts.set(trimmed, (addedCounts.get(trimmed) || 0) + 1);
    }
  }

  const handleAddEmpty = (initialText = '') => {
    const newId = makeId(prefix);
    onChangeStation({
      ...station,
      [field]: addScopeItem(station[field], newId, initialText, prefix),
    });
    if (!initialText) {
      setPendingFocusId(newId);
    }
  };

  const handleAddFromDict = (entryText: string) => {
    const newId = makeId(prefix);
    onChangeStation({
      ...station,
      [field]: addScopeItemFromDictionary(station[field], newId, entryText, prefix),
    });
  };

  return (
    <div
      className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-2.5"
      data-testid={`table-scope-${station.id}-${field}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-800">
          {title}{' '}
          <span className="font-mono text-[11px] font-normal text-slate-500">
            ({items.length})
          </span>
        </span>
      </div>

      <div className="space-y-1.5">
        {items.length === 0 ? (
          <p className="py-1 text-xs italic text-slate-400">
            Brak pozycji — sekcja pominięta w dokumencie.
          </p>
        ) : (
          items.map((item, idx) => (
            <div key={item.id} className="flex items-start gap-1">
              <textarea
                ref={(el) => {
                  inputRefs.current[item.id] = el;
                }}
                id={`${uid}-${item.id}`}
                rows={1}
                aria-label={`${title} — pozycja ${idx + 1} (${stationLabel})`}
                value={item.tekst}
                placeholder={placeholder}
                onChange={(e) =>
                  onChangeStation({
                    ...station,
                    [field]: updateScopeItemText(station[field], item.id, e.target.value, prefix),
                  })
                }
                className="min-w-0 min-h-[30px] flex-1 resize-y rounded-md border border-slate-300 bg-white px-2 py-1 text-xs leading-snug text-slate-800 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
              />
              <div className="flex shrink-0 items-center pt-0.5">
                <button
                  type="button"
                  disabled={idx === 0}
                  aria-label={`Przesuń w górę pozycję ${idx + 1} (${title}, ${stationLabel})`}
                  title="Przesuń w górę"
                  onClick={() =>
                    onChangeStation({
                      ...station,
                      [field]: moveScopeItemUp(station[field], idx, prefix),
                    })
                  }
                  className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  aria-label={`Przesuń w dół pozycję ${idx + 1} (${title}, ${stationLabel})`}
                  title="Przesuń w dół"
                  onClick={() =>
                    onChangeStation({
                      ...station,
                      [field]: moveScopeItemDown(station[field], idx, prefix),
                    })
                  }
                  className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label={`Usuń pozycję ${idx + 1} (${title}, ${stationLabel})`}
                  title="Usuń pozycję"
                  onClick={() =>
                    onChangeStation({
                      ...station,
                      [field]: removeScopeItem(station[field], item.id, prefix),
                    })
                  }
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div ref={pickerRef} className="space-y-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-expanded={isPickerOpen}
            aria-label={`Wybierz ze słownika: ${title} (${stationLabel})`}
            onClick={() => {
              setIsPickerOpen((prev) => !prev);
              setPickerSearch('');
            }}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              isPickerOpen
                ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                : 'border-slate-300 bg-white text-slate-700 hover:border-[#004a99]/40 hover:text-[#004a99]'
            }`}
          >
            <BookOpen className="h-3 w-3" />
            <span>Ze słownika ({dictionaryEntries.length})</span>
            <ChevronDown
              className={`h-3 w-3 transition-transform ${isPickerOpen ? 'rotate-180' : ''}`}
            />
          </button>

          <button
            type="button"
            aria-label={`Dodaj własną pozycję: ${title} (${stationLabel})`}
            onClick={() => handleAddEmpty('')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#004a99]/40 hover:text-[#004a99]"
          >
            <Plus className="h-3 w-3" />
            <span>Dodaj własną</span>
          </button>
        </div>

        {isPickerOpen && (
          <div className="rounded-md border border-slate-200 bg-white p-2.5 space-y-2 shadow-sm">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  autoFocus
                  aria-label={`Szukaj w słowniku: ${title} (${stationLabel})`}
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Szukaj w słowniku..."
                  className="w-full rounded border border-slate-300 bg-white py-1 pl-7 pr-6 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                />
                {pickerSearch && (
                  <button
                    type="button"
                    aria-label="Wyczyść szukanie"
                    onClick={() => setPickerSearch('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPickerOpen(false);
                  setPickerSearch('');
                }}
                className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              >
                Zamknij
              </button>
            </div>

            <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
              {dictionaryEntries.length === 0 ? (
                <p className="py-2 text-center text-xs text-slate-400">
                  Słownik jest pusty.
                </p>
              ) : filteredDictionary.length === 0 ? (
                <div className="space-y-1.5 rounded border border-dashed border-slate-200 p-2 text-xs text-slate-600">
                  <p>Brak wyników dla „{pickerSearch.trim()}”.</p>
                  {pickerSearch.trim() && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          handleAddEmpty(pickerSearch.trim());
                          setPickerSearch('');
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Dodaj tylko do oferty</span>
                      </button>
                      {onAddConstant && (
                        <button
                          type="button"
                          onClick={() => {
                            const txt = pickerSearch.trim();
                            onAddConstant(field, txt);
                            handleAddFromDict(txt);
                            setPickerSearch('');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#004a99]/30 bg-blue-50/70 px-2 py-1 text-[11px] font-semibold text-[#004a99] hover:bg-blue-100"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Zapisz w słowniku i dodaj</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                filteredDictionary.map((entry, dictIdx) => {
                  const existingCount = addedCounts.get(entry) || 0;
                  return (
                    <button
                      key={`${uid}-dict-${dictIdx}`}
                      type="button"
                      onClick={() => handleAddFromDict(entry)}
                      className="flex w-full items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50/40 px-2 py-1 text-left text-xs text-slate-700 hover:border-[#004a99]/50 hover:bg-blue-50/50 hover:text-[#004a99]"
                    >
                      <span className="leading-snug">{entry}</span>
                      {existingCount > 0 ? (
                        <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          {existingCount > 1 ? `×${existingCount}` : 'Dodano'}
                        </span>
                      ) : (
                        <span className="shrink-0 text-[11px] font-semibold text-[#004a99]">
                          + Dodaj
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
