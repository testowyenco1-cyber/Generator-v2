/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  ConstantLists,
  DEFAULT_CONSTANT_LISTS,
  cloneConstantLists,
} from '../domain/constants';
import {
  MV_DICTIONARY_CATEGORIES,
  MvDictionaryCategory,
} from '../domain/mvDictionaries';
import { normalizeDictionarySearch } from '../domain/scopeLists';
import { useDialog } from './ui/DialogProvider';

interface ConstantDataEditorProps {
  constants: ConstantLists;
  storagePath?: string;
  onSaveConstants: (next: ConstantLists) => Promise<void>;
  onClose: () => void;
}

const SN_POLES_GROUP_ID = '__sn_pole_descriptions__' as const;
type SidebarSectionId = keyof ConstantLists | typeof SN_POLES_GROUP_ID;

const SIDEBAR_SECTIONS: Array<{ id: SidebarSectionId; label: string }> = [
  { id: 'typy_stacji', label: 'Typy stacji / obudów' },
  { id: 'typy_rozdzielnic_sn', label: 'Producenci / typy rozdzielnic SN' },
  { id: 'szczegolowe_opisy_sn', label: 'Szczegółowe opisy układów SN' },
  { id: 'parametry_rozdzielnic_sn', label: 'Parametry znamionowe SN' },
  { id: 'nazwy_pol_sn', label: 'Nazwy pól SN' },
  { id: SN_POLES_GROUP_ID, label: 'Opisy wyposażenia pól SN' },
  { id: 'typy_aparatow_nn', label: 'Aparatura i pola nN' },
  { id: 'kolory_ral', label: 'Paleta kolorów RAL' },
  { id: 'konstrukcje_budynku', label: 'Konstrukcje budynków' },
  { id: 'typy_dachow', label: 'Typy dachów' },
  { id: 'typy_przepustow', label: 'Typy przepustów kablowych' },
  { id: 'typy_telemechaniki', label: 'Sterowniki telemechaniki RTU' },
  { id: 'typy_polaczen_kablowych', label: 'Mosty i połączenia kablowe' },
  { id: 'dodatkowe_elementy', label: 'Elementy dostawy' },
  { id: 'dostawa_nie_obejmuje', label: 'Dostawa nie obejmuje' },
  { id: 'etykiety_ceny_pozycji', label: 'Etykiety ceny pozycji' },
  { id: 'opisy_ceny_pozycji', label: 'Dopiski do ceny pozycji' },
];

