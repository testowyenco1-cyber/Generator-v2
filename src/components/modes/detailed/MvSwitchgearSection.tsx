/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import { MvPole, MvSwitchgearSpec, StationItem } from '../../../domain/types';
import { makeId } from '../../../domain/migration';
import {
  countMvLinearPoles,
  countMvTotalPoles,
  formatMvTotalCountPreservingSuffix,
  syncMvPolesWithTotalCount,
} from '../../../domain/switchgear';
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
  const sn = station.rozdzielnica_sn;

  const updateSn = (patch: Partial<MvSwitchgearSpec>) => {
    onChangeStation({
      ...station,
      rozdzielnica_sn: { ...sn, ...patch },
    });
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

  const addPole = () => {
    applyNextPoles([
      ...sn.pola,
      {
        id: makeId('sn-pole'),
        nazwa: 'Pole liniowe',
        ilosc: '1',
        wyposazenie: 'rozłącznik z uziemnikiem, napęd ręczny, wskaźnik obecności napięcia',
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
                  onChangeStation({
                    ...station,
                    rozdzielnica_sn: syncMvPolesWithTotalCount(sn, e.target.value),
                  })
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

            {sn.pola.map((pole, idx) => (
              <div
                key={pole.id}
                className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-2.5"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-6">
                    <EditableSelect
                      label={`Pole ${idx + 1} — Nazwa`}
                      value={pole.nazwa}
                      onChange={(val) => updatePole(pole.id, { nazwa: val })}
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
                  value={pole.wyposazenie}
                  onChange={(val) => updatePole(pole.id, { wyposazenie: val })}
                  listKey="wyposazenie_pol_sn"
                  constants={constants}
                  onAddConstant={onAddConstant}
                />
              </div>
            ))}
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
