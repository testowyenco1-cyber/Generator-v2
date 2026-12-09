/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ConstantLists } from '../../domain/constants';
import {
  applyPatternSwitchToExistingStation,
  buildStationFromPattern,
  switchStationTypeOnly,
} from '../../domain/patterns';
import {
  AuthorizerRecord,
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
  getTableBuildingTypeOptions,
  resolveTableBuildingTypeSelectValue,
  toggleStationAuxPower,
} from '../../domain/tableHelpers';
import {
  applyTelemechanicsVariant,
  resolveTelemechanicsVariant,
  TELEMECHANICS_TABLE_LABELS,
  TELEMECHANICS_VARIANTS,
  TelemechanicsVariant,
  updateStationTelemechanics,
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
import StationExpandedPanel from './table/StationExpandedPanel';

interface TableModeEditorProps {
  offer: UnifiedOffer;
  constants: ConstantLists;
  clients: ClientRecord[];
  authorizers?: AuthorizerRecord[];
  favorites: StationFavorite[];
  patterns: StationPatternsStore;
  onAddConstant?: (listKey: keyof ConstantLists, val: string) => void;
  onChangeOffer: (next: UnifiedOffer) => void;
  onOpenDetailedStation: (stationId: string) => void;
  onOpenClientsDatabase: () => void;
  onApplyClientToOffer: (client: ClientRecord) => void;
  onApplyAuthorizerToOffer?: (authorizer: AuthorizerRecord) => void;
  onApplyPreparerToOffer?: (preparer: AuthorizerRecord) => void;
  onOpenAuthorizersDatabase?: () => void;
  onOpenSaveFavoriteModal: () => void;
  onOpenManageFavoritesModal: () => void;
  onInsertFavoriteStation: (favorite: StationFavorite) => void;
}

function pluralizePositions(count: number): string {
  if (count === 1) return '1 pozycja';
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) {
    return `${count} pozycje`;
  }
  return `${count} pozycji`;
}

