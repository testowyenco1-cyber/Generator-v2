/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useId, useRef, useState } from 'react';
import { ListPlus, Plus, Trash2 } from 'lucide-react';
import { ConstantLists } from '../../../domain/constants';
import { makeId } from '../../../domain/migration';
import {
  addCustomScopeItem,
  removeCustomScopeItem,
  splitScopeCustomAndStandard,
  updateCustomScopeItem,
} from '../../../domain/tableHelpers';
import { StationItem } from '../../../domain/types';

type ScopeFieldKey = 'dodatkowe_elementy' | 'dostawa_nie_obejmuje';

interface CustomDeliveryPointsSectionProps {
  station: StationItem;
  stationLabel: string;
  constants: ConstantLists;
  onChangeStation: (next: StationItem) => void;
  onOpenDetailedStation: (stationId: string) => void;
}

export default function CustomDeliveryPointsSection({
  station,
  stationLabel,
  constants,
  onChangeStation,
  onOpenDetailedStation,
}: CustomDeliveryPointsSectionProps) {
  const uid = useId();
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (!pendingFocusId) return;
    const el = inputRefs.current[pendingFocusId];
    if (el) {
      el.focus();
      setPendingFocusId(null);
    }
  }, [pendingFocusId, station.dodatkowe_elementy, station.dostawa_nie_obejmuje]);

  const handleAddCustom = (field: ScopeFieldKey) => {
    const prefix = field === 'dodatkowe_elementy' ? 'ext' : 'exc';
    const newId = makeId(prefix);
    onChangeStation({
      ...station,
      [field]: addCustomScopeItem(station[field], newId, '', prefix),
    });
    setPendingFocusId(newId);
  };

  const renderColumn = (
    field: ScopeFieldKey,
    title: string,
    placeholder: string,
    emptyText: string
  ) => {
    const prefix = field === 'dodatkowe_elementy' ? 'ext' : 'exc';
    const { customItems, standardCount } = splitScopeCustomAndStandard(
      station[field],
      constants[field],
      prefix
    );

    return (
      <div
        data-testid={`table-custom-scope-${station.id}-${field}`}
        className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
          <div className="min-w-0">
            <h5 className="text-xs font-bold text-slate-800">{title}</h5>
            {standardCount > 0 && (
              <p className="text-[11px] text-slate-500">
                Standardowe punkty w podglądzie dokumentu: {standardCount}{' '}
                <button
                  type="button"
                  onClick={() => onOpenDetailedStation(station.id)}
                  className="font-semibold text-[#004a99] hover:underline"
                >
                  (edytuj w Trybie 2)
                </button>
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label={`Dodaj niestandardowy punkt: ${title} (${stationLabel})`}
            onClick={() => handleAddCustom(field)}
            className="inline-flex items-center gap-1 rounded-md border border-[#004a99]/30 bg-blue-50/70 px-2.5 py-1 text-xs font-semibold text-[#004a99] hover:bg-blue-100 transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Dodaj własny punkt</span>
          </button>
        </div>

        {customItems.length === 0 ? (
          <p className="py-1 text-xs italic text-slate-400">{emptyText}</p>
        ) : (
          <div className="space-y-1.5">
            {customItems.map((item, idx) => (
              <div key={item.id} className="flex items-center gap-1.5">
                <input
                  ref={(el) => {
                    inputRefs.current[item.id] = el;
                  }}
                  id={`${uid}-${item.id}`}
                  type="text"
                  aria-label={`${title} — własny punkt ${idx + 1} (${stationLabel})`}
                  value={item.tekst}
                  placeholder={placeholder}
                  onChange={(e) =>
                    onChangeStation({
                      ...station,
                      [field]: updateCustomScopeItem(
                        station[field],
                        item.id,
                        e.target.value,
                        prefix
                      ),
                    })
                  }
                  className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={`Usuń własny punkt ${idx + 1} (${title}, ${stationLabel})`}
                  title="Usuń punkt"
                  onClick={() =>
                    onChangeStation({
                      ...station,
                      [field]: removeCustomScopeItem(station[field], item.id, prefix),
                    })
                  }
                  className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        <ListPlus className="h-3.5 w-3.5 text-[#004a99]" />
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
          Dodatkowe wyposażenie — niestandardowe punkty dostawy
        </h4>
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {renderColumn(
          'dodatkowe_elementy',
          'Dostawa obejmuje (niestandardowe)',
          'Wpisz niestandardowy punkt objęty dostawą...',
          'Brak niestandardowych punktów w „Dostawa obejmuje”.'
        )}
        {renderColumn(
          'dostawa_nie_obejmuje',
          'Dostawa nie obejmuje (niestandardowe)',
          'Wpisz niestandardowy punkt wyłączony z dostawy...',
          'Brak niestandardowych punktów w „Dostawa nie obejmuje”.'
        )}
      </div>
    </section>
  );
}
