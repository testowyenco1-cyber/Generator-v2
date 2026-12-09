/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  GripVertical,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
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
  reorderScopeItems,
  updateScopeItemText,
} from '../../../domain/scopeLists';
import {
  applyTelemechanicsVariant,
  formatTelemechanicsDocumentText,
  resolveTelemechanicsVariant,
  TELEMECHANICS_VARIANTS,
  updateStationTelemechanics,
} from '../../../domain/telemechanics';
import EditableSelect from '../../common/EditableSelect';

interface ScopeAutoTextareaProps {
  value: string;
  placeholder: string;
  ariaLabel: string;
  testId: string;
  onChange: (value: string) => void;
  setRef: (el: HTMLTextAreaElement | null) => void;
}

function ScopeAutoTextarea({
  value,
  placeholder,
  ariaLabel,
  testId,
  onChange,
  setRef,
}: ScopeAutoTextareaProps) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);

  const syncHeight = () => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = '0px';
    const borderOffset = el.offsetHeight - el.clientHeight;
    el.style.height = `${Math.max(el.scrollHeight + borderOffset, 30)}px`;
  };

  useLayoutEffect(() => {
    syncHeight();
  }, [value]);

  useEffect(() => {
    const el = localRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncHeight();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <textarea
      ref={(el) => {
        localRef.current = el;
        setRef(el);
      }}
      rows={1}
      aria-label={ariaLabel}
      data-testid={testId}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-[30px] w-full resize-none overflow-hidden rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs leading-relaxed text-slate-700 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
    />
  );
}

interface TeleCablesSectionProps {
  station: StationItem;
  constants: ConstantLists;
  onAddConstant: (listKey: keyof ConstantLists, val: string) => void;
  onChangeStation: (next: StationItem) => void;
  onAiEnhance?: (text: string, context: string, apply: (val: string) => void) => void;
}