export default function TableModeEditor({
  offer,
  constants,
  clients,
  authorizers = [],
  favorites,
  patterns,
  onAddConstant,
  onChangeOffer,
  onOpenDetailedStation,
  onOpenClientsDatabase,
  onApplyClientToOffer,
  onApplyAuthorizerToOffer,
  onApplyPreparerToOffer,
  onOpenAuthorizersDatabase,
  onOpenSaveFavoriteModal,
  onOpenManageFavoritesModal,
  onInsertFavoriteStation,
}: TableModeEditorProps) {
  const { confirm, toast } = useDialog();
  const [expandedIds, setExpandedIds] = React.useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<
    'ALL' | 'NZ' | 'BEK' | 'ZKSN' | 'KOMPONENTY' | 'OTHER'
  >('ALL');
  const [pendingTypeSwitch, setPendingTypeSwitch] = React.useState<{
    station: StationItem;
    stationIndex: number;
    fromType: PatternStationType;
    toType: PatternStationType;
    rawTargetValue: string;
  } | null>(null);

  const stations = offer.stations || [];
  const totals = computeOfferTotals(stations);

  const toggleExpand = (stationId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [stationId]: !prev[stationId],
    }));
  };

  const updateStation = (stationId: string, updater: (st: StationItem) => StationItem) => {
    const nextStations = stations.map((st) => (st.id === stationId ? updater(st) : st));
    onChangeOffer({
      ...offer,
      stations: nextStations,
    });
  };

  const requestBuildingTypeChange = (st: StationItem, idx: number, val: string) => {
    const primaryBuilding = getStationBuildings(st)[0] || st.budynek;
    const currentUpper = String(primaryBuilding?.typ_budynku || '').trim().toUpperCase();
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

    const isComp = targetUpper === 'KOMPONENTY';
    updateStation(st.id, (prev) => {
      const prevBlds = getStationBuildings(prev);
      const nextBlds = prevBlds.map((b, bIdx) =>
        bIdx === 0 ? { ...b, typ_budynku: isComp ? 'komponenty' : val } : b
      );
      return {
        ...withStationBuildings(prev, nextBlds),
        offer_type:
          targetUpper === 'BEK'
            ? 'stacja_bek'
            : targetUpper === 'ZKSN'
            ? 'zksn'
            : isComp
            ? 'komponenty'
            : 'stacja_nz',
        pomin_budynek_stacji: isComp,
      };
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
      type === 'zksn'
        ? 'ZKSN'
        : type === 'stacja_bek'
        ? 'BEK'
        : type === 'stacja_nz'
        ? 'NZ'
        : 'komponenty';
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
    setExpandedIds((prev) => {
      if (!prev[st.id]) return prev;
      const next = { ...prev };
      delete next[st.id];
      return next;
    });
    const nextStations = stations.filter((x) => x.id !== st.id);
    onChangeOffer({
      ...offer,
      stations: nextStations,
    });
  };

  const snTypes = constants.typy_rozdzielnic_sn.length
    ? constants.typy_rozdzielnic_sn
    : ['AirSet', 'Xiria', 'Siemens', 'Inna'];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleEntries = stations
    .map((st, realIndex) => ({ st, realIndex }))
    .filter(({ st }) => {
      const primaryBuilding = getStationBuildings(st)[0] || st.budynek;
      const isComp = st.pomin_budynek_stacji || primaryBuilding?.typ_budynku === 'komponenty';
      const bTypeUpper = isComp
        ? 'KOMPONENTY'
        : String(primaryBuilding?.typ_budynku || 'NZ').trim().toUpperCase();

      if (typeFilter === 'NZ' && bTypeUpper !== 'NZ') return false;
      if (typeFilter === 'BEK' && bTypeUpper !== 'BEK') return false;
      if (typeFilter === 'ZKSN' && bTypeUpper !== 'ZKSN') return false;
      if (typeFilter === 'KOMPONENTY' && !isComp) return false;
      if (
        typeFilter === 'OTHER' &&
        (bTypeUpper === 'NZ' || bTypeUpper === 'BEK' || bTypeUpper === 'ZKSN' || isComp)
      ) {
        return false;
      }

      if (!normalizedQuery) return true;
      const primaryMv = getStationMvSwitchgears(st)[0] || st.rozdzielnica_sn;
      const haystack = [
        st.post_temat,
        bTypeUpper,
        primaryMv?.typ,
        st.telemechanika?.sterownik,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });

  const expandedCount = stations.filter((s) => Boolean(expandedIds[s.id])).length;
  const multiplierOptions = [1, 2, 3, 4];

  return (
    <div className="space-y-4">
      {/* Header strip with basic client/offer quick fields */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Pozycje oferty — szybka konfiguracja techniczna
            </h2>
            <p className="text-xs text-slate-500">
              Konfiguruj główne parametry stacji w tabeli, a szczegółowe pola rozdzielnicy nN, obudowy i SN po rozwinięciu pozycji.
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
              onClick={() => handleAddStation('zksn')}
              title="Dodaj ZKSN (Złącze SN) na bazie aktualnego wzoru ZKSN"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-teal-700" />
              <span>Dodaj ZKSN (Złącze SN)</span>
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
            <label
              htmlFor="table-offer-num"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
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
              <label
                htmlFor="table-client-name"
                className="block text-xs font-semibold text-slate-600"
              >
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
            <label
              htmlFor="table-offer-date"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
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
            <label
              htmlFor="table-offer-subject"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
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

      {/* Main Editable Stations Table (V2) */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {/* Table Sub-toolbar: Count + Search + Filter + Expand/Collapse All */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Tabela pozycji
            </span>
            <span className="rounded bg-slate-200/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
              {pluralizePositions(stations.length)}
            </span>
            {expandedCount > 0 && (
              <span className="text-[11px] font-medium text-[#004a99]">
                ({expandedCount} rozwiniętych)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Szukaj pozycji w tabeli"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Szukaj pozycji..."
                className="w-44 rounded-lg border border-slate-300 bg-white py-1 pl-8 pr-6 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Wyczyść szukanie pozycji"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <select
              aria-label="Filtruj według typu stacji"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(
                  e.target.value as 'ALL' | 'NZ' | 'BEK' | 'ZKSN' | 'KOMPONENTY' | 'OTHER'
                )
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-[#004a99] focus:outline-none"
            >
              <option value="ALL">Wszystkie typy</option>
              <option value="NZ">Tylko NZ</option>
              <option value="BEK">Tylko BEK</option>
              <option value="ZKSN">Tylko ZKSN</option>
              <option value="KOMPONENTY">Komponenty</option>
              <option value="OTHER">Inne obudowy</option>
            </select>

            {stations.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (expandedCount > 0) {
                    setExpandedIds({});
                  } else {
                    const all: Record<string, boolean> = {};
                    stations.forEach((s) => {
                      all[s.id] = true;
                    });
                    setExpandedIds(all);
                  }
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                {expandedCount > 0 ? 'Zwiń parametry' : 'Rozwiń wszystkie'}
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table
            data-testid="stations-quick-table"
            className="w-full min-w-[980px] table-fixed border-collapse text-left text-xs"
          >
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                <th className="w-[46px] px-1.5 py-2.5 text-center whitespace-nowrap">Lp.</th>
                <th className="px-1.5 py-2.5 whitespace-nowrap">Stacja</th>
                <th className="w-[178px] px-1.5 py-2.5 whitespace-nowrap">Obudowa</th>
                <th className="w-[154px] px-1.5 py-2.5 whitespace-nowrap">Rozdzielnica SN</th>
                <th className="w-[164px] px-1.5 py-2.5 whitespace-nowrap">Rozdzielnica NN</th>
                <th className="w-[142px] px-1.5 py-2.5 whitespace-nowrap">Telemechanika</th>
                <th className="w-[82px] px-1.5 py-2.5 text-center whitespace-nowrap">RPW i TPW</th>
                <th className="w-[104px] px-1.5 py-2.5 text-right whitespace-nowrap">Cena netto</th>
                <th className="w-[104px] px-1.5 py-2.5 text-right whitespace-nowrap">Akcje</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleEntries.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-xs text-slate-500">
                    Brak pozycji spełniających kryteria filtrowania.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setTypeFilter('ALL');
                      }}
                      className="font-semibold text-[#004a99] hover:underline"
                    >
                      Wyczyść filtry
                    </button>
                  </td>
                </tr>
              ) : (
                visibleEntries.map(({ st, realIndex }) => {
                  const isExpanded = Boolean(expandedIds[st.id]);
                  const stationLabel = st.post_temat?.trim() || `Poz. ${realIndex + 1}`;
                  const buildings = getStationBuildings(st);
                  const primaryBuilding = buildings[0] || st.budynek;
                  const buildingTypeOptions = getTableBuildingTypeOptions(
                    constants.typy_stacji,
                    primaryBuilding?.typ_budynku
                  );
                  const buildingTypeSelectValue = resolveTableBuildingTypeSelectValue(
                    primaryBuilding?.typ_budynku,
                    st.pomin_budynek_stacji
                  );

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
                  const typeTag = isKomponenty
                    ? 'KOMPONENTY'
                    : String(primaryBuilding?.typ_budynku || 'NZ').toUpperCase();
                  const nnActive = !st.pomin_rozdzielnice_NN;
                  const teleActive =
                    !st.pomin_telemechanike && Boolean(st.telemechanika?.wlaczone);
                  const auxEnabled = Boolean(st.potrzeby_wlasne?.wlaczone ?? false);
                  const currentNnVariant = getLvOutgoingVariantDisplay(primaryLv);
                  const hasLegacyNnVariant =
                    Boolean(currentNnVariant) && !isCanonicalLvVariant(currentNnVariant);
                  const sl3Poles = countLvThreeSlotGeneratorPoles(primaryLv.pola);
                  const sl3Units = countLvThreeSlotGeneratorUnits(primaryLv.pola);

                  return (
                    <React.Fragment key={st.id}>
                      {/* LEVEL 1: Primary Station Summary & Quick Controls */}
                      <tr
                        className={`align-top transition-colors ${
                          isExpanded ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                        }`}
                      >
                        {/* 1. Lp. + Expand Toggle */}
                        <td className="px-1.5 py-2.5 text-center">
                          <div className="flex items-center justify-center gap-1 pt-0.5">
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              aria-label={
                                isExpanded
                                  ? `Zwiń szczegóły pozycji ${stationLabel}`
                                  : `Rozwiń szczegóły pozycji ${stationLabel}`
                              }
                              data-testid={`station-expand-toggle-${st.id}`}
                              onClick={() => toggleExpand(st.id)}
                              className={`inline-flex h-6 w-6 items-center justify-center rounded border transition-colors ${
                                isExpanded
                                  ? 'border-[#004a99] bg-[#004a99] text-white'
                                  : 'border-slate-200 bg-white text-slate-600 hover:border-[#004a99]/50 hover:text-[#004a99]'
                              }`}
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                              {realIndex + 1}
                            </span>
                          </div>
                        </td>

                        {/* 2. Stacja */}
                        <td className="px-1.5 py-2.5">
                          <div className="space-y-1">
                            <input
                              type="text"
                              aria-label={`Nazwa stacji ${realIndex + 1}`}
                              placeholder="np. Kawaleryjska ST01-3342"
                              value={st.post_temat}
                              onChange={(e) =>
                                updateStation(st.id, (prev) => ({
                                  ...prev,
                                  post_temat: e.target.value,
                                }))
                              }
                              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 focus:border-[#004a99] focus:outline-none"
                            />
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                  typeTag === 'BEK'
                                    ? 'bg-indigo-50 text-indigo-700'
                                    : typeTag === 'ZKSN'
                                    ? 'bg-teal-50 text-teal-800'
                                    : typeTag === 'KOMPONENTY'
                                    ? 'bg-slate-100 text-slate-700'
                                    : 'bg-blue-50 text-[#004a99]'
                                }`}
                              >
                                {typeTag}
                              </span>
                              {(buildings.length > 1 ||
                                mvUnits.length > 1 ||
                                lvUnits.length > 1) && (
                                <button
                                  type="button"
                                  onClick={() => onOpenDetailedStation(st.id)}
                                  className="text-[11px] font-semibold text-[#004a99] underline"
                                >
                                  Wiele jednostek
                                </button>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 3. Obudowa (Słownik typów + Qty + Wymiary dł × szer × wys) */}
                        <td className="px-1.5 py-2.5">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1">
                              <select
                                aria-label={`Typ obudowy ${stationLabel}`}
                                value={buildingTypeSelectValue}
                                onChange={(e) =>
                                  requestBuildingTypeChange(st, realIndex, e.target.value)
                                }
                                className="w-0 min-w-0 flex-1 truncate rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:border-[#004a99] focus:outline-none"
                              >
                                {buildingTypeOptions.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              {!isKomponenty &&
                                (buildings.length > 1 ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenDetailedStation(st.id)}
                                    title={`${buildings.length} osobne budynki (łącznie ${totalBuildingQty} szt.) — edytuj w Szczegółach`}
                                    className="shrink-0 rounded-md border border-[#004a99]/30 bg-blue-50 px-1.5 py-1 font-mono text-xs font-bold text-[#004a99] hover:bg-blue-100 tabular-nums"
                                  >
                                    {buildings.length}b/{totalBuildingQty}×
                                  </button>
                                ) : (
                                  <select
                                    aria-label={`Liczba budynków ${stationLabel}`}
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
                                    className={`w-11 shrink-0 rounded-md border px-1 py-1 font-mono text-xs font-semibold tabular-nums focus:border-[#004a99] focus:outline-none ${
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

                            <div className="flex items-center gap-0.5">
                              <input
                                type="text"
                                aria-label={`Długość ${stationLabel}`}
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
                                className="w-11 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-1 py-1 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                              />
                              <span className="text-xs text-slate-400">×</span>
                              <input
                                type="text"
                                aria-label={`Szerokość ${stationLabel}`}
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
                                className="w-11 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-1 py-1 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                              />
                              <span className="text-xs text-slate-400">×</span>
                              <input
                                type="text"
                                aria-label={`Wysokość ${stationLabel}`}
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
                                className="w-11 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-1 py-1 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                              />
                              <span className="pl-0.5 text-[11px] text-slate-400">m</span>
                            </div>
                          </div>
                        </td>

                        {/* 4. Rozdzielnica SN (Typ ze słownika + Liczba kpl. + Ilość pól) */}
                        <td className="px-1.5 py-2.5">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1">
                              <select
                                aria-label={`Rodzaj rozdzielnicy SN ${stationLabel}`}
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
                                className="w-0 min-w-0 flex-1 truncate rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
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
                                    title={`${mvUnits.length} osobne rozdzielnice SN (łącznie ${totalMvQty} kpl.)`}
                                    className="shrink-0 rounded-md border border-[#004a99]/30 bg-blue-50 px-1.5 py-1 font-mono text-xs font-bold text-[#004a99] hover:bg-blue-100 tabular-nums"
                                  >
                                    {mvUnits.length}j/{totalMvQty}×
                                  </button>
                                ) : (
                                  <select
                                    aria-label={`Liczba rozdzielnic SN ${stationLabel}`}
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
                                    className={`w-11 shrink-0 rounded-md border px-1 py-1 font-mono text-xs font-semibold tabular-nums focus:border-[#004a99] focus:outline-none ${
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

                            {st.pomin_rozdzielnice_SN ? (
                              <div className="flex items-center justify-between gap-1 text-[11px] text-slate-400">
                                <span>SN pominięta</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateStation(st.id, (prev) => ({
                                      ...prev,
                                      pomin_rozdzielnice_SN: false,
                                    }))
                                  }
                                  className="font-semibold text-[#004a99] hover:underline"
                                >
                                  Włącz
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] text-slate-500 shrink-0">Pola:</span>
                                <input
                                  type="text"
                                  aria-label={`Ilość pól SN ${stationLabel}`}
                                  value={primaryMv.ilosc_pol}
                                  onChange={(e) =>
                                    updateStation(st.id, (prev) => {
                                      const prevMv = getStationMvSwitchgears(prev);
                                      const nextMv = prevMv.map((m, mIdx) =>
                                        mIdx === 0
                                          ? syncMvPolesWithTotalCount(m, e.target.value)
                                          : m
                                      );
                                      return withStationMvSwitchgears(prev, nextMv);
                                    })
                                  }
                                  placeholder="np. 4-polowa"
                                  className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none"
                                />
                              </div>
                            )}
                          </div>
                        </td>

                        {/* 5. Rozdzielnica NN (TAK/NIE + kpl. + Ilość pól + Typ pola odpływowego) */}
                        <td className="px-1.5 py-2.5">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Rozdzielnica NN ${stationLabel}: ${
                                  nnActive ? 'TAK' : 'NIE'
                                }`}
                                onClick={() =>
                                  updateStation(st.id, (prev) => ({
                                    ...prev,
                                    pomin_rozdzielnice_NN: !prev.pomin_rozdzielnice_NN,
                                  }))
                                }
                                className={`inline-flex w-9 shrink-0 items-center justify-center rounded-md border px-1 py-1 text-xs font-bold transition-colors ${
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
                                    title={`${lvUnits.length} osobne rozdzielnice nN (łącznie ${totalLvQty} kpl.)`}
                                    className="shrink-0 rounded-md border border-[#004a99]/30 bg-blue-50 px-1.5 py-1 font-mono text-xs font-bold text-[#004a99] hover:bg-blue-100 tabular-nums"
                                  >
                                    {lvUnits.length}j/{totalLvQty}×
                                  </button>
                                ) : (
                                  <select
                                    aria-label={`Liczba rozdzielnic NN ${stationLabel}`}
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
                                    className={`w-11 shrink-0 rounded-md border px-1 py-1 font-mono text-xs font-semibold tabular-nums focus:border-[#004a99] focus:outline-none ${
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
                              <input
                                type="text"
                                aria-label={`Ilość pól NN ${stationLabel}`}
                                disabled={!nnActive}
                                value={nnActive ? primaryLv.ilosc_pol : '—'}
                                onChange={(e) =>
                                  updateStation(st.id, (prev) => {
                                    const prevLv = getStationLvSwitchgears(prev);
                                    const nextLv = prevLv.map((l, lIdx) =>
                                      lIdx === 0
                                        ? syncLvOutgoingWithCount(l, e.target.value)
                                        : l
                                    );
                                    return withStationLvSwitchgears(prev, nextLv);
                                  })
                                }
                                placeholder="np. 12"
                                title="Liczba pól nN"
                                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                              />
                            </div>

                            <div>
                              <select
                                aria-label={`Typ pola odpływowego NN ${stationLabel}`}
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
                                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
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
                              {nnActive && sl3Poles > 0 && (
                                <div className="mt-0.5 text-[11px] font-medium text-amber-700 leading-tight">
                                  SL3-3-3: {sl3Units}× = {sl3Poles}p
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 6. Telemechanika */}
                        <td className="px-1.5 py-2.5">
                          <div className="space-y-1">
                            <select
                              aria-label={`Telemechanika ${stationLabel}`}
                              value={
                                teleActive
                                  ? resolveTelemechanicsVariant(st.telemechanika)
                                  : 'NIE'
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                updateStation(st.id, (prev) => {
                                  if (val === 'NIE') {
                                    return updateStationTelemechanics(
                                      prev,
                                      { ...prev.telemechanika, wlaczone: false },
                                      true
                                    );
                                  }
                                  return updateStationTelemechanics(
                                    prev,
                                    applyTelemechanicsVariant(
                                      prev.telemechanika,
                                      val as TelemechanicsVariant
                                    ),
                                    false
                                  );
                                });
                              }}
                              className={`w-full rounded-md border px-2 py-1 text-xs focus:border-[#004a99] focus:outline-none ${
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

                            {teleActive &&
                              resolveTelemechanicsVariant(st.telemechanika) === 'Własny opis' && (
                                <input
                                  type="text"
                                  aria-label={`Własny opis telemechaniki ${stationLabel}`}
                                  value={st.telemechanika.sterownik}
                                  placeholder="Wpisz opis..."
                                  onChange={(e) =>
                                    updateStation(st.id, (prev) =>
                                      updateStationTelemechanics(
                                        prev,
                                        {
                                          ...prev.telemechanika,
                                          wlaczone: true,
                                          wariant: 'Własny opis',
                                          sterownik: e.target.value,
                                        },
                                        false
                                      )
                                    )
                                  }
                                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                                />
                              )}

                            {teleActive && st.telemechanika.sensory?.trim() && (
                              <div
                                title={st.telemechanika.sensory}
                                className="truncate text-[11px] text-slate-500"
                              >
                                {st.telemechanika.sensory}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* 7. RPW i TPW (Tak / Nie) */}
                        <td className="px-1.5 py-2.5 text-center">
                          <div
                            role="group"
                            aria-label={`RPW i TPW ${stationLabel}`}
                            data-testid={`station-rpw-toggle-${st.id}`}
                            className="inline-flex w-full rounded-md border border-slate-300 bg-slate-50 p-0.5"
                          >
                            <button
                              type="button"
                              aria-label={`RPW i TPW ${stationLabel}: Tak`}
                              aria-pressed={auxEnabled}
                              onClick={() =>
                                updateStation(st.id, (prev) =>
                                  toggleStationAuxPower(prev, true)
                                )
                              }
                              className={`flex-1 rounded px-1.5 py-1 text-[11px] font-bold transition-colors ${
                                auxEnabled
                                  ? 'bg-[#004a99] text-white shadow-sm'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Tak
                            </button>
                            <button
                              type="button"
                              aria-label={`RPW i TPW ${stationLabel}: Nie`}
                              aria-pressed={!auxEnabled}
                              onClick={() =>
                                updateStation(st.id, (prev) =>
                                  toggleStationAuxPower(prev, false)
                                )
                              }
                              className={`flex-1 rounded px-1.5 py-1 text-[11px] font-bold transition-colors ${
                                !auxEnabled
                                  ? 'bg-slate-700 text-white shadow-sm'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Nie
                            </button>
                          </div>
                        </td>

                        {/* 8. Cena netto */}
                        <td className="px-1.5 py-2.5">
                          <div className="flex items-center rounded-md border border-slate-300 bg-white focus-within:border-[#004a99]">
                            <input
                              type="text"
                              aria-label={`Cena netto ${stationLabel}`}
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
                              className="w-full min-w-0 bg-transparent px-1.5 py-1 text-right font-mono text-xs font-bold text-slate-900 tabular-nums focus:outline-none"
                            />
                            <span className="shrink-0 pr-1.5 text-xs font-medium text-slate-400">
                              zł
                            </span>
                          </div>
                        </td>

                        {/* 9. Akcje */}
                        <td className="px-1.5 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopyStation(st)}
                              aria-label={`Kopiuj stację ${stationLabel}`}
                              title="Duplikuj pozycję"
                              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenDetailedStation(st.id)}
                              aria-label={`Szczegóły stacji ${stationLabel}`}
                              title="Otwórz w Konfiguratorze szczegółowym (Tryb 2)"
                              className="rounded-md border border-[#004a99]/30 bg-blue-50/70 p-1.5 text-[#004a99] hover:bg-blue-100 transition-colors"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteStation(st)}
                              aria-label={`Usuń stację ${stationLabel}`}
                              title="Usuń pozycję"
                              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* LEVEL 2: Inline Expandable Technical Details (Obudowa, SN, NN Poles, Tele, Custom Points) */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={9} className="p-0">
                            <StationExpandedPanel
                              station={st}
                              stationIndex={realIndex}
                              constants={constants}
                              onAddConstant={onAddConstant}
                              onChangeStation={(nextStation) =>
                                updateStation(st.id, () => nextStation)
                              }
                              onOpenDetailedStation={onOpenDetailedStation}
                              onCollapse={() => toggleExpand(st.id)}
                              onRequestBuildingTypeChange={(val) =>
                                requestBuildingTypeChange(st, realIndex, val)
                              }
                            />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Summary Footer Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-3.5">
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span>
            Liczba pozycji w ofercie:{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {stations.length}
            </span>
          </span>
          {expandedCount > 0 && (
            <span className="border-l border-slate-200 pl-3 text-slate-500">
              Rozwinięte szczegóły: <strong className="text-[#004a99]">{expandedCount}</strong>
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <span className="mr-2 text-xs text-slate-500">Suma netto:</span>
            <span className="font-mono font-bold text-[#004a99] tabular-nums">
              {formatPLN(totals.totalNetto)}
            </span>
          </div>
          <div>
            <span className="mr-2 text-xs text-slate-500">VAT 23%:</span>
            <span className="font-mono font-semibold text-slate-700 tabular-nums">
              {formatPLN(totals.totalVat)}
            </span>
          </div>
          <div>
            <span className="mr-2 text-xs text-slate-500">Suma brutto:</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {formatPLN(totals.totalBrutto)}
            </span>
          </div>
        </div>
      </div>

      {/* Quick Signatories Bar (Authorizer + Preparer) */}
      <div
        data-testid="table-signatories-bar"
        className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-800">
            Podpisy na końcu oferty (Ofertę autoryzował / Ofertę przygotował)
          </div>
          {onOpenAuthorizersDatabase && (
            <button
              type="button"
              onClick={onOpenAuthorizersDatabase}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#004a99]" />
              <span>Baza osób ({authorizers.length})</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {/* Ofertę autoryzował */}
          {(() => {
            const showAuth = offer.pokaz_autoryzacje !== false;
            return (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                <button
                  type="button"
                  data-testid="toggle-authorizer-table"
                  aria-label="Przełącz Ofertę autoryzował w tabeli"
                  aria-pressed={showAuth}
                  onClick={() =>
                    onChangeOffer({ ...offer, pokaz_autoryzacje: !showAuth })
                  }
                  className={`rounded-md border px-2 py-1 text-[11px] font-bold transition-colors shrink-0 ${
                    showAuth
                      ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                      : 'border-slate-300 bg-white text-slate-500'
                  }`}
                >
                  {showAuth ? 'TAK' : 'NIE'}
                </button>
                <span className="text-xs font-semibold text-slate-700 shrink-0">
                  Ofertę autoryzował:
                </span>
                {showAuth ? (
                  <div className="flex min-w-[200px] flex-1 items-center gap-1.5">
                    <input
                      type="text"
                      aria-label="Osoba autoryzująca ofertę"
                      value={offer.osoba_zatwierdzajaca}
                      onChange={(e) =>
                        onChangeOffer({ ...offer, osoba_zatwierdzajaca: e.target.value })
                      }
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                    {authorizers.length > 0 && onApplyAuthorizerToOffer && (
                      <select
                        aria-label="Wybierz osobę autoryzującą z bazy"
                        value=""
                        onChange={(e) => {
                          const found = authorizers.find((a) => a.id === e.target.value);
                          if (found) onApplyAuthorizerToOffer(found);
                        }}
                        className="w-28 shrink-0 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-700 focus:border-[#004a99] focus:outline-none"
                      >
                        <option value="">Z bazy...</option>
                        {authorizers.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.imie_nazwisko}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">Pominięto na końcu oferty</span>
                )}
              </div>
            );
          })()}

          {/* Ofertę przygotował */}
          {(() => {
            const showPrep = offer.pokaz_przygotowal !== false;
            return (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                <button
                  type="button"
                  data-testid="toggle-preparer-table"
                  aria-label="Przełącz Ofertę przygotował w tabeli"
                  aria-pressed={showPrep}
                  onClick={() =>
                    onChangeOffer({ ...offer, pokaz_przygotowal: !showPrep })
                  }
                  className={`rounded-md border px-2 py-1 text-[11px] font-bold transition-colors shrink-0 ${
                    showPrep
                      ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                      : 'border-slate-300 bg-white text-slate-500'
                  }`}
                >
                  {showPrep ? 'TAK' : 'NIE'}
                </button>
                <span className="text-xs font-semibold text-slate-700 shrink-0">
                  Ofertę przygotował:
                </span>
                {showPrep ? (
                  <div className="flex min-w-[200px] flex-1 items-center gap-1.5">
                    <input
                      type="text"
                      aria-label="Osoba przygotowująca ofertę"
                      value={offer.osoba_przygotowujaca || ''}
                      onChange={(e) =>
                        onChangeOffer({ ...offer, osoba_przygotowujaca: e.target.value })
                      }
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                    {authorizers.length > 0 && onApplyPreparerToOffer && (
                      <select
                        aria-label="Wybierz osobę przygotowującą z bazy"
                        value=""
                        onChange={(e) => {
                          const found = authorizers.find((a) => a.id === e.target.value);
                          if (found) onApplyPreparerToOffer(found);
                        }}
                        className="w-28 shrink-0 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-700 focus:border-[#004a99] focus:outline-none"
                      >
                        <option value="">Z bazy...</option>
                        {authorizers.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.imie_nazwisko}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">Pominięto na końcu oferty</span>
                )}
              </div>
            );
          })()}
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
              pendingTypeSwitch.stationIndex,
              pendingTypeSwitch.rawTargetValue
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
