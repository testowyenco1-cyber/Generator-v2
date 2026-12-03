/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ArrowRight, Copy, Plus, Star, Trash2, Users } from 'lucide-react';
import { ConstantLists } from '../../domain/constants';
import { ClientRecord, StationItem, StationTemplateType, UnifiedOffer } from '../../domain/types';
import { computeBruttoStringFromNetto, computeOfferTotals, formatPLN } from '../../domain/pricing';
import { createDefaultStation, makeId } from '../../domain/migration';
import { buildDefaultOfferSubjectLine } from '../../domain/documentGenerator';
import {
  applyLvOutgoingVariant,
  getLvOutgoingVariantDisplay,
  isCanonicalLvVariant,
  LV_OUTGOING_VARIANTS,
  syncLvOutgoingWithCount,
  syncMvPolesWithTotalCount,
} from '../../domain/switchgear';
import {
  applyTelemechanicsVariant,
  resolveTelemechanicsVariant,
  TELEMECHANICS_VARIANTS,
  TelemechanicsVariant,
} from '../../domain/telemechanics';
import { useDialog } from '../ui/DialogProvider';

interface TableModeEditorProps {
  offer: UnifiedOffer;
  constants: ConstantLists;
  clients: ClientRecord[];
  onChangeOffer: (next: UnifiedOffer) => void;
  onOpenDetailedStation: (stationId: string) => void;
  onOpenClientsDatabase: () => void;
  onApplyClientToOffer: (client: ClientRecord) => void;
  onOpenSaveDefaultModal: () => void;
}

