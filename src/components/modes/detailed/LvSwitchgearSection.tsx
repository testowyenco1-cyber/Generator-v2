/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, GripVertical, Plus, Sparkles, Trash2 } from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import {
  DEFAULT_AUXILIARY_POWER_DESCRIPTION,
  LvPole,
  LvSwitchgearSpec,
  StationItem,
} from '../../../domain/types';
import { makeId } from '../../../domain/migration';
import {
  applyLvOutgoingVariant,
  countLvRegularOutgoingPoles,
  countLvThreeSlotGeneratorPoles,
  countLvThreeSlotGeneratorUnits,
  countLvTotalPoles,
  DEFAULT_LV_OUTGOING_VARIANT,
  getLvOutgoingVariantDisplay,
  getLvPoleSlotMultiplier,
  isCanonicalLvVariant,
  isLvOutgoingPole,
  isLvThreeSlotGeneratorPole,
  LV_OUTGOING_VARIANTS,
  moveLvPoleDown,
  moveLvPoleUp,
  parsePoleCount,
  reorderLvPoles,
  syncLvOutgoingWithCount,
} from '../../../domain/switchgear';
import {
  getStationLvSwitchgears,
  parseUnitMultiplier,
  withStationLvSwitchgears,
} from '../../../domain/multiUnit';
import EditableSelect from '../../common/EditableSelect';

interface LvSwitchgearSectionProps {
  station: StationItem;
  constants: ConstantLists;
  onAddConstant: (listKey: keyof ConstantLists, val: string) => void;
  onChangeStation: (next: StationItem) => void;
  onAiEnhance?: (text: string, context: string, apply: (val: string) => void) => void;
}

