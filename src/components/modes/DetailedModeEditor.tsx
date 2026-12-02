/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { ConstantLists } from '../../domain/constants';
import { StationItem, UnifiedOffer } from '../../domain/types';
import { createDefaultStation, makeId } from '../../domain/migration';
import { useDialog } from '../ui/DialogProvider';
import GeneralClientSection from './detailed/GeneralClientSection';
import BuildingSection from './detailed/BuildingSection';
import MvSwitchgearSection from './detailed/MvSwitchgearSection';
import LvSwitchgearSection from './detailed/LvSwitchgearSection';
import TeleCablesSection from './detailed/TeleCablesSection';
import CommercialPricingSection from './detailed/CommercialPricingSection';

interface DetailedModeEditorProps {
  offer: UnifiedOffer;
  activeStationId: string;
  onSelectStation: (stationId: string) => void;
  constants: ConstantLists;
  onAddConstant: (listKey: keyof ConstantLists, val: string) => void;
  onChangeOffer: (next: UnifiedOffer) => void;
  onSaveAsTemplate: () => void;
  onAiEnhance?: (text: string, context: string, apply: (val: string) => void) => void;
}

type DetailedTab = 'general' | 'building' | 'sn' | 'nn' | 'tele' | 'commercial';

export default function DetailedModeEditor({
  offer,
  activeStationId,
  onSelectStation,
  constants,
  onAddConstant,
  onChangeOffer,
  onSaveAsTemplate,
  onAiEnhance,
}: DetailedModeEditorProps) {
  const [activeTab, setActiveTab] = useState<DetailedTab>('building');
  const { confirm, toast } = useDialog();

  const stations = offer.stations || [];
  const activeStation = stations.find((s) => s.id === activeStationId) || stations[0];

  const handleStationChange = (updated: StationItem) => {
    const nextStations = stations.map((s) => (s.id === updated.id ? updated : s));
    onChangeOffer({
      ...offer,
      stations: nextStations,
    });
  };

  const handleAddStation = () => {
    const newSt = createDefaultStation(offer.offer_type, stations.length);
    onChangeOffer({
      ...offer,
      stations: [...stations, newSt],
    });
    onSelectStation(newSt.id);
    toast(`Dodano pozycję "${newSt.post_temat}".`, 'success');
  };

  const handleCloneStation = () => {
    if (!activeStation) return;
    const clone: StationItem = JSON.parse(JSON.stringify(activeStation));
    clone.id = makeId('stacja');
    clone.post_temat = `${activeStation.post_temat} (kopia)`;
    const idx = stations.findIndex((s) => s.id === activeStation.id);
    const next = [...stations];
    next.splice(idx + 1, 0, clone);
    onChangeOffer({ ...offer, stations: next });
    onSelectStation(clone.id);
    toast(`Powielono pozycję "${activeStation.post_temat}".`, 'info');
  };

  const handleDeleteStation = async () => {
    if (!activeStation) return;
    if (stations.length <= 1) {
      toast('Oferta musi posiadać co najmniej jedną pozycję.', 'error');
      return;
    }
    const ok = await confirm({
      title: 'Usuń pozycję',
      message: `Czy na pewno usunąć "${activeStation.post_temat}"?`,
      danger: true,
      confirmLabel: 'Usuń',
    });
    if (!ok) return;
    const next = stations.filter((s) => s.id !== activeStation.id);
    onChangeOffer({
      ...offer,
      stations: next,
    });
    onSelectStation(next[0].id);
  };

  const tabs: Array<{ id: DetailedTab; label: string }> = [
    { id: 'general', label: 'Klient i Oferta' },
    { id: 'building', label: 'Obudowa' },
    { id: 'sn', label: 'Rozdzielnica SN' },
    { id: 'nn', label: 'Rozdzielnica nN / Pomiar' },
    { id: 'tele', label: 'Telemechanika i Zakres' },
    { id: 'commercial', label: 'Ceny i Warunki OWH' },
  ];

  return (
    <div className="space-y-4">
      {/* Station Switcher Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {stations.map((st, idx) => {
              const selected = st.id === activeStation?.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectStation(st.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    selected
                      ? 'border-[#004a99] bg-[#004a99] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {idx + 1}. {st.post_temat || `Stacja ${idx + 1}`}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleAddStation}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-[#004a99] hover:text-[#004a99] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Dodaj pozycję</span>
            </button>
          </div>

          {activeStation && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCloneStation}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Kopiuj pozycję</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteStation}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Usuń</span>
              </button>
            </div>
          )}
        </div>

        {/* Section Sub-Tabs */}
        <div className="mt-3 flex flex-wrap gap-1 border-t border-slate-100 pt-3" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active Section Form */}
      {activeTab === 'general' && (
        <GeneralClientSection
          offer={offer}
          onChangeOffer={onChangeOffer}
          onSaveAsTemplate={onSaveAsTemplate}
          onAiEnhance={onAiEnhance}
        />
      )}
      {activeTab === 'building' && activeStation && (
        <BuildingSection
          station={activeStation}
          constants={constants}
          onAddConstant={onAddConstant}
          onChangeStation={handleStationChange}
        />
      )}
      {activeTab === 'sn' && activeStation && (
        <MvSwitchgearSection
          station={activeStation}
          constants={constants}
          onAddConstant={onAddConstant}
          onChangeStation={handleStationChange}
          onAiEnhance={onAiEnhance}
        />
      )}
      {activeTab === 'nn' && activeStation && (
        <LvSwitchgearSection
          station={activeStation}
          constants={constants}
          onAddConstant={onAddConstant}
          onChangeStation={handleStationChange}
          onAiEnhance={onAiEnhance}
        />
      )}
      {activeTab === 'tele' && activeStation && (
        <TeleCablesSection
          station={activeStation}
          constants={constants}
          onAddConstant={onAddConstant}
          onChangeStation={handleStationChange}
          onAiEnhance={onAiEnhance}
        />
      )}
      {activeTab === 'commercial' && activeStation && (
        <CommercialPricingSection
          offer={offer}
          station={activeStation}
          constants={constants}
          onAddConstant={onAddConstant}
          onChangeOffer={onChangeOffer}
          onChangeStation={handleStationChange}
        />
      )}
    </div>
  );
}
