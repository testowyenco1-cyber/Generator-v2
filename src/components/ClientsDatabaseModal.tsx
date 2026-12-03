/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { Building2, Check, Plus, Save, Search, Trash2, UserPlus, X } from 'lucide-react';
import { ClientRecord, UnifiedOffer } from '../domain/types';
import { useDialog } from './ui/DialogProvider';

interface ClientsDatabaseModalProps {
  clients: ClientRecord[];
  activeOffer: UnifiedOffer | null;
  storagePath?: string;
  onSaveClient: (client: Omit<ClientRecord, 'id'> & { id?: string }) => Promise<ClientRecord>;
  onDeleteClient: (id: string) => Promise<void>;
  onApplyClientToOffer: (client: ClientRecord) => void;
  onClose: () => void;
}

type ClientDraft = Omit<ClientRecord, 'id'> & { id?: string };

function emptyDraft(): ClientDraft {
  return {
    nazwa: '',
    adres: '',
    miejscowosc_kod: '',
    nip: '',
    osoba_kontaktowa: '',
    stanowisko: '',
    telefon: '',
    email: '',
    notatki: '',
  };
}

function draftFromClient(c: ClientRecord): ClientDraft {
  return {
    id: c.id,
    nazwa: c.nazwa || '',
    adres: c.adres || '',
    miejscowosc_kod: c.miejscowosc_kod || '',
    nip: c.nip || '',
    osoba_kontaktowa: c.osoba_kontaktowa || '',
    stanowisko: c.stanowisko || '',
    telefon: c.telefon || '',
    email: c.email || '',
    notatki: c.notatki || '',
  };
}

