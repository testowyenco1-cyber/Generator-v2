/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import {
  applyPatternSwitchToExistingStation,
  switchStationTypeOnly,
} from '../../../domain/patterns';
import {
  BuildingSpec,
  PatternStationType,
  StationItem,
  StationPatternsStore,
} from '../../../domain/types';
import { makeId } from '../../../domain/migration';
import {
  formatBuildingDimsCompact,
  getStationBuildings,
  parseUnitMultiplier,
  withStationBuildings,
} from '../../../domain/multiUnit';
import EditableSelect from '../../common/EditableSelect';
import StationTypeSwitchModal from '../../common/StationTypeSwitchModal';

interface BuildingSectionProps {
  station: StationItem;
  constants: ConstantLists;
  onAddConstant: (listKey: keyof ConstantLists, val: string) => void;
  onChangeStation: (next: StationItem) => void;
  patterns?: StationPatternsStore;
  stationIndex?: number;
  onSwitchStationWithPattern?: (nextStation: StationItem) => void;
  lockPrimaryType?: boolean;
}

export default function BuildingSection({
  station,
  constants,
  onAddConstant,
  onChangeStation,
  patterns,
  stationIndex = 0,
  onSwitchStationWithPattern,
  lockPrimaryType = false,
}: BuildingSectionProps) {
  const [selectedBuildingIdx, setSelectedBuildingIdx] = useState(0);
  const [pendingTypeSwitch, setPendingTypeSwitch] = useState<{
    fromType: PatternStationType;
    toType: PatternStationType;
    rawTargetValue: string;
  } | null>(null);

  useEffect(() => {
    setSelectedBuildingIdx(0);
    setPendingTypeSwitch(null);
  }, [station.id]);

  const buildings = getStationBuildings(station);
  const safeIdx = Math.min(selectedBuildingIdx, Math.max(0, buildings.length - 1));
  const b = buildings[safeIdx] || station.budynek;

  const updateBuilding = (patch: Partial<BuildingSpec>) => {
    const nextList = buildings.map((item, idx) =>
      idx === safeIdx ? { ...item, ...patch } : item
    );
    onChangeStation(withStationBuildings(station, nextList));
  };

  const handleBuildingTypeChange = (val: string) => {
    if (lockPrimaryType && safeIdx === 0) return;

    const currentUpper = String(b.typ_budynku || '').trim().toUpperCase();
    const targetUpper = String(val || '').trim().toUpperCase();
    const fromType: PatternStationType | null =
      currentUpper === 'BEK'
        ? 'BEK'
        : currentUpper === 'ZKSN'
        ? 'ZKSN'
        : currentUpper === 'NZ'
        ? 'NZ'
        : null;
    const toType: PatternStationType | null =
      targetUpper === 'BEK'
        ? 'BEK'
        : targetUpper === 'ZKSN'
        ? 'ZKSN'
        : targetUpper === 'NZ'
        ? 'NZ'
        : null;

    if (safeIdx === 0 && patterns && fromType && toType && fromType !== toType) {
      setPendingTypeSwitch({
        fromType,
        toType,
        rawTargetValue: val,
      });
      return;
    }

    if (safeIdx === 0 && toType) {
      onChangeStation(switchStationTypeOnly(station, val));
      return;
    }

    updateBuilding({ typ_budynku: val });
  };

  const handleAddBuilding = () => {
    const template: BuildingSpec = JSON.parse(JSON.stringify(b));
    template.id = makeId('bld');
    template.nazwa = `Budynek ${buildings.length + 1}`;
    template.ilosc_sztuk = '1';
    const nextList = [...buildings, template];
    onChangeStation(withStationBuildings(station, nextList));
    setSelectedBuildingIdx(nextList.length - 1);
  };

  const handleDuplicateBuilding = () => {
    const clone: BuildingSpec = JSON.parse(JSON.stringify(b));
    clone.id = makeId('bld');
    clone.nazwa = `${b.nazwa?.trim() || `Budynek ${safeIdx + 1}`} (moduł ${buildings.length + 1})`;
    const nextList = [...buildings];
    nextList.splice(safeIdx + 1, 0, clone);
    onChangeStation(withStationBuildings(station, nextList));
    setSelectedBuildingIdx(safeIdx + 1);
  };

  const handleRemoveBuilding = (idxToRemove: number) => {
    if (buildings.length <= 1) return;
    const nextList = buildings.filter((_, idx) => idx !== idxToRemove);
    onChangeStation(withStationBuildings(station, nextList));
    setSelectedBuildingIdx(Math.max(0, Math.min(idxToRemove, nextList.length - 1)));
  };

  const toggleExtraPoint = (pt: string) => {
    const exists = b.dodatkowe_punkty.includes(pt);
    updateBuilding({
      dodatkowe_punkty: exists
        ? b.dodatkowe_punkty.filter((x) => x !== pt)
        : [...b.dodatkowe_punkty, pt],
    });
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">01 — Obudowa / Budynek stacji</h3>
          <p className="text-xs text-slate-500">Wymiary są przechowywane rozłącznie (dł., szer., wys.).</p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={station.pomin_budynek_stacji}
            onChange={(e) =>
              onChangeStation({ ...station, pomin_budynek_stacji: e.target.checked })
            }
            className="h-4 w-4 rounded border-slate-300 text-[#004a99] focus:ring-[#004a99]"
          />
          <span>Pomiń budynek (oferta samych komponentów)</span>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="st-post-temat" className="mb-1 block text-xs font-semibold text-slate-700">
            Nazwa stacji (np. Kawaleryjska ST01-3342)
          </label>
          <input
            id="st-post-temat"
            type="text"
            value={station.post_temat}
            onChange={(e) => onChangeStation({ ...station, post_temat: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#004a99] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="st-custom-banner" className="mb-1 block text-xs font-semibold text-slate-700">
            Własny nagłówek pozycji w dokumencie (opcjonalny)
          </label>
          <input
            id="st-custom-banner"
            type="text"
            value={station.naglowek_stacji_tekst || ''}
            placeholder="Domyślnie: OPIS TECHNICZNY DLA POZYCJI..."
            onChange={(e) =>
              onChangeStation({ ...station, naglowek_stacji_tekst: e.target.value })
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
          />
        </div>
      </div>

      {!station.pomin_budynek_stacji && (
        <>
          {/* Multi-building selector & quantity controls */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {buildings.map((item, idx) => {
                  const active = idx === safeIdx;
                  const qty = parseUnitMultiplier(item.ilosc_sztuk);
                  return (
                    <button
                      key={item.id || idx}
                      type="button"
                      onClick={() => setSelectedBuildingIdx(idx)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#004a99] bg-[#004a99] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {item.nazwa?.trim() || `Budynek ${idx + 1}`} ·{' '}
                      {qty > 1 ? `${qty}× ` : ''}
                      {formatBuildingDimsCompact(item)}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleDuplicateBuilding}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Copy className="h-3.5 w-3.5 text-[#004a99]" />
                  <span>Powiel budynek</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddBuilding}
                  className="inline-flex items-center gap-1 rounded-md border border-[#004a99]/30 bg-blue-50/70 px-2.5 py-1 text-xs font-semibold text-[#004a99] hover:bg-blue-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Dodaj budynek</span>
                </button>
                {buildings.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveBuilding(safeIdx)}
                    aria-label={`Usuń budynek ${safeIdx + 1}`}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Usuń ten budynek</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="b-unit-name" className="mb-1 block text-xs font-semibold text-slate-700">
                  Oznaczenie budynku / modułu (opcjonalne)
                </label>
                <input
                  id="b-unit-name"
                  type="text"
                  value={b.nazwa || ''}
                  placeholder={`np. Moduł ${safeIdx + 1} (część SN/nN)`}
                  onChange={(e) => updateBuilding({ nazwa: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="b-unit-qty" className="mb-1 block text-xs font-semibold text-slate-700">
                  Liczba identycznych budynków / modułów [szt.]
                </label>
                <input
                  id="b-unit-qty"
                  type="number"
                  min={1}
                  max={20}
                  value={b.ilosc_sztuk || '1'}
                  onChange={(e) => updateBuilding({ ilosc_sztuk: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
            {lockPrimaryType && safeIdx === 0 ? (
              <div>
                <span className="mb-1 block text-xs font-semibold text-slate-700">
                  Typ obudowy (przypisany do wzoru)
                </span>
                <div className="flex h-[38px] items-center justify-between rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm font-bold text-slate-700">
                  <span>{b.typ_budynku}</span>
                  <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                    Zablokowany
                  </span>
                </div>
              </div>
            ) : (
              <EditableSelect
                label="Typ obudowy"
                value={b.typ_budynku}
                onChange={handleBuildingTypeChange}
                listKey="typy_stacji"
                constants={constants}
                onAddConstant={onAddConstant}
              />
            )}
            <div>
              <label htmlFor="b-dl" className="mb-1 block text-xs font-semibold text-slate-700">
                Długość [m]
              </label>
              <input
                id="b-dl"
                type="text"
                value={b.wymiary_dlugosc}
                onChange={(e) => updateBuilding({ wymiary_dlugosc: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#004a99] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="b-sz" className="mb-1 block text-xs font-semibold text-slate-700">
                Szerokość [m]
              </label>
              <input
                id="b-sz"
                type="text"
                value={b.wymiary_szerokosc}
                onChange={(e) => updateBuilding({ wymiary_szerokosc: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#004a99] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="b-wy" className="mb-1 block text-xs font-semibold text-slate-700">
                Wysokość [m]
              </label>
              <div className="flex gap-1.5">
                <input
                  id="b-wy"
                  type="text"
                  value={b.wymiary_wysokosc}
                  onChange={(e) => updateBuilding({ wymiary_wysokosc: e.target.value })}
                  className="w-full min-w-0 rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm tabular-nums focus:border-[#004a99] focus:outline-none"
                />
                <select
                  aria-label="Typ wysokości"
                  value={b.wymiary_wysokosc_typ}
                  onChange={(e) =>
                    updateBuilding({
                      wymiary_wysokosc_typ:
                        e.target.value === 'wewnetrzna' ? 'wewnetrzna' : 'zewnetrzna',
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-slate-700"
                >
                  <option value="zewnetrzna">zew.</option>
                  <option value="wewnetrzna">wew.</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            <EditableSelect
              label="Konstrukcja budynku"
              value={b.konstrukcja_budynku}
              onChange={(val) => updateBuilding({ konstrukcja_budynku: val })}
              listKey="konstrukcje_budynku"
              constants={constants}
              onAddConstant={onAddConstant}
            />
            <EditableSelect
              label="Typ dachu"
              value={b.typ_dachu}
              onChange={(val) => updateBuilding({ typ_dachu: val })}
              listKey="typy_dachow"
              constants={constants}
              onAddConstant={onAddConstant}
            />
            <div className="flex items-end gap-3 pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={b.dach_rei120}
                  onChange={(e) => updateBuilding({ dach_rei120: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
                />
                <span>Dach ognioodporny</span>
              </label>
              {b.dach_rei120 && (
                <select
                  aria-label="Klasa REI dachu"
                  value={b.dach_rei_klasa}
                  onChange={(e) => updateBuilding({ dach_rei_klasa: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            <EditableSelect
              label="Ściany REI (ilość)"
              value={b.sciany_rei120_ilosc}
              onChange={(val) => updateBuilding({ sciany_rei120_ilosc: val })}
              listKey="sciany_rei120_opcje"
              constants={constants}
              onAddConstant={onAddConstant}
            />
            <EditableSelect
              label="Klasa ogniowa ścian"
              value={b.sciany_rei_klasa}
              onChange={(val) => updateBuilding({ sciany_rei_klasa: val })}
              listKey="sciany_rei_klasa_opcje"
              constants={constants}
              onAddConstant={onAddConstant}
            />
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={b.powloka_antygraffiti}
                  onChange={(e) => updateBuilding({ powloka_antygraffiti: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
                />
                <span>Powłoka antygraffiti na elewacji</span>
              </label>
            </div>
          </div>

          {/* Przepusty */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3 border-t border-slate-100 pt-4">
            <div className="space-y-1.5">
              <label htmlFor="p-nn" className="block text-xs font-semibold text-slate-700">
                Przepusty nN (ilość i typ)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="p-nn"
                  type="text"
                  value={b.przepusty_nn}
                  onChange={(e) => updateBuilding({ przepusty_nn: e.target.value })}
                  className="w-16 rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm tabular-nums"
                />
                <EditableSelect
                  ariaLabel="Typ przepustów nN"
                  value={b.przepusty_nn_typ}
                  onChange={(val) => updateBuilding({ przepusty_nn_typ: val })}
                  listKey="typy_przepustow"
                  constants={constants}
                  onAddConstant={onAddConstant}
                  className="flex-1"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="p-sn" className="block text-xs font-semibold text-slate-700">
                Przepusty SN (ilość i typ)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="p-sn"
                  type="text"
                  value={b.przepusty_sn}
                  onChange={(e) => updateBuilding({ przepusty_sn: e.target.value })}
                  className="w-16 rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm tabular-nums"
                />
                <EditableSelect
                  ariaLabel="Typ przepustów SN"
                  value={b.przepusty_sn_typ}
                  onChange={(val) => updateBuilding({ przepusty_sn_typ: val })}
                  listKey="typy_przepustow"
                  constants={constants}
                  onAddConstant={onAddConstant}
                  className="flex-1"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="p-uz" className="block text-xs font-semibold text-slate-700">
                Przepusty uziemienia (ilość i typ)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="p-uz"
                  type="text"
                  value={b.przepusty_uziemienie}
                  onChange={(e) => updateBuilding({ przepusty_uziemienie: e.target.value })}
                  className="w-16 rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm tabular-nums"
                />
                <EditableSelect
                  ariaLabel="Typ przepustów uziemienia"
                  value={b.przepusty_uziemienie_typ}
                  onChange={(val) => updateBuilding({ przepusty_uziemienie_typ: val })}
                  listKey="typy_przepustow"
                  constants={constants}
                  onAddConstant={onAddConstant}
                  className="flex-1"
                />
              </div>
            </div>
          </div>

          {/* RAL & Wentylacja */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3 border-t border-slate-100 pt-4">
            <EditableSelect
              label="Kolor elewacji / obudowy (RAL)"
              placeholder="Nie wybrano (ukryty w ofercie)"
              value={b.kolor_obudowa}
              onChange={(val) => updateBuilding({ kolor_obudowa: val })}
              listKey="kolory_ral"
              constants={constants}
              onAddConstant={onAddConstant}
            />
            <EditableSelect
              label="Kolor ślusarki / drzwi (RAL)"
              placeholder="Nie wybrano (ukryty w ofercie)"
              value={b.kolor_slusarka}
              onChange={(val) =>
                updateBuilding({ kolor_slusarka: val, kolor_drzwi_kraty: val })
              }
              listKey="kolory_ral"
              constants={constants}
              onAddConstant={onAddConstant}
            />
            <EditableSelect
              label="Kolor dachu (RAL)"
              placeholder="Nie wybrano (ukryty w ofercie)"
              value={b.kolor_dach}
              onChange={(val) => updateBuilding({ kolor_dach: val })}
              listKey="kolory_ral"
              constants={constants}
              onAddConstant={onAddConstant}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            <div className="sm:col-span-2 2xl:col-span-2">
              <label htmlFor="b-drzwi" className="mb-1 block text-xs font-semibold text-slate-700">
                Stolarka drzwiowa i kratki wentylacyjne (każda pozycja w nowej linii)
              </label>
              <textarea
                id="b-drzwi"
                rows={5}
                placeholder={'Każda pozycja w nowej linii, np.:\n1 x drzwi jednoskrzydłowe pełne EI 120...\n1 x kratka wentylacyjna...'}
                value={b.drzwi_typ_ilosc}
                onChange={(e) => updateBuilding({ drzwi_typ_ilosc: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm leading-relaxed text-slate-900 focus:border-[#004a99] focus:outline-none"
              />
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="b-nawiew" className="mb-1 block text-xs font-semibold text-slate-700">
                  Wentylatory nawiewne [szt.]
                </label>
                <input
                  id="b-nawiew"
                  type="text"
                  value={b.wentylatory_nawiew}
                  onChange={(e) => updateBuilding({ wentylatory_nawiew: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="b-wywiew" className="mb-1 block text-xs font-semibold text-slate-700">
                  Wentylatory wywiewne [szt.]
                </label>
                <input
                  id="b-wywiew"
                  type="text"
                  value={b.wentylatory_wywiew}
                  onChange={(e) => updateBuilding({ wentylatory_wywiew: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Dodatkowe punkty budynku */}
          <div className="border-t border-slate-100 pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Dodatkowe punkty opisu obudowy
              </span>
              <button
                type="button"
                onClick={() =>
                  updateBuilding({ dodatkowe_punkty: [...b.dodatkowe_punkty, ''] })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#004a99] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Dodaj własny punkt</span>
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 mb-3">
              {constants.dodatkowe_punkty_budynku.map((pt) => (
                <label key={pt} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={b.dodatkowe_punkty.includes(pt)}
                    onChange={() => toggleExtraPoint(pt)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
                  />
                  <span>{pt}</span>
                </label>
              ))}
            </div>
            {b.dodatkowe_punkty
              .map((pt, idx) => ({ pt, idx }))
              .filter(({ pt }) => !constants.dodatkowe_punkty_budynku.includes(pt))
              .map(({ pt, idx }) => (
                <div key={idx} className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    aria-label={`Własny punkt obudowy ${idx + 1}`}
                    value={pt}
                    onChange={(e) => {
                      const next = [...b.dodatkowe_punkty];
                      next[idx] = e.target.value;
                      updateBuilding({ dodatkowe_punkty: next });
                    }}
                    placeholder="Wpisz treść dodatkowego punktu obudowy..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    aria-label="Usuń punkt obudowy"
                    onClick={() =>
                      updateBuilding({
                        dodatkowe_punkty: b.dodatkowe_punkty.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
          </div>
        </>
      )}

      {pendingTypeSwitch && patterns && (
        <StationTypeSwitchModal
          stationName={station.post_temat}
          fromType={pendingTypeSwitch.fromType}
          toType={pendingTypeSwitch.toType}
          onCancel={() => setPendingTypeSwitch(null)}
          onKeepManualParams={() => {
            onChangeStation(
              switchStationTypeOnly(station, pendingTypeSwitch.rawTargetValue)
            );
            setPendingTypeSwitch(null);
          }}
          onApplyPattern={() => {
            const nextStation = applyPatternSwitchToExistingStation(
              station,
              pendingTypeSwitch.toType,
              patterns,
              stationIndex,
              pendingTypeSwitch.rawTargetValue
            );
            if (onSwitchStationWithPattern) {
              onSwitchStationWithPattern(nextStation);
            } else {
              onChangeStation(nextStation);
            }
            setPendingTypeSwitch(null);
          }}
        />
      )}
    </section>
  );
}
