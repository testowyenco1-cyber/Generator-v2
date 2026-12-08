/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useId } from 'react';
import { ArrowDown, ArrowUp, Plug, Plus, Trash2 } from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import { makeId } from '../../../domain/migration';
import {
  countTotalLvUnits,
  getStationLvSwitchgears,
  withStationLvSwitchgears,
} from '../../../domain/multiUnit';
import {
  countLvRegularOutgoingPoles,
  countLvThreeSlotGeneratorPoles,
  countLvThreeSlotGeneratorUnits,
  countLvTotalPoles,
  DEFAULT_LV_OUTGOING_VARIANT,
  getLvPoleSlotMultiplier,
  isLvOutgoingPole,
  isLvThreeSlotGeneratorPole,
  moveLvPoleDown,
  moveLvPoleUp,
  parsePoleCount,
} from '../../../domain/switchgear';
import { LvPole, LvSwitchgearSpec, StationItem } from '../../../domain/types';
import EditableSelect from '../../common/EditableSelect';

interface LvSwitchgearInlineBandProps {
  station: StationItem;
  stationLabel: string;
  constants: ConstantLists;
  onAddConstant?: (listKey: keyof ConstantLists, val: string) => void;
  onChangeStation: (next: StationItem) => void;
  onOpenDetailedStation: (stationId: string) => void;
}

const noopAddConstant = () => {};

