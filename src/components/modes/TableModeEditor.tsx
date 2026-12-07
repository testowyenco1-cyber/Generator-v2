/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ArrowRight, Copy, Plus, Star, Trash2, Users } from 'lucide-react';
import { ConstantLists } from '../../domain/constants';
import {
  applyPatternSwitchToExistingStation,
  buildStationFromPattern,
  switchStationTypeOnly,
} from '../../domain/patterns';
import {
  ClientRecord,
  PatternStationType,
  StationFavorite,
  StationItem,
  StationPatternsStore,
  StationTemplateType,
  UnifiedOffer,
} from '../../domain/types';
import { computeBruttoStringFromNetto, computeOfferTotals, formatPLN } from '../../domain/pricing';
import { makeId } from '../../domain/migration';
import { buildDefaultOfferSubjectLine } from '../../domain/documentGenerator';
import {
  applyLvOutgoingVariant,
  countLvThreeSlotGeneratorPoles,
  countLvThreeSlotGeneratorUnits,
  getLvOutgoingVariantDisplay,
  isCanonicalLvVariant,
  LV_OUTGOING_VARIANTS,
  syncLvOutgoingWithCount,
  syncMvPolesWithTotalCount,
} from '../../domain/switchgear';
import {
  applyTelemechanicsVariant,
  resolveTelemechanicsVariant,
  TELEMECHANICS_TABLE_LABELS,
  TELEMECHANICS_VARIANTS,
  TelemechanicsVariant,
} from '../../domain/telemechanics';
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
} from '../../domain/multiUnit';
import { useDialog } from '../ui/DialogProvider';

import StationTypeSwitchModal from '../common/StationTypeSwitchModal';

interface TableModeEditorProps {
  offer: UnifiedOffer;
  constants: ConstantLists;
  clients: ClientRecord[];
  favorites: StationFavorite[];
  patterns: StationPatternsStore;
  onChangeOffer: (next: UnifiedOffer) => void;
  onOpenDetailedStation: (stationId: string) => void;
  onOpenClientsDatabase: () => void;
  onApplyClientToOffer: (client: ClientRecord) => void;
  onOpenSaveFavoriteModal: () => void;
  onOpenManageFavoritesModal: () => void;
  onInsertFavoriteStation: (favorite: StationFavorite) => void;
}