export default function LvSwitchgearSection({
  station,
  constants,
  onAddConstant,
  onChangeStation,
  onAiEnhance,
}: LvSwitchgearSectionProps) {
  const [selectedUnitIdx, setSelectedUnitIdx] = useState(0);
  const [draggedPoleIdx, setDraggedPoleIdx] = useState<number | null>(null);
  const [dragOverPoleIdx, setDragOverPoleIdx] = useState<number | null>(null);
  const rowRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    setSelectedUnitIdx(0);
    setDraggedPoleIdx(null);
    setDragOverPoleIdx(null);
  }, [station.id]);

  const lvUnits = getStationLvSwitchgears(station);
  const safeIdx = Math.min(selectedUnitIdx, Math.max(0, lvUnits.length - 1));
  const nn = lvUnits[safeIdx] || station.rozdzielnica_nn;

  const replaceCurrentNn = (nextNn: LvSwitchgearSpec) => {
    const nextList = lvUnits.map((item, idx) => (idx === safeIdx ? nextNn : item));
    onChangeStation(withStationLvSwitchgears(station, nextList));
  };

  const updateNn = (patch: Partial<LvSwitchgearSpec>) => {
    replaceCurrentNn({ ...nn, ...patch });
  };

  const handleAddNnUnit = () => {
    const clone: LvSwitchgearSpec = JSON.parse(JSON.stringify(nn));
    clone.id = makeId('lv');
    clone.nazwa = `Rozdzielnica nN ${lvUnits.length + 1}`;
    clone.ilosc_sztuk = '1';
    clone.pola = (clone.pola || []).map((p) => ({ ...p, id: makeId('nn-pole') }));
    const nextList = [...lvUnits, clone];
    onChangeStation(withStationLvSwitchgears(station, nextList));
    setSelectedUnitIdx(nextList.length - 1);
  };

  const handleRemoveNnUnit = (idxToRemove: number) => {
    if (lvUnits.length <= 1) return;
    const nextList = lvUnits.filter((_, idx) => idx !== idxToRemove);
    onChangeStation(withStationLvSwitchgears(station, nextList));
    setSelectedUnitIdx(Math.max(0, Math.min(idxToRemove, nextList.length - 1)));
  };

  const applyNextPoles = (nextPola: LvPole[]) => {
    const totalCount = countLvTotalPoles(nextPola);
    const hasCountableBays = nextPola.some(
      (p) => isLvOutgoingPole(p) || isLvThreeSlotGeneratorPole(p)
    );
    updateNn({
      pola: nextPola,
      ...(hasCountableBays ? { ilosc_pol: String(totalCount) } : {}),
    });
  };

  const updatePole = (poleId: string, patch: Partial<LvPole>) => {
    applyNextPoles(nn.pola.map((p) => (p.id === poleId ? { ...p, ...patch } : p)));
  };

  const addPole = () => {
    applyNextPoles([
      ...nn.pola,
      {
        id: makeId('nn-pole'),
        nazwa: 'Pola odpływowe (bez wkładek bezpiecznikowych)',
        parametry: nn.typ_pola_odplywowego || DEFAULT_LV_OUTGOING_VARIANT,
        ilosc: '1',
      },
    ]);
  };

  const addGeneratorPole = () => {
    applyNextPoles([
      ...nn.pola,
      {
        id: makeId('nn-pole'),
        nazwa: 'Zasilanie agregatu',
        parametry: 'SL3-3-3: 910A (zasilanie agregatu)',
        ilosc: '1',
      },
    ]);
  };

  const removePole = (poleId: string) => {
    applyNextPoles(nn.pola.filter((p) => p.id !== poleId));
  };

  const handleMovePoleUp = (index: number) => {
    applyNextPoles(moveLvPoleUp(nn.pola, index));
  };

  const handleMovePoleDown = (index: number) => {
    applyNextPoles(moveLvPoleDown(nn.pola, index));
  };

  const handleReorderPole = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    applyNextPoles(reorderLvPoles(nn.pola, fromIndex, toIndex));
  };

  const regularOutgoingCount = countLvRegularOutgoingPoles(nn.pola);
  const threeSlotUnitsCount = countLvThreeSlotGeneratorUnits(nn.pola);
  const threeSlotPolesCount = countLvThreeSlotGeneratorPoles(nn.pola);
  const totalPolesCount = countLvTotalPoles(nn.pola);
  const currentVariantDisplay = getLvOutgoingVariantDisplay(nn);
  const hasLegacyVariant =
    Boolean(currentVariantDisplay) && !isCanonicalLvVariant(currentVariantDisplay);

  return (
    <div className="space-y-6">
      {/* LV Switchgear */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">03 — Rozdzielnica nN (niskie napięcie)</h3>
            <p className="text-xs text-slate-500">Rozłącznik główny, liczba pól odpływowych i konfiguracja aparatów.</p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={station.pomin_rozdzielnice_NN}
              onChange={(e) =>
                onChangeStation({ ...station, pomin_rozdzielnice_NN: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
            />
            <span>Pomiń rozdzielnicę nN</span>
          </label>
        </div>

        {!station.pomin_rozdzielnice_NN && (
          <>
            {/* Multi-NN switcher & quantity */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {lvUnits.map((unit, idx) => {
                    const active = idx === safeIdx;
                    const qty = parseUnitMultiplier(unit.ilosc_sztuk);
                    const unitTotalCount = countLvTotalPoles(unit.pola);
                    return (
                      <button
                        key={unit.id || idx}
                        type="button"
                        onClick={() => setSelectedUnitIdx(idx)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#004a99] bg-[#004a99] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {unit.nazwa?.trim() || `Rozdzielnica nN ${idx + 1}`} ·{' '}
                        {qty > 1 ? `${qty}× ` : ''}({unitTotalCount} pól nN)
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddNnUnit}
                    className="inline-flex items-center gap-1 rounded-md border border-[#004a99]/30 bg-blue-50/70 px-2.5 py-1 text-xs font-semibold text-[#004a99] hover:bg-blue-100"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Dodaj kolejną rozdzielnicę nN</span>
                  </button>
                  {lvUnits.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveNnUnit(safeIdx)}
                      aria-label={`Usuń rozdzielnicę nN ${safeIdx + 1}`}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Usuń nN</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="nn-unit-name" className="mb-1 block text-xs font-semibold text-slate-700">
                    Oznaczenie rozdzielnicy nN (opcjonalne)
                  </label>
                  <input
                    id="nn-unit-name"
                    type="text"
                    value={nn.nazwa || ''}
                    placeholder={`np. Rozdzielnica nN-${safeIdx + 1} / Sekcja I`}
                    onChange={(e) => updateNn({ nazwa: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="nn-unit-qty" className="mb-1 block text-xs font-semibold text-slate-700">
                    Ilość identycznych rozdzielnic nN [kpl.]
                  </label>
                  <input
                    id="nn-unit-qty"
                    type="number"
                    min={1}
                    max={20}
                    value={nn.ilosc_sztuk || '1'}
                    onChange={(e) => updateNn({ ilosc_sztuk: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#004a99] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
              <div>
                <label htmlFor="nn-ilosc" className="mb-1 block text-xs font-semibold text-slate-700">
                  {threeSlotPolesCount > 0 ? 'Ilość pól nN (łącznie)' : 'Ilość pól odpływowych nN'}
                </label>
                <input
                  id="nn-ilosc"
                  type="text"
                  value={nn.ilosc_pol}
                  onChange={(e) =>
                    replaceCurrentNn(syncLvOutgoingWithCount(nn, e.target.value))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#004a99] focus:outline-none"
                />
                {threeSlotPolesCount > 0 && (
                  <p className="mt-1 text-[11px] font-medium text-amber-700">
                    w tym SL3-3-3: {threeSlotUnitsCount} szt. = {threeSlotPolesCount} pola
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="nn-typ-odplywu"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Typ pola odpływowego (NN)
                </label>
                <select
                  id="nn-typ-odplywu"
                  value={currentVariantDisplay}
                  onChange={(e) =>
                    replaceCurrentNn(applyLvOutgoingVariant(nn, e.target.value))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#004a99] focus:outline-none"
                >
                  {hasLegacyVariant && (
                    <option value={currentVariantDisplay}>
                      {currentVariantDisplay} (dotychczasowy)
                    </option>
                  )}
                  {LV_OUTGOING_VARIANTS.map((variant) => (
                    <option key={variant} value={variant}>
                      {variant}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="nn-rozl" className="mb-1 block text-xs font-semibold text-slate-700">
                  Rozłącznik zasilający
                </label>
                <select
                  id="nn-rozl"
                  value={nn.rozlacznik_zasilajacy}
                  onChange={(e) => updateNn({ rozlacznik_zasilajacy: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#004a99] focus:outline-none"
                >
                  <option value="1250A">1250A</option>
                  <option value="1600A">1600A</option>
                  <option value="Inny">Inny</option>
                </select>
              </div>
              <div>
                <label htmlFor="nn-rozl-opis" className="mb-1 block text-xs font-semibold text-slate-700">
                  Opis rozłącznika (np. SIRCO)
                </label>
                <input
                  id="nn-rozl-opis"
                  type="text"
                  value={nn.rozlacznik_niestandardowy_opis}
                  onChange={(e) => updateNn({ rozlacznik_niestandardowy_opis: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#004a99] focus:outline-none"
                />
              </div>
            </div>

            {/* Dynamic LV Poles */}
            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span
                    data-testid="nn-outgoing-poles-counter"
                    className="text-xs font-bold uppercase tracking-wide text-slate-600"
                  >
                    {threeSlotPolesCount > 0 ? (
                      <>
                        Sekcje i pola nN — łącznie pól nN: {totalPolesCount}{' '}
                        <span className="font-normal normal-case text-slate-500">
                          (odpływowe: {regularOutgoingCount} + SL3-3-3: {threeSlotUnitsCount} szt. ={' '}
                          {threeSlotPolesCount} pola · sekcji w tabeli: {nn.pola.length})
                        </span>
                      </>
                    ) : (
                      <>
                        Sekcje i pola nN — pola odpływowe: {totalPolesCount}{' '}
                        <span className="font-normal normal-case text-slate-500">
                          (sekcji w tabeli: {nn.pola.length})
                        </span>
                      </>
                    )}
                  </span>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Przeciągnij wiersz za uchwyt lub użyj przycisków ↑/↓, aby zmienić kolejność pól w ofercie i wydruku.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={addGeneratorPole}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50/80 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Dodaj SL3-3-3 (3 pola)</span>
                  </button>
                  <button
                    type="button"
                    onClick={addPole}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#004a99]/30 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-[#004a99] hover:bg-blue-100 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Dodaj pole nN</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2" data-testid="nn-poles-list">
                {nn.pola.map((pole, idx) => {
                  const isDragging = draggedPoleIdx === idx;
                  const isDropTarget = dragOverPoleIdx === idx && draggedPoleIdx !== null && draggedPoleIdx !== idx;
                  const poleMultiplier = getLvPoleSlotMultiplier(pole);
                  const poleUnits = parsePoleCount(pole.ilosc) ?? 0;
                  const poleSlots = poleUnits * poleMultiplier;
                  return (
                    <div
                      key={pole.id || idx}
                      ref={(el) => {
                        rowRefs.current[idx] = el;
                      }}
                      data-testid={`nn-pole-row-${idx}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverPoleIdx !== idx) {
                          setDragOverPoleIdx(idx);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                          if (dragOverPoleIdx === idx) {
                            setDragOverPoleIdx(null);
                          }
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const transferRaw = e.dataTransfer.getData('text/plain');
                        const parsedFrom =
                          draggedPoleIdx !== null
                            ? draggedPoleIdx
                            : Number.parseInt(transferRaw, 10);
                        setDraggedPoleIdx(null);
                        setDragOverPoleIdx(null);
                        if (Number.isInteger(parsedFrom) && parsedFrom >= 0 && parsedFrom < nn.pola.length) {
                          handleReorderPole(parsedFrom, idx);
                        }
                      }}
                      className={`flex flex-col gap-2 rounded-lg border p-3 transition-colors sm:flex-row sm:items-end ${
                        isDragging
                          ? 'border-dashed border-[#004a99] bg-blue-50/40 opacity-60'
                          : isDropTarget
                          ? 'border-[#004a99] bg-blue-50/60 ring-2 ring-[#004a99]/25'
                          : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      {/* Drag Handle */}
                      <div className="flex items-center justify-between sm:block sm:shrink-0">
                        <div
                          draggable={nn.pola.length > 1}
                          data-testid={`nn-pole-drag-${idx}`}
                          aria-label={`Przeciągnij pole nN ${idx + 1}: ${pole.nazwa || 'Sekcja'}`}
                          title="Przeciągnij, aby zmienić kolejność"
                          onDragStart={(e) => {
                            setDraggedPoleIdx(idx);
                            setDragOverPoleIdx(idx);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', String(idx));
                            const rowEl = rowRefs.current[idx];
                            if (rowEl && e.dataTransfer.setDragImage) {
                              e.dataTransfer.setDragImage(rowEl, 24, 24);
                            }
                          }}
                          onDragEnd={() => {
                            setDraggedPoleIdx(null);
                            setDragOverPoleIdx(null);
                          }}
                          className={`inline-flex h-9 w-8 select-none items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition-colors ${
                            nn.pola.length > 1
                              ? 'cursor-grab hover:border-[#004a99]/40 hover:text-[#004a99] active:cursor-grabbing'
                              : 'cursor-default opacity-40'
                          }`}
                        >
                          <GripVertical className="h-4 w-4" />
                        </div>
                        <span className="text-[11px] font-mono font-semibold text-slate-400 sm:hidden">
                          Poz. {idx + 1}
                        </span>
                      </div>

                      {/* Pole Fields */}
                      <div className="grid flex-1 min-w-0 grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                        <div className="sm:col-span-4">
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Nazwa sekcji / pola
                          </label>
                          <input
                            type="text"
                            aria-label={`Nazwa pola nN ${idx + 1}`}
                            value={pole.nazwa}
                            onChange={(e) => updatePole(pole.id, { nazwa: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-6">
                          <EditableSelect
                            label="Aparatura / parametry"
                            value={pole.parametry}
                            onChange={(val) => updatePole(pole.id, { parametry: val })}
                            listKey="typy_aparatow_nn"
                            constants={constants}
                            onAddConstant={onAddConstant}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 flex items-center justify-between gap-1 text-xs font-semibold text-slate-700">
                            <span>Ilość</span>
                            {poleMultiplier > 1 && (
                              <span
                                data-testid={`nn-pole-multiplier-${idx}`}
                                className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800"
                                title={`1 szt. zajmuje ${poleMultiplier} pola nN`}
                              >
                                = {poleSlots} pola
                              </span>
                            )}
                          </label>
                          <input
                            type="text"
                            aria-label={`Ilość pola nN ${idx + 1}`}
                            value={pole.ilosc}
                            onChange={(e) => updatePole(pole.id, { ilosc: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs tabular-nums"
                          />
                        </div>
                      </div>

                      {/* Reorder Up/Down & Delete Actions */}
                      <div className="flex shrink-0 items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          aria-label={`Przesuń pole nN ${idx + 1} w górę`}
                          title="Przesuń w górę"
                          onClick={() => handleMovePoleUp(idx)}
                          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:border-[#004a99]/40 hover:bg-blue-50/70 hover:text-[#004a99] disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === nn.pola.length - 1}
                          aria-label={`Przesuń pole nN ${idx + 1} w dół`}
                          title="Przesuń w dół"
                          onClick={() => handleMovePoleDown(idx)}
                          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:border-[#004a99]/40 hover:bg-blue-50/70 hover:text-[#004a99] disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Usuń pole nN ${idx + 1}`}
                          title="Usuń pole nN"
                          onClick={() => removePole(pole.id)}
                          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>

      {/* Metering board */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">04 — Tablica licznikowa / pomiar</h3>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={station.pomin_tablice_licznikowa}
              onChange={(e) =>
                onChangeStation({ ...station, pomin_tablice_licznikowa: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
            />
            <span>Pomiń tablicę licznikową</span>
          </label>
        </div>

        {!station.pomin_tablice_licznikowa && (
          <div className="space-y-3">
            <div>
              <label htmlFor="tab-tytul" className="mb-1 block text-xs font-semibold text-slate-700">
                Tytuł sekcji
              </label>
              <input
                id="tab-tytul"
                type="text"
                value={station.tablica_licznikowa_tytul || 'TABLICA LICZNIKOWA / POMIAR'}
                onChange={(e) =>
                  onChangeStation({ ...station, tablica_licznikowa_tytul: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="tab-opis" className="text-xs font-semibold text-slate-700">
                  Opis układu pomiarowego
                </label>
                {onAiEnhance && (
                  <button
                    type="button"
                    onClick={() =>
                      onAiEnhance(
                        station.tablica_licznikowa_tekst ||
                          'Zintegrowana tablica licznikowa uchylna z listwą kontrolno-pomiarową (SKa).',
                        'Opis tablicy licznikowej stacji transformatorowej',
                        (val) => onChangeStation({ ...station, tablica_licznikowa_tekst: val })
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
                id="tab-opis"
                rows={2}
                value={
                  station.tablica_licznikowa_tekst ??
                  'Zintegrowana tablica licznikowa uchylna z listwą kontrolno-pomiarową (SKa), przygotowana fabrycznie pod montaż układów pomiarowych ZE.'
                }
                onChange={(e) =>
                  onChangeStation({ ...station, tablica_licznikowa_tekst: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}
      </section>

      {/* Rozdzielnica potrzeb własnych + Transformator potrzeb własnych */}
      {(() => {
        const auxPower = {
          wlaczone: Boolean(station.potrzeby_wlasne?.wlaczone ?? false),
          opis:
            station.potrzeby_wlasne?.opis !== undefined && station.potrzeby_wlasne?.opis !== null
              ? station.potrzeby_wlasne.opis
              : DEFAULT_AUXILIARY_POWER_DESCRIPTION,
        };
        const updateAuxPower = (patch: Partial<typeof auxPower>) => {
          onChangeStation({
            ...station,
            potrzeby_wlasne: {
              ...auxPower,
              ...patch,
            },
          });
        };

        return (
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Rozdzielnica potrzeb własnych + Transformator potrzeb własnych
              </h3>
              <span
                className={`text-xs font-semibold ${
                  auxPower.wlaczone ? 'text-[#004a99]' : 'text-slate-500'
                }`}
              >
                {auxPower.wlaczone
                  ? 'TAK — uwzględnione w ofercie'
                  : 'NIE — nie uwzględniono'}
              </span>
            </div>

            <div className="flex flex-col gap-4 md:flex-row md:items-start">
              <div className="shrink-0 md:w-52 space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  Uwzględnienie w konfiguracji
                </span>
                <div
                  role="group"
                  aria-label="Rozdzielnica potrzeb własnych + Transformator potrzeb własnych"
                  className="inline-flex w-full rounded-lg border border-slate-300 bg-slate-50 p-1"
                >
                  <button
                    type="button"
                    aria-pressed={!auxPower.wlaczone}
                    onClick={() => updateAuxPower({ wlaczone: false })}
                    className={`flex-1 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                      !auxPower.wlaczone
                        ? 'bg-slate-800 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    NIE
                  </button>
                  <button
                    type="button"
                    aria-pressed={auxPower.wlaczone}
                    onClick={() => updateAuxPower({ wlaczone: true })}
                    className={`flex-1 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                      auxPower.wlaczone
                        ? 'bg-[#004a99] text-white shadow-sm'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    TAK
                  </button>
                </div>
                <p className="text-[11px] leading-snug text-slate-500">
                  {auxPower.wlaczone
                    ? 'Punkt pojawi się w wygenerowanej ofercie i na wydruku z dokładną treścią opisu.'
                    : 'Przy wyborze NIE punkt nie pojawia się w wygenerowanej treści oferty.'}
                </p>
              </div>

              <div className="flex-1 w-full">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor="aux-power-opis"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Opis wyposażenia i parametrów (dowolna edycja)
                  </label>
                  {onAiEnhance && (
                    <button
                      type="button"
                      onClick={() =>
                        onAiEnhance(
                          auxPower.opis || DEFAULT_AUXILIARY_POWER_DESCRIPTION,
                          'Opis rozdzielnicy potrzeb własnych oraz transformatora potrzeb własnych stacji transformatorowej',
                          (val) => updateAuxPower({ opis: val })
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
                  id="aux-power-opis"
                  rows={3}
                  value={auxPower.opis}
                  onChange={(e) => updateAuxPower({ opis: e.target.value })}
                  placeholder={DEFAULT_AUXILIARY_POWER_DESCRIPTION}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none focus:ring-2 focus:ring-[#004a99]/20"
                />
              </div>
            </div>
          </section>
        );
      })()}
    </div>
  );
}
