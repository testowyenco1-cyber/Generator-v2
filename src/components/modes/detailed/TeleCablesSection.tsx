/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Sparkles } from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import { StationItem } from '../../../domain/types';
import {
  applyTelemechanicsVariant,
  formatTelemechanicsDocumentText,
  resolveTelemechanicsVariant,
  TELEMECHANICS_VARIANTS,
} from '../../../domain/telemechanics';
import EditableSelect from '../../common/EditableSelect';

interface TeleCablesSectionProps {
  station: StationItem;
  constants: ConstantLists;
  onAddConstant: (listKey: keyof ConstantLists, val: string) => void;
  onChangeStation: (next: StationItem) => void;
  onAiEnhance?: (text: string, context: string, apply: (val: string) => void) => void;
}

export default function TeleCablesSection({
  station,
  constants,
  onAddConstant,
  onChangeStation,
  onAiEnhance,
}: TeleCablesSectionProps) {
  const tele = station.telemechanika;
  const kable = station.polaczenia_kablowe;
  const currentVariant = resolveTelemechanicsVariant(tele);

  const toggleChecklist = (
    field: 'dodatkowe_elementy' | 'dostawa_nie_obejmuje',
    item: string
  ) => {
    const current = station[field];
    const exists = current.selected.includes(item);
    onChangeStation({
      ...station,
      [field]: {
        ...current,
        selected: exists
          ? current.selected.filter((x) => x !== item)
          : [...current.selected, item],
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Telemechanics */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">05 — Telemechanika i telemetria</h3>
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={!station.pomin_telemechanike && tele.wlaczone}
                onChange={(e) =>
                  onChangeStation({
                    ...station,
                    pomin_telemechanike: !e.target.checked,
                    telemechanika: { ...tele, wlaczone: e.target.checked },
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
              />
              <span>Telemechanika włączona</span>
            </label>
          </div>
        </div>

        {!station.pomin_telemechanike && tele.wlaczone && (
          <div className="space-y-4">
            <div>
              <div className="mb-2 text-xs font-semibold text-slate-700">
                Wybierz opis telemechaniki do oferty
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {TELEMECHANICS_VARIANTS.map((variant) => {
                  const selected = currentVariant === variant;
                  return (
                    <label
                      key={variant}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 transition-colors ${
                        selected
                          ? 'border-[#004a99] bg-blue-50/50 text-[#004a99]'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`tele-variant-${station.id}`}
                        checked={selected}
                        onChange={() =>
                          onChangeStation({
                            ...station,
                            telemechanika: applyTelemechanicsVariant(tele, variant),
                          })
                        }
                        className="h-4 w-4 shrink-0 text-[#004a99]"
                      />
                      <span className="text-xs font-semibold leading-snug">
                        {variant === 'Własny opis' ? 'Własny opis (wpisz ręcznie)' : variant}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {currentVariant === 'Własny opis' && (
              <div>
                <label
                  htmlFor={`tele-custom-${station.id}`}
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Własny opis telemechaniki (do uzupełnienia ręcznie)
                </label>
                <input
                  id={`tele-custom-${station.id}`}
                  type="text"
                  value={tele.sterownik}
                  placeholder="np. Szafa telemechaniki - ze sterownikiem ... (wpisz treść do dokumentu)"
                  onChange={(e) =>
                    onChangeStation({
                      ...station,
                      telemechanika: {
                        ...tele,
                        wlaczone: true,
                        wariant: 'Własny opis',
                        sterownik: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                />
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Treść w dokumencie oferty
              </div>
              <div className="mt-1 text-sm font-medium text-slate-900">
                {formatTelemechanicsDocumentText(tele)}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="tele-sensory" className="text-xs font-semibold text-slate-700">
                  Dodatkowe uwagi / sensory (opcjonalnie)
                </label>
                {onAiEnhance && tele.sensory?.trim() && (
                  <button
                    type="button"
                    onClick={() =>
                      onAiEnhance(tele.sensory, 'Opis telemechaniki i sensorów telemetrycznych', (val) =>
                        onChangeStation({
                          ...station,
                          telemechanika: { ...tele, sensory: val },
                        })
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#004a99] hover:underline"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Ulepsz z AI</span>
                  </button>
                )}
              </div>
              <textarea
                id="tele-sensory"
                rows={2}
                value={tele.sensory}
                placeholder="Opcjonalnie — pozostaw puste, aby w ofercie pojawił się wyłącznie wybrany wariant powyżej."
                onChange={(e) =>
                  onChangeStation({
                    ...station,
                    telemechanika: { ...tele, sensory: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm placeholder:text-slate-400"
              />
            </div>
          </div>
        )}
      </section>

      {/* Cable bridges */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">06 — Mosty i połączenia kablowe</h3>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={station.pomin_polaczenia_kablowe}
              onChange={(e) =>
                onChangeStation({ ...station, pomin_polaczenia_kablowe: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
            />
            <span>Pomiń sekcję mostów kablowych</span>
          </label>
        </div>

        {!station.pomin_polaczenia_kablowe && (
          <div className="space-y-4">
            <EditableSelect
              label="Most kablowy SN"
              value={kable.most_sn}
              onChange={(val) =>
                onChangeStation({
                  ...station,
                  polaczenia_kablowe: { ...kable, most_sn: val },
                })
              }
              listKey="typy_polaczen_kablowych"
              constants={constants}
              onAddConstant={onAddConstant}
            />
            <EditableSelect
              label="Most kablowy nN"
              value={kable.most_nn}
              onChange={(val) =>
                onChangeStation({
                  ...station,
                  polaczenia_kablowe: { ...kable, most_nn: val },
                })
              }
              listKey="typy_polaczen_kablowych"
              constants={constants}
              onAddConstant={onAddConstant}
            />
            <div>
              <label htmlFor="kabel-inne" className="mb-1 block text-xs font-semibold text-slate-700">
                Dodatkowe połączenia i osprzęt (każdy punkt w nowej linii)
              </label>
              <textarea
                id="kabel-inne"
                rows={2}
                value={kable.inne}
                onChange={(e) =>
                  onChangeStation({
                    ...station,
                    polaczenia_kablowe: { ...kable, inne: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}
      </section>

      {/* Scope: Included Extras & Exclusions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
            07 — Elementy dodatkowe (w zakresie)
          </h3>
          <div className="space-y-2">
            {constants.dodatkowe_elementy.map((item) => (
              <label key={item} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={station.dodatkowe_elementy.selected.includes(item)}
                  onChange={() => toggleChecklist('dodatkowe_elementy', item)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
                />
                <span>{item}</span>
              </label>
            ))}
          </div>
          <div>
            <label htmlFor="ext-custom" className="mb-1 block text-xs font-semibold text-slate-700">
              Dodatkowy opis własny
            </label>
            <textarea
              id="ext-custom"
              rows={2}
              value={station.dodatkowe_elementy.custom}
              onChange={(e) =>
                onChangeStation({
                  ...station,
                  dodatkowe_elementy: { ...station.dodatkowe_elementy, custom: e.target.value },
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
            Zakres wyłączony z dostawy
          </h3>
          <div className="space-y-2">
            {constants.dostawa_nie_obejmuje.map((item) => (
              <label key={item} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={station.dostawa_nie_obejmuje.selected.includes(item)}
                  onChange={() => toggleChecklist('dostawa_nie_obejmuje', item)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
                />
                <span>{item}</span>
              </label>
            ))}
          </div>
          <div>
            <label htmlFor="exc-custom" className="mb-1 block text-xs font-semibold text-slate-700">
              Własne wyłączenie z dostawy
            </label>
            <textarea
              id="exc-custom"
              rows={2}
              value={station.dostawa_nie_obejmuje.custom}
              onChange={(e) =>
                onChangeStation({
                  ...station,
                  dostawa_nie_obejmuje: { ...station.dostawa_nie_obejmuje, custom: e.target.value },
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
        </section>
      </div>
    </div>
  );
}
