/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useId } from 'react';
import {
  ArrowRight,
  Building2,
  ChevronUp,
  Info,
  Plus,
  Radio,
  Trash2,
  Zap,
} from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import { makeId } from '../../../domain/migration';
import {
  countTotalBuildingUnits,
  countTotalMvUnits,
  getStationBuildings,
  getStationMvSwitchgears,
  parseUnitMultiplier,
  withStationBuildings,
  withStationMvSwitchgears,
} from '../../../domain/multiUnit';
import {
  classifyMvPoleKind,
  getMvPoleDictionaryKey,
  MV_DICTIONARY_CATEGORY_LABELS,
} from '../../../domain/mvDictionaries';
import {
  countMvLinearPoles,
  countMvOtherCustomPoles,
  countMvTotalPoles,
  countMvTransformerPoles,
  formatMvTotalCountPreservingSuffix,
  syncMvLinearPoleCount,
  syncMvPolesWithTotalCount,
  syncMvTransformerPoleCount,
} from '../../../domain/switchgear';
import {
  getTableBuildingTypeOptions,
  resolveTableBuildingTypeSelectValue,
  toggleStationAuxPower,
} from '../../../domain/tableHelpers';
import {
  applyTelemechanicsVariant,
  resolveTelemechanicsVariant,
  TELEMECHANICS_VARIANTS,
  TelemechanicsVariant,
  updateStationTelemechanics,
} from '../../../domain/telemechanics';
import { MvPole, MvSwitchgearSpec, StationItem } from '../../../domain/types';
import EditableSelect from '../../common/EditableSelect';
import CustomDeliveryPointsSection from './CustomDeliveryPointsSection';
import LvSwitchgearInlineBand from './LvSwitchgearInlineBand';

interface StationExpandedPanelProps {
  station: StationItem;
  stationIndex: number;
  constants: ConstantLists;
  onAddConstant?: (listKey: keyof ConstantLists, val: string) => void;
  onChangeStation: (next: StationItem) => void;
  onOpenDetailedStation: (stationId: string) => void;
  onCollapse: () => void;
  onRequestBuildingTypeChange: (nextVal: string) => void;
}

const noopAddConstant = () => {};

