/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import { LvPole, LvSwitchgearSpec, StationItem } from '../../../domain/types';
import { makeId } from '../../../domain/migration';
import {
  applyLvOutgoingVariant,
  countLvOutgoingPoles,
  DEFAULT_LV_OUTGOING_VARIANT,
  getLvOutgoingVariantDisplay,
  isCanonicalLvVariant,
  isLvOutgoingPole,
  LV_OUTGOING_VARIANTS,
  syncLvOutgoingWithCount,
} from '../../../domain/switchgear';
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
  const nn = station.rozdzielnica_nn;

  const updateNn = (patch: Partial<LvSwitchgearSpec>) => {
    onChangeStation({
      ...station,
      rozdzielnica_nn: { ...nn, ...patch },
    });
  };

  const applyNextPoles = (nextPola: LvPole[]) => {
    const outgoingCount = countLvOutgoingPoles(nextPola);
    const hasOutgoing = nextPola.some(isLvOutgoingPole);
    updateNn({
      pola: nextPola,
      ...(hasOutgoing ? { ilosc_pol: String(outgoingCount) } : {}),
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

  const removePole = (poleId: string) => {
    applyNextPoles(nn.pola.filter((p) => p.id !== poleId));
  };

  const outgoingPolesCount = countLvOutgoingPoles(nn.pola);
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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
              <div>
                <label htmlFor="nn-ilosc" className="mb-1 block text-xs font-semibold text-slate-700">
                  Ilość pól odpływowych nN
                </label>
                <input
                  id="nn-ilosc"
                  type="text"
                  value={nn.ilosc_pol}
                  onChange={(e) =>
                    onChangeStation({
                      ...station,
                      rozdzielnica_nn: syncLvOutgoingWithCount(nn, e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#004a99] focus:outline-none"
                />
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
                    onChangeStation({
                      ...station,
                      rozdzielnica_nn: applyLvOutgoingVariant(nn, e.target.value),
                    })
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
              <div className="flex items-center justify-between">
                <span
                  data-testid="nn-outgoing-poles-counter"
                  className="text-xs font-bold uppercase tracking-wide text-slate-600"
                >
                  Sekcje i pola nN — pola odpływowe: {outgoingPolesCount}{' '}
                  <span className="font-normal normal-case text-slate-500">
                    (sekcji w tabeli: {nn.pola.length})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={addPole}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#004a99]/30 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-[#004a99] hover:bg-blue-100 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Dodaj pole nN</span>
                </button>
              </div>

              {nn.pola.map((pole, idx) => (
                <div
                  key={pole.id}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/50 p-3 sm:grid-cols-12 items-end"
                >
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
                  <div className="sm:col-span-5">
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
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Ilość
                    </label>
                    <input
                      type="text"
                      aria-label={`Ilość pola nN ${idx + 1}`}
                      value={pole.ilosc}
                      onChange={(e) => updatePole(pole.id, { ilosc: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      aria-label={`Usuń pole nN ${idx + 1}`}
                      onClick={() => removePole(pole.id)}
                      className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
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
    </div>
  );
}
