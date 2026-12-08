/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import { AuthorizerRecord, StationItem, UnifiedOffer } from '../../../domain/types';
import { computeBruttoStringFromNetto, computeOfferTotals, formatPLN } from '../../../domain/pricing';
import EditableSelect from '../../common/EditableSelect';

interface CommercialPricingSectionProps {
  offer: UnifiedOffer;
  station: StationItem;
  constants: ConstantLists;
  authorizers: AuthorizerRecord[];
  onAddConstant: (listKey: keyof ConstantLists, val: string) => void;
  onChangeOffer: (next: UnifiedOffer) => void;
  onChangeStation: (next: StationItem) => void;
  onApplyAuthorizerToOffer: (authorizer: AuthorizerRecord) => void;
  onSaveAuthorizerFromOffer: () => void;
  onApplyPreparerToOffer: (preparer: AuthorizerRecord) => void;
  onSavePreparerFromOffer: () => void;
  onOpenAuthorizersDatabase: () => void;
}

export default function CommercialPricingSection({
  offer,
  station,
  constants,
  authorizers,
  onAddConstant,
  onChangeOffer,
  onChangeStation,
  onApplyAuthorizerToOffer,
  onSaveAuthorizerFromOffer,
  onApplyPreparerToOffer,
  onSavePreparerFromOffer,
  onOpenAuthorizersDatabase,
}: CommercialPricingSectionProps) {
  const showAuthorizer = offer.pokaz_autoryzacje !== false;
  const showPreparer = offer.pokaz_przygotowal !== false;
  const totals = computeOfferTotals(offer.stations);

  return (
    <div className="space-y-6">
      {/* Station Pricing & Total Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Cena pozycji: {station.post_temat}
          </h3>
          <div className="text-xs text-slate-500">
            Łącznie w ofercie:{' '}
            <span className="font-mono font-bold text-[#004a99] tabular-nums">
              {formatPLN(totals.totalNetto)} netto
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="st-cena-netto" className="mb-1 block text-xs font-semibold text-slate-700">
              Cena jednostkowa pozycji NETTO [PLN]
            </label>
            <input
              id="st-cena-netto"
              type="text"
              value={station.cena.cena_netto}
              onChange={(e) => {
                const raw = e.target.value;
                onChangeStation({
                  ...station,
                  cena: {
                    ...station.cena,
                    cena_netto: raw,
                    cena_brutto: computeBruttoStringFromNetto(raw),
                  },
                });
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-[#004a99] tabular-nums focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="st-cena-brutto" className="mb-1 block text-xs font-semibold text-slate-700">
              Cena BRUTTO (+23% VAT) [PLN]
            </label>
            <input
              id="st-cena-brutto"
              type="text"
              value={station.cena.cena_brutto}
              onChange={(e) =>
                onChangeStation({
                  ...station,
                  cena: { ...station.cena, cena_brutto: e.target.value },
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
            />
          </div>
          <EditableSelect
            label="Etykieta ceny przy pozycji"
            value={station.cena.etykieta_ceny || ''}
            onChange={(val) =>
              onChangeStation({ ...station, cena: { ...station.cena, etykieta_ceny: val } })
            }
            listKey="etykiety_ceny_pozycji"
            constants={constants}
            onAddConstant={onAddConstant}
          />
          <EditableSelect
            label="Dopisek / opis ceny pozycji"
            value={station.cena.opis_ceny || ''}
            onChange={(val) =>
              onChangeStation({ ...station, cena: { ...station.cena, opis_ceny: val } })
            }
            listKey="opisy_ceny_pozycji"
            constants={constants}
            onAddConstant={onAddConstant}
          />
        </div>
      </section>

      {/* Commercial Terms */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h3 className="border-b border-slate-100 pb-3 text-sm font-bold text-slate-900">
          Ogólne Warunki Handlowe (OWH)
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="owh-termin" className="mb-1 block text-xs font-semibold text-slate-700">
              Termin dostawy
            </label>
            <input
              id="owh-termin"
              type="text"
              value={offer.termin_dostawy}
              onChange={(e) => onChangeOffer({ ...offer, termin_dostawy: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="owh-warunki" className="mb-1 block text-xs font-semibold text-slate-700">
              Warunki dostawy
            </label>
            <input
              id="owh-warunki"
              type="text"
              value={offer.warunki_dostawy}
              onChange={(e) => onChangeOffer({ ...offer, warunki_dostawy: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="owh-gwar" className="mb-1 block text-xs font-semibold text-slate-700">
              Warunki gwarancji
            </label>
            <input
              id="owh-gwar"
              type="text"
              value={offer.warunki_gwarancji}
              onChange={(e) => onChangeOffer({ ...offer, warunki_gwarancji: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="owh-plat" className="mb-1 block text-xs font-semibold text-slate-700">
              Warunki płatności
            </label>
            <input
              id="owh-plat"
              type="text"
              value={offer.warunki_platnosci}
              onChange={(e) => onChangeOffer({ ...offer, warunki_platnosci: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="owh-wazn" className="mb-1 block text-xs font-semibold text-slate-700">
              Ważność oferty
            </label>
            <input
              id="owh-wazn"
              type="text"
              value={offer.waznosc_oferty}
              onChange={(e) => onChangeOffer({ ...offer, waznosc_oferty: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="owh-etyk" className="mb-1 block text-xs font-semibold text-slate-700">
              Etykieta podsumowania końcowego
            </label>
            <input
              id="owh-etyk"
              type="text"
              value={offer.cena_netto_etykieta || ''}
              placeholder="Domyślnie: ŁĄCZNA WARTOŚĆ OFERTY NETTO:"
              onChange={(e) => onChangeOffer({ ...offer, cena_netto_etykieta: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="owh-uwagi" className="mb-1 block text-xs font-semibold text-slate-700">
              Dodatkowe uwagi handlowe (opcjonalnie)
            </label>
            <textarea
              id="owh-uwagi"
              rows={2}
              value={offer.uwagi_handlowe || ''}
              onChange={(e) => onChangeOffer({ ...offer, uwagi_handlowe: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Authorization & Preparation */}
      <section className="@container rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Autoryzacja i przygotowanie oferty (ENCO)
            </h3>
            <p className="text-xs text-slate-500">
              Włącz lub wyłącz niezależnie osobę autoryzującą i przygotowującą ofertę na końcu dokumentu.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuthorizersDatabase}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#004a99]" />
            <span>Baza osób ({authorizers.length})</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 @[760px]:grid-cols-2">
          {/* Ofertę autoryzował */}
          <div
            data-testid="commercial-authorizer-card"
            className={`rounded-xl border p-4 space-y-3 transition-colors ${
              showAuthorizer
                ? 'border-slate-200 bg-slate-50/40'
                : 'border-slate-200 bg-slate-100/60 opacity-80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900">Ofertę autoryzował</span>
                <button
                  type="button"
                  data-testid="toggle-authorizer-commercial"
                  aria-pressed={showAuthorizer}
                  onClick={() =>
                    onChangeOffer({ ...offer, pokaz_autoryzacje: !showAuthorizer })
                  }
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                    showAuthorizer
                      ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                      : 'border-slate-300 bg-white text-slate-500'
                  }`}
                >
                  {showAuthorizer ? 'TAK' : 'NIE'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {authorizers.length > 0 && (
                  <select
                    aria-label="Wybierz osobę autoryzującą z bazy"
                    value=""
                    onChange={(e) => {
                      const found = authorizers.find((a) => a.id === e.target.value);
                      if (found) onApplyAuthorizerToOffer(found);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-[#004a99] focus:outline-none max-w-[180px]"
                  >
                    <option value="">Wstaw z bazy...</option>
                    {authorizers.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.imie_nazwisko}{a.stanowisko ? ` (${a.stanowisko})` : ''}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={onSaveAuthorizerFromOffer}
                  title="Zapisz osobę autoryzującą w bazie"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <UserPlus className="h-3.5 w-3.5 text-[#004a99]" />
                  <span>Zapisz</span>
                </button>
              </div>
            </div>

            {showAuthorizer ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="auth-osoba" className="mb-1 block text-xs font-semibold text-slate-700">
                    Imię i nazwisko
                  </label>
                  <input
                    id="auth-osoba"
                    type="text"
                    value={offer.osoba_zatwierdzajaca}
                    onChange={(e) =>
                      onChangeOffer({ ...offer, osoba_zatwierdzajaca: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="auth-stan" className="mb-1 block text-xs font-semibold text-slate-700">
                    Stanowisko (opcjonalnie)
                  </label>
                  <input
                    id="auth-stan"
                    type="text"
                    value={offer.osoba_zatwierdzajaca_stanowisko || ''}
                    onChange={(e) =>
                      onChangeOffer({ ...offer, osoba_zatwierdzajaca_stanowisko: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="auth-tel" className="mb-1 block text-xs font-semibold text-slate-700">
                    Telefon służbowy
                  </label>
                  <input
                    id="auth-tel"
                    type="text"
                    value={offer.osoba_zatwierdzajaca_telefon}
                    onChange={(e) =>
                      onChangeOffer({ ...offer, osoba_zatwierdzajaca_telefon: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold text-slate-700">
                    E-mail służbowy
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    value={offer.osoba_zatwierdzajaca_email}
                    onChange={(e) =>
                      onChangeOffer({ ...offer, osoba_zatwierdzajaca_email: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Sekcja „Ofertę autoryzował” jest wyłączona i nie pojawi się w dokumencie.
              </p>
            )}
          </div>

          {/* Ofertę przygotował */}
          <div
            data-testid="commercial-preparer-card"
            className={`rounded-xl border p-4 space-y-3 transition-colors ${
              showPreparer
                ? 'border-slate-200 bg-slate-50/40'
                : 'border-slate-200 bg-slate-100/60 opacity-80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900">Ofertę przygotował</span>
                <button
                  type="button"
                  data-testid="toggle-preparer-commercial"
                  aria-pressed={showPreparer}
                  onClick={() =>
                    onChangeOffer({ ...offer, pokaz_przygotowal: !showPreparer })
                  }
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                    showPreparer
                      ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                      : 'border-slate-300 bg-white text-slate-500'
                  }`}
                >
                  {showPreparer ? 'TAK' : 'NIE'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {authorizers.length > 0 && (
                  <select
                    aria-label="Wybierz osobę przygotowującą z bazy"
                    value=""
                    onChange={(e) => {
                      const found = authorizers.find((a) => a.id === e.target.value);
                      if (found) onApplyPreparerToOffer(found);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-[#004a99] focus:outline-none max-w-[180px]"
                  >
                    <option value="">Wstaw z bazy...</option>
                    {authorizers.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.imie_nazwisko}{a.stanowisko ? ` (${a.stanowisko})` : ''}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={onSavePreparerFromOffer}
                  title="Zapisz osobę przygotowującą w bazie"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <UserPlus className="h-3.5 w-3.5 text-[#004a99]" />
                  <span>Zapisz</span>
                </button>
              </div>
            </div>

            {showPreparer ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="prep-osoba" className="mb-1 block text-xs font-semibold text-slate-700">
                    Imię i nazwisko
                  </label>
                  <input
                    id="prep-osoba"
                    type="text"
                    value={offer.osoba_przygotowujaca || ''}
                    onChange={(e) =>
                      onChangeOffer({ ...offer, osoba_przygotowujaca: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="prep-stan" className="mb-1 block text-xs font-semibold text-slate-700">
                    Stanowisko (opcjonalnie)
                  </label>
                  <input
                    id="prep-stan"
                    type="text"
                    value={offer.osoba_przygotowujaca_stanowisko || ''}
                    onChange={(e) =>
                      onChangeOffer({ ...offer, osoba_przygotowujaca_stanowisko: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="prep-tel" className="mb-1 block text-xs font-semibold text-slate-700">
                    Telefon służbowy
                  </label>
                  <input
                    id="prep-tel"
                    type="text"
                    value={offer.osoba_przygotowujaca_telefon || ''}
                    onChange={(e) =>
                      onChangeOffer({ ...offer, osoba_przygotowujaca_telefon: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prep-email" className="mb-1 block text-xs font-semibold text-slate-700">
                    E-mail służbowy
                  </label>
                  <input
                    id="prep-email"
                    type="email"
                    value={offer.osoba_przygotowujaca_email || ''}
                    onChange={(e) =>
                      onChangeOffer({ ...offer, osoba_przygotowujaca_email: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Sekcja „Ofertę przygotował” jest wyłączona i nie pojawi się w dokumencie.
              </p>
            )}
          </div>
        </div>

        {!showAuthorizer && !showPreparer && (
          <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800">
            Obie opcje podpisu są wyłączone — blok autoryzacji i podpisów zostanie całkowicie pominięty na końcu dokumentu oraz w eksporcie PDF/DOCX.
          </p>
        )}
      </section>
    </div>
  );
}