export default function LvSwitchgearInlineBand({
  station,
  stationLabel,
  constants,
  onAddConstant,
  onChangeStation,
  onOpenDetailedStation,
}: LvSwitchgearInlineBandProps) {
  const uid = useId();
  const handleAddConstant = onAddConstant || noopAddConstant;

  const lvUnits = getStationLvSwitchgears(station);
  const primaryLv = lvUnits[0] || station.rozdzielnica_nn;
  const totalLvQty = countTotalLvUnits(station);

  const replacePrimaryLv = (nextLv: LvSwitchgearSpec) => {
    const nextList = lvUnits.map((item, idx) => (idx === 0 ? nextLv : item));
    onChangeStation(withStationLvSwitchgears(station, nextList));
  };

  const applyLvPoles = (nextPola: LvPole[]) => {
    const totalCount = countLvTotalPoles(nextPola);
    const hasCountableBays = nextPola.some(
      (p) => isLvOutgoingPole(p) || isLvThreeSlotGeneratorPole(p)
    );
    replacePrimaryLv({
      ...primaryLv,
      pola: nextPola,
      ...(hasCountableBays ? { ilosc_pol: String(totalCount) } : {}),
    });
  };

  const updatePole = (poleId: string, patch: Partial<LvPole>) => {
    applyLvPoles(
      (primaryLv.pola || []).map((p) => (p.id === poleId ? { ...p, ...patch } : p))
    );
  };

  const addPole = () => {
    applyLvPoles([
      ...(primaryLv.pola || []),
      {
        id: makeId('nn-pole'),
        nazwa: 'Pola odpływowe (bez wkładek bezpiecznikowych)',
        parametry: primaryLv.typ_pola_odplywowego || DEFAULT_LV_OUTGOING_VARIANT,
        ilosc: '1',
      },
    ]);
  };

  const addGeneratorPole = () => {
    applyLvPoles([
      ...(primaryLv.pola || []),
      {
        id: makeId('nn-pole'),
        nazwa: 'Zasilanie agregatu',
        parametry: 'SL3-3-3: 910A (zasilanie agregatu)',
        ilosc: '1',
      },
    ]);
  };

  const removePole = (poleId: string) => {
    applyLvPoles((primaryLv.pola || []).filter((p) => p.id !== poleId));
  };

  const poles = primaryLv.pola || [];
  const regularOutgoingCount = countLvRegularOutgoingPoles(poles);
  const sl3UnitsCount = countLvThreeSlotGeneratorUnits(poles);
  const sl3PolesCount = countLvThreeSlotGeneratorPoles(poles);
  const totalPolesCount = countLvTotalPoles(poles);

  return (
    <section
      data-testid={`station-nn-inline-${station.id}`}
      className="min-w-0 rounded-lg border border-slate-200 bg-white p-3.5"
    >
      {/* Inline NN Bar Header */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Plug className="h-3.5 w-3.5 text-[#004a99]" />
            <span>Rozdzielnica nN — pola ({totalPolesCount} pól)</span>
          </span>
          {sl3PolesCount > 0 && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
              odpływowe: {regularOutgoingCount} + SL3-3-3: {sl3UnitsCount} szt. ({sl3PolesCount} p.)
            </span>
          )}
          {lvUnits.length > 1 && (
            <button
              type="button"
              onClick={() => onOpenDetailedStation(station.id)}
              className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#004a99] hover:bg-blue-100"
            >
              {lvUnits.length} jednostki nN ({totalLvQty} kpl.) — pokaż wszystkie
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Rozłącznik zasilający */}
          <div className="flex items-center gap-1.5">
            <label
              htmlFor={`${uid}-rozl`}
              className="text-[11px] font-semibold text-slate-600 whitespace-nowrap"
            >
              Rozłącznik:
            </label>
            <select
              id={`${uid}-rozl`}
              aria-label={`Rozłącznik zasilający NN ${stationLabel}`}
              value={primaryLv.rozlacznik_zasilajacy}
              onChange={(e) =>
                replacePrimaryLv({ ...primaryLv, rozlacznik_zasilajacy: e.target.value })
              }
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-[#004a99] focus:outline-none"
            >
              <option value="1250A">1250A</option>
              <option value="1600A">1600A</option>
              <option value="Inny">Inny</option>
            </select>
            <input
              type="text"
              aria-label={`Opis rozłącznika NN ${stationLabel}`}
              value={primaryLv.rozlacznik_niestandardowy_opis}
              placeholder="np. SIRCO 1250A"
              onChange={(e) =>
                replacePrimaryLv({
                  ...primaryLv,
                  rozlacznik_niestandardowy_opis: e.target.value,
                })
              }
              className="w-52 sm:w-56 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2">
            <button
              type="button"
              onClick={addGeneratorPole}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50/90 px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition-colors whitespace-nowrap"
            >
              <Plus className="h-3 w-3" />
              <span>Dodaj SL3-3-3</span>
            </button>
            <button
              type="button"
              onClick={addPole}
              className="inline-flex items-center gap-1 rounded-md border border-[#004a99]/30 bg-white px-2.5 py-1 text-xs font-semibold text-[#004a99] hover:bg-blue-50 transition-colors whitespace-nowrap"
            >
              <Plus className="h-3 w-3" />
              <span>Dodaj pole nN</span>
            </button>
          </div>
        </div>
      </div>

      {/* Directly Visible NN Poles List */}
      <div className="space-y-1.5" data-testid={`station-nn-poles-${station.id}`}>
        {poles.length === 0 ? (
          <div className="rounded-md border border-dashed border-slate-300 bg-white px-3 py-2 text-xs text-slate-500">
            Brak zdefiniowanych pól nN. Kliknij „Dodaj pole nN”, aby dodać sekcję.
          </div>
        ) : (
          poles.map((pole, idx) => {
            const poleMultiplier = getLvPoleSlotMultiplier(pole);
            const poleUnits = parsePoleCount(pole.ilosc) ?? 0;
            const poleSlots = poleUnits * poleMultiplier;

            return (
              <div
                key={pole.id || idx}
                data-testid={`table-nn-pole-row-${station.id}-${idx}`}
                className="grid grid-cols-1 gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 sm:grid-cols-12 sm:items-center"
              >
                <div className="sm:col-span-4 min-w-0">
                  <input
                    type="text"
                    aria-label={`Nazwa pola nN ${idx + 1} (${stationLabel})`}
                    value={pole.nazwa}
                    placeholder="Nazwa sekcji / pola nN"
                    onChange={(e) => updatePole(pole.id, { nazwa: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-[#004a99] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-5 min-w-0">
                  <EditableSelect
                    compact
                    ariaLabel={`Aparatura / parametry pola nN ${idx + 1} (${stationLabel})`}
                    value={pole.parametry}
                    onChange={(val) => updatePole(pole.id, { parametry: val })}
                    listKey="typy_aparatow_nn"
                    constants={constants}
                    onAddConstant={handleAddConstant}
                    placeholder="Wybierz aparaturę / parametry..."
                  />
                </div>

                <div className="sm:col-span-2 flex items-center gap-1.5 min-w-0">
                  <input
                    type="text"
                    aria-label={`Ilość pola nN ${idx + 1} (${stationLabel})`}
                    value={pole.ilosc}
                    onChange={(e) => updatePole(pole.id, { ilosc: e.target.value })}
                    className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs tabular-nums text-slate-900 focus:border-[#004a99] focus:outline-none"
                  />
                  {poleMultiplier > 1 && (
                    <span
                      className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800 whitespace-nowrap"
                      title={`1 szt. zajmuje ${poleMultiplier} pola nN`}
                    >
                      ={poleSlots}p
                    </span>
                  )}
                </div>

                <div className="sm:col-span-1 flex items-center justify-end gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    aria-label={`Przesuń pole nN ${idx + 1} w górę (${stationLabel})`}
                    title="Przesuń w górę"
                    onClick={() => applyLvPoles(moveLvPoleUp(poles, idx))}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === poles.length - 1}
                    aria-label={`Przesuń pole nN ${idx + 1} w dół (${stationLabel})`}
                    title="Przesuń w dół"
                    onClick={() => applyLvPoles(moveLvPoleDown(poles, idx))}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Usuń pole nN ${idx + 1} (${stationLabel})`}
                    title="Usuń pole nN"
                    onClick={() => removePole(pole.id)}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