export default function TableModeEditor({
  offer,
  constants,
  clients,
  favorites,
  patterns,
  onChangeOffer,
  onOpenDetailedStation,
  onOpenClientsDatabase,
  onApplyClientToOffer,
  onOpenSaveFavoriteModal,
  onOpenManageFavoritesModal,
  onInsertFavoriteStation,
}: TableModeEditorProps) {
  const { confirm, toast } = useDialog();
  const [pendingTypeSwitch, setPendingTypeSwitch] = React.useState<{
    station: StationItem;
    stationIndex: number;
    fromType: PatternStationType;
    toType: PatternStationType;
    rawTargetValue: string;
  } | null>(null);
  const stations = offer.stations || [];
  const totals = computeOfferTotals(stations);

  const updateStation = (stationId: string, updater: (st: StationItem) => StationItem) => {
    const nextStations = stations.map((st) => (st.id === stationId ? updater(st) : st));
    onChangeOffer({
      ...offer,
      stations: nextStations,
    });
  };

  const handleAddStation = (type: StationTemplateType) => {
    const newSt = buildStationFromPattern(type, patterns, stations.length);
    const existingNames = new Set(
      stations.map((s) => String(s.post_temat || '').trim().toLowerCase()).filter(Boolean)
    );
    if (existingNames.has(newSt.post_temat.trim().toLowerCase())) {
      newSt.post_temat = `${newSt.post_temat} (${stations.length + 1})`;
    }
    const nextStations = [...stations, newSt];
    onChangeOffer({
      ...offer,
      stations: nextStations,
    });
    const typeLabel =
      type === 'stacja_bek' ? 'BEK' : type === 'stacja_nz' ? 'NZ' : 'komponenty';
    toast(
      type === 'komponenty'
        ? `Dodano nową pozycję: ${newSt.post_temat}`
        : `Dodano pozycję „${newSt.post_temat}” zgodnie z aktualnym wzorem ${typeLabel}.`,
      'success'
    );
  };

  const handleCopyStation = (st: StationItem) => {
    const clone: StationItem = JSON.parse(JSON.stringify(st));
    clone.id = makeId('stacja');
    clone.post_temat = `${st.post_temat} (kopia)`;
    const idx = stations.findIndex((x) => x.id === st.id);
    const nextStations = [...stations];
    nextStations.splice(idx + 1, 0, clone);
    onChangeOffer({
      ...offer,
      stations: nextStations,
    });
    toast(`Skopiowano pozycję "${st.post_temat}".`, 'info');
  };

  const handleDeleteStation = async (st: StationItem) => {
    if (stations.length <= 1) {
      toast('Oferta musi zawierać co najmniej jedną pozycję.', 'error');
      return;
    }
    const ok = await confirm({
      title: 'Usuń pozycję z oferty',
      message: `Czy na pewno chcesz usunąć pozycję "${st.post_temat}"?`,
      danger: true,
      confirmLabel: 'Usuń pozycję',
    });
    if (!ok) return;
    const nextStations = stations.filter((x) => x.id !== st.id);
    onChangeOffer({
      ...offer,
      stations: nextStations,
    });
  };

  const snTypes = constants.typy_rozdzielnic_sn.length
    ? constants.typy_rozdzielnic_sn
    : ['AirSet', 'Xiria', 'Siemens', 'Inna'];

  return (
    <div className="space-y-5">
      {/* Header strip with basic client/offer quick fields */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Edytor uproszczony — zestawienie stacji
            </h2>
            <p className="text-xs text-slate-500">
              Szybka konfiguracja wielu stacji w jednym widoku. Zmiany automatycznie zasilają konfigurator i dokument oferty.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenSaveFavoriteModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#004a99]/30 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-[#004a99] hover:bg-blue-100 transition-colors whitespace-nowrap"
            >
              <Star className="h-3.5 w-3.5" />
              <span>Zapisz ulubioną</span>
            </button>
            <button
              type="button"
              onClick={onOpenManageFavoritesModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <span>Ulubione ({favorites.length})</span>
            </button>
            {favorites.length > 0 && (
              <select
                aria-label="Dodaj pozycję z ulubionych"
                value=""
                onChange={(e) => {
                  const found = favorites.find((f) => f.id === e.target.value);
                  if (found) onInsertFavoriteStation(found);
                }}
                className="max-w-[190px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white focus:border-[#004a99] focus:bg-white focus:outline-none"
              >
                <option value="">Dodaj z ulubionych...</option>
                {favorites.map((fav) => (
                  <option key={fav.id} value={fav.id}>
                    [{fav.stationType}] {fav.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => handleAddStation('stacja_nz')}
              title="Dodaj stację NZ na bazie aktualnego wzoru NZ"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#003773] transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Dodaj stację NZ</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddStation('stacja_bek')}
              title="Dodaj stację BEK na bazie aktualnego wzoru BEK"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-[#004a99]" />
              <span>Dodaj stację BEK</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddStation('komponenty')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-slate-500" />
              <span>Dodaj komponenty</span>
            </button>
          </div>
        </div>

        {/* Quick Offer Metadata Row */}
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="table-offer-num" className="mb-1 block text-xs font-semibold text-slate-600">
              Numer oferty
            </label>
            <input
              id="table-offer-num"
              type="text"
              value={offer.numer_oferty}
              onChange={(e) => onChangeOffer({ ...offer, numer_oferty: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-sm text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="table-client-name" className="block text-xs font-semibold text-slate-600">
                Zamawiający / Klient
              </label>
              <button
                type="button"
                onClick={onOpenClientsDatabase}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#004a99] hover:underline"
              >
                <Users className="h-3 w-3" />
                <span>Baza ({clients.length})</span>
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                id="table-client-name"
                type="text"
                value={offer.klient_nazwa}
                onChange={(e) => onChangeOffer({ ...offer, klient_nazwa: e.target.value })}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
              />
              {clients.length > 0 && (
                <select
                  aria-label="Wybierz klienta z bazy"
                  value=""
                  onChange={(e) => {
                    const found = clients.find((c) => c.id === e.target.value);
                    if (found) onApplyClientToOffer(found);
                  }}
                  className="w-28 shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs text-slate-700 focus:border-[#004a99] focus:bg-white focus:outline-none"
                >
                  <option value="">Z bazy...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nazwa}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
          <div>
            <label htmlFor="table-offer-date" className="mb-1 block text-xs font-semibold text-slate-600">
              Data wystawienia
            </label>
            <input
              id="table-offer-date"
              type="text"
              value={offer.data_oferty}
              onChange={(e) => onChangeOffer({ ...offer, data_oferty: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-sm text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="table-offer-subject" className="mb-1 block text-xs font-semibold text-slate-600">
              Przedmiot oferty (linia „Dot.” — niezależna od nazw stacji)
            </label>
            <input
              id="table-offer-subject"
              type="text"
              value={
                offer.dot_tekst !== undefined
                  ? offer.dot_tekst
                  : buildDefaultOfferSubjectLine(offer)
              }
              placeholder="np. Dot. dostawy stacji transformatorowej do POST 7568 Ełk"
              onChange={(e) => onChangeOffer({ ...offer, dot_tekst: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Main Stations Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table
          data-testid="stations-quick-table"
          className="w-full min-w-[1220px] border-collapse text-left text-xs"
        >
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <th className="px-1.5 py-2.5 w-7 text-center">Lp.</th>
              <th className="px-1.5 py-2.5 min-w-[110px]">Nazwa stacji</th>
              <th className="px-1.5 py-2.5 w-[134px]">Obudowa / Bud.</th>
              <th className="px-1.5 py-2.5 w-[138px]">Rozmiar [m]</th>
              <th className="px-1.5 py-2.5 w-[142px]">Rozdzielnica SN</th>
              <th className="px-1.5 py-2.5 w-[64px]">Pola SN</th>
              <th className="px-1.5 py-2.5 w-[124px] text-center">Rozdz. NN</th>
              <th className="px-1.5 py-2.5 w-[62px]">Pola NN</th>
              <th className="px-1.5 py-2.5 w-[156px]">Typ pola NN</th>
              <th className="px-1.5 py-2.5 w-[156px]">Telemechanika</th>
              <th className="px-1.5 py-2.5 w-[84px] text-right">Netto [PLN]</th>
              <th className="px-2 py-2.5 w-[116px] text-right">Akcje</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {stations.map((st, idx) => {
              const buildings = getStationBuildings(st);
              const primaryBuilding = buildings[0] || st.budynek;
              const mvUnits = getStationMvSwitchgears(st);
              const primaryMv = mvUnits[0] || st.rozdzielnica_sn;
              const lvUnits = getStationLvSwitchgears(st);
              const primaryLv = lvUnits[0] || st.rozdzielnica_nn;

              const buildingQty = parseUnitMultiplier(primaryBuilding?.ilosc_sztuk);
              const totalBuildingQty = countTotalBuildingUnits(st);
              const mvQty = parseUnitMultiplier(primaryMv?.ilosc_sztuk);
              const totalMvQty = countTotalMvUnits(st);
              const lvQty = parseUnitMultiplier(primaryLv?.ilosc_sztuk);
              const totalLvQty = countTotalLvUnits(st);

              const isKomponenty =
                st.pomin_budynek_stacji || primaryBuilding?.typ_budynku === 'komponenty';
              const nnActive = !st.pomin_rozdzielnice_NN;
              const teleActive = !st.pomin_telemechanike && Boolean(st.telemechanika?.wlaczone);
              const currentNnVariant = getLvOutgoingVariantDisplay(primaryLv);
              const hasLegacyNnVariant =
                Boolean(currentNnVariant) && !isCanonicalLvVariant(currentNnVariant);

              const multiplierOptions = [1, 2, 3, 4];

              return (
                <tr key={st.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-2 py-2 text-center font-mono text-slate-500 tabular-nums">
                    {idx + 1}
                  </td>

                  {/* Nazwa stacji */}
                  <td className="px-1.5 py-2">
                    <input
                      type="text"
                      aria-label={`Nazwa stacji ${idx + 1}`}
                      placeholder="np. Kawaleryjska ST01-3342"
                      value={st.post_temat}
                      onChange={(e) =>
                        updateStation(st.id, (prev) => ({ ...prev, post_temat: e.target.value }))
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </td>

                  {/* Typ obudowy + liczba budynków */}
                  <td className="px-1.5 py-2">
                    <div className="flex items-center gap-1">
                      <select
                        aria-label={`Typ obudowy ${st.post_temat}`}
                        value={primaryBuilding?.typ_budynku || 'NZ'}
                        onChange={(e) => {
                          const val = e.target.value;
                          const currentUpper = String(primaryBuilding?.typ_budynku || '')
                            .trim()
                            .toUpperCase();
                          const targetUpper = String(val || '').trim().toUpperCase();
                          const fromType: PatternStationType | null =
                            currentUpper === 'NZ' || currentUpper === 'BEK'
                              ? (currentUpper as PatternStationType)
                              : null;
                          const toType: PatternStationType | null =
                            targetUpper === 'NZ' || targetUpper === 'BEK'
                              ? (targetUpper as PatternStationType)
                              : null;

                          if (fromType && toType && fromType !== toType) {
                            setPendingTypeSwitch({
                              station: st,
                              stationIndex: idx,
                              fromType,
                              toType,
                              rawTargetValue: val,
                            });
                            return;
                          }

                          const isComp = val === 'komponenty';
                          updateStation(st.id, (prev) => {
                            const prevBlds = getStationBuildings(prev);
                            const nextBlds = prevBlds.map((b, bIdx) =>
                              bIdx === 0 ? { ...b, typ_budynku: val } : b
                            );
                            return {
                              ...withStationBuildings(prev, nextBlds),
                              offer_type:
                                val === 'BEK'
                                  ? 'stacja_bek'
                                  : isComp
                                  ? 'komponenty'
                                  : 'stacja_nz',
                              pomin_budynek_stacji: isComp,
                            };
                          });
                        }}
                        className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-1.5 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                      >
                        <option value="NZ">NZ</option>
                        <option value="BEK">BEK</option>
                        <option value="ZKSN">ZKSN</option>
                        <option value="OBUDOWA">OBUDOWA</option>
                        <option value="komponenty">Komponenty</option>
                      </select>
                      {!isKomponenty &&
                        (buildings.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => onOpenDetailedStation(st.id)}
                            title={`${buildings.length} osobne budynki (łącznie ${totalBuildingQty} szt.) — edytuj w Szczegółach`}
                            className="shrink-0 rounded-md border border-[#004a99]/30 bg-blue-50 px-1.5 py-1.5 font-mono text-[11px] font-bold text-[#004a99] hover:bg-blue-100 tabular-nums"
                          >
                            {totalBuildingQty}×
                          </button>
                        ) : (
                          <select
                            aria-label={`Liczba budynków ${st.post_temat}`}
                            title="Liczba identycznych budynków / modułów"
                            value={String(buildingQty)}
                            onChange={(e) => {
                              const nextQty = e.target.value;
                              updateStation(st.id, (prev) => {
                                const prevBlds = getStationBuildings(prev);
                                return withStationBuildings(prev, [
                                  { ...prevBlds[0], ilosc_sztuk: nextQty },
                                ]);
                              });
                            }}
                            className={`w-12 shrink-0 rounded-md border px-1 py-1.5 font-mono text-xs font-semibold tabular-nums focus:border-[#004a99] focus:outline-none ${
                              buildingQty > 1
                                ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {multiplierOptions.map((n) => (
                              <option key={n} value={String(n)}>
                                {n}×
                              </option>
                            ))}
                            {!multiplierOptions.includes(buildingQty) && (
                              <option value={String(buildingQty)}>{buildingQty}×</option>
                            )}
                          </select>
                        ))}
                    </div>
                  </td>

                  {/* Rozmiar (dł × szer × wys) */}
                  <td className="px-1.5 py-2">
                    <div className="flex items-center gap-0.5">
                      <input
                        type="text"
                        aria-label={`Długość ${st.post_temat}`}
                        disabled={isKomponenty}
                        value={isKomponenty ? '—' : primaryBuilding.wymiary_dlugosc}
                        onChange={(e) =>
                          updateStation(st.id, (prev) => {
                            const prevBlds = getStationBuildings(prev);
                            const nextBlds = prevBlds.map((b, bIdx) =>
                              bIdx === 0 ? { ...b, wymiary_dlugosc: e.target.value } : b
                            );
                            return withStationBuildings(prev, nextBlds);
                          })
                        }
                        placeholder="Dł"
                        className="w-10 rounded-md border border-slate-300 bg-white px-1 py-1.5 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                      />
                      <span className="text-slate-400">×</span>
                      <input
                        type="text"
                        aria-label={`Szerokość ${st.post_temat}`}
                        disabled={isKomponenty}
                        value={isKomponenty ? '—' : primaryBuilding.wymiary_szerokosc}
                        onChange={(e) =>
                          updateStation(st.id, (prev) => {
                            const prevBlds = getStationBuildings(prev);
                            const nextBlds = prevBlds.map((b, bIdx) =>
                              bIdx === 0 ? { ...b, wymiary_szerokosc: e.target.value } : b
                            );
                            return withStationBuildings(prev, nextBlds);
                          })
                        }
                        placeholder="Szer"
                        className="w-10 rounded-md border border-slate-300 bg-white px-1 py-1.5 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                      />
                      <span className="text-slate-400">×</span>
                      <input
                        type="text"
                        aria-label={`Wysokość ${st.post_temat}`}
                        disabled={isKomponenty}
                        value={isKomponenty ? '—' : primaryBuilding.wymiary_wysokosc}
                        onChange={(e) =>
                          updateStation(st.id, (prev) => {
                            const prevBlds = getStationBuildings(prev);
                            const nextBlds = prevBlds.map((b, bIdx) =>
                              bIdx === 0 ? { ...b, wymiary_wysokosc: e.target.value } : b
                            );
                            return withStationBuildings(prev, nextBlds);
                          })
                        }
                        placeholder="Wys"
                        className="w-10 rounded-md border border-slate-300 bg-white px-1 py-1.5 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                      />
                    </div>
                  </td>

                  {/* Rodzaj rozdzielnicy SN + liczba kpl. SN */}
                  <td className="px-1.5 py-2">
                    <div className="flex items-center gap-1">
                      <select
                        aria-label={`Rodzaj rozdzielnicy SN ${st.post_temat}`}
                        disabled={st.pomin_rozdzielnice_SN}
                        value={primaryMv.typ}
                        onChange={(e) =>
                          updateStation(st.id, (prev) => {
                            const prevMv = getStationMvSwitchgears(prev);
                            const nextMv = prevMv.map((m, mIdx) =>
                              mIdx === 0 ? { ...m, typ: e.target.value } : m
                            );
                            return withStationMvSwitchgears(prev, nextMv);
                          })
                        }
                        className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-1.5 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        {snTypes.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                        {primaryMv.typ && !snTypes.includes(primaryMv.typ) && (
                          <option value={primaryMv.typ}>{primaryMv.typ}</option>
                        )}
                      </select>
                      {!st.pomin_rozdzielnice_SN &&
                        (mvUnits.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => onOpenDetailedStation(st.id)}
                            title={`${mvUnits.length} osobne rozdzielnice SN (łącznie ${totalMvQty} kpl.) — edytuj w Szczegółach`}
                            className="shrink-0 rounded-md border border-[#004a99]/30 bg-blue-50 px-1.5 py-1.5 font-mono text-[11px] font-bold text-[#004a99] hover:bg-blue-100 tabular-nums"
                          >
                            {totalMvQty}×
                          </button>
                        ) : (
                          <select
                            aria-label={`Liczba rozdzielnic SN ${st.post_temat}`}
                            title="Liczba rozdzielnic SN w stacji"
                            value={String(mvQty)}
                            onChange={(e) => {
                              const nextQty = e.target.value;
                              updateStation(st.id, (prev) => {
                                const prevMv = getStationMvSwitchgears(prev);
                                return withStationMvSwitchgears(prev, [
                                  { ...prevMv[0], ilosc_sztuk: nextQty },
                                ]);
                              });
                            }}
                            className={`w-12 shrink-0 rounded-md border px-1 py-1.5 font-mono text-xs font-semibold tabular-nums focus:border-[#004a99] focus:outline-none ${
                              mvQty > 1
                                ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {multiplierOptions.map((n) => (
                              <option key={n} value={String(n)}>
                                {n}×
                              </option>
                            ))}
                            {!multiplierOptions.includes(mvQty) && (
                              <option value={String(mvQty)}>{mvQty}×</option>
                            )}
                          </select>
                        ))}
                    </div>
                  </td>

                  {/* Ilość pól SN */}
                  <td className="px-1.5 py-2">
                    <input
                      type="text"
                      aria-label={`Ilość pól SN ${st.post_temat}`}
                      disabled={st.pomin_rozdzielnice_SN}
                      value={primaryMv.ilosc_pol}
                      onChange={(e) =>
                        updateStation(st.id, (prev) => {
                          const prevMv = getStationMvSwitchgears(prev);
                          const nextMv = prevMv.map((m, mIdx) =>
                            mIdx === 0 ? syncMvPolesWithTotalCount(m, e.target.value) : m
                          );
                          return withStationMvSwitchgears(prev, nextMv);
                        })
                      }
                      placeholder="np. 4-polowa"
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </td>

                  {/* Rozdzielnica NN TAK/NIE + liczba kpl. NN */}
                  <td className="px-1.5 py-2 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        aria-label={`Rozdzielnica NN ${st.post_temat}: ${nnActive ? 'TAK' : 'NIE'}`}
                        onClick={() =>
                          updateStation(st.id, (prev) => ({
                            ...prev,
                            pomin_rozdzielnice_NN: !prev.pomin_rozdzielnice_NN,
                          }))
                        }
                        className={`inline-flex w-12 items-center justify-center rounded-md border px-1.5 py-1.5 text-xs font-semibold transition-colors ${
                          nnActive
                            ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                            : 'border-slate-200 bg-slate-100 text-slate-500'
                        }`}
                      >
                        {nnActive ? 'TAK' : 'NIE'}
                      </button>
                      {nnActive &&
                        (lvUnits.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => onOpenDetailedStation(st.id)}
                            title={`${lvUnits.length} osobne rozdzielnice nN (łącznie ${totalLvQty} kpl.) — edytuj w Szczegółach`}
                            className="shrink-0 rounded-md border border-[#004a99]/30 bg-blue-50 px-1.5 py-1.5 font-mono text-[11px] font-bold text-[#004a99] hover:bg-blue-100 tabular-nums"
                          >
                            {totalLvQty}×
                          </button>
                        ) : (
                          <select
                            aria-label={`Liczba rozdzielnic NN ${st.post_temat}`}
                            title="Liczba rozdzielnic nN w stacji"
                            value={String(lvQty)}
                            onChange={(e) => {
                              const nextQty = e.target.value;
                              updateStation(st.id, (prev) => {
                                const prevLv = getStationLvSwitchgears(prev);
                                return withStationLvSwitchgears(prev, [
                                  { ...prevLv[0], ilosc_sztuk: nextQty },
                                ]);
                              });
                            }}
                            className={`w-12 shrink-0 rounded-md border px-1 py-1.5 font-mono text-xs font-semibold tabular-nums focus:border-[#004a99] focus:outline-none ${
                              lvQty > 1
                                ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {multiplierOptions.map((n) => (
                              <option key={n} value={String(n)}>
                                {n}×
                              </option>
                            ))}
                            {!multiplierOptions.includes(lvQty) && (
                              <option value={String(lvQty)}>{lvQty}×</option>
                            )}
                          </select>
                        ))}
                    </div>
                  </td>

                  {/* Ilość pól NN — zależna od TAK/NIE */}
                  <td className="px-1.5 py-2">
                    <input
                      type="text"
                      aria-label={`Ilość pól NN ${st.post_temat}`}
                      disabled={!nnActive}
                      value={nnActive ? primaryLv.ilosc_pol : '—'}
                      onChange={(e) =>
                        updateStation(st.id, (prev) => {
                          const prevLv = getStationLvSwitchgears(prev);
                          const nextLv = prevLv.map((l, lIdx) =>
                            lIdx === 0 ? syncLvOutgoingWithCount(l, e.target.value) : l
                          );
                          return withStationLvSwitchgears(prev, nextLv);
                        })
                      }
                      placeholder="np. 12"
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                    />
                    {nnActive && countLvThreeSlotGeneratorPoles(primaryLv.pola) > 0 && (
                      <div className="mt-0.5 text-[10px] font-medium text-amber-700 leading-tight">
                        w tym SL3-3-3: {countLvThreeSlotGeneratorUnits(primaryLv.pola)}× ={' '}
                        {countLvThreeSlotGeneratorPoles(primaryLv.pola)}p
                      </div>
                    )}
                  </td>

                  {/* Typ pola odpływowego NN */}
                  <td className="px-1.5 py-2">
                    <select
                      aria-label={`Typ pola odpływowego NN ${st.post_temat}`}
                      disabled={!nnActive}
                      value={nnActive ? currentNnVariant : ''}
                      onChange={(e) =>
                        updateStation(st.id, (prev) => {
                          const prevLv = getStationLvSwitchgears(prev);
                          const nextLv = prevLv.map((l, lIdx) =>
                            lIdx === 0 ? applyLvOutgoingVariant(l, e.target.value) : l
                          );
                          return withStationLvSwitchgears(prev, nextLv);
                        })
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-1.5 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      {!nnActive && <option value="">—</option>}
                      {nnActive && hasLegacyNnVariant && (
                        <option value={currentNnVariant}>
                          {currentNnVariant} (dotychczasowy)
                        </option>
                      )}
                      {LV_OUTGOING_VARIANTS.map((variant) => (
                        <option key={variant} value={variant}>
                          {variant}
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* Telemechanika — wariant lub własny opis / wyłączona */}
                  <td className="px-1.5 py-2">
                    <div className="space-y-1">
                      <select
                        aria-label={`Telemechanika ${st.post_temat}`}
                        value={teleActive ? resolveTelemechanicsVariant(st.telemechanika) : 'NIE'}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateStation(st.id, (prev) => {
                            if (val === 'NIE') {
                              return {
                                ...prev,
                                pomin_telemechanike: true,
                                telemechanika: { ...prev.telemechanika, wlaczone: false },
                              };
                            }
                            return {
                              ...prev,
                              pomin_telemechanike: false,
                              telemechanika: applyTelemechanicsVariant(
                                prev.telemechanika,
                                val as TelemechanicsVariant
                              ),
                            };
                          });
                        }}
                        className={`w-full rounded-md border px-1.5 py-1.5 text-xs focus:border-[#004a99] focus:outline-none ${
                          teleActive
                            ? 'border-slate-300 bg-white font-medium text-slate-900'
                            : 'border-slate-200 bg-slate-100 text-slate-500'
                        }`}
                      >
                        {TELEMECHANICS_VARIANTS.map((variant) => (
                          <option key={variant} value={variant} title={variant}>
                            {TELEMECHANICS_TABLE_LABELS[variant]}
                          </option>
                        ))}
                        <option value="NIE">NIE (brak)</option>
                      </select>
                      {teleActive && resolveTelemechanicsVariant(st.telemechanika) === 'Własny opis' && (
                        <input
                          type="text"
                          aria-label={`Własny opis telemechaniki ${st.post_temat}`}
                          value={st.telemechanika.sterownik}
                          placeholder="Wpisz opis..."
                          onChange={(e) =>
                            updateStation(st.id, (prev) => ({
                              ...prev,
                              pomin_telemechanike: false,
                              telemechanika: {
                                ...prev.telemechanika,
                                wlaczone: true,
                                wariant: 'Własny opis',
                                sterownik: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                        />
                      )}
                    </div>
                  </td>

                  {/* Cena netto */}
                  <td className="px-2 py-2">
                    <input
                      type="text"
                      aria-label={`Cena netto ${st.post_temat}`}
                      value={st.cena.cena_netto}
                      onChange={(e) => {
                        const raw = e.target.value;
                        updateStation(st.id, (prev) => ({
                          ...prev,
                          cena: {
                            ...prev.cena,
                            cena_netto: raw,
                            cena_brutto: computeBruttoStringFromNetto(raw),
                          },
                        }));
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
                    />
                  </td>

                  {/* Akcje */}
                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCopyStation(st)}
                        aria-label={`Kopiuj stację ${st.post_temat}`}
                        title="Kopiuj pozycję"
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStation(st)}
                        aria-label={`Usuń stację ${st.post_temat}`}
                        title="Usuń pozycję"
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDetailedStation(st.id)}
                        aria-label={`Szczegóły stacji ${st.post_temat}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#004a99]/30 bg-blue-50/70 px-2 py-1.5 text-xs font-semibold text-[#004a99] hover:bg-blue-100 transition-colors whitespace-nowrap"
                      >
                        <span>Szczegóły</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Summary Footer Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-3.5">
        <div className="text-xs text-slate-600">
          Liczba pozycji w ofercie:{' '}
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {stations.length}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <span className="text-xs text-slate-500 mr-2">Suma netto:</span>
            <span className="font-mono font-bold text-[#004a99] tabular-nums">
              {formatPLN(totals.totalNetto)}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 mr-2">VAT 23%:</span>
            <span className="font-mono font-semibold text-slate-700 tabular-nums">
              {formatPLN(totals.totalVat)}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 mr-2">Suma brutto:</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {formatPLN(totals.totalBrutto)}
            </span>
          </div>
        </div>
      </div>

      {pendingTypeSwitch && (
        <StationTypeSwitchModal
          stationName={pendingTypeSwitch.station.post_temat}
          fromType={pendingTypeSwitch.fromType}
          toType={pendingTypeSwitch.toType}
          onCancel={() => setPendingTypeSwitch(null)}
          onKeepManualParams={() => {
            const targetId = pendingTypeSwitch.station.id;
            const targetVal = pendingTypeSwitch.rawTargetValue;
            updateStation(targetId, (prev) => switchStationTypeOnly(prev, targetVal));
            setPendingTypeSwitch(null);
            toast(`Zmieniono typ na ${targetVal} z zachowaniem obecnych parametrów.`, 'info');
          }}
          onApplyPattern={() => {
            const targetId = pendingTypeSwitch.station.id;
            const nextStation = applyPatternSwitchToExistingStation(
              pendingTypeSwitch.station,
              pendingTypeSwitch.toType,
              patterns,
              pendingTypeSwitch.stationIndex
            );
            const nextStations = stations.map((s) => (s.id === targetId ? nextStation : s));
            const filteredBlocks = (offer.documentState?.blocks || []).filter(
              (blk) =>
                blk.isManuallyEdited ||
                !blk.sourceKey?.startsWith(`station:${targetId}:`)
            );
            onChangeOffer({
              ...offer,
              stations: nextStations,
              documentState: { blocks: filteredBlocks },
            });
            setPendingTypeSwitch(null);
            toast(
              `Zastosowano aktualny wzór ${pendingTypeSwitch.toType} dla pozycji „${nextStation.post_temat}”.`,
              'success'
            );
          }}
        />
      )}
    </div>
  );
}
