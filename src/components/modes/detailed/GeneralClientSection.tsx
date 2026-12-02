/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Sparkles, BookmarkPlus } from 'lucide-react';
import { UnifiedOffer } from '../../../domain/types';
import { buildDefaultOfferSubjectLine } from '../../../domain/documentGenerator';

interface GeneralClientSectionProps {
  offer: UnifiedOffer;
  onChangeOffer: (next: UnifiedOffer) => void;
  onSaveAsTemplate: () => void;
  onAiEnhance?: (text: string, context: string, apply: (val: string) => void) => void;
}

export default function GeneralClientSection({
  offer,
  onChangeOffer,
  onSaveAsTemplate,
  onAiEnhance,
}: GeneralClientSectionProps) {
  return (
    <div className="space-y-6">
      {/* Offer identification */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">Dane ogólne oferty</h3>
          <button
            type="button"
            onClick={onSaveAsTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-[#004a99]" />
            <span>Zapisz jako szablon ENCO</span>
          </button>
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
        </div>
      </section>

      {/* Client & Investment */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="border-b border-slate-100 pb-3 text-sm font-bold text-slate-900">
          Dane Zamawiającego i Inwestycji
        </h3>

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
