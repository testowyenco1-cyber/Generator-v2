/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { Check, Plus, Save, Search, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { AuthorizerRecord, UnifiedOffer } from '../domain/types';
import { useDialog } from './ui/DialogProvider';

interface AuthorizersDatabaseModalProps {
  authorizers: AuthorizerRecord[];
  activeOffer: UnifiedOffer | null;
  storagePath?: string;
  onSaveAuthorizer: (
    authorizer: Omit<AuthorizerRecord, 'id'> & { id?: string }
  ) => Promise<AuthorizerRecord>;
  onDeleteAuthorizer: (id: string) => Promise<void>;
  onApplyAuthorizerToOffer: (authorizer: AuthorizerRecord) => void;
  onClose: () => void;
}

type AuthorizerDraft = Omit<AuthorizerRecord, 'id'> & { id?: string };

function emptyDraft(): AuthorizerDraft {
  return {
    imie_nazwisko: '',
    stanowisko: 'Specjalista ds. Ofertowania',
    telefon: '',
    email: '',
    notatki: '',
  };
}

function draftFromAuthorizer(a: AuthorizerRecord): AuthorizerDraft {
  return {
    id: a.id,
    imie_nazwisko: a.imie_nazwisko || '',
    stanowisko: a.stanowisko || '',
    telefon: a.telefon || '',
    email: a.email || '',
    notatki: a.notatki || '',
  };
}

export default function AuthorizersDatabaseModal({
  authorizers,
  activeOffer,
  storagePath,
  onSaveAuthorizer,
  onDeleteAuthorizer,
  onApplyAuthorizerToOffer,
  onClose,
}: AuthorizersDatabaseModalProps) {
  const { confirm, toast } = useDialog();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(() => authorizers[0]?.id ?? null);
  const [draft, setDraft] = useState<AuthorizerDraft>(() =>
    authorizers[0] ? draftFromAuthorizer(authorizers[0]) : emptyDraft()
  );
  const [saving, setSaving] = useState(false);

  const filteredAuthorizers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return authorizers;
    return authorizers.filter((a) => {
      const hay = [a.imie_nazwisko, a.stanowisko, a.telefon, a.email]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [authorizers, search]);

  const handleSelectAuthorizer = (record: AuthorizerRecord) => {
    setSelectedId(record.id);
    setDraft(draftFromAuthorizer(record));
  };

  const handleNewAuthorizer = () => {
    setSelectedId(null);
    setDraft(emptyDraft());
  };

  const handleImportFromActiveOffer = () => {
    if (!activeOffer) return;
    setSelectedId(null);
    setDraft({
      imie_nazwisko: activeOffer.osoba_zatwierdzajaca || '',
      stanowisko: activeOffer.osoba_zatwierdzajaca_stanowisko || '',
      telefon: activeOffer.osoba_zatwierdzajaca_telefon || '',
      email: activeOffer.osoba_zatwierdzajaca_email || '',
      notatki: '',
    });
    toast('Wczytano dane osoby autoryzującej z aktywnej oferty.', 'info');
  };

  const handleSave = async (): Promise<AuthorizerRecord | null> => {
    if (!draft.imie_nazwisko.trim()) {
      toast('Podaj imię i nazwisko osoby autoryzującej.', 'error');
      return null;
    }
    setSaving(true);
    try {
      const saved = await onSaveAuthorizer(draft);
      setSelectedId(saved.id);
      setDraft(draftFromAuthorizer(saved));
      toast(`Zapisano osobę „${saved.imie_nazwisko}” w bazie.`, 'success');
      return saved;
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zapisać osoby autoryzującej.', 'error');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndApply = async () => {
    if (!draft.imie_nazwisko.trim()) {
      toast('Podaj imię i nazwisko przed wstawieniem do oferty.', 'error');
      return;
    }
    setSaving(true);
    try {
      const saved = await onSaveAuthorizer(draft);
      onApplyAuthorizerToOffer(saved);
      onClose();
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zapisać i wstawić osoby autoryzującej.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    const ok = await confirm({
      title: 'Usuń osobę z bazy',
      message: `Czy na pewno usunąć „${draft.imie_nazwisko || 'Osoba'}” z bazy osób autoryzujących? Istniejące oferty zachowają swoje dane.`,
      danger: true,
      confirmLabel: 'Usuń osobę',
    });
    if (!ok) return;
    try {
      await onDeleteAuthorizer(selectedId);
      const remaining = authorizers.filter((a) => a.id !== selectedId);
      if (remaining[0]) {
        setSelectedId(remaining[0].id);
        setDraft(draftFromAuthorizer(remaining[0]));
      } else {
        setSelectedId(null);
        setDraft(emptyDraft());
      }
      toast('Usunięto osobę z bazy.', 'info');
    } catch (err: any) {
      toast(err?.message || 'Nie udało się usunąć osoby autoryzującej.', 'error');
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="authorizers-modal-title"
    >
      <div className="flex h-[80vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#004a99]" />
            <div>
              <h2 id="authorizers-modal-title" className="text-base font-bold text-slate-900">
                Baza osób autoryzujących oferty
              </h2>
              <p className="text-xs text-slate-500">
                Zarządzaj osobami upoważnionymi do podpisywania ofert i wstawiaj ich dane automatycznie.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Zamknij bazę osób autoryzujących"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body Split */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left: List */}
          <div className="flex w-72 shrink-0 flex-col border-r border-slate-200 bg-slate-50">
            <div className="border-b border-slate-200 p-3 space-y-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleNewAuthorizer}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#004a99] px-3 py-2 text-xs font-semibold text-white hover:bg-[#003773] transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Nowa osoba</span>
                </button>
                {activeOffer && (
                  <button
                    type="button"
                    onClick={handleImportFromActiveOffer}
                    title="Pobierz osobę autoryzującą z bieżącej oferty"
                    aria-label="Pobierz osobę z bieżącej oferty"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-100"
                  >
                    <UserPlus className="h-4 w-4 text-[#004a99]" />
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <label htmlFor="auth-db-search" className="sr-only">
                  Szukaj osoby autoryzującej
                </label>
                <input
                  id="auth-db-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Szukaj nazwiska, stanowiska..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {filteredAuthorizers.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
                  {search ? 'Brak osób pasujących do wyszukiwania.' : 'Baza osób jest pusta.'}
                </div>
              ) : (
                filteredAuthorizers.map((person) => {
                  const isSel = person.id === selectedId;
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => handleSelectAuthorizer(person)}
                      aria-current={isSel ? 'true' : undefined}
                      className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                        isSel
                          ? 'border-[#004a99] bg-blue-50/70'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="truncate text-xs font-bold text-slate-900">
                        {person.imie_nazwisko}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-500">
                        {person.stanowisko || 'Brak stanowiska'}
                      </div>
                      {(person.telefon || person.email) && (
                        <div className="mt-0.5 truncate text-[11px] text-slate-500">
                          {person.email || person.telefon}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Details Form */}
          <div className="flex flex-1 flex-col overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {selectedId ? 'Edycja danych osoby autoryzującej' : 'Nowa osoba autoryzująca'}
                </h3>
                <p className="text-xs text-slate-500">
                  Pole oznaczone * jest wymagane do zapisania wpisu.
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
                <label htmlFor="adb-name" className="mb-1 block text-xs font-semibold text-slate-700">
                  Imię i nazwisko *
                </label>
                <input
                  id="adb-name"
                  type="text"
                  value={draft.imie_nazwisko}
                  onChange={(e) => setDraft({ ...draft, imie_nazwisko: e.target.value })}
                  placeholder="np. Jan Kowalski"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="adb-role" className="mb-1 block text-xs font-semibold text-slate-700">
                  Stanowisko / Funkcja
                </label>
                <input
                  id="adb-role"
                  type="text"
                  value={draft.stanowisko}
                  onChange={(e) => setDraft({ ...draft, stanowisko: e.target.value })}
                  placeholder="np. Kierownik Działu Ofertowania"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adb-phone" className="mb-1 block text-xs font-semibold text-slate-700">
                  Telefon służbowy
                </label>
                <input
                  id="adb-phone"
                  type="text"
                  value={draft.telefon}
                  onChange={(e) => setDraft({ ...draft, telefon: e.target.value })}
                  placeholder="np. (22) 543 72 31"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adb-email" className="mb-1 block text-xs font-semibold text-slate-700">
                  E-mail służbowy
                </label>
                <input
                  id="adb-email"
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                  placeholder="np. jkowalski@grupaenco.pl"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="adb-notes" className="mb-1 block text-xs font-semibold text-slate-700">
                  Notatki (opcjonalnie)
                </label>
                <textarea
                  id="adb-notes"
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
              Osób w bazie: <strong className="font-mono text-slate-800">{authorizers.length}</strong>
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