export default function ClientsDatabaseModal({
  clients,
  activeOffer,
  storagePath,
  onSaveClient,
  onDeleteClient,
  onApplyClientToOffer,
  onClose,
}: ClientsDatabaseModalProps) {
  const { confirm, toast } = useDialog();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(() => clients[0]?.id ?? null);
  const [draft, setDraft] = useState<ClientDraft>(() =>
    clients[0] ? draftFromClient(clients[0]) : emptyDraft()
  );
  const [saving, setSaving] = useState(false);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) => {
      const hay = [
        c.nazwa,
        c.miejscowosc_kod,
        c.nip,
        c.osoba_kontaktowa,
        c.email,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [clients, search]);

  const handleSelectClient = (client: ClientRecord) => {
    setSelectedId(client.id);
    setDraft(draftFromClient(client));
  };

  const handleNewClient = () => {
    setSelectedId(null);
    setDraft(emptyDraft());
  };

  const handleImportFromActiveOffer = () => {
    if (!activeOffer) return;
    setSelectedId(null);
    setDraft({
      nazwa: activeOffer.klient_nazwa || '',
      adres: activeOffer.klient_adres || '',
      miejscowosc_kod: activeOffer.klient_miejscowosc_kod || '',
      nip: activeOffer.klient_nip || '',
      osoba_kontaktowa: activeOffer.klient_osoba_kontaktowa || '',
      stanowisko: activeOffer.klient_stanowisko || '',
      telefon: activeOffer.klient_telefon || '',
      email: activeOffer.klient_email || '',
      notatki: '',
    });
    toast('Wczytano dane klienta z aktywnej oferty. Kliknij „Zapisz w bazie”, aby zapisać.', 'info');
  };

  const handleSave = async (): Promise<ClientRecord | null> => {
    if (!draft.nazwa.trim()) {
      toast('Podaj nazwę firmy klienta.', 'error');
      return null;
    }
    setSaving(true);
    try {
      const saved = await onSaveClient(draft);
      setSelectedId(saved.id);
      setDraft(draftFromClient(saved));
      toast(`Zapisano klienta „${saved.nazwa}” w bazie.`, 'success');
      return saved;
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zapisać klienta.', 'error');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndApply = async () => {
    if (!draft.nazwa.trim()) {
      toast('Podaj nazwę firmy klienta przed zastosowaniem w ofercie.', 'error');
      return;
    }
    setSaving(true);
    try {
      const saved = await onSaveClient(draft);
      onApplyClientToOffer(saved);
      toast(`Wstawiono dane klienta „${saved.nazwa}” do oferty.`, 'success');
      onClose();
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zapisać i zastosować klienta.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    const ok = await confirm({
      title: 'Usuń klienta z bazy',
      message: `Czy na pewno usunąć firmę „${draft.nazwa || 'Klient'}” z bazy klientów? Istniejące oferty zachowają swoje dane.`,
      danger: true,
      confirmLabel: 'Usuń klienta',
    });
    if (!ok) return;
    try {
      await onDeleteClient(selectedId);
      const remaining = clients.filter((c) => c.id !== selectedId);
      if (remaining[0]) {
        setSelectedId(remaining[0].id);
        setDraft(draftFromClient(remaining[0]));
      } else {
        setSelectedId(null);
        setDraft(emptyDraft());
      }
      toast('Usunięto klienta z bazy.', 'info');
    } catch (err: any) {
      toast(err?.message || 'Nie udało się usunąć klienta.', 'error');
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="clients-modal-title"
    >
      <div className="flex h-[84vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-[#004a99]" />
            <div>
              <h2 id="clients-modal-title" className="text-base font-bold text-slate-900">
                Baza danych klientów ENCO
              </h2>
              <p className="text-xs text-slate-500">
                Przechowuj dane zamawiających i wstawiaj je jednym kliknięciem do nowych ofert.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Zamknij bazę klientów"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body Split */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left: Client List */}
          <div className="flex w-72 shrink-0 flex-col border-r border-slate-200 bg-slate-50">
            <div className="border-b border-slate-200 p-3 space-y-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleNewClient}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#004a99] px-3 py-2 text-xs font-semibold text-white hover:bg-[#003773] transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nowy klient</span>
                </button>
                {activeOffer && (
                  <button
                    type="button"
                    onClick={handleImportFromActiveOffer}
                    title="Pobierz dane klienta z aktywnej oferty"
                    aria-label="Pobierz dane z bieżącej oferty"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-100"
                  >
                    <UserPlus className="h-4 w-4 text-[#004a99]" />
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <label htmlFor="client-db-search" className="sr-only">
                  Szukaj klienta w bazie
                </label>
                <input
                  id="client-db-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Szukaj nazwy, NIP, miasta..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {filteredClients.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
                  {search ? 'Brak klientów pasujących do wyszukiwania.' : 'Baza klientów jest pusta.'}
                </div>
              ) : (
                filteredClients.map((client) => {
                  const isSel = client.id === selectedId;
                  return (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => handleSelectClient(client)}
                      aria-current={isSel ? 'true' : undefined}
                      className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                        isSel
                          ? 'border-[#004a99] bg-blue-50/70'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="truncate text-xs font-bold text-slate-900">
                        {client.nazwa}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-500">
                        {client.miejscowosc_kod || client.adres || 'Brak adresu'}
                      </div>
                      {(client.nip || client.osoba_kontaktowa) && (
                        <div className="mt-0.5 truncate text-[11px] text-slate-500">
                          {client.nip ? `NIP: ${client.nip}` : client.osoba_kontaktowa}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Client Details Form */}
          <div className="flex flex-1 flex-col overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {selectedId ? 'Edycja danych klienta' : 'Nowy wpis w bazie klientów'}
                </h3>
                <p className="text-xs text-slate-500">
                  Pola oznaczone * są wymagane do zapisania rekordu.
                </p>
              </div>
              {selectedId && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Usuń</span>
                </button>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="cdb-nazwa" className="mb-1 block text-xs font-semibold text-slate-700">
                  Nazwa firmy / Zamawiającego *
                </label>
                <input
                  id="cdb-nazwa"
                  type="text"
                  value={draft.nazwa}
                  onChange={(e) => setDraft({ ...draft, nazwa: e.target.value })}
                  placeholder="np. ELEKTRO-SILVER Sp. z o.o."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cdb-adres" className="mb-1 block text-xs font-semibold text-slate-700">
                  Ulica i numer
                </label>
                <input
                  id="cdb-adres"
                  type="text"
                  value={draft.adres}
                  onChange={(e) => setDraft({ ...draft, adres: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cdb-kod" className="mb-1 block text-xs font-semibold text-slate-700">
                  Kod pocztowy i miejscowość
                </label>
                <input
                  id="cdb-kod"
                  type="text"
                  value={draft.miejscowosc_kod}
                  onChange={(e) => setDraft({ ...draft, miejscowosc_kod: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cdb-nip" className="mb-1 block text-xs font-semibold text-slate-700">
                  NIP
                </label>
                <input
                  id="cdb-nip"
                  type="text"
                  value={draft.nip || ''}
                  onChange={(e) => setDraft({ ...draft, nip: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cdb-osoba" className="mb-1 block text-xs font-semibold text-slate-700">
                  Osoba kontaktowa
                </label>
                <input
                  id="cdb-osoba"
                  type="text"
                  value={draft.osoba_kontaktowa}
                  onChange={(e) => setDraft({ ...draft, osoba_kontaktowa: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cdb-stanowisko" className="mb-1 block text-xs font-semibold text-slate-700">
                  Stanowisko
                </label>
                <input
                  id="cdb-stanowisko"
                  type="text"
                  value={draft.stanowisko || ''}
                  onChange={(e) => setDraft({ ...draft, stanowisko: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cdb-tel" className="mb-1 block text-xs font-semibold text-slate-700">
                  Telefon
                </label>
                <input
                  id="cdb-tel"
                  type="text"
                  value={draft.telefon}
                  onChange={(e) => setDraft({ ...draft, telefon: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cdb-email" className="mb-1 block text-xs font-semibold text-slate-700">
                  E-mail
                </label>
                <input
                  id="cdb-email"
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="cdb-notatki" className="mb-1 block text-xs font-semibold text-slate-700">
                  Notatki wewnętrzne (opcjonalnie)
                </label>
                <textarea
                  id="cdb-notatki"
                  rows={2}
                  value={draft.notatki || ''}
                  onChange={(e) => setDraft({ ...draft, notatki: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>
              Zapisanych klientów: <strong className="font-mono text-slate-800">{clients.length}</strong>
            </span>
            {storagePath && (
              <span className="text-[11px]">
                Plik:{' '}
                <code className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-slate-700">
                  {storagePath}
                </code>
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Zamknij
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5 text-[#004a99]" />
              <span>{saving ? 'Zapisywanie...' : 'Zapisz w bazie'}</span>
            </button>
            {activeOffer && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveAndApply}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-4 py-2 text-xs font-semibold text-white hover:bg-[#003773] disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Zastosuj w ofercie</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