export default function StationExpandedPanel({
  station,
  stationIndex,
  constants,
  onAddConstant,
  onChangeStation,
  onOpenDetailedStation,
  onCollapse,
  onRequestBuildingTypeChange,
}: StationExpandedPanelProps) {
  const uid = useId();
  const handleAddConstant = onAddConstant || noopAddConstant;
  const stationLabel = station.post_temat?.trim() || `Poz. ${stationIndex + 1}`;

  const buildings = getStationBuildings(station);
  const primaryBuilding = buildings[0] || station.budynek;
  const totalBuildingQty = countTotalBuildingUnits(station);
  const isKomponenty =
    station.pomin_budynek_stacji || primaryBuilding?.typ_budynku === 'komponenty';
  const buildingTypeOptions = getTableBuildingTypeOptions(
    constants.typy_stacji,
    primaryBuilding?.typ_budynku
  );
  const buildingTypeSelectValue = resolveTableBuildingTypeSelectValue(
    primaryBuilding?.typ_budynku,
    station.pomin_budynek_stacji
  );

  const mvUnits = getStationMvSwitchgears(station);
  const primaryMv = mvUnits[0] || station.rozdzielnica_sn;
  const totalMvQty = countTotalMvUnits(station);

  const tele = station.telemechanika;
  const teleActive = !station.pomin_telemechanike && Boolean(tele?.wlaczone);
  const currentTeleVariant = resolveTelemechanicsVariant(tele);
  const auxEnabled = Boolean(station.potrzeby_wlasne?.wlaczone ?? false);

  // Building updater (primary building)
  const updatePrimaryBuilding = (patch: Partial<typeof primaryBuilding>) => {
    const nextList = buildings.map((b, idx) => (idx === 0 ? { ...b, ...patch } : b));
    onChangeStation(withStationBuildings(station, nextList));
  };

  // SN updater (primary MV unit)
  const replacePrimaryMv = (nextMv: MvSwitchgearSpec) => {
    const nextList = mvUnits.map((m, idx) => (idx === 0 ? nextMv : m));
    onChangeStation(withStationMvSwitchgears(station, nextList));
  };

  const applyMvPoles = (nextPola: MvPole[]) => {
    const nextTotal = countMvTotalPoles(nextPola);
    replacePrimaryMv({
      ...primaryMv,
      pola: nextPola,
      ilosc_pol: formatMvTotalCountPreservingSuffix(nextTotal, primaryMv.ilosc_pol),
    });
  };

  const updateMvPole = (poleId: string, patch: Partial<MvPole>) => {
    applyMvPoles((primaryMv.pola || []).map((p) => (p.id === poleId ? { ...p, ...patch } : p)));
  };

  const updateMvPoleName = (pole: MvPole, nextName: string) => {
    const prevKind = classifyMvPoleKind(pole.nazwa);
    const nextKind = classifyMvPoleKind(nextName);
    if (prevKind !== nextKind) {
      const prevDict = constants[getMvPoleDictionaryKey(pole.nazwa)] || [];
      const nextDict = constants[getMvPoleDictionaryKey(nextName)] || [];
      const currentDesc = (pole.wyposazenie || '').trim();
      const shouldSwapDesc = !currentDesc || prevDict.includes(currentDesc);
      if (shouldSwapDesc) {
        updateMvPole(pole.id, {
          nazwa: nextName,
          wyposazenie: nextDict[0] || '',
        });
        return;
      }
    }
    updateMvPole(pole.id, { nazwa: nextName });
  };

  const linearMvCount = countMvLinearPoles(primaryMv.pola);
  const trafoMvCount = countMvTransformerPoles(primaryMv.pola);
  const customMvCount = countMvOtherCustomPoles(primaryMv.pola);

  return (
    <div
      data-testid={`station-expanded-panel-${station.id}`}
      className="w-full max-w-full overflow-hidden border-t border-b border-blue-200/80 bg-slate-50/90 px-4 py-3.5 space-y-3.5"
    >
      {/* Top Bar of Expanded Drawer */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#004a99] text-white">
            <Info className="h-3 w-3" />
          </span>
          <span className="text-xs font-bold text-slate-900">
            Parametry techniczne pozycji {stationIndex + 1}: {stationLabel}
          </span>
          <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#004a99]">
            {isKomponenty ? 'KOMPONENTY' : primaryBuilding?.typ_budynku || 'NZ'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenDetailedStation(station.id)}
            className="inline-flex items-center gap-1 rounded-md border border-[#004a99]/30 bg-white px-2.5 py-1 text-xs font-semibold text-[#004a99] hover:bg-blue-50 transition-colors"
          >
            <span>Konfigurator szczegółowy (Tryb 2)</span>
            <ArrowRight className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onCollapse}
            aria-label={`Zwiń szczegóły pozycji ${stationLabel}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#004a99] hover:underline"
          >
            <span>Zwiń parametry</span>
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Focused 2-Column Technical Grid: Obudowa | Rozdzielnica SN + Telemechanika */}
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-12 items-start">
        {/* A. OBUDOWA */}
        <section className="xl:col-span-6 min-w-0 rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-[#004a99]" />
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Obudowa — wymiary, dach, REI, przepusty, kolory
              </h4>
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={station.pomin_budynek_stacji}
                onChange={(e) =>
                  onChangeStation({ ...station, pomin_budynek_stacji: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
              />
              <span>Pomiń budynek</span>
            </label>
          </div>

          {buildings.length > 1 && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs text-[#004a99]">
              <span>
                Budynki: <strong>{buildings.length}</strong> (łącznie{' '}
                <strong>{totalBuildingQty}</strong> szt.). Podgląd #1.
              </span>
              <button
                type="button"
                onClick={() => onOpenDetailedStation(station.id)}
                className="shrink-0 font-bold underline"
              >
                Wszystkie
              </button>
            </div>
          )}

          {station.pomin_budynek_stacji ? (
            <p className="py-2 text-xs italic text-slate-500">
              Budynek stacji pominięty (oferta samych komponentów).
            </p>
          ) : (
            <div className="space-y-3">
              {/* Typ, ilość, wymiary */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label
                    htmlFor={`${uid}-bld-type`}
                    className="mb-1 block text-xs font-semibold text-slate-600"
                  >
                    Typ obudowy
                  </label>
                  <select
                    id={`${uid}-bld-type`}
                    aria-label={`Typ obudowy w szczegółach ${stationLabel}`}
                    value={buildingTypeSelectValue}
                    onChange={(e) => onRequestBuildingTypeChange(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-[#004a99] focus:outline-none"
                  >
                    {buildingTypeOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor={`${uid}-bld-qty`}
                    className="mb-1 block text-xs font-semibold text-slate-600"
                  >
                    Sztuk
                  </label>
                  <input
                    id={`${uid}-bld-qty`}
                    type="number"
                    min={1}
                    max={20}
                    disabled={buildings.length > 1}
                    aria-label={`Liczba budynków w szczegółach ${stationLabel}`}
                    value={String(parseUnitMultiplier(primaryBuilding?.ilosc_sztuk))}
                    onChange={(e) => updatePrimaryBuilding({ ilosc_sztuk: e.target.value || '1' })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#004a99] focus:outline-none disabled:bg-slate-100"
                  />
                </div>

                <div className="sm:col-span-6">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                    Wymiary [m] (dł × szer × wys)
                  </span>
                  <div className="flex min-w-0 items-center gap-1">
                    <input
                      type="text"
                      aria-label={`Długość w szczegółach ${stationLabel}`}
                      value={primaryBuilding.wymiary_dlugosc}
                      onChange={(e) => updatePrimaryBuilding({ wymiary_dlugosc: e.target.value })}
                      className="w-12 min-w-0 flex-1 rounded-md border border-slate-300 px-1.5 py-1.5 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                    />
                    <span className="text-slate-400 text-xs">×</span>
                    <input
                      type="text"
                      aria-label={`Szerokość w szczegółach ${stationLabel}`}
                      value={primaryBuilding.wymiary_szerokosc}
                      onChange={(e) => updatePrimaryBuilding({ wymiary_szerokosc: e.target.value })}
                      className="w-12 min-w-0 flex-1 rounded-md border border-slate-300 px-1.5 py-1.5 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                    />
                    <span className="text-slate-400 text-xs">×</span>
                    <input
                      type="text"
                      aria-label={`Wysokość w szczegółach ${stationLabel}`}
                      value={primaryBuilding.wymiary_wysokosc}
                      onChange={(e) => updatePrimaryBuilding({ wymiary_wysokosc: e.target.value })}
                      className="w-12 min-w-0 flex-1 rounded-md border border-slate-300 px-1.5 py-1.5 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                    />
                    <select
                      aria-label={`Typ wysokości ${stationLabel}`}
                      value={primaryBuilding.wymiary_wysokosc_typ}
                      onChange={(e) =>
                        updatePrimaryBuilding({
                          wymiary_wysokosc_typ:
                            e.target.value === 'wewnetrzna' ? 'wewnetrzna' : 'zewnetrzna',
                        })
                      }
                      className="shrink-0 rounded-md border border-slate-300 bg-white px-1.5 py-1.5 text-xs text-slate-700 focus:border-[#004a99] focus:outline-none"
                    >
                      <option value="zewnetrzna">zew.</option>
                      <option value="wewnetrzna">wew.</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Konstrukcja i Dach */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <EditableSelect
                  compact
                  label="Konstrukcja budynku"
                  ariaLabel={`Konstrukcja budynku ${stationLabel}`}
                  value={primaryBuilding.konstrukcja_budynku}
                  onChange={(val) => updatePrimaryBuilding({ konstrukcja_budynku: val })}
                  listKey="konstrukcje_budynku"
                  constants={constants}
                  onAddConstant={handleAddConstant}
                />
                <EditableSelect
                  compact
                  label="Dach"
                  ariaLabel={`Typ dachu ${stationLabel}`}
                  value={primaryBuilding.typ_dachu}
                  onChange={(val) => updatePrimaryBuilding({ typ_dachu: val })}
                  listKey="typy_dachow"
                  constants={constants}
                  onAddConstant={handleAddConstant}
                />
              </div>

              {/* Ściany REI + Dach REI + Antygraffiti */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 items-end">
                <div className="sm:col-span-4">
                  <EditableSelect
                    compact
                    label="Ilość ścian REI"
                    ariaLabel={`Ilość ścian REI ${stationLabel}`}
                    value={primaryBuilding.sciany_rei120_ilosc}
                    onChange={(val) => updatePrimaryBuilding({ sciany_rei120_ilosc: val })}
                    listKey="sciany_rei120_opcje"
                    constants={constants}
                    onAddConstant={handleAddConstant}
                  />
                </div>
                <div className="sm:col-span-4">
                  <EditableSelect
                    compact
                    label="Klasa ogniowa ścian"
                    ariaLabel={`Klasa ogniowa ścian REI ${stationLabel}`}
                    value={primaryBuilding.sciany_rei_klasa}
                    onChange={(val) => updatePrimaryBuilding({ sciany_rei_klasa: val })}
                    listKey="sciany_rei_klasa_opcje"
                    constants={constants}
                    onAddConstant={handleAddConstant}
                  />
                </div>
                <div className="sm:col-span-4 flex flex-wrap items-center gap-2 pb-1">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={primaryBuilding.dach_rei120}
                      onChange={(e) => updatePrimaryBuilding({ dach_rei120: e.target.checked })}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
                    />
                    <span>Dach REI</span>
                  </label>
                  {primaryBuilding.dach_rei120 && (
                    <select
                      aria-label={`Klasa REI dachu ${stationLabel}`}
                      value={primaryBuilding.dach_rei_klasa}
                      onChange={(e) => updatePrimaryBuilding({ dach_rei_klasa: e.target.value })}
                      className="rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
                    >
                      {constants.dach_rei_klasa_opcje.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Liczba przepustów (nN, SN, Uziemienie) */}
              <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Liczba przepustów kablowych
                  </span>
                  <span className="text-[11px] text-slate-400">
                    wartość 0 automatycznie ukrywa punkt
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor={`${uid}-p-nn`}
                      className="mb-1 block text-[11px] font-semibold text-slate-600"
                    >
                      Przepusty nN
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        id={`${uid}-p-nn`}
                        type="text"
                        aria-label={`Liczba przepustów nN ${stationLabel}`}
                        value={primaryBuilding.przepusty_nn}
                        onChange={(e) => updatePrimaryBuilding({ przepusty_nn: e.target.value })}
                        className="w-12 shrink-0 rounded-md border border-slate-300 px-1.5 py-1 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                      />
                      <EditableSelect
                        compact
                        ariaLabel={`Typ przepustów nN ${stationLabel}`}
                        value={primaryBuilding.przepusty_nn_typ}
                        onChange={(val) => updatePrimaryBuilding({ przepusty_nn_typ: val })}
                        listKey="typy_przepustow"
                        constants={constants}
                        onAddConstant={handleAddConstant}
                        className="flex-1"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`${uid}-p-sn`}
                      className="mb-1 block text-[11px] font-semibold text-slate-600"
                    >
                      Przepusty SN
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        id={`${uid}-p-sn`}
                        type="text"
                        aria-label={`Liczba przepustów SN ${stationLabel}`}
                        value={primaryBuilding.przepusty_sn}
                        onChange={(e) => updatePrimaryBuilding({ przepusty_sn: e.target.value })}
                        className="w-12 shrink-0 rounded-md border border-slate-300 px-1.5 py-1 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                      />
                      <EditableSelect
                        compact
                        ariaLabel={`Typ przepustów SN ${stationLabel}`}
                        value={primaryBuilding.przepusty_sn_typ}
                        onChange={(val) => updatePrimaryBuilding({ przepusty_sn_typ: val })}
                        listKey="typy_przepustow"
                        constants={constants}
                        onAddConstant={handleAddConstant}
                        className="flex-1"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`${uid}-p-uz`}
                      className="mb-1 block text-[11px] font-semibold text-slate-600"
                    >
                      Uziemienie
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        id={`${uid}-p-uz`}
                        type="text"
                        aria-label={`Liczba przepustów uziemienia ${stationLabel}`}
                        value={primaryBuilding.przepusty_uziemienie}
                        onChange={(e) =>
                          updatePrimaryBuilding({ przepusty_uziemienie: e.target.value })
                        }
                        className="w-12 shrink-0 rounded-md border border-slate-300 px-1.5 py-1 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                      />
                      <EditableSelect
                        compact
                        ariaLabel={`Typ przepustów uziemienia ${stationLabel}`}
                        value={primaryBuilding.przepusty_uziemienie_typ}
                        onChange={(val) =>
                          updatePrimaryBuilding({ przepusty_uziemienie_typ: val })
                        }
                        listKey="typy_przepustow"
                        constants={constants}
                        onAddConstant={handleAddConstant}
                        className="flex-1"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Kolory obudowy RAL */}
              <div className="border-t border-slate-100 pt-2.5 space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <EditableSelect
                    compact
                    label="Kolor obudowy (RAL)"
                    ariaLabel={`Kolor elewacji RAL ${stationLabel}`}
                    placeholder="Nie wybrano (ukryty)"
                    value={primaryBuilding.kolor_obudowa}
                    onChange={(val) => updatePrimaryBuilding({ kolor_obudowa: val })}
                    listKey="kolory_ral"
                    constants={constants}
                    onAddConstant={handleAddConstant}
                  />
                  <EditableSelect
                    compact
                    label="Kolor ślusarki (RAL)"
                    ariaLabel={`Kolor ślusarki RAL ${stationLabel}`}
                    placeholder="Nie wybrano (ukryty)"
                    value={primaryBuilding.kolor_slusarka}
                    onChange={(val) =>
                      updatePrimaryBuilding({ kolor_slusarka: val, kolor_drzwi_kraty: val })
                    }
                    listKey="kolory_ral"
                    constants={constants}
                    onAddConstant={handleAddConstant}
                  />
                  <EditableSelect
                    compact
                    label="Kolor dachu (RAL)"
                    ariaLabel={`Kolor dachu RAL ${stationLabel}`}
                    placeholder="Nie wybrano (ukryty)"
                    value={primaryBuilding.kolor_dach}
                    onChange={(val) => updatePrimaryBuilding({ kolor_dach: val })}
                    listKey="kolory_ral"
                    constants={constants}
                    onAddConstant={handleAddConstant}
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={primaryBuilding.powloka_antygraffiti}
                    onChange={(e) =>
                      updatePrimaryBuilding({ powloka_antygraffiti: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
                  />
                  <span>Powłoka antygraffiti na elewacji</span>
                </label>
              </div>
            </div>
          )}
        </section>

        {/* B. ROZDZIELNICA SN + C. TELEMECHANIKA / RPW */}
        <div className="xl:col-span-6 space-y-3.5 min-w-0">
          {/* Rozdzielnica SN */}
          <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-[#004a99]" />
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Rozdzielnica SN — typ, układ i pola
                </h4>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!station.pomin_rozdzielnice_SN}
                  onChange={(e) =>
                    onChangeStation({ ...station, pomin_rozdzielnice_SN: !e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
                />
                <span>Uwzględnij</span>
              </label>
            </div>

            {mvUnits.length > 1 && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs text-[#004a99]">
                <span>
                  SN: <strong>{mvUnits.length}</strong> jed. ({totalMvQty} kpl.). Podgląd #1.
                </span>
                <button
                  type="button"
                  onClick={() => onOpenDetailedStation(station.id)}
                  className="shrink-0 font-bold underline"
                >
                  Wszystkie
                </button>
              </div>
            )}

            {station.pomin_rozdzielnice_SN ? (
              <p className="py-2 text-xs italic text-slate-500">
                Rozdzielnica SN wyłączona z zakresu stacji.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-5 min-w-0">
                    <EditableSelect
                      compact
                      label="Typ / Producent SN"
                      ariaLabel={`Typ rozdzielnicy SN w szczegółach ${stationLabel}`}
                      value={primaryMv.typ}
                      onChange={(val) => replacePrimaryMv({ ...primaryMv, typ: val })}
                      listKey="typy_rozdzielnic_sn"
                      constants={constants}
                      onAddConstant={handleAddConstant}
                    />
                  </div>
                  <div className="sm:col-span-2 min-w-0">
                    <label
                      htmlFor={`${uid}-sn-qty`}
                      className="mb-1 block text-[11px] font-semibold text-slate-600"
                    >
                      Ilość kpl.
                    </label>
                    <input
                      id={`${uid}-sn-qty`}
                      type="number"
                      min={1}
                      max={20}
                      disabled={mvUnits.length > 1}
                      aria-label={`Ilość rozdzielnic SN ${stationLabel}`}
                      value={String(parseUnitMultiplier(primaryMv.ilosc_sztuk))}
                      onChange={(e) =>
                        replacePrimaryMv({ ...primaryMv, ilosc_sztuk: e.target.value || '1' })
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900 focus:border-[#004a99] focus:outline-none disabled:bg-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2 min-w-0">
                    <label
                      htmlFor={`${uid}-sn-total`}
                      className="mb-1 block text-[11px] font-semibold text-slate-600"
                    >
                      Pola łącznie
                    </label>
                    <input
                      id={`${uid}-sn-total`}
                      type="text"
                      aria-label={`Liczba pól SN w szczegółach ${stationLabel}`}
                      value={primaryMv.ilosc_pol}
                      onChange={(e) =>
                        replacePrimaryMv(syncMvPolesWithTotalCount(primaryMv, e.target.value))
                      }
                      className="w-full rounded-md border border-slate-300 px-1.5 py-1 font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3 grid grid-cols-2 gap-1.5 min-w-0">
                    <div>
                      <label
                        htmlFor={`${uid}-sn-lin`}
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Liniowe
                      </label>
                      <input
                        id={`${uid}-sn-lin`}
                        type="number"
                        min={0}
                        aria-label={`Liczba pól liniowych SN ${stationLabel}`}
                        value={String(linearMvCount)}
                        onChange={(e) =>
                          replacePrimaryMv(syncMvLinearPoleCount(primaryMv, e.target.value))
                        }
                        className="w-full rounded-md border border-slate-300 px-1.5 py-1 font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${uid}-sn-trafo`}
                        className="mb-1 block text-[11px] font-semibold text-slate-600"
                      >
                        Trafo
                      </label>
                      <input
                        id={`${uid}-sn-trafo`}
                        type="number"
                        min={0}
                        aria-label={`Liczba pól transformatorowych SN ${stationLabel}`}
                        value={String(trafoMvCount)}
                        onChange={(e) =>
                          replacePrimaryMv(syncMvTransformerPoleCount(primaryMv, e.target.value))
                        }
                        className="w-full rounded-md border border-slate-300 px-1.5 py-1 font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* SN Poles with original dictionaries (nazwy_pol_sn + category-matched wyposazenie) */}
                <div className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">
                      Pola rozdzielnicy SN {customMvCount > 0 ? `(inne: ${customMvCount})` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        applyMvPoles([
                          ...(primaryMv.pola || []),
                          {
                            id: makeId('sn-pole'),
                            nazwa: 'Pole liniowe',
                            ilosc: '1',
                            wyposazenie:
                              constants.wyposazenie_pol_sn_liniowe[0] ||
                              'rozłącznik z uziemnikiem, napęd ręczny, wskaźnik obecności napięcia',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#004a99]/30 bg-white px-2 py-0.5 text-xs font-semibold text-[#004a99] hover:bg-blue-50"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Dodaj pole SN</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {(primaryMv.pola || []).map((pole, idx) => {
                      const poleKind = classifyMvPoleKind(pole.nazwa);
                      const dictionaryKey = getMvPoleDictionaryKey(pole.nazwa);
                      const dictionaryLabel = MV_DICTIONARY_CATEGORY_LABELS[poleKind];

                      return (
                        <div
                          key={pole.id}
                          className="rounded-md border border-slate-200 bg-white p-2 space-y-1.5"
                        >
                          <div className="flex items-end gap-1.5">
                            <div className="min-w-0 flex-1">
                              <EditableSelect
                                compact
                                label={`Pole ${idx + 1} — Rodzaj`}
                                ariaLabel={`Nazwa pola SN ${idx + 1} (${stationLabel})`}
                                value={pole.nazwa}
                                onChange={(val) => updateMvPoleName(pole, val)}
                                listKey="nazwy_pol_sn"
                                constants={constants}
                                onAddConstant={handleAddConstant}
                              />
                            </div>
                            <div className="w-16 shrink-0">
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                Ilość
                              </label>
                              <input
                                type="text"
                                aria-label={`Ilość pola SN ${idx + 1} (${stationLabel})`}
                                value={pole.ilosc}
                                onChange={(e) =>
                                  updateMvPole(pole.id, { ilosc: e.target.value })
                                }
                                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                              />
                            </div>
                            <button
                              type="button"
                              aria-label={`Usuń pole SN ${idx + 1} (${stationLabel})`}
                              onClick={() =>
                                applyMvPoles(primaryMv.pola.filter((p) => p.id !== pole.id))
                              }
                              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <EditableSelect
                            compact
                            label="Wyposażenie pola"
                            labelHint={`Słownik: ${dictionaryLabel}`}
                            ariaLabel={`Wyposażenie pola SN ${idx + 1} (${stationLabel})`}
                            value={pole.wyposazenie}
                            onChange={(val) =>
                              updateMvPole(pole.id, { wyposazenie: val })
                            }
                            listKey={dictionaryKey}
                            constants={constants}
                            onAddConstant={handleAddConstant}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* C. Telemechanika & RPW/TPW */}
          <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex items-center gap-1.5">
                <Radio className="h-4 w-4 text-[#004a99]" />
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Telemechanika oraz RPW i TPW
                </h4>
              </div>

              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={teleActive}
                    onChange={(e) =>
                      onChangeStation(
                        updateStationTelemechanics(
                          station,
                          { ...tele, wlaczone: e.target.checked },
                          !e.target.checked
                        )
                      )
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
                  />
                  <span>Telemechanika włączona</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-start">
              <div className="sm:col-span-8 space-y-2">
                {!teleActive ? (
                  <p className="py-1 text-xs italic text-slate-500">
                    Telemechanika wyłączona — brak w ofercie.
                  </p>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor={`${uid}-tele-variant`}
                        className="mb-1 block text-xs font-semibold text-slate-600"
                      >
                        Wariant telemechaniki
                      </label>
                      <select
                        id={`${uid}-tele-variant`}
                        aria-label={`Wariant telemechaniki w szczegółach ${stationLabel}`}
                        value={currentTeleVariant}
                        onChange={(e) =>
                          onChangeStation(
                            updateStationTelemechanics(
                              station,
                              applyTelemechanicsVariant(
                                tele,
                                e.target.value as TelemechanicsVariant
                              ),
                              false
                            )
                          )
                        }
                        className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                      >
                        {TELEMECHANICS_VARIANTS.map((variant) => (
                          <option key={variant} value={variant}>
                            {variant}
                          </option>
                        ))}
                      </select>
                    </div>

                    {currentTeleVariant === 'Własny opis' && (
                      <div>
                        <label
                          htmlFor={`${uid}-tele-custom`}
                          className="mb-1 block text-xs font-semibold text-slate-600"
                        >
                          Własny opis / sterownik
                        </label>
                        <input
                          id={`${uid}-tele-custom`}
                          type="text"
                          aria-label={`Własny opis telemechaniki w szczegółach ${stationLabel}`}
                          value={tele.sterownik}
                          placeholder="Wpisz własny opis szafy telemechaniki..."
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
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor={`${uid}-tele-sensory`}
                        className="mb-1 block text-xs font-semibold text-slate-600"
                      >
                        Sensory / uwagi telemechaniki
                      </label>
                      <input
                        id={`${uid}-tele-sensory`}
                        type="text"
                        aria-label={`Sensory i uwagi telemechaniki ${stationLabel}`}
                        value={tele.sensory}
                        placeholder="Opcjonalnie, np. sensory prądowe i napięciowe..."
                        onChange={(e) =>
                          onChangeStation({
                            ...station,
                            telemechanika: { ...tele, sensory: e.target.value },
                          })
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* RPW i TPW simple Tak / Nie toggle */}
              <div className="sm:col-span-4 rounded-md border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
                <span className="block text-xs font-bold text-slate-800">RPW i TPW</span>
                <p className="text-[11px] leading-snug text-slate-500">
                  Rozdzielnica i transformator potrzeb własnych:
                </p>
                <div
                  role="group"
                  aria-label={`RPW i TPW w szczegółach (${stationLabel})`}
                  className="inline-flex w-full rounded-md border border-slate-300 bg-white p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={!auxEnabled}
                    onClick={() => onChangeStation(toggleStationAuxPower(station, false))}
                    className={`flex-1 rounded px-2.5 py-1 text-xs font-bold transition-colors ${
                      !auxEnabled
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Nie
                  </button>
                  <button
                    type="button"
                    aria-pressed={auxEnabled}
                    onClick={() => onChangeStation(toggleStationAuxPower(station, true))}
                    className={`flex-1 rounded px-2.5 py-1 text-xs font-bold transition-colors ${
                      auxEnabled
                        ? 'bg-[#004a99] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Tak
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* D. ROZDZIELNICA nN — konkretne pola (widoczne po rozwinięciu pozycji) */}
      {station.pomin_rozdzielnice_NN ? (
        <section className="min-w-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="text-xs italic text-slate-500">
            Rozdzielnica nN wyłączona z zakresu stacji.
          </span>
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={false}
              onChange={() =>
                onChangeStation({ ...station, pomin_rozdzielnice_NN: false })
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
            />
            <span>Uwzględnij rozdzielnicę nN</span>
          </label>
        </section>
      ) : (
        <LvSwitchgearInlineBand
          station={station}
          stationLabel={stationLabel}
          constants={constants}
          onAddConstant={handleAddConstant}
          onChangeStation={onChangeStation}
          onOpenDetailedStation={onOpenDetailedStation}
        />
      )}

      {/* E. DODATKOWE WYPOSAŻENIE — niestandardowe punkty dostawy */}
      <CustomDeliveryPointsSection
        station={station}
        stationLabel={stationLabel}
        constants={constants}
        onChangeStation={onChangeStation}
        onOpenDetailedStation={onOpenDetailedStation}
      />
    </div>
  );
}
