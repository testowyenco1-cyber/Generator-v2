/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Copy, Plus, Sparkles, Trash2 } from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import { MvPole, MvSwitchgearSpec, StationItem } from '../../../domain/types';
import { makeId } from '../../../domain/migration';
import {
  countMvLinearPoles,
  countMvTotalPoles,
  formatMvTotalCountPreservingSuffix,
  syncMvPolesWithTotalCount,
} from '../../../domain/switchgear';
import {
  getStationMvSwitchgears,
  parseUnitMultiplier,
  withStationMvSwitchgears,
} from '../../../domain/multiUnit';
import {
  classifyMvPoleKind,
  getMvPoleDictionaryKey,
  MV_DICTIONARY_CATEGORY_LABELS,
} from '../../../domain/mvDictionaries';
import EditableSelect from '../../common/EditableSelect';

interface MvSwitchgearSectionProps {
  station: StationItem;
  constants: ConstantLists;
  onAddConstant: (listKey: keyof ConstantLists, val: string) => void;
  onChangeStation: (next: StationItem) => void;
  onAiEnhance?: (text: string, context: string, apply: (val: string) => void) => void;
}

export default function MvSwitchgearSection({
  station,
  constants,
  onAddConstant,
  onChangeStation,
  onAiEnhance,
}: MvSwitchgearSectionProps) {
  const [selectedUnitIdx, setSelectedUnitIdx] = useState(0);

  useEffect(() => {
    setSelectedUnitIdx(0);
  }, [station.id]);

  const mvUnits = getStationMvSwitchgears(station);
  const safeIdx = Math.min(selectedUnitIdx, Math.max(0, mvUnits.length - 1));
  const sn = mvUnits[safeIdx] || station.rozdzielnica_sn;

  const replaceCurrentSn = (nextSn: MvSwitchgearSpec) => {
    const nextList = mvUnits.map((item, idx) => (idx === safeIdx ? nextSn : item));
    onChangeStation(withStationMvSwitchgears(station, nextList));
  };

  const updateSn = (patch: Partial<MvSwitchgearSpec>) => {
    replaceCurrentSn({ ...sn, ...patch });
  };

  const handleAddSnUnit = () => {
    const clone: MvSwitchgearSpec = JSON.parse(JSON.stringify(sn));
    clone.id = makeId('mv');
    clone.nazwa = `Rozdzielnica SN ${mvUnits.length + 1}`;
    clone.ilosc_sztuk = '1';
    clone.pola = (clone.pola || []).map((p) => ({ ...p, id: makeId('sn-pole') }));
    const nextList = [...mvUnits, clone];
    onChangeStation(withStationMvSwitchgears(station, nextList));
    setSelectedUnitIdx(nextList.length - 1);
  };

  const handleRemoveSnUnit = (idxToRemove: number) => {
    if (mvUnits.length <= 1) return;
    const nextList = mvUnits.filter((_, idx) => idx !== idxToRemove);
    onChangeStation(withStationMvSwitchgears(station, nextList));
    setSelectedUnitIdx(Math.max(0, Math.min(idxToRemove, nextList.length - 1)));
  };

  const applyNextPoles = (nextPola: MvPole[]) => {
    const nextTotal = countMvTotalPoles(nextPola);
    updateSn({
      pola: nextPola,
      ilosc_pol: formatMvTotalCountPreservingSuffix(nextTotal, sn.ilosc_pol),
    });
  };

  const updatePole = (poleId: string, patch: Partial<MvPole>) => {
    applyNextPoles(sn.pola.map((p) => (p.id === poleId ? { ...p, ...patch } : p)));
  };

  const updatePoleName = (pole: MvPole, nextName: string) => {
    const prevKind = classifyMvPoleKind(pole.nazwa);
    const nextKind = classifyMvPoleKind(nextName);
    if (prevKind !== nextKind) {
      const prevDict = constants[getMvPoleDictionaryKey(pole.nazwa)] || [];
      const nextDict = constants[getMvPoleDictionaryKey(nextName)] || [];
      const currentDesc = (pole.wyposazenie || '').trim();
      const shouldSwapDesc = !currentDesc || prevDict.includes(currentDesc);
      if (shouldSwapDesc) {
        updatePole(pole.id, {
          nazwa: nextName,
          wyposazenie: nextDict[0] || '',
        });
        return;
      }
    }
    updatePole(pole.id, { nazwa: nextName });
  };

  const addPole = () => {
    applyNextPoles([
      ...sn.pola,
      {
        id: makeId('sn-pole'),
        nazwa: 'Pole liniowe',
        ilosc: '1',
        wyposazenie:
          constants.wyposazenie_pol_sn_liniowe[0] ||
          'rozłącznik z uziemnikiem, napęd ręczny, wskaźnik obecności napięcia',
      },
    ]);
  };

  const removePole = (poleId: string) => {
    applyNextPoles(sn.pola.filter((p) => p.id !== poleId));
  };

  const linearPolesCount = countMvLinearPoles(sn.pola);
  const totalPolesCount = countMvTotalPoles(sn.pola);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">02 — Rozdzielnica SN (średnie napięcie)</h3>
          <p className="text-xs text-slate-500">Konfiguracja typu, izolacji, parametrów oraz poszczególnych pól SN.</p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={station.pomin_rozdzielnice_SN}
            onChange={(e) =>
              onChangeStation({ ...station, pomin_rozdzielnice_SN: e.target.checked })
            }
            className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
          />
          <span>Pomiń rozdzielnicę SN</span>
        </label>
      </div>

      {!station.pomin_rozdzielnice_SN && (
        <>
          {/* Multi-SN switcher & quantity */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {mvUnits.map((unit, idx) => {
                  const active = idx === safeIdx;
                  const qty = parseUnitMultiplier(unit.ilosc_sztuk);
                  const polesCount = countMvTotalPoles(unit.pola);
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
                      {unit.nazwa?.trim() || `Rozdzielnica SN ${idx + 1}`} ·{' '}
                      {qty > 1 ? `${qty}× ` : ''}
                      {unit.typ} ({polesCount} pól)
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAddSnUnit}
                  className="inline-flex items-center gap-1 rounded-md border border-[#004a99]/30 bg-blue-50/70 px-2.5 py-1 text-xs font-semibold text-[#004a99] hover:bg-blue-100"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Dodaj kolejną rozdzielnicę SN</span>
                </button>
                {mvUnits.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveSnUnit(safeIdx)}
                    aria-label={`Usuń rozdzielnicę SN ${safeIdx + 1}`}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Usuń SN</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="sn-unit-name" className="mb-1 block text-xs font-semibold text-slate-700">
                  Oznaczenie rozdzielnicy SN (opcjonalne)
                </label>
                <input
                  id="sn-unit-name"
                  type="text"
                  value={sn.nazwa || ''}
                  placeholder={`np. Rozdzielnica SN-${safeIdx + 1} / Sekcja I`}
                  onChange={(e) => updateSn({ nazwa: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="sn-unit-qty" className="mb-1 block text-xs font-semibold text-slate-700">
                  Ilość identycznych rozdzielnic SN [kpl.]
                </label>
                <input
                  id="sn-unit-qty"
                  type="number"
                  min={1}
                  max={20}
                  value={sn.ilosc_sztuk || '1'}
                  onChange={(e) => updateSn({ ilosc_sztuk: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
            <EditableSelect
              label="Typ / Producent SN"
              value={sn.typ}
              onChange={(val) => updateSn({ typ: val })}
              listKey="typy_rozdzielnic_sn"
              constants={constants}
              onAddConstant={onAddConstant}
            />
            <div>
              <label htmlFor="sn-ilosc" className="mb-1 block text-xs font-semibold text-slate-700">
                Liczba pól SN
              </label>
              <input
                id="sn-ilosc"
                type="text"
                value={sn.ilosc_pol}
                onChange={(e) =>
                  replaceCurrentSn(syncMvPolesWithTotalCount(sn, e.target.value))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#004a99] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="sn-izol" className="mb-1 block text-xs font-semibold text-slate-700">
                Izolacja
              </label>
              <input
                id="sn-izol"
                type="text"
                value={sn.izolacja}
                onChange={(e) => updateSn({ izolacja: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#004a99] focus:outline-none"
              />
            </div>
            <EditableSelect
              label="Parametry znamionowe"
              value={sn.parametry}
              onChange={(val) => updateSn({ parametry: val })}
              listKey="parametry_rozdzielnic_sn"
              constants={constants}
              onAddConstant={onAddConstant}
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Szczegółowy model / układ rozdzielnicy SN
              </span>
              {onAiEnhance && sn.typ_custom_opis?.trim() && (
                <button
                  type="button"
                  onClick={() =>
                    onAiEnhance(sn.typ_custom_opis, 'Opis rozdzielnicy SN', (val) =>
                      updateSn({ typ_custom_opis: val })
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#004a99] hover:underline"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Ulepsz z AI</span>
                </button>
              )}
            </div>
            <EditableSelect
              ariaLabel="Szczegółowy opis rozdzielnicy SN"
              value={sn.typ_custom_opis}
              onChange={(val) => updateSn({ typ_custom_opis: val })}
              listKey="szczegolowe_opisy_sn"
              constants={constants}
              onAddConstant={onAddConstant}
            />
          </div>

          {/* Dynamic SN Poles */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <span
                data-testid="sn-linear-poles-counter"
                className="text-xs font-bold uppercase tracking-wide text-slate-600"
              >
                Pola rozdzielnicy SN — pola liniowe: {linearPolesCount}{' '}
                <span className="font-normal normal-case text-slate-500">
                  (łącznie pól: {totalPolesCount})
                </span>
              </span>
              <button
                type="button"
                onClick={addPole}
                className="inline-flex items-center gap-1 rounded-lg border border-[#004a99]/30 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-[#004a99] hover:bg-blue-100 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Dodaj pole SN</span>
              </button>
            </div>

            {sn.pola.map((pole, idx) => {
              const poleKind = classifyMvPoleKind(pole.nazwa);
              const dictionaryKey = getMvPoleDictionaryKey(pole.nazwa);
              const dictionaryLabel = MV_DICTIONARY_CATEGORY_LABELS[poleKind];

              return (
                <div
                  key={pole.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-2.5"
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                    <div className="sm:col-span-6">
                      <EditableSelect
                        label={`Pole ${idx + 1} — Nazwa`}
                        value={pole.nazwa}
                        onChange={(val) => updatePoleName(pole, val)}
                        listKey="nazwy_pol_sn"
                        constants={constants}
                        onAddConstant={onAddConstant}
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Ilość
                      </label>
                      <input
                        type="text"
                        aria-label={`Ilość dla pola SN ${idx + 1}`}
                        value={pole.ilosc}
                        onChange={(e) => updatePole(pole.id, { ilosc: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="button"
                        aria-label={`Usuń pole SN ${idx + 1}`}
                        onClick={() => removePole(pole.id)}
                        className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <EditableSelect
                    label="Wyposażenie i aparaty pola"
                    ariaLabel={`Wyposażenie i aparaty pola SN ${idx + 1}`}
                    labelHint={`Słownik: ${dictionaryLabel}`}
                    value={pole.wyposazenie}
                    onChange={(val) => updatePole(pole.id, { wyposazenie: val })}
                    listKey={dictionaryKey}
                    constants={constants}
                    onAddConstant={onAddConstant}
                  />
                </div>
              );
            })}
          </div>

          {/* Extra MV equipment */}
          <div className="border-t border-slate-100 pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Pozostałe elementy wyposażenia SN
              </span>
              <button
                type="button"
                onClick={() =>
                  updateSn({ dodatkowe_wyposazenie: [...sn.dodatkowe_wyposazenie, ''] })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#004a99] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Dodaj element SN</span>
              </button>
            </div>
            <div className="space-y-2">
              {sn.dodatkowe_wyposazenie.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label={`Wyposażenie dodatkowe SN ${idx + 1}`}
                    value={item}
                    onChange={(e) => {
                      const next = [...sn.dodatkowe_wyposazenie];
                      next[idx] = e.target.value;
                      updateSn({ dodatkowe_wyposazenie: next });
                    }}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    aria-label={`Usuń element SN ${idx + 1}`}
                    onClick={() =>
                      updateSn({
                        dodatkowe_wyposazenie: sn.dodatkowe_wyposazenie.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