export default function TableModeEditor({
  offer,
  constants,
  clients,
  onChangeOffer,
  onOpenDetailedStation,
  onOpenClientsDatabase,
  onApplyClientToOffer,
  onOpenSaveDefaultModal,
}: TableModeEditorProps) {
  const { confirm, toast } = useDialog();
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
    const newSt = createDefaultStation(type, stations.length);
    const nextStations = [...stations, newSt];
    onChangeOffer({
      ...offer,
      stations: nextStations,
    });
    toast(`Dodano nową pozycję: ${newSt.post_temat}`, 'success');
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
              onClick={onOpenSaveDefaultModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#004a99]/30 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-[#004a99] hover:bg-blue-100 transition-colors whitespace-nowrap"
            >
              <Star className="h-3.5 w-3.5" />
              <span>Zapisz jako domyślną</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddStation('stacja_nz')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#003773] transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Dodaj stację NZ</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddStation('stacja_bek')}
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
          className="w-full min-w-[1140px] border-collapse text-left text-xs"
        >
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <th className="px-1.5 py-2.5 w-7 text-center">Lp.</th>
              <th className="px-1.5 py-2.5 min-w-[110px]">Nazwa stacji</th>
              <th className="px-1.5 py-2.5 w-[84px]">Typ obudowy</th>
              <th className="px-1.5 py-2.5 w-[138px]">Rozmiar [m]</th>
              <th className="px-1.5 py-2.5 w-[96px]">Rozdzielnica SN</th>
              <th className="px-1.5 py-2.5 w-[64px]">Pola SN</th>
              <th className="px-1.5 py-2.5 w-[72px] text-center">Rozdz. NN</th>
              <th className="px-1.5 py-2.5 w-[62px]">Pola NN</th>
              <th className="px-1.5 py-2.5 w-[166px]">Typ pola NN</th>
              <th className="px-1.5 py-2.5 w-[166px]">Telemechanika</th>
              <th className="px-1.5 py-2.5 w-[86px] text-right">Netto [PLN]</th>
              <th className="px-2 py-2.5 w-[118px] text-right">Akcje</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {stations.map((st, idx) => {
              const isKomponenty =
                st.pomin_budynek_stacji || st.budynek?.typ_budynku === 'komponenty';
              const nnActive = !st.pomin_rozdzielnice_NN;
              const teleActive = !st.pomin_telemechanike && Boolean(st.telemechanika?.wlaczone);
              const currentNnVariant = getLvOutgoingVariantDisplay(st.rozdzielnica_nn);
              const hasLegacyNnVariant =
                Boolean(currentNnVariant) && !isCanonicalLvVariant(currentNnVariant);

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

                  {/* Typ obudowy */}
                  <td className="px-1.5 py-2">
                    <select
                      aria-label={`Typ obudowy ${st.post_temat}`}
                      value={st.budynek?.typ_budynku || 'NZ'}
                      onChange={(e) => {
                        const val = e.target.value;
                        const isComp = val === 'komponenty';
                        updateStation(st.id, (prev) => ({
                          ...prev,
                          offer_type:
                            val === 'BEK'
                              ? 'stacja_bek'
                              : isComp
                              ? 'komponenty'
                              : 'stacja_nz',
                          pomin_budynek_stacji: isComp,
                          budynek: { ...prev.budynek, typ_budynku: val },
                        }));
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-1.5 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    >
                      <option value="NZ">NZ</option>
                      <option value="BEK">BEK</option>
                      <option value="ZKSN">ZKSN</option>
                      <option value="OBUDOWA">OBUDOWA</option>
                      <option value="komponenty">Komponenty</option>
                    </select>
                  </td>

                  {/* Rozmiar (dł × szer × wys) */}
                  <td className="px-1.5 py-2">
                    <div className="flex items-center gap-0.5">
                      <input
                        type="text"
                        aria-label={`Długość ${st.post_temat}`}
                        disabled={isKomponenty}
                        value={isKomponenty ? '—' : st.budynek.wymiary_dlugosc}
                        onChange={(e) =>
                          updateStation(st.id, (prev) => ({
                            ...prev,
                            budynek: { ...prev.budynek, wymiary_dlugosc: e.target.value },
                          }))
                        }
                        placeholder="Dł"
                        className="w-10 rounded-md border border-slate-300 bg-white px-1 py-1.5 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                      />
                      <span className="text-slate-400">×</span>
                      <input
                        type="text"
                        aria-label={`Szerokość ${st.post_temat}`}
                        disabled={isKomponenty}
                        value={isKomponenty ? '—' : st.budynek.wymiary_szerokosc}
                        onChange={(e) =>
                          updateStation(st.id, (prev) => ({
                            ...prev,
                            budynek: { ...prev.budynek, wymiary_szerokosc: e.target.value },
                          }))
                        }
                        placeholder="Szer"
                        className="w-10 rounded-md border border-slate-300 bg-white px-1 py-1.5 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                      />
                      <span className="text-slate-400">×</span>
                      <input
                        type="text"
                        aria-label={`Wysokość ${st.post_temat}`}
                        disabled={isKomponenty}
                        value={isKomponenty ? '—' : st.budynek.wymiary_wysokosc}
                        onChange={(e) =>
                          updateStation(st.id, (prev) => ({
                            ...prev,
                            budynek: { ...prev.budynek, wymiary_wysokosc: e.target.value },
                          }))
                        }
                        placeholder="Wys"
                        className="w-10 rounded-md border border-slate-300 bg-white px-1 py-1.5 text-center font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                      />
                    </div>
                  </td>

                  {/* Rodzaj rozdzielnicy SN */}
                  <td className="px-2 py-2">
                    <select
                      aria-label={`Rodzaj rozdzielnicy SN ${st.post_temat}`}
                      disabled={st.pomin_rozdzielnice_SN}
                      value={st.rozdzielnica_sn.typ}
                      onChange={(e) =>
                        updateStation(st.id, (prev) => ({
                          ...prev,
                          rozdzielnica_sn: { ...prev.rozdzielnica_sn, typ: e.target.value },
                        }))
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      {snTypes.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                      {st.rozdzielnica_sn.typ && !snTypes.includes(st.rozdzielnica_sn.typ) && (
                        <option value={st.rozdzielnica_sn.typ}>{st.rozdzielnica_sn.typ}</option>
                      )}
                    </select>
                  </td>

                  {/* Ilość pól SN */}
                  <td className="px-2 py-2">
                    <input
                      type="text"
                      aria-label={`Ilość pól SN ${st.post_temat}`}
                      disabled={st.pomin_rozdzielnice_SN}
                      value={st.rozdzielnica_sn.ilosc_pol}
                      onChange={(e) =>
                        updateStation(st.id, (prev) => ({
                          ...prev,
                          rozdzielnica_sn: syncMvPolesWithTotalCount(
                            prev.rozdzielnica_sn,
                            e.target.value
                          ),
                        }))
                      }
                      placeholder="np. 4-polowa"
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </td>

                  {/* Rozdzielnica NN TAK/NIE */}
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      aria-label={`Rozdzielnica NN ${st.post_temat}: ${nnActive ? 'TAK' : 'NIE'}`}
                      onClick={() =>
                        updateStation(st.id, (prev) => ({
                          ...prev,
                          pomin_rozdzielnice_NN: !prev.pomin_rozdzielnice_NN,
                        }))
                      }
                      className={`inline-flex w-16 items-center justify-center rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors ${
                        nnActive
                          ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                          : 'border-slate-200 bg-slate-100 text-slate-500'
                      }`}
                    >
                      {nnActive ? 'TAK' : 'NIE'}
                    </button>
                  </td>

                  {/* Ilość pól NN — zależna od TAK/NIE */}
                  <td className="px-2 py-2">
                    <input
                      type="text"
                      aria-label={`Ilość pól NN ${st.post_temat}`}
                      disabled={!nnActive}
                      value={nnActive ? st.rozdzielnica_nn.ilosc_pol : '—'}
                      onChange={(e) =>
                        updateStation(st.id, (prev) => ({
                          ...prev,
                          rozdzielnica_nn: syncLvOutgoingWithCount(
                            prev.rozdzielnica_nn,
                            e.target.value
                          ),
                        }))
                      }
                      placeholder="np. 12"
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs tabular-nums focus:border-[#004a99] focus:outline-none disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </td>

                  {/* Typ pola odpływowego NN */}
                  <td className="px-2 py-2">
                    <select
                      aria-label={`Typ pola odpływowego NN ${st.post_temat}`}
                      disabled={!nnActive}
                      value={nnActive ? currentNnVariant : ''}
                      onChange={(e) =>
                        updateStation(st.id, (prev) => ({
                          ...prev,
                          rozdzielnica_nn: applyLvOutgoingVariant(
                            prev.rozdzielnica_nn,
                            e.target.value
                          ),
                        }))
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

                  {/* Telemechanika — wariant lub wyłączona */}
                  <td className="px-1.5 py-2">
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
                        <option key={variant} value={variant}>
                          {variant}
                        </option>
                      ))}
                      <option value="NIE">NIE (brak)</option>
                    </select>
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
    </div>
  );
}
