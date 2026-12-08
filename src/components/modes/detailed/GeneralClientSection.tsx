/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Sparkles, BookmarkPlus, ShieldCheck, Star, Users, UserPlus } from 'lucide-react';
import { AuthorizerRecord, ClientRecord, UnifiedOffer } from '../../../domain/types';
import { buildDefaultOfferSubjectLine } from '../../../domain/documentGenerator';

interface GeneralClientSectionProps {
  offer: UnifiedOffer;
  clients: ClientRecord[];
  authorizers: AuthorizerRecord[];
  onChangeOffer: (next: UnifiedOffer) => void;
  onSaveAsTemplate: () => void;
  onOpenSaveFavoriteModal: () => void;
  onApplyClientToOffer: (client: ClientRecord) => void;
  onSaveClientFromOffer: () => void;
  onOpenClientsDatabase: () => void;
  onApplyAuthorizerToOffer: (authorizer: AuthorizerRecord) => void;
  onApplyPreparerToOffer: (preparer: AuthorizerRecord) => void;
  onOpenAuthorizersDatabase: () => void;
  onAiEnhance?: (text: string, context: string, apply: (val: string) => void) => void;
}

export default function GeneralClientSection({
  offer,
  clients,
  authorizers,
  onChangeOffer,
  onSaveAsTemplate,
  onOpenSaveFavoriteModal,
  onApplyClientToOffer,
  onSaveClientFromOffer,
  onOpenClientsDatabase,
  onApplyAuthorizerToOffer,
  onApplyPreparerToOffer,
  onOpenAuthorizersDatabase,
  onAiEnhance,
}: GeneralClientSectionProps) {
  const showAuthorizer = offer.pokaz_autoryzacje !== false;
  const showPreparer = offer.pokaz_przygotowal !== false;
  return (
    <div className="space-y-6">
      {/* Offer identification */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">Dane ogólne oferty</h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenSaveFavoriteModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#004a99]/30 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-[#004a99] hover:bg-blue-100 transition-colors"
            >
              <Star className="h-3.5 w-3.5" />
              <span>Zapisz ulubioną</span>
            </button>
            <button
              type="button"
              onClick={onSaveAsTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <BookmarkPlus className="h-3.5 w-3.5 text-[#004a99]" />
              <span>Zapisz jako szablon ENCO</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          <div>
            <label htmlFor="gen-numer" className="mb-1 block text-xs font-semibold text-slate-700">
              Numer oferty (L. Dz.)
            </label>
            <input
              id="gen-numer"
              type="text"
              value={offer.numer_oferty}
              onChange={(e) => onChangeOffer({ ...offer, numer_oferty: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="gen-data" className="mb-1 block text-xs font-semibold text-slate-700">
              Data wystawienia
            </label>
            <input
              id="gen-data"
              type="text"
              value={offer.data_oferty}
              onChange={(e) => onChangeOffer({ ...offer, data_oferty: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="gen-wersja" className="mb-1 block text-xs font-semibold text-slate-700">
              Wersja oferty
            </label>
            <input
              id="gen-wersja"
              type="text"
              value={offer.wersja || '01'}
              onChange={(e) => onChangeOffer({ ...offer, wersja: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="gen-tytul" className="mb-1 block text-xs font-semibold text-slate-700">
              Nagłówek dokumentu
            </label>
            <input
              id="gen-tytul"
              type="text"
              value={offer.tytul_oferty}
              onChange={(e) => onChangeOffer({ ...offer, tytul_oferty: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="gen-dot" className="mb-1 block text-xs font-semibold text-slate-700">
              Przedmiot oferty (linia „Dot.” — niezależna od nazw stacji)
            </label>
            <input
              id="gen-dot"
              type="text"
              value={
                offer.dot_tekst !== undefined
                  ? offer.dot_tekst
                  : buildDefaultOfferSubjectLine(offer)
              }
              placeholder="np. Dot. dostawy stacji transformatorowej do POST 7568 Ełk"
              onChange={(e) => onChangeOffer({ ...offer, dot_tekst: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="gen-wstep" className="text-xs font-semibold text-slate-700">
                Tekst wstępny oferty (opcjonalny)
              </label>
              {onAiEnhance && offer.wstep_tekst?.trim() && (
                <button
                  type="button"
                  onClick={() =>
                    onAiEnhance(offer.wstep_tekst || '', 'Wstęp oferty handlowej', (val) =>
                      onChangeOffer({ ...offer, wstep_tekst: val })
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#004a99] hover:underline"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Ulepsz styl z AI</span>
                </button>
              )}
            </div>
            <textarea
              id="gen-wstep"
              rows={2}
              value={offer.wstep_tekst || ''}
              placeholder="Pozostaw puste dla domyślnej formuły ENCO Sp. z o.o."
              onChange={(e) => onChangeOffer({ ...offer, wstep_tekst: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-800">
                Osoby na końcu oferty (ENCO)
              </div>
              <button
                type="button"
                onClick={onOpenAuthorizersDatabase}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#004a99]" />
                <span>Baza osób ({authorizers.length})</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {/* Authorizer compact */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-800">Ofertę autoryzował</span>
                    <button
                      type="button"
                      aria-label="Przełącz Ofertę autoryzował"
                      aria-pressed={showAuthorizer}
                      onClick={() =>
                        onChangeOffer({ ...offer, pokaz_autoryzacje: !showAuthorizer })
                      }
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                        showAuthorizer
                          ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                          : 'border-slate-300 bg-slate-100 text-slate-500'
                      }`}
                    >
                      {showAuthorizer ? 'TAK' : 'NIE'}
                    </button>
                  </div>
                  <div className="truncate text-[11px] text-slate-500 mt-0.5">
                    {showAuthorizer
                      ? offer.osoba_zatwierdzajaca || 'Nie wybrano'
                      : 'Wyłączono w tej ofercie'}
                  </div>
                </div>
                {showAuthorizer && authorizers.length > 0 && (
                  <select
                    aria-label="Wybierz osobę autoryzującą w danych ogólnych"
                    value={
                      authorizers.find(
                        (a) =>
                          a.imie_nazwisko.trim().toLowerCase() ===
                          (offer.osoba_zatwierdzajaca || '').trim().toLowerCase()
                      )?.id || ''
                    }
                    onChange={(e) => {
                      const found = authorizers.find((a) => a.id === e.target.value);
                      if (found) onApplyAuthorizerToOffer(found);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-[#004a99] focus:outline-none max-w-[180px]"
                  >
                    <option value="">Wybierz z bazy...</option>
                    {authorizers.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.imie_nazwisko}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Preparer compact */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-800">Ofertę przygotował</span>
                    <button
                      type="button"
                      aria-label="Przełącz Ofertę przygotował"
                      aria-pressed={showPreparer}
                      onClick={() =>
                        onChangeOffer({ ...offer, pokaz_przygotowal: !showPreparer })
                      }
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                        showPreparer
                          ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                          : 'border-slate-300 bg-slate-100 text-slate-500'
                      }`}
                    >
                      {showPreparer ? 'TAK' : 'NIE'}
                    </button>
                  </div>
                  <div className="truncate text-[11px] text-slate-500 mt-0.5">
                    {showPreparer
                      ? offer.osoba_przygotowujaca || 'Nie wybrano'
                      : 'Wyłączono w tej ofercie'}
                  </div>
                </div>
                {showPreparer && authorizers.length > 0 && (
                  <select
                    aria-label="Wybierz osobę przygotowującą w danych ogólnych"
                    value={
                      authorizers.find(
                        (a) =>
                          a.imie_nazwisko.trim().toLowerCase() ===
                          (offer.osoba_przygotowujaca || '').trim().toLowerCase()
                      )?.id || ''
                    }
                    onChange={(e) => {
                      const found = authorizers.find((a) => a.id === e.target.value);
                      if (found) onApplyPreparerToOffer(found);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-[#004a99] focus:outline-none max-w-[180px]"
                  >
                    <option value="">Wybierz z bazy...</option>
                    {authorizers.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.imie_nazwisko}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Client & Investment */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Dane Zamawiającego i Inwestycji
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {clients.length > 0 && (
              <select
                aria-label="Wybierz klienta z bazy"
                value=""
                onChange={(e) => {
                  const found = clients.find((c) => c.id === e.target.value);
                  if (found) onApplyClientToOffer(found);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#004a99] focus:bg-white focus:outline-none max-w-[220px]"
              >
                <option value="">Wstaw z bazy klientów...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nazwa}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={onSaveClientFromOffer}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#004a99]" />
              <span>Zapisz w bazie</span>
            </button>
            <button
              type="button"
              onClick={onOpenClientsDatabase}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Users className="h-3.5 w-3.5 text-[#004a99]" />
              <span>Baza ({clients.length})</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="cli-nazwa" className="mb-1 block text-xs font-semibold text-slate-700">
              Nazwa firmy / Zamawiającego
            </label>
            <input
              id="cli-nazwa"
              type="text"
              value={offer.klient_nazwa}
              onChange={(e) => onChangeOffer({ ...offer, klient_nazwa: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cli-adres" className="mb-1 block text-xs font-semibold text-slate-700">
              Ulica i numer
            </label>
            <input
              id="cli-adres"
              type="text"
              value={offer.klient_adres}
              onChange={(e) => onChangeOffer({ ...offer, klient_adres: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cli-kod" className="mb-1 block text-xs font-semibold text-slate-700">
              Kod pocztowy i miejscowość
            </label>
            <input
              id="cli-kod"
              type="text"
              value={offer.klient_miejscowosc_kod}
              onChange={(e) => onChangeOffer({ ...offer, klient_miejscowosc_kod: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cli-osoba" className="mb-1 block text-xs font-semibold text-slate-700">
              Osoba kontaktowa
            </label>
            <input
              id="cli-osoba"
              type="text"
              value={offer.klient_osoba_kontaktowa}
              onChange={(e) => onChangeOffer({ ...offer, klient_osoba_kontaktowa: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cli-nip" className="mb-1 block text-xs font-semibold text-slate-700">
              NIP Zamawiającego (opcjonalnie)
            </label>
            <input
              id="cli-nip"
              type="text"
              value={offer.klient_nip || ''}
              onChange={(e) => onChangeOffer({ ...offer, klient_nip: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cli-tel" className="mb-1 block text-xs font-semibold text-slate-700">
              Telefon
            </label>
            <input
              id="cli-tel"
              type="text"
              value={offer.klient_telefon}
              onChange={(e) => onChangeOffer({ ...offer, klient_telefon: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cli-email" className="mb-1 block text-xs font-semibold text-slate-700">
              E-mail
            </label>
            <input
              id="cli-email"
              type="email"
              value={offer.klient_email}
              onChange={(e) => onChangeOffer({ ...offer, klient_email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="inv-nazwa" className="mb-1 block text-xs font-semibold text-slate-700">
              Nazwa inwestycji (opcjonalnie)
            </label>
            <input
              id="inv-nazwa"
              type="text"
              value={offer.inwestycja_nazwa || ''}
              onChange={(e) => onChangeOffer({ ...offer, inwestycja_nazwa: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="inv-lok" className="mb-1 block text-xs font-semibold text-slate-700">
              Lokalizacja inwestycji (opcjonalnie)
            </label>
            <input
              id="inv-lok"
              type="text"
              value={offer.inwestycja_lokalizacja || ''}
              onChange={(e) => onChangeOffer({ ...offer, inwestycja_lokalizacja: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
