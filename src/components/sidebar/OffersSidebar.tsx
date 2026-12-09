/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  HardDrive,
  LayoutTemplate,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { StationFavorite, StationTemplateType, UnifiedOffer } from '../../domain/types';
import { sortOffersNewestFirst } from '../../domain/numbering';
import { getOfferDisplayName, hasExplicitOfferName } from '../../domain/offerNaming';
import { isDefaultTemplateKey } from '../../domain/defaults';
import { useDialog } from '../ui/DialogProvider';

interface OffersSidebarProps {
  offers: UnifiedOffer[];
  selectedOfferId: string;
  templates: Record<string, UnifiedOffer>;
  favorites: StationFavorite[];
  onSelectOffer: (id: string) => void;
  onCreateOffer: (
    type: StationTemplateType,
    templateKey?: string,
    explicitFavoriteId?: string
  ) => void;
  onDuplicateOffer: (offer: UnifiedOffer) => void;
  onDeleteOffer: (offer: UnifiedOffer) => void;
  onImportOffers: (rawOffers: any[]) => void;
  onOpenFavorites: () => void;
  onOpenPatternConfigurator: () => void;
  onOpenDictionaries: () => void;
  onOpenClientsDatabase: () => void;
  onOpenAuthorizersDatabase: () => void;
  onOpenStorageBackup: () => void;
  clientsCount: number;
  authorizersCount: number;
  onDeleteTemplate?: (key: string) => void;
}