export default function TeleCablesSection({
  station,
  constants,
  onAddConstant,
  onChangeStation,
  onAiEnhance,
}: TeleCablesSectionProps) {
  const tele = station.telemechanika;
  const kable = station.polaczenia_kablowe;
  const currentVariant = resolveTelemechanicsVariant(tele);

  type ScopeFieldKey = 'dodatkowe_elementy' | 'dostawa_nie_obejmuje';
  const [dragState, setDragState] = useState<{
    field: ScopeFieldKey;
    fromIndex: number;
    overIndex: number;
  } | null>(null);
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const [openPickerField, setOpenPickerField] = useState<ScopeFieldKey | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const itemRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const pickerContainerRefs = useRef<Record<ScopeFieldKey, HTMLDivElement | null>>({
    dodatkowe_elementy: null,
    dostawa_nie_obejmuje: null,
  });

  useEffect(() => {
    if (!pendingFocusId) return;
    const el = textareaRefs.current[pendingFocusId];
    if (el) {
      el.focus();
      setPendingFocusId(null);
    }
  }, [pendingFocusId, station.dodatkowe_elementy, station.dostawa_nie_obejmuje]);

  useEffect(() => {
    if (!openPickerField) return;
    const handlePointerDown = (event: MouseEvent) => {
      const container = pickerContainerRefs.current[openPickerField];
      if (container && !container.contains(event.target as Node)) {
        setOpenPickerField(null);
        setPickerSearch('');
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenPickerField(null);
        setPickerSearch('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openPickerField]);

  const handleAddScopeItem = (field: ScopeFieldKey, initialText = '') => {
    const prefix = field === 'dodatkowe_elementy' ? 'ext' : 'exc';
    const newId = makeId(prefix);
    onChangeStation({
      ...station,
      [field]: addScopeItem(station[field], newId, initialText, prefix),
    });
    if (!initialText) {
      setPendingFocusId(newId);
    }
  };

  const handleAddScopeItemFromDictionary = (field: ScopeFieldKey, entryText: string) => {
    const prefix = field === 'dodatkowe_elementy' ? 'ext' : 'exc';
    const newId = makeId(prefix);
    onChangeStation({
      ...station,
      [field]: addScopeItemFromDictionary(station[field], newId, entryText, prefix),
    });
  };

  const handleUpdateScopeItem = (field: ScopeFieldKey, itemId: string, tekst: string) => {
    const prefix = field === 'dodatkowe_elementy' ? 'ext' : 'exc';
    onChangeStation({
      ...station,
      [field]: updateScopeItemText(station[field], itemId, tekst, prefix),
    });
  };

  const handleRemoveScopeItem = (field: ScopeFieldKey, itemId: string) => {
    const prefix = field === 'dodatkowe_elementy' ? 'ext' : 'exc';
    onChangeStation({
      ...station,
      [field]: removeScopeItem(station[field], itemId, prefix),
    });
  };

  const handleMoveScopeItemUp = (field: ScopeFieldKey, index: number) => {
    const prefix = field === 'dodatkowe_elementy' ? 'ext' : 'exc';
    onChangeStation({
      ...station,
      [field]: moveScopeItemUp(station[field], index, prefix),
    });
  };

  const handleMoveScopeItemDown = (field: ScopeFieldKey, index: number) => {
    const prefix = field === 'dodatkowe_elementy' ? 'ext' : 'exc';
    onChangeStation({
      ...station,
      [field]: moveScopeItemDown(station[field], index, prefix),
    });
  };

  const handleReorderScopeItem = (field: ScopeFieldKey, fromIndex: number, toIndex: number) => {
    const prefix = field === 'dodatkowe_elementy' ? 'ext' : 'exc';
    onChangeStation({
      ...station,
      [field]: reorderScopeItems(station[field], fromIndex, toIndex, prefix),
    });
  };

  const renderDynamicScopeSection = (
    field: ScopeFieldKey,
    title: string,
    placeholder: string,
    testIdPrefix: string
  ) => {
    const prefix = field === 'dodatkowe_elementy' ? 'ext' : 'exc';
    const items = getScopeSectionItems(station[field], prefix);
    const dictionaryEntries = constants[field] || [];
    const isPickerOpen = openPickerField === field;
    const filteredDictionary = isPickerOpen
      ? filterScopeDictionary(dictionaryEntries, pickerSearch)
      : [];
    const addedCounts = new Map<string, number>();
    for (const item of items) {
      const normalized = item.tekst.trim();
      if (!normalized) continue;
      addedCounts.set(normalized, (addedCounts.get(normalized) || 0) + 1);
    }

    return (
      <section
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
        data-testid={`${testIdPrefix}-section`}
      >
        <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
          {title}
        </h3>

        <div className="space-y-2" data-testid={`${testIdPrefix}-list`}>
          {items.length === 0 ? (
            <p className="py-1 text-xs italic text-slate-400">
              Brak pozycji — sekcja nie pojawi się w dokumencie oferty.
            </p>
          ) : (
            items.map((item, idx) => {
              const isDragging =
                dragState?.field === field && dragState.fromIndex === idx;
              const isDropTarget =
                dragState?.field === field &&
                dragState.overIndex === idx &&
                dragState.fromIndex !== idx;

              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    itemRowRefs.current[item.id] = el;
                  }}
                  data-testid={`${testIdPrefix}-row-${idx}`}
                  onDragOver={(e) => {
                    if (dragState?.field !== field) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragState.overIndex !== idx) {
                      setDragState({ ...dragState, overIndex: idx });
                    }
                  }}
                  onDrop={(e) => {
                    if (dragState?.field !== field) return;
                    e.preventDefault();
                    const fromIdx = dragState.fromIndex;
                    setDragState(null);
                    if (fromIdx !== idx) {
                      handleReorderScopeItem(field, fromIdx, idx);
                    }
                  }}
                  className={`flex items-start gap-1 rounded-lg transition-colors ${
                    isDragging
                      ? 'opacity-50'
                      : isDropTarget
                      ? 'bg-blue-50/50 ring-1 ring-[#004a99]/40'
                      : ''
                  }`}
                >
                  <div
                    draggable={items.length > 1}
                    aria-label={`Przeciągnij pozycję ${idx + 1} w sekcji ${title}`}
                    title="Przeciągnij, aby zmienić kolejność"
                    onDragStart={(e) => {
                      setDragState({ field, fromIndex: idx, overIndex: idx });
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', `${field}:${idx}`);
                      const rowEl = itemRowRefs.current[item.id];
                      if (rowEl && e.dataTransfer.setDragImage) {
                        e.dataTransfer.setDragImage(rowEl, 16, 16);
                      }
                    }}
                    onDragEnd={() => setDragState(null)}
                    className={`mt-2 shrink-0 select-none text-slate-300 transition-colors ${
                      items.length > 1
                        ? 'cursor-grab hover:text-slate-500 active:cursor-grabbing'
                        : 'cursor-default opacity-40'
                    }`}
                  >
                    <GripVertical className="h-3.5 w-3.5" />
                  </div>

                  <ScopeAutoTextarea
                    value={item.tekst}
                    placeholder={placeholder}
                    ariaLabel={`${title} — pozycja ${idx + 1}`}
                    testId={`${testIdPrefix}-input-${idx}`}
                    onChange={(nextVal) => handleUpdateScopeItem(field, item.id, nextVal)}
                    setRef={(el) => {
                      textareaRefs.current[item.id] = el;
                    }}
                  />

                  <div className="flex shrink-0 items-center pt-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Przesuń w górę pozycję ${idx + 1} (${title})`}
                      title="Przesuń w górę"
                      onClick={() => handleMoveScopeItemUp(field, idx)}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-25"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      aria-label={`Przesuń w dół pozycję ${idx + 1} (${title})`}
                      title="Przesuń w dół"
                      onClick={() => handleMoveScopeItemDown(field, idx)}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-25"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Usuń pozycję ${idx + 1} (${title})`}
                      data-testid={`${testIdPrefix}-remove-${idx}`}
                      title="Usuń pozycję"
                      onClick={() => handleRemoveScopeItem(field, item.id)}
                      className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div
          ref={(el) => {
            pickerContainerRefs.current[field] = el;
          }}
          className="space-y-2.5 pt-1"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid={`${testIdPrefix}-dict-toggle`}
              aria-expanded={isPickerOpen}
              onClick={() => {
                if (isPickerOpen) {
                  setOpenPickerField(null);
                  setPickerSearch('');
                } else {
                  setOpenPickerField(field);
                  setPickerSearch('');
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isPickerOpen
                  ? 'border-[#004a99] bg-blue-50/70 text-[#004a99]'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-[#004a99]/40 hover:bg-slate-50 hover:text-[#004a99]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Wybierz ze słownika</span>
              <span className="font-mono text-[11px] opacity-75">
                ({dictionaryEntries.length})
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  isPickerOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              data-testid={`${testIdPrefix}-add`}
              onClick={() => handleAddScopeItem(field)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#004a99]/40 hover:bg-slate-50 hover:text-[#004a99]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Dodaj własną pozycję</span>
            </button>
          </div>

          {isPickerOpen && (
            <div
              data-testid={`${testIdPrefix}-dict-panel`}
              className="rounded-lg border border-slate-200 bg-slate-50/90 p-3 space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    autoFocus
                    aria-label={`Szukaj w słowniku: ${title}`}
                    data-testid={`${testIdPrefix}-dict-search`}
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Szukaj..."
                    className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                  />
                  {pickerSearch && (
                    <button
                      type="button"
                      aria-label="Wyczyść wyszukiwanie w słowniku"
                      onClick={() => setPickerSearch('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-dict-close`}
                  onClick={() => {
                    setOpenPickerField(null);
                    setPickerSearch('');
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Zamknij
                </button>
              </div>

              <div
                data-testid={`${testIdPrefix}-dict-list`}
                className="max-h-56 overflow-y-auto space-y-1 pr-0.5"
              >
                {dictionaryEntries.length === 0 ? (
                  <p className="rounded-md border border-dashed border-slate-200 bg-white px-3 py-3 text-center text-xs text-slate-500">
                    Słownik jest pusty. Możesz dodać własną pozycję lub uzupełnić słownik w module baz danych.
                  </p>
                ) : filteredDictionary.length === 0 ? (
                  <div className="space-y-2 rounded-md border border-dashed border-slate-200 bg-white p-3 text-xs text-slate-600">
                    <p>
                      Brak pozycji w słowniku pasujących do „{pickerSearch.trim()}”.
                    </p>
                    {pickerSearch.trim() && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            handleAddScopeItem(field, pickerSearch.trim());
                            setPickerSearch('');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Dodaj jako własną pozycję</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const txt = pickerSearch.trim();
                            onAddConstant(field, txt);
                            handleAddScopeItemFromDictionary(field, txt);
                            setPickerSearch('');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#004a99]/30 bg-blue-50/70 px-2.5 py-1 text-[11px] font-semibold text-[#004a99] hover:bg-blue-100/70"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Zapisz w słowniku i dodaj do oferty</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  filteredDictionary.map((entry, dictIdx) => {
                    const existingCount = addedCounts.get(entry) || 0;
                    return (
                      <button
                        key={`${field}-dict-${dictIdx}-${entry}`}
                        type="button"
                        data-testid={`${testIdPrefix}-dict-option-${dictIdx}`}
                        onClick={() => handleAddScopeItemFromDictionary(field, entry)}
                        className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs text-slate-700 transition-colors hover:border-[#004a99]/50 hover:bg-blue-50/50 hover:text-[#004a99]"
                      >
                        <span className="leading-snug">{entry}</span>
                        {existingCount > 0 ? (
                          <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            {existingCount > 1 ? `W ofercie ×${existingCount}` : 'W ofercie'}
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
      </section>
    );
  };

  return (
    <div className="space-y-6">
      {/* Telemechanics */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">05 — Telemechanika i telemetria</h3>
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={!station.pomin_telemechanike && tele.wlaczone}
                onChange={(e) =>
                  onChangeStation(
                    updateStationTelemechanics(
                      station,
                      { ...tele, wlaczone: e.target.checked },
                      !e.target.checked
                    )
                  )
                }
                className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
              />
              <span>Telemechanika włączona</span>
            </label>
          </div>
        </div>

        {!station.pomin_telemechanike && tele.wlaczone && (
          <div className="space-y-4">
            <div>
              <div className="mb-2 text-xs font-semibold text-slate-700">
                Wybierz opis telemechaniki do oferty
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {TELEMECHANICS_VARIANTS.map((variant) => {
                  const selected = currentVariant === variant;
                  return (
                    <label
                      key={variant}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 transition-colors ${
                        selected
                          ? 'border-[#004a99] bg-blue-50/50 text-[#004a99]'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`tele-variant-${station.id}`}
                        checked={selected}
                        onChange={() =>
                          onChangeStation(
                            updateStationTelemechanics(
                              station,
                              applyTelemechanicsVariant(tele, variant),
                              false
                            )
                          )
                        }
                        className="h-4 w-4 shrink-0 text-[#004a99]"
                      />
                      <span className="text-xs font-semibold leading-snug">
                        {variant === 'Własny opis' ? 'Własny opis (wpisz ręcznie)' : variant}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {currentVariant === 'Własny opis' && (
              <div>
                <label
                  htmlFor={`tele-custom-${station.id}`}
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Własny opis telemechaniki (do uzupełnienia ręcznie)
                </label>
                <input
                  id={`tele-custom-${station.id}`}
                  type="text"
                  value={tele.sterownik}
                  placeholder="np. Szafa telemechaniki - ze sterownikiem ... (wpisz treść do dokumentu)"
                  onChange={(e) =>
                    onChangeStation(
                      updateStationTelemechanics(
                        station,
                        {
                          ...tele,
                          wlaczone: true,
                          wariant: 'Własny opis',
                          sterownik: e.target.value,
                        },
                        false
                      )
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                />
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Treść w dokumencie oferty
              </div>
              <div className="mt-1 text-sm font-medium text-slate-900">
                {formatTelemechanicsDocumentText(tele)}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="tele-sensory" className="text-xs font-semibold text-slate-700">
                  Dodatkowe uwagi / sensory (opcjonalnie)
                </label>
                {onAiEnhance && tele.sensory?.trim() && (
                  <button
                    type="button"
                    onClick={() =>
                      onAiEnhance(tele.sensory, 'Opis telemechaniki i sensorów telemetrycznych', (val) =>
                        onChangeStation({
                          ...station,
                          telemechanika: { ...tele, sensory: val },
                        })
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#004a99] hover:underline"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Ulepsz z AI</span>
                  </button>
                )}
              </div>
              <textarea
                id="tele-sensory"
                rows={2}
                value={tele.sensory}
                placeholder="Opcjonalnie — pozostaw puste, aby w ofercie pojawił się wyłącznie wybrany wariant powyżej."
                onChange={(e) =>
                  onChangeStation({
                    ...station,
                    telemechanika: { ...tele, sensory: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm placeholder:text-slate-400"
              />
            </div>
          </div>
        )}
      </section>

      {/* Cable bridges */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">06 — Mosty i połączenia kablowe</h3>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={station.pomin_polaczenia_kablowe}
              onChange={(e) =>
                onChangeStation({ ...station, pomin_polaczenia_kablowe: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
            />
            <span>Pomiń sekcję mostów kablowych</span>
          </label>
        </div>

        {!station.pomin_polaczenia_kablowe && (
          <div className="space-y-4">
            <EditableSelect
              label="Most kablowy SN"
              value={kable.most_sn}
              onChange={(val) =>
                onChangeStation({
                  ...station,
                  polaczenia_kablowe: { ...kable, most_sn: val },
                })
              }
              listKey="typy_polaczen_kablowych"
              constants={constants}
              onAddConstant={onAddConstant}
            />
            <EditableSelect
              label="Most kablowy nN"
              value={kable.most_nn}
              onChange={(val) =>
                onChangeStation({
                  ...station,
                  polaczenia_kablowe: { ...kable, most_nn: val },
                })
              }
              listKey="typy_polaczen_kablowych"
              constants={constants}
              onAddConstant={onAddConstant}
            />
            <div>
              <label htmlFor="kabel-inne" className="mb-1 block text-xs font-semibold text-slate-700">
                Dodatkowe połączenia i osprzęt (każdy punkt w nowej linii)
              </label>
              <textarea
                id="kabel-inne"
                rows={2}
                value={kable.inne}
                onChange={(e) =>
                  onChangeStation({
                    ...station,
                    polaczenia_kablowe: { ...kable, inne: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}
      </section>

      {/* Scope: Dostawa obejmuje & Dostawa nie obejmuje */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {renderDynamicScopeSection(
          'dodatkowe_elementy',
          '07 — Dostawa obejmuje',
          'Wpisz pozycję objętą dostawą...',
          'extras-scope'
        )}

        {renderDynamicScopeSection(
          'dostawa_nie_obejmuje',
          'Dostawa nie obejmuje',
          'Wpisz pozycję wyłączoną z dostawy...',
          'exclusions-scope'
        )}
      </div>
    </div>
  );
}