export default function ConstantDataEditor({
  constants,
  storagePath,
  onSaveConstants,
  onClose,
}: ConstantDataEditorProps) {
  const [draft, setDraft] = useState<ConstantLists>(() => cloneConstantLists(constants));
  const [activeSection, setActiveSection] = useState<SidebarSectionId>(SN_POLES_GROUP_ID);
  const [activeMvTab, setActiveMvTab] = useState<MvDictionaryCategory>('transformatorowe');
  const [newEntry, setNewEntry] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingTarget, setEditingTarget] = useState<{
    listKey: keyof ConstantLists;
    index: number;
  } | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [saving, setSaving] = useState(false);
  const { confirm, toast } = useDialog();

  const isSnGroup = activeSection === SN_POLES_GROUP_ID;
  const activeMvMeta =
    MV_DICTIONARY_CATEGORIES.find((c) => c.id === activeMvTab) || MV_DICTIONARY_CATEGORIES[0];
  const activeListKey: keyof ConstantLists = isSnGroup
    ? activeMvMeta.listKey
    : (activeSection as keyof ConstantLists);
  const activeSidebarMeta = SIDEBAR_SECTIONS.find((s) => s.id === activeSection);

  const items = draft[activeListKey] || [];
  const unassignedItems = draft.wyposazenie_pol_sn || [];

  const normalizedSearch = normalizeDictionarySearch(searchQuery);
  const searchTokens = normalizedSearch ? normalizedSearch.split(/\s+/).filter(Boolean) : [];
  const filteredEntries = items
    .map((text, index) => ({ text, index }))
    .filter(({ text }) => {
      if (searchTokens.length === 0) return true;
      const normalizedItem = normalizeDictionarySearch(text);
      return searchTokens.every((tok) => normalizedItem.includes(tok));
    });

  const switchSection = (sectionId: SidebarSectionId) => {
    setActiveSection(sectionId);
    setEditingTarget(null);
    setEditingValue('');
    setNewEntry('');
    setSearchQuery('');
  };

  const switchMvTab = (tab: MvDictionaryCategory) => {
    setActiveMvTab(tab);
    setEditingTarget(null);
    setEditingValue('');
    setNewEntry('');
    setSearchQuery('');
  };

  const handleAdd = () => {
    const clean = newEntry.trim();
    if (!clean) return;
    if (items.includes(clean)) {
      toast('Ta pozycja już istnieje w wybranym słowniku.', 'info');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      [activeListKey]: [...(prev[activeListKey] || []), clean],
    }));
    setNewEntry('');
  };

  const handleRemove = (listKey: keyof ConstantLists, idx: number) => {
    setDraft((prev) => ({
      ...prev,
      [listKey]: (prev[listKey] || []).filter((_, i) => i !== idx),
    }));
    if (editingTarget?.listKey === listKey && editingTarget.index === idx) {
      setEditingTarget(null);
      setEditingValue('');
    }
  };

  const startEdit = (listKey: keyof ConstantLists, idx: number, currentVal: string) => {
    setEditingTarget({ listKey, index: idx });
    setEditingValue(currentVal);
  };

  const cancelEdit = () => {
    setEditingTarget(null);
    setEditingValue('');
  };

  const saveEdit = () => {
    if (!editingTarget) return;
    const clean = editingValue.trim();
    if (!clean) {
      toast('Opis pozycji słownika nie może być pusty.', 'error');
      return;
    }
    const targetList = draft[editingTarget.listKey] || [];
    const duplicateIdx = targetList.findIndex(
      (item, idx) => idx !== editingTarget.index && item === clean
    );
    if (duplicateIdx >= 0) {
      toast('Taka pozycja już istnieje w tym słowniku.', 'info');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      [editingTarget.listKey]: (prev[editingTarget.listKey] || []).map((item, idx) =>
        idx === editingTarget.index ? clean : item
      ),
    }));
    setEditingTarget(null);
    setEditingValue('');
  };

  const handleAssignUnassigned = (
    unassignedIdx: number,
    targetCategory: MvDictionaryCategory
  ) => {
    const targetMeta = MV_DICTIONARY_CATEGORIES.find((c) => c.id === targetCategory);
    if (!targetMeta) return;
    const val = (draft.wyposazenie_pol_sn || [])[unassignedIdx];
    if (!val) return;

    setDraft((prev) => {
      const currentTarget = prev[targetMeta.listKey] || [];
      const nextTarget = currentTarget.includes(val)
        ? currentTarget
        : [...currentTarget, val];
      return {
        ...prev,
        wyposazenie_pol_sn: (prev.wyposazenie_pol_sn || []).filter(
          (_, i) => i !== unassignedIdx
        ),
        [targetMeta.listKey]: nextTarget,
      };
    });

    if (
      editingTarget?.listKey === 'wyposazenie_pol_sn' &&
      editingTarget.index === unassignedIdx
    ) {
      setEditingTarget(null);
      setEditingValue('');
    }
    toast(`Przypisano opis do słownika: ${targetMeta.label}.`, 'success');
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
      setDraft(cloneConstantLists(DEFAULT_CONSTANT_LISTS));
      setEditingTarget(null);
      setEditingValue('');
    }
  };

  const renderEntryRow = (
    listKey: keyof ConstantLists,
    item: string,
    idx: number,
    extraActions?: React.ReactNode
  ) => {
    const isEditing =
      editingTarget?.listKey === listKey && editingTarget.index === idx;

    return (
      <div
        key={`${listKey}-${idx}-${item}`}
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-800"
      >
        {isEditing ? (
          <div className="flex flex-1 items-center gap-2 min-w-0">
            <input
              type="text"
              aria-label="Edytuj treść opisu słownika"
              value={editingValue}
              autoFocus
              onChange={(e) => setEditingValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  saveEdit();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancelEdit();
                }
              }}
              className="flex-1 min-w-0 rounded-md border border-[#004a99] bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#004a99]/20"
            />
            <button
              type="button"
              aria-label="Zapisz edytowaną pozycję"
              onClick={saveEdit}
              className="rounded-md bg-[#004a99] p-1.5 text-white hover:bg-[#003773]"
              title="Zapisz"
            >
              <Check className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Anuluj edycję"
              onClick={cancelEdit}
              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
              title="Anuluj"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <span className="flex-1 min-w-[200px] leading-snug">{item}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {extraActions}
              <button
                type="button"
                aria-label={`Edytuj pozycję ${item}`}
                title="Edytuj opis"
                onClick={() => startEdit(listKey, idx, item)}
                className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-[#004a99]"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={`Usuń pozycję ${item}`}
                title="Usuń opis"
                onClick={() => handleRemove(listKey, idx)}
                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  const snGroupTotalCount =
    (draft.wyposazenie_pol_sn_transformatorowe?.length || 0) +
    (draft.wyposazenie_pol_sn_liniowe?.length || 0) +
    (draft.wyposazenie_pol_sn_pomiarowe?.length || 0);

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dict-modal-title"
    >
      <div className="flex h-[84vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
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
            {SIDEBAR_SECTIONS.map((cat) => {
              const count =
                cat.id === SN_POLES_GROUP_ID
                  ? snGroupTotalCount
                  : (draft[cat.id as keyof ConstantLists] || []).length;
              const isSelected = activeSection === cat.id;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => switchSection(cat.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'bg-[#004a99] text-white'
                      : 'text-slate-700 hover:bg-slate-200/60'
                  }`}
                >
                  <span className="truncate">{cat.label}</span>
                  <span className="ml-2 flex items-center gap-1 font-mono text-[11px] opacity-85 tabular-nums">
                    <span>{count}</span>
                    {cat.id === SN_POLES_GROUP_ID && unassignedItems.length > 0 && (
                      <span
                        title={`${unassignedItems.length} nieprzypisanych opisów z poprzedniej bazy`}
                        className={`rounded px-1 text-[10px] font-bold ${
                          isSelected
                            ? 'bg-amber-300 text-slate-900'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        +{unassignedItems.length}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Items editor */}
          <div className="flex flex-1 flex-col overflow-hidden p-5">
            {isSnGroup && (
              <div className="mb-4 space-y-2 border-b border-slate-200 pb-3">
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Słowniki opisów pól SN">
                  {MV_DICTIONARY_CATEGORIES.map((cat, idx) => {
                    const tabCount = (draft[cat.listKey] || []).length;
                    const active = activeMvTab === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => switchMvTab(cat.id)}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#004a99] bg-[#004a99] text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span>
                          {idx + 1}. {cat.label}
                        </span>
                        <span className="font-mono text-[11px] opacity-85 tabular-nums">
                          ({tabCount})
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-500">{activeMvMeta.description}</p>
              </div>
            )}

            {!isSnGroup && activeSidebarMeta && (
              <div className="mb-3 border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-slate-900">
                  {activeSection === 'dodatkowe_elementy'
                    ? 'Elementy dostawy (Dostawa obejmuje)'
                    : activeSidebarMeta.label}
                </h3>
                {activeSection === 'dodatkowe_elementy' && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    Baza dostępnych propozycji do sekcji „07 — Dostawa obejmuje”. Zmiana lub usunięcie pozycji tutaj nie modyfikuje wcześniej zapisanych ofert.
                  </p>
                )}
              </div>
            )}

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
                placeholder={
                  isSnGroup
                    ? `Dodaj nowy opis wyłącznie do słownika: ${activeMvMeta.label}...`
                    : 'Dodaj nową pozycję do wybranego słownika...'
                }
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

            {items.length > 0 && (
              <div className="relative mt-2.5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="Szukaj w wybranym słowniku"
                  data-testid="dict-manager-search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtruj wpisy w tym słowniku..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#004a99] focus:bg-white focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Wyczyść filtr słownika"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className="mt-3 flex-1 overflow-y-auto space-y-4 pr-1">
              <div className="space-y-2">
                {items.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-6 text-center text-xs text-slate-500">
                    Brak wpisów w tym słowniku. Dodaj nową pozycję powyżej
                    {isSnGroup && unassignedItems.length > 0
                      ? ' lub przypisz opis z sekcji poniżej.'
                      : '.'}
                  </div>
                ) : filteredEntries.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-6 text-center text-xs text-slate-500">
                    Brak wpisów pasujących do filtra „{searchQuery.trim()}”.
                  </div>
                ) : (
                  filteredEntries.map(({ text, index }) =>
                    renderEntryRow(activeListKey, text, index)
                  )
                )}
              </div>

              {isSnGroup && unassignedItems.length > 0 && (
                <div
                  data-testid="unassigned-sn-descriptions"
                  className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <div>
                      <h3 className="text-xs font-bold text-amber-950">
                        Nieprzypisane opisy z poprzedniej bazy ({unassignedItems.length})
                      </h3>
                      <p className="text-[11px] text-amber-800">
                        Zachowano opisy, których rodzaju pola nie dało się ustalić jednoznacznie bez zgadywania.
                        Przypisz każdy z nich do właściwego słownika lub edytuj/usuń.
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {unassignedItems.map((item, idx) =>
                      renderEntryRow(
                        'wyposazenie_pol_sn',
                        item,
                        idx,
                        <div className="flex flex-wrap items-center gap-1 mr-1">
                          {MV_DICTIONARY_CATEGORIES.map((target) => (
                            <button
                              key={target.id}
                              type="button"
                              onClick={() => handleAssignUnassigned(idx, target.id)}
                              className="rounded border border-amber-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#004a99] hover:bg-blue-50 hover:text-[#004a99]"
                            >
                              → {target.label}
                            </button>
                          ))}
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}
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
