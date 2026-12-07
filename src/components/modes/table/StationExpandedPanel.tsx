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
  ListChecks,
  Plug,
  Plus,
  Radio,
  Trash2,
  Zap,
} from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import {
  DEFAULT_AUXILIARY_POWER_DESCRIPTION,
  LvPole,
  LvSwitchgearSpec,
  MvPole,
  MvSwitchgearSpec,
  StationItem,
} from '../../../domain/types';
import { makeId } from '../../../domain/migration';
import {
  applyLvOutgoingVariant,
  countLvThreeSlotGeneratorPoles,
  countLvThreeSlotGeneratorUnits,
  countLvTotalPoles,
  countMvLinearPoles,
  countMvOtherCustomPoles,
  countMvTotalPoles,
  countMvTransformerPoles,
  DEFAULT_LV_OUTGOING_VARIANT,
  formatMvTotalCountPreservingSuffix,
  getLvOutgoingVariantDisplay,
  getLvPoleSlotMultiplier,
  isCanonicalLvVariant,
  isLvOutgoingPole,
  isLvThreeSlotGeneratorPole,
  LV_OUTGOING_VARIANTS,
  parsePoleCount,
  syncLvOutgoingWithCount,
  syncMvLinearPoleCount,
  syncMvPolesWithTotalCount,
  syncMvTransformerPoleCount,
} from '../../../domain/switchgear';
import {
  applyTelemechanicsVariant,
  formatTelemechanicsDocumentText,
  resolveTelemechanicsVariant,
  TELEMECHANICS_VARIANTS,
  TelemechanicsVariant,
} from '../../../domain/telemechanics';
import {
  countTotalBuildingUnits,
  countTotalLvUnits,
  countTotalMvUnits,
  getStationBuildings,
  getStationLvSwitchgears,
  getStationMvSwitchgears,
  parseUnitMultiplier,
  withStationBuildings,
  withStationLvSwitchgears,
  withStationMvSwitchgears,
} from '../../../domain/multiUnit';
import EditableSelect from '../../common/EditableSelect';
import ExpandedScopeList from './ExpandedScopeList';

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

  const mvUnits = getStationMvSwitchgears(station);
  const primaryMv = mvUnits[0] || station.rozdzielnica_sn;
  const totalMvQty = countTotalMvUnits(station);

  const lvUnits = getStationLvSwitchgears(station);
  const primaryLv = lvUnits[0] || station.rozdzielnica_nn;
  const totalLvQty = countTotalLvUnits(station);
  const nnActive = !station.pomin_rozdzielnice_NN;

  const tele = station.telemechanika;
  const teleActive = !station.pomin_telemechanike && Boolean(tele?.wlaczone);
  const currentTeleVariant = resolveTelemechanicsVariant(tele);

  const auxPower = {
    wlaczone: Boolean(station.potrzeby_wlasne?.wlaczone ?? false),
    opis:
      station.potrzeby_wlasne?.opis !== undefined && station.potrzeby_wlasne?.opis !== null
        ? station.potrzeby_wlasne.opis
        : DEFAULT_AUXILIARY_POWER_DESCRIPTION,
  };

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

  // NN updater (primary LV unit)
  const replacePrimaryLv = (nextLv: LvSwitchgearSpec) => {
    const nextList = lvUnits.map((l, idx) => (idx === 0 ? nextLv : l));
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

  const linearMvCount = countMvLinearPoles(primaryMv.pola);
  const trafoMvCount = countMvTransformerPoles(primaryMv.pola);
  const customMvCount = countMvOtherCustomPoles(primaryMv.pola);

  const nnVariantDisplay = getLvOutgoingVariantDisplay(primaryLv);
  const hasLegacyNnVariant = Boolean(nnVariantDisplay) && !isCanonicalLvVariant(nnVariantDisplay);
  const sl3Units = countLvThreeSlotGeneratorUnits(primaryLv.pola);
  const sl3Poles = countLvThreeSlotGeneratorPoles(primaryLv.pola);

  return (
    <div
      data-testid={`station-expanded-panel-${station.id}`}
      className="w-full max-w-full overflow-hidden border-t border-b border-blue-200/80 bg-slate-50/90 px-3.5 py-3.5 space-y-3"
    >
      {/* Top Bar of Expanded Drawer */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#004a99] text-white">
            <Info className="h-3 w-3" />
          </span>
          <span className="text-xs font-bold text-slate-900">
            Szczegóły pozycji {stationIndex + 1}: {stationLabel}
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
            <span>Pełna konfiguracja (Tryb 2)</span>
            <ArrowRight className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onCollapse}
            aria-label={`Zwiń szczegóły pozycji ${stationLabel}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#004a99] hover:underline"
          >
            <span>Zwiń szczegóły</span>
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 4 Sub-Cards Grid: Obudowa | Rozdzielnica SN | Rozdzielnica NN | Telemechanika */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {/* A. OBUDOWA */}
        <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-[#004a99]" />
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Obudowa
              </h4>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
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
            <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-[11px] text-[#004a99]">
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
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label
                    htmlFor={`${uid}-bld-type`}
                    className="mb-1 block text-[11px] font-semibold text-slate-600"
                  >
                    Typ obudowy
                  </label>
                  <select
                    id={`${uid}-bld-type`}
                    aria-label={`Typ obudowy w szczegółach ${stationLabel}`}
                    value={primaryBuilding?.typ_budynku || 'NZ'}
                    onChange={(e) => onRequestBuildingTypeChange(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                  >
                    <option value="NZ">NZ</option>
                    <option value="BEK">BEK</option>
                    <option value="ZKSN">ZKSN</option>
                    <option value="OBUDOWA">OBUDOWA</option>
                    <option value="komponenty">Komponenty</option>
                  </select>
                </div>

                <div className="min-w-0">
                  <label
                    htmlFor={`${uid}-bld-qty`}
                    className="mb-1 block text-[11px] font-semibold text-slate-600"
                  >
                    Ilość budynków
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
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900 focus:border-[#004a99] focus:outline-none disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div>
                <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Wymiary [m] (dł × szer × wys)
                </span>
                <div className="flex min-w-0 items-center gap-1">
                  <input
                    type="text"
                    aria-label={`Długość w szczegółach ${stationLabel}`}
                    value={primaryBuilding.wymiary_dlugosc}
                    onChange={(e) => updatePrimaryBuilding({ wymiary_dlugosc: e.target.value })}
                    className="w-12 min-w-0 flex-1 rounded-md border border-slate-300 px-1 py-1 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                  />
                  <span className="text-slate-400 text-xs">×</span>
                  <input
                    type="text"
                    aria-label={`Szerokość w szczegółach ${stationLabel}`}
                    value={primaryBuilding.wymiary_szerokosc}
                    onChange={(e) => updatePrimaryBuilding({ wymiary_szerokosc: e.target.value })}
                    className="w-12 min-w-0 flex-1 rounded-md border border-slate-300 px-1 py-1 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                  />
                  <span className="text-slate-400 text-xs">×</span>
                  <input
                    type="text"
                    aria-label={`Wysokość w szczegółach ${stationLabel}`}
                    value={primaryBuilding.wymiary_wysokosc}
                    onChange={(e) => updatePrimaryBuilding({ wymiary_wysokosc: e.target.value })}
                    className="w-12 min-w-0 flex-1 rounded-md border border-slate-300 px-1 py-1 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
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
                    className="shrink-0 rounded-md border border-slate-300 bg-white px-1 py-1 text-[11px] text-slate-700 focus:border-[#004a99] focus:outline-none"
                  >
                    <option value="zewnetrzna">zew.</option>
                    <option value="wewnetrzna">wew.</option>
                  </select>
                </div>
              </div>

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
                label="Typ dachu"
                ariaLabel={`Typ dachu ${stationLabel}`}
                value={primaryBuilding.typ_dachu}
                onChange={(val) => updatePrimaryBuilding({ typ_dachu: val })}
                listKey="typy_dachow"
                constants={constants}
                onAddConstant={handleAddConstant}
              />
              <EditableSelect
                compact
                label="Kolor elewacji (RAL)"
                ariaLabel={`Kolor elewacji RAL ${stationLabel}`}
                value={primaryBuilding.kolor_obudowa}
                onChange={(val) => updatePrimaryBuilding({ kolor_obudowa: val })}
                listKey="kolory_ral"
                constants={constants}
                onAddConstant={handleAddConstant}
              />
              <EditableSelect
                compact
                label="Kolor ślusarki / drzwi (RAL)"
                ariaLabel={`Kolor ślusarki RAL ${stationLabel}`}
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
                value={primaryBuilding.kolor_dach}
                onChange={(val) => updatePrimaryBuilding({ kolor_dach: val })}
                listKey="kolory_ral"
                constants={constants}
                onAddConstant={handleAddConstant}
              />

              <label className="inline-flex items-center gap-2 pt-0.5 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={primaryBuilding.powloka_antygraffiti}
                  onChange={(e) =>
                    updatePrimaryBuilding({ powloka_antygraffiti: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
                />
                <span>Powłoka antygraffiti</span>
              </label>
            </div>
          )}
        </section>

        {/* B. ROZDZIELNICA SN */}
        <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-[#004a99]" />
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Rozdzielnica SN
              </h4>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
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
            <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-[11px] text-[#004a99]">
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
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                <div className="col-span-2 min-w-0">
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
                <div className="min-w-0">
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
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <div className="min-w-0">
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
                <div className="min-w-0">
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
                <div className="min-w-0">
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

              <div className="min-w-0">
                <label
                  htmlFor={`${uid}-sn-izol`}
                  className="mb-1 block text-[11px] font-semibold text-slate-600"
                >
                  Izolacja
                </label>
                <input
                  id={`${uid}-sn-izol`}
                  type="text"
                  aria-label={`Izolacja SN ${stationLabel}`}
                  value={primaryMv.izolacja}
                  onChange={(e) => replacePrimaryMv({ ...primaryMv, izolacja: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <EditableSelect
                compact
                label="Parametry znamionowe"
                ariaLabel={`Parametry rozdzielnicy SN ${stationLabel}`}
                value={primaryMv.parametry}
                onChange={(val) => replacePrimaryMv({ ...primaryMv, parametry: val })}
                listKey="parametry_rozdzielnic_sn"
                constants={constants}
                onAddConstant={handleAddConstant}
              />

              <EditableSelect
                compact
                label="Szczegółowy opis / układ SN"
                ariaLabel={`Szczegółowy opis SN ${stationLabel}`}
                value={primaryMv.typ_custom_opis}
                onChange={(val) => replacePrimaryMv({ ...primaryMv, typ_custom_opis: val })}
                listKey="szczegolowe_opisy_sn"
                constants={constants}
                onAddConstant={handleAddConstant}
              />

              {/* Compact MV poles list + custom poles */}
              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700">
                    Pola SN {customMvCount > 0 ? `(inne: ${customMvCount})` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      applyMvPoles([
                        ...(primaryMv.pola || []),
                        {
                          id: makeId('sn-pole'),
                          nazwa: 'Pole pomiarowe',
                          ilosc: '1',
                          wyposazenie:
                            constants.wyposazenie_pol_sn_pomiarowe[0] ||
                            'odłącznik z uziemnikiem, przekładniki napięciowe',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#004a99] hover:underline"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Dodaj pole SN</span>
                  </button>
                </div>
                {(primaryMv.pola || []).map((pole, idx) => (
                  <div key={pole.id} className="flex items-center gap-1">
                    <input
                      type="text"
                      aria-label={`Nazwa pola SN ${idx + 1} (${stationLabel})`}
                      value={pole.nazwa}
                      onChange={(e) =>
                        applyMvPoles(
                          primaryMv.pola.map((p) =>
                            p.id === pole.id ? { ...p, nazwa: e.target.value } : p
                          )
                        )
                      }
                      className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] text-slate-800 focus:border-[#004a99] focus:outline-none"
                    />
                    <input
                      type="text"
                      aria-label={`Ilość pola SN ${idx + 1} (${stationLabel})`}
                      value={pole.ilosc}
                      onChange={(e) =>
                        applyMvPoles(
                          primaryMv.pola.map((p) =>
                            p.id === pole.id ? { ...p, ilosc: e.target.value } : p
                          )
                        )
                      }
                      className="w-10 shrink-0 rounded border border-slate-300 bg-white px-1 py-1 text-center font-mono text-[11px] tabular-nums focus:border-[#004a99] focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={`Usuń pole SN ${idx + 1} (${stationLabel})`}
                      onClick={() =>
                        applyMvPoles(primaryMv.pola.filter((p) => p.id !== pole.id))
                      }
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Dodatkowe wyposażenie SN */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Dodatkowe wyposażenie SN
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      replacePrimaryMv({
                        ...primaryMv,
                        dodatkowe_wyposazenie: [...(primaryMv.dodatkowe_wyposazenie || []), ''],
                      })
                    }
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#004a99] hover:underline"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Dodaj</span>
                  </button>
                </div>
                {(primaryMv.dodatkowe_wyposazenie || []).map((eq, idx) => (
                  <div key={idx} className="flex items-center gap-1">
                    <input
                      type="text"
                      aria-label={`Wyposażenie dodatkowe SN ${idx + 1} (${stationLabel})`}
                      value={eq}
                      onChange={(e) => {
                        const next = [...primaryMv.dodatkowe_wyposazenie];
                        next[idx] = e.target.value;
                        replacePrimaryMv({ ...primaryMv, dodatkowe_wyposazenie: next });
                      }}
                      className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:border-[#004a99] focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={`Usuń wyposażenie SN ${idx + 1} (${stationLabel})`}
                      onClick={() =>
                        replacePrimaryMv({
                          ...primaryMv,
                          dodatkowe_wyposazenie: primaryMv.dodatkowe_wyposazenie.filter(
                            (_, i) => i !== idx
                          ),
                        })
                      }
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* C. ROZDZIELNICA NN */}
        <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-1.5">
              <Plug className="h-3.5 w-3.5 text-[#004a99]" />
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Rozdzielnica NN
              </h4>
            </div>
            <button
              type="button"
              aria-pressed={nnActive}
              aria-label={`Rozdzielnica NN w szczegółach ${stationLabel}: ${nnActive ? 'TAK' : 'NIE'}`}
              onClick={() =>
                onChangeStation({
                  ...station,
                  pomin_rozdzielnice_NN: !station.pomin_rozdzielnice_NN,
                })
              }
              className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                nnActive
                  ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                  : 'border-slate-200 bg-slate-100 text-slate-500'
              }`}
            >
              {nnActive ? 'TAK' : 'NIE'}
            </button>
          </div>

          {lvUnits.length > 1 && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-[11px] text-[#004a99]">
              <span>
                Rozdzielnic nN w stacji: <strong>{lvUnits.length}</strong> (łącznie{' '}
                <strong>{totalLvQty}</strong> kpl.). Podgląd nN #1.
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

          {!nnActive ? (
            <p className="py-2 text-xs italic text-slate-500">
              Rozdzielnica nN jest wyłączona z zakresu tej stacji.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label
                    htmlFor={`${uid}-nn-count`}
                    className="mb-1 block text-[11px] font-semibold text-slate-600"
                  >
                    {sl3Poles > 0 ? 'Liczba pól nN (łącznie)' : 'Liczba pól nN'}
                  </label>
                  <input
                    id={`${uid}-nn-count`}
                    type="text"
                    aria-label={`Liczba pól NN w szczegółach ${stationLabel}`}
                    value={primaryLv.ilosc_pol}
                    onChange={(e) =>
                      replacePrimaryLv(syncLvOutgoingWithCount(primaryLv, e.target.value))
                    }
                    className="w-full min-w-0 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                  />
                  {sl3Poles > 0 && (
                    <div className="mt-0.5 text-[10px] font-medium text-amber-700">
                      w tym SL3-3-3: {sl3Units} szt. = {sl3Poles} p.
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <label
                    htmlFor={`${uid}-nn-qty`}
                    className="mb-1 block text-[11px] font-semibold text-slate-600"
                  >
                    Ilość kpl. nN
                  </label>
                  <input
                    id={`${uid}-nn-qty`}
                    type="number"
                    min={1}
                    max={20}
                    disabled={lvUnits.length > 1}
                    aria-label={`Ilość rozdzielnic NN ${stationLabel}`}
                    value={String(parseUnitMultiplier(primaryLv.ilosc_sztuk))}
                    onChange={(e) =>
                      replacePrimaryLv({ ...primaryLv, ilosc_sztuk: e.target.value || '1' })
                    }
                    className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor={`${uid}-nn-variant`}
                  className="mb-1 block text-[11px] font-semibold text-slate-600"
                >
                  Typ pola odpływowego
                </label>
                <select
                  id={`${uid}-nn-variant`}
                  aria-label={`Typ pola odpływowego NN w szczegółach ${stationLabel}`}
                  value={nnVariantDisplay}
                  onChange={(e) =>
                    replacePrimaryLv(applyLvOutgoingVariant(primaryLv, e.target.value))
                  }
                  className="w-full min-w-0 truncate rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                >
                  {hasLegacyNnVariant && (
                    <option value={nnVariantDisplay}>
                      {nnVariantDisplay} (dotychczasowy)
                    </option>
                  )}
                  {LV_OUTGOING_VARIANTS.map((variant) => (
                    <option key={variant} value={variant}>
                      {variant}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label
                    htmlFor={`${uid}-nn-rozl`}
                    className="mb-1 block text-[11px] font-semibold text-slate-600"
                  >
                    Rozłącznik zasilający
                  </label>
                  <select
                    id={`${uid}-nn-rozl`}
                    aria-label={`Rozłącznik zasilający NN ${stationLabel}`}
                    value={primaryLv.rozlacznik_zasilajacy}
                    onChange={(e) =>
                      replacePrimaryLv({ ...primaryLv, rozlacznik_zasilajacy: e.target.value })
                    }
                    className="w-full min-w-0 truncate rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                  >
                    <option value="1250A">1250A</option>
                    <option value="1600A">1600A</option>
                    <option value="Inny">Inny</option>
                  </select>
                </div>
                <div className="min-w-0">
                  <label
                    htmlFor={`${uid}-nn-rozl-opis`}
                    className="mb-1 block text-[11px] font-semibold text-slate-600"
                  >
                    Opis rozłącznika
                  </label>
                  <input
                    id={`${uid}-nn-rozl-opis`}
                    type="text"
                    aria-label={`Opis rozłącznika NN ${stationLabel}`}
                    value={primaryLv.rozlacznik_niestandardowy_opis}
                    onChange={(e) =>
                      replacePrimaryLv({
                        ...primaryLv,
                        rozlacznik_niestandardowy_opis: e.target.value,
                      })
                    }
                    className="w-full min-w-0 rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                  />
                </div>
              </div>

              {/* Compact LV poles list including SL3-3-3 */}
              <div className="min-w-0 rounded-md border border-slate-200 bg-slate-50/70 p-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-slate-700">Sekcje i pola nN</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        applyLvPoles([
                          ...(primaryLv.pola || []),
                          {
                            id: makeId('nn-pole'),
                            nazwa: 'Zasilanie agregatu',
                            parametry: 'SL3-3-3: 910A (zasilanie agregatu)',
                            ilosc: '1',
                          },
                        ])
                      }
                      className="text-[11px] font-semibold text-amber-700 hover:underline"
                    >
                      + SL3-3-3
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyLvPoles([
                          ...(primaryLv.pola || []),
                          {
                            id: makeId('nn-pole'),
                            nazwa: 'Pola odpływowe (bez wkładek bezpiecznikowych)',
                            parametry:
                              primaryLv.typ_pola_odplywowego || DEFAULT_LV_OUTGOING_VARIANT,
                            ilosc: '1',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#004a99] hover:underline"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Pole nN</span>
                    </button>
                  </div>
                </div>
                {(primaryLv.pola || []).map((pole, idx) => {
                  const mult = getLvPoleSlotMultiplier(pole);
                  const qtyNum = parsePoleCount(pole.ilosc) ?? 0;
                  return (
                    <div key={pole.id || idx} className="space-y-1 rounded border border-slate-200/80 bg-white p-1.5">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          aria-label={`Nazwa pola nN ${idx + 1} (${stationLabel})`}
                          value={pole.nazwa}
                          onChange={(e) =>
                            applyLvPoles(
                              primaryLv.pola.map((p) =>
                                p.id === pole.id ? { ...p, nazwa: e.target.value } : p
                              )
                            )
                          }
                          className="min-w-0 flex-1 rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-800 focus:border-[#004a99] focus:outline-none"
                        />
                        <input
                          type="text"
                          aria-label={`Ilość pola nN ${idx + 1} (${stationLabel})`}
                          value={pole.ilosc}
                          onChange={(e) =>
                            applyLvPoles(
                              primaryLv.pola.map((p) =>
                                p.id === pole.id ? { ...p, ilosc: e.target.value } : p
                              )
                            )
                          }
                          className="w-11 shrink-0 rounded border border-slate-200 px-1 py-0.5 text-center font-mono text-[11px] tabular-nums focus:border-[#004a99] focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label={`Usuń pole nN ${idx + 1} (${stationLabel})`}
                          onClick={() =>
                            applyLvPoles(primaryLv.pola.filter((p) => p.id !== pole.id))
                          }
                          className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          aria-label={`Parametry pola nN ${idx + 1} (${stationLabel})`}
                          value={pole.parametry}
                          onChange={(e) =>
                            applyLvPoles(
                              primaryLv.pola.map((p) =>
                                p.id === pole.id ? { ...p, parametry: e.target.value } : p
                              )
                            )
                          }
                          className="min-w-0 flex-1 rounded border border-slate-200 bg-slate-50/50 px-1.5 py-0.5 text-[11px] text-slate-600 focus:border-[#004a99] focus:bg-white focus:outline-none"
                        />
                        {mult > 1 && (
                          <span className="shrink-0 rounded bg-amber-100 px-1 py-0.5 font-mono text-[10px] font-bold text-amber-800">
                            ={qtyNum * mult}p
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* D. TELEMECHANIKA */}
        <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-[#004a99]" />
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Telemechanika
              </h4>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={teleActive}
                onChange={(e) =>
                  onChangeStation({
                    ...station,
                    pomin_telemechanike: !e.target.checked,
                    telemechanika: { ...tele, wlaczone: e.target.checked },
                  })
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
              />
              <span>Włączona</span>
            </label>
          </div>

          {!teleActive ? (
            <p className="py-2 text-xs italic text-slate-500">
              Telemechanika wyłączona — brak w ofercie.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="min-w-0">
                <label
                  htmlFor={`${uid}-tele-variant`}
                  className="mb-1 block text-[11px] font-semibold text-slate-600"
                >
                  Wariant telemechaniki
                </label>
                <select
                  id={`${uid}-tele-variant`}
                  aria-label={`Wariant telemechaniki w szczegółach ${stationLabel}`}
                  value={currentTeleVariant}
                  onChange={(e) =>
                    onChangeStation({
                      ...station,
                      pomin_telemechanike: false,
                      telemechanika: applyTelemechanicsVariant(
                        tele,
                        e.target.value as TelemechanicsVariant
                      ),
                    })
                  }
                  className="w-full min-w-0 truncate rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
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
                    className="mb-1 block text-[11px] font-semibold text-slate-600"
                  >
                    Własny opis / sterownik
                  </label>
                  <textarea
                    id={`${uid}-tele-custom`}
                    rows={2}
                    aria-label={`Własny opis telemechaniki w szczegółach ${stationLabel}`}
                    value={tele.sterownik}
                    placeholder="Wpisz własny opis szafy telemechaniki..."
                    onChange={(e) =>
                      onChangeStation({
                        ...station,
                        pomin_telemechanike: false,
                        telemechanika: {
                          ...tele,
                          wlaczone: true,
                          wariant: 'Własny opis',
                          sterownik: e.target.value,
                        },
                      })
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor={`${uid}-tele-sensory`}
                  className="mb-1 block text-[11px] font-semibold text-slate-600"
                >
                  Sensory / dodatkowe informacje
                </label>
                <textarea
                  id={`${uid}-tele-sensory`}
                  rows={2}
                  aria-label={`Sensory i uwagi telemechaniki ${stationLabel}`}
                  value={tele.sensory}
                  placeholder="np. sensory prądowe i napięciowe..."
                  onChange={(e) =>
                    onChangeStation({
                      ...station,
                      telemechanika: { ...tele, sensory: e.target.value },
                    })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Treść w dokumencie
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-slate-800 leading-snug">
                  {formatTelemechanicsDocumentText(tele)}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* E. DODATKOWE INFORMACJE */}
      <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2">
          <ListChecks className="h-3.5 w-3.5 text-[#004a99]" />
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
            Dodatkowe informacje
          </h4>
        </div>

        {/* Auxiliary power & Price note */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2 rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Rozdzielnica potrzeb własnych + Transformator potrzeb własnych
              </span>
              <div
                role="group"
                aria-label={`Rozdzielnica potrzeb własnych + Transformator potrzeb własnych (${stationLabel})`}
                className="inline-flex rounded-md border border-slate-300 bg-white p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={!auxPower.wlaczone}
                  onClick={() =>
                    onChangeStation({
                      ...station,
                      potrzeby_wlasne: { ...auxPower, wlaczone: false },
                    })
                  }
                  className={`rounded px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                    !auxPower.wlaczone
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  NIE
                </button>
                <button
                  type="button"
                  aria-pressed={auxPower.wlaczone}
                  onClick={() =>
                    onChangeStation({
                      ...station,
                      potrzeby_wlasne: { ...auxPower, wlaczone: true },
                    })
                  }
                  className={`rounded px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                    auxPower.wlaczone
                      ? 'bg-[#004a99] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  TAK
                </button>
              </div>
            </div>

            <textarea
              id={`${uid}-aux-opis`}
              rows={2}
              aria-label={`Opis potrzeb własnych (${stationLabel})`}
              value={auxPower.opis}
              placeholder={DEFAULT_AUXILIARY_POWER_DESCRIPTION}
              onChange={(e) =>
                onChangeStation({
                  ...station,
                  potrzeby_wlasne: { ...auxPower, opis: e.target.value },
                })
              }
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
            />
          </div>

          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-2">
            <EditableSelect
              compact
              label="Dopisek przy cenie pozycji"
              ariaLabel={`Dopisek przy cenie pozycji (${stationLabel})`}
              value={station.cena.opis_ceny || ''}
              onChange={(val) =>
                onChangeStation({ ...station, cena: { ...station.cena, opis_ceny: val } })
              }
              listKey="opisy_ceny_pozycji"
              constants={constants}
              onAddConstant={handleAddConstant}
              placeholder="Opcjonalnie, np. (bez transformatora)"
            />
            <p className="text-[11px] text-slate-500 leading-snug">
              Wyświetlany bezpośrednio przy cenie tej pozycji w dokumencie i na wydruku.
            </p>
          </div>
        </div>

        {/* Dostawa obejmuje & Dostawa nie obejmuje */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <ExpandedScopeList
            station={station}
            stationLabel={stationLabel}
            field="dodatkowe_elementy"
            title="Dostawa obejmuje"
            placeholder="Wpisz pozycję objętą dostawą..."
            constants={constants}
            onAddConstant={onAddConstant}
            onChangeStation={onChangeStation}
          />
          <ExpandedScopeList
            station={station}
            stationLabel={stationLabel}
            field="dostawa_nie_obejmuje"
            title="Dostawa nie obejmuje"
            placeholder="Wpisz pozycję wyłączoną z dostawy..."
            constants={constants}
            onAddConstant={onAddConstant}
            onChangeStation={onChangeStation}
          />
        </div>
      </section>
    </div>
  );
}