export default function OffersSidebar({
  offers,
  selectedOfferId,
  templates,
  favorites,
  onSelectOffer,
  onCreateOffer,
  onDuplicateOffer,
  onDeleteOffer,
  onImportOffers,
  onOpenFavorites,
  onOpenPatternConfigurator,
  onOpenDictionaries,
  onOpenClientsDatabase,
  onOpenAuthorizersDatabase,
  onOpenStorageBackup,
  clientsCount,
  authorizersCount,
  onDeleteTemplate,
}: OffersSidebarProps) {
  const [search, setSearch] = useState('');
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { confirm, toast } = useDialog();

  const filteredOffers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = sortOffersNewestFirst(offers);
    if (!q) return sorted;
    return sorted.filter((o) => {
      const hay = [
        o.offerName,
        o.numer_oferty,
        o.klient_nazwa,
        o.post_temat,
        o.inwestycja_nazwa,
        ...(o.stations || []).map((s) => s.post_temat),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [offers, search]);

  const templateKeys = Object.keys(templates || {}).filter((k) => !isDefaultTemplateKey(k));

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(offers, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `enco_oferty_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('Wyeksportowano bazę ofert do pliku JSON.', 'success');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const list = Array.isArray(parsed) ? parsed : [parsed];
        onImportOffers(list);
      } catch {
        toast('Nieprawidłowy plik JSON.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <aside
      id="offers-sidebar"
      aria-label="Lista ofert ENCO"
      className="no-print flex h-full w-64 shrink-0 flex-col border-r border-slate-200 bg-white"
    >
      {/* Top action bar */}
      <div className="border-b border-slate-200 p-4">
        <div className="relative">
          <button
            type="button"
            onClick={() => setNewMenuOpen((v) => !v)}
            aria-expanded={newMenuOpen}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#004a99] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#003773] transition-colors"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Nowa oferta</span>
          </button>

          {newMenuOpen && (
            <div className="absolute left-0 right-0 top-full z-30 mt-1.5 rounded-lg border border-slate-200 bg-white py-1.5 shadow-lg">
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Standardowe typy
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  onCreateOffer('stacja_nz');
                }}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50"
              >
                <span className="truncate">Stacja transformatorowa NZ</span>
                <span className="shrink-0 font-mono text-[10px] font-semibold text-[#004a99]">
                  Wzór NZ
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  onCreateOffer('stacja_bek');
                }}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50"
              >
                <span className="truncate">Stacja transformatorowa BEK</span>
                <span className="shrink-0 font-mono text-[10px] font-semibold text-[#004a99]">
                  Wzór BEK
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  onCreateOffer('zksn');
                }}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50"
              >
                <span className="truncate">ZKSN (Złącze SN)</span>
                <span className="shrink-0 font-mono text-[10px] font-semibold text-teal-700">
                  Wzór ZKSN
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  onCreateOffer('komponenty');
                }}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50"
              >
                <span>Komponenty i osprzęt SN/nN</span>
              </button>

              {favorites.length > 0 && (
                <>
                  <div className="my-1 border-t border-slate-100" />
                  <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Z ulubionych (NZ / BEK / ZKSN)
                  </div>
                  <div className="max-h-48 overflow-y-auto">
                    {favorites.map((fav) => (
                      <button
                        key={fav.id}
                        type="button"
                        onClick={() => {
                          setNewMenuOpen(false);
                          onCreateOffer(
                            fav.stationType === 'ZKSN'
                              ? 'zksn'
                              : fav.stationType === 'BEK'
                              ? 'stacja_bek'
                              : 'stacja_nz',
                            undefined,
                            fav.id
                          );
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs text-slate-800 hover:bg-slate-50"
                      >
                        <span className="truncate">
                          <span className="mr-1.5 font-mono text-[10px] font-bold text-[#004a99]">
                            [{fav.stationType}]
                          </span>
                          {fav.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {templateKeys.length > 0 && (
                <>
                  <div className="my-1 border-t border-slate-100" />
                  <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Zapisane szablony
                  </div>
                  {templateKeys.map((key) => (
                    <div
                      key={key}
                      className="flex items-center justify-between px-3 py-1.5 hover:bg-slate-50"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setNewMenuOpen(false);
                          onCreateOffer(templates[key].offer_type || 'stacja_nz', key);
                        }}
                        className="flex-1 truncate text-left text-sm text-slate-800"
                      >
                        {key}
                      </button>
                      {onDeleteTemplate && (
                        <button
                          type="button"
                          aria-label={`Usuń szablon ${key}`}
                          onClick={async (e) => {
                            e.stopPropagation();
                            const ok = await confirm({
                              title: 'Usuń szablon',
                              message: `Czy na pewno chcesz usunąć szablon "${key}"?`,
                              danger: true,
                              confirmLabel: 'Usuń',
                            });
                            if (ok) onDeleteTemplate(key);
                          }}
                          className="ml-2 p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="offer-search-input" className="sr-only">
            Szukaj ofert
          </label>
          <input
            id="offer-search-input"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Szukaj po nazwie lub numerze..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Offer List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {filteredOffers.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center">
            <FolderOpen className="mx-auto h-6 w-6 text-slate-300" />
            <p className="mt-2 text-xs font-medium text-slate-500">
              {search ? 'Brak ofert pasujących do wyszukiwania.' : 'Brak zapisanych ofert.'}
            </p>
          </div>
        ) : (
          filteredOffers.map((offer) => {
            const isSelected = offer.id === selectedOfferId;
            const stationsCount = offer.stations?.length || 0;
            const displayName = getOfferDisplayName(offer);
            const hasOwnName = hasExplicitOfferName(offer);
            const clientName = offer.klient_nazwa?.trim() || '';
            const showClientMeta = clientName.length > 0 && clientName !== displayName;
            return (
              <div
                key={offer.id}
                className={`group rounded-lg border transition-colors ${
                  isSelected
                    ? 'border-[#004a99] bg-blue-50/50'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-start gap-2 p-3">
                  <button
                    type="button"
                    onClick={() => onSelectOffer(offer.id)}
                    aria-current={isSelected ? 'true' : undefined}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-sm font-semibold text-slate-900">
                      {displayName}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-600">
                      <span className="shrink-0 font-mono font-semibold text-[#004a99] tabular-nums">
                        {offer.numer_oferty || 'Brak numeru'}
                      </span>
                      {showClientMeta && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{clientName}</span>
                        </>
                      )}
                      {!hasOwnName && (
                        <span className="shrink-0 text-[10px] italic text-slate-400">
                          (bez nazwy)
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                      <span>{offer.stations?.[0]?.budynek?.typ_budynku || 'NZ'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{stationsCount} poz.</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{offer.data_oferty || '—'}</span>
                    </div>
                  </button>

                  <div className="flex shrink-0 flex-col gap-1 opacity-70 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => onDuplicateOffer(offer)}
                      aria-label={`Duplikuj ofertę ${displayName}`}
                      title="Duplikuj ofertę"
                      className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'Usuń ofertę',
                          message: `Czy na pewno chcesz usunąć ofertę „${displayName}” (${offer.numer_oferty})?`,
                          danger: true,
                          confirmLabel: 'Usuń ofertę',
                        });
                        if (ok) onDeleteOffer(offer);
                      }}
                      aria-label={`Usuń ofertę ${displayName}`}
                      title="Usuń ofertę"
                      className="rounded p-1 text-slate-500 hover:bg-rose-100 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom utilities */}
      <div className="border-t border-slate-200 bg-slate-50/70 p-3 space-y-2">
        <button
          type="button"
          onClick={onOpenPatternConfigurator}
          className="flex w-full items-center justify-between rounded-lg border border-[#004a99]/30 bg-blue-50/60 px-3 py-2 text-xs font-semibold text-[#004a99] hover:bg-blue-100/70 transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <LayoutTemplate className="h-3.5 w-3.5 text-[#004a99]" />
            <span>Konfigurator wzoru</span>
          </span>
          <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#004a99]">
            NZ/BEK/ZKSN
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenFavorites}
          className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <Star className="h-3.5 w-3.5 text-[#004a99]" />
            <span>Ulubione (NZ / BEK / ZKSN)</span>
          </span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 tabular-nums">
            {favorites.length}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenClientsDatabase}
          className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <Users className="h-3.5 w-3.5 text-[#004a99]" />
            <span>Baza klientów ENCO</span>
          </span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 tabular-nums">
            {clientsCount}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenAuthorizersDatabase}
          className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-[#004a99]" />
            <span>Baza osób autoryzujących</span>
          </span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 tabular-nums">
            {authorizersCount}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenDictionaries}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors"
        >
          <BookOpen className="h-3.5 w-3.5 text-[#004a99]" />
          <span>Słowniki techniczne ENCO</span>
        </button>

        <button
          type="button"
          onClick={onOpenStorageBackup}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors"
        >
          <HardDrive className="h-3.5 w-3.5 text-[#004a99]" />
          <span>Pliki baz i kopia zapasowa</span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Eksport JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileImport}
            className="hidden"
          />
        </div>
      </div>
    </aside>
  );
}
