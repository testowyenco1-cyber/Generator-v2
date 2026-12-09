/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  FileCode2,
  GripVertical,
  LayoutTemplate,
  ListOrdered,
  RotateCcw,
  Save,
  Sliders,
  X,
} from 'lucide-react';
import { ConstantLists } from '../domain/constants';
import { syncDocumentWithOffer } from '../domain/documentGenerator';
import {
  buildPreviewOfferForPattern,
  CLOSING_SECTION_LABELS,
  moveListItem,
  moveListItemDown,
  moveListItemUp,
  normalizeStationPatternRecord,
  STATION_SECTION_LABELS,
  validateStationPatternRecord,
} from '../domain/patterns';
import { computeBruttoStringFromNetto } from '../domain/pricing';
import { updateStationTelemechanics } from '../domain/telemechanics';
import {
  AuthorizerRecord,
  ClosingSectionOrderKey,
  DocumentFooterSettings,
  DocumentHeadingsConfig,
  DocumentStaticTextsConfig,
  PatternOfferDefaults,
  PatternStationType,
  StationItem,
  StationPatternRecord,
  StationPatternsStore,
  StationSectionOrderKey,
} from '../domain/types';
import { useDialog } from './ui/DialogProvider';
import BuildingSection from './modes/detailed/BuildingSection';
import MvSwitchgearSection from './modes/detailed/MvSwitchgearSection';
import LvSwitchgearSection from './modes/detailed/LvSwitchgearSection';
import TeleCablesSection from './modes/detailed/TeleCablesSection';
import A4PaginatorView from './document/A4PaginatorView';

interface PatternConfiguratorModalProps {
  patterns: StationPatternsStore;
  constants: ConstantLists;
  authorizers: AuthorizerRecord[];
  storagePath?: string;
  initialStationType?: PatternStationType;
  onAddConstant: (listKey: keyof ConstantLists, val: string) => void;
  onSavePattern: (
    stationType: PatternStationType,
    pattern: StationPatternRecord
  ) => Promise<StationPatternsStore>;
  onResetPattern: (stationType: PatternStationType) => Promise<StationPatternsStore>;
  onClose: () => void;
}

type ConfiguratorTab = 'station' | 'static' | 'headings' | 'footer' | 'preview';
type StationSubTab = 'general' | 'building' | 'sn' | 'nn' | 'tele';

const STATION_HEADING_KEY_MAP: Partial<Record<StationSectionOrderKey, keyof DocumentHeadingsConfig>> = {
  building: 'buildingTitle',
  sn: 'snTitle',
  nn: 'nnTitle',
  metering: 'meteringTitle',
  auxpower: 'auxpowerTitle',
  tele: 'teleTitle',
  cables: 'cablesTitle',
  extras: 'extrasTitle',
  exclusions: 'exclusionsTitle',
};

const CLOSING_HEADING_KEY_MAP: Record<ClosingSectionOrderKey, keyof DocumentHeadingsConfig> = {
  summary: 'summaryHeading',
  commercial_terms: 'commercialTermsHeading',
  authorization: 'authorizationHeading',
};

export default function PatternConfiguratorModal({
  patterns,
  constants,
  authorizers,
  storagePath,
  initialStationType = 'NZ',
  onAddConstant,
  onSavePattern,
  onResetPattern,
  onClose,
}: PatternConfiguratorModalProps) {
  const { confirm, toast } = useDialog();
  const [activeType, setActiveType] = useState<PatternStationType>(initialStationType);
  const [activeTab, setActiveTab] = useState<ConfiguratorTab>('station');
  const [stationSubTab, setStationSubTab] = useState<StationSubTab>('general');
  const [draft, setDraft] = useState<StationPatternRecord>(() =>
    JSON.parse(JSON.stringify(patterns[initialStationType]))
  );
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [previewScale, setPreviewScale] = useState<number | 'auto'>(0.62);
  const [previewPageCount, setPreviewPageCount] = useState<number>(1);
  const [draggingStationIdx, setDraggingStationIdx] = useState<number | null>(null);
  const [draggingClosingIdx, setDraggingClosingIdx] = useState<number | null>(null);

  const savedRecord = patterns[activeType];

  const isDirty = useMemo(() => {
    const normalizeCompare = (r: StationPatternRecord) =>
      JSON.stringify({
        stationType: r.stationType,
        stationDefaults: r.stationDefaults,
        offerDefaults: r.offerDefaults,
        documentConfig: r.documentConfig,
      });
    return normalizeCompare(draft) !== normalizeCompare(savedRecord);
  }, [draft, savedRecord]);

  useEffect(() => {
    setDraft(JSON.parse(JSON.stringify(patterns[activeType])));
  }, [patterns, activeType]);

  const handleRequestClose = async () => {
    if (isDirty) {
      const ok = await confirm({
        title: 'Niezapisane zmiany wzoru',
        message: `Masz niezapisane zmiany we wzorze ${activeType}. Czy zamknąć konfigurator bez zapisywania?`,
        danger: true,
        confirmLabel: 'Zamknij bez zapisu',
      });
      if (!ok) return;
    }
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        void handleRequestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDirty, activeType]);

  const handleSwitchStationType = async (nextType: PatternStationType) => {
    if (nextType === activeType) return;
    if (isDirty) {
      const ok = await confirm({
        title: `Przełączyć na wzór ${nextType}?`,
        message: `Masz niezapisane zmiany we wzorze ${activeType}. Przełączenie na ${nextType} odrzuci bieżące niezapisane zmiany dla ${activeType}.`,
        danger: true,
        confirmLabel: `Przejdź do ${nextType}`,
      });
      if (!ok) return;
    }
    setActiveType(nextType);
    setDraft(JSON.parse(JSON.stringify(patterns[nextType])));
  };

  const updateStationDefaults = (nextStation: StationItem) => {
    setDraft((prev) => ({
      ...prev,
      stationDefaults: {
        ...nextStation,
        offer_type:
          prev.stationType === 'BEK'
            ? 'stacja_bek'
            : prev.stationType === 'ZKSN'
            ? 'zksn'
            : 'stacja_nz',
        budynek: {
          ...nextStation.budynek,
          typ_budynku: prev.stationType,
        },
        budynki: (nextStation.budynki || [nextStation.budynek]).map((b, idx) =>
          idx === 0 ? { ...b, typ_budynku: prev.stationType } : b
        ),
      },
    }));
  };

  const updateOfferDefaults = (patch: Partial<PatternOfferDefaults>) => {
    setDraft((prev) => ({
      ...prev,
      offerDefaults: { ...prev.offerDefaults, ...patch },
    }));
  };

  const updateHeadings = (patch: Partial<DocumentHeadingsConfig>) => {
    setDraft((prev) => ({
      ...prev,
      documentConfig: {
        ...prev.documentConfig,
        headings: { ...prev.documentConfig.headings, ...patch },
      },
    }));
  };

  const updateStaticTexts = (patch: Partial<DocumentStaticTextsConfig>) => {
    setDraft((prev) => ({
      ...prev,
      documentConfig: {
        ...prev.documentConfig,
        staticTexts: { ...prev.documentConfig.staticTexts, ...patch },
      },
    }));
  };

  const updateFooter = (patch: Partial<DocumentFooterSettings>) => {
    setDraft((prev) => ({
      ...prev,
      documentConfig: {
        ...prev.documentConfig,
        footer: { ...prev.documentConfig.footer, ...patch },
      },
    }));
  };

  const setStationOrder = (nextOrder: StationSectionOrderKey[]) => {
    setDraft((prev) => ({
      ...prev,
      documentConfig: {
        ...prev.documentConfig,
        stationSectionOrder: nextOrder,
      },
    }));
  };

  const setClosingOrder = (nextOrder: ClosingSectionOrderKey[]) => {
    setDraft((prev) => ({
      ...prev,
      documentConfig: {
        ...prev.documentConfig,
        closingSectionOrder: nextOrder,
      },
    }));
  };

  const handleSave = async () => {
    const normalized = normalizeStationPatternRecord(draft, activeType);
    const check = validateStationPatternRecord(normalized);
    if ('error' in check) {
      toast(check.error, 'error');
      return;
    }
    setSaving(true);
    try {
      const updatedStore = await onSavePattern(activeType, normalized);
      setDraft(JSON.parse(JSON.stringify(updatedStore[activeType])));
    } catch (err: any) {
      toast(err?.message || `Nie udało się zapisać wzoru ${activeType}.`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreSaved = () => {
    setDraft(JSON.parse(JSON.stringify(patterns[activeType])));
    toast(`Przywrócono ostatnio zapisany wzór ${activeType}.`, 'info');
  };

  const handleResetToFactory = async () => {
    const otherTypes = (['NZ', 'BEK', 'ZKSN'] as const)
      .filter((t) => t !== activeType)
      .join(', ');
    const ok = await confirm({
      title: `Przywrócić wzór początkowy ${activeType}?`,
      message: `Wszystkie ustawienia domyślne stacji, nagłówki, kolejność sekcji i stopka dla typu ${activeType} zostaną przywrócone do stanu fabrycznego. Wzory dla ${otherTypes} oraz zapisane wcześniej oferty pozostaną bez zmian.`,
      danger: true,
      confirmLabel: 'Przywróć wzór początkowy',
    });
    if (!ok) return;
    setResetting(true);
    try {
      const updatedStore = await onResetPattern(activeType);
      setDraft(JSON.parse(JSON.stringify(updatedStore[activeType])));
    } catch (err: any) {
      toast(err?.message || 'Nie udało się przywrócić wzoru początkowego.', 'error');
    } finally {
      setResetting(false);
    }
  };

  const previewOffer = useMemo(
    () => syncDocumentWithOffer(buildPreviewOfferForPattern(draft)).offer,
    [draft]
  );

  // Compute dynamic section preview number map for station order card
  const sectionPreviewNumbers = useMemo(() => {
    let n = 1;
    const map: Partial<Record<StationSectionOrderKey, string>> = {};
    for (const key of draft.documentConfig.stationSectionOrder) {
      if (key === 'exclusions' || key === 'price') {
        map[key] = '—';
      } else {
        map[key] = String(n++).padStart(2, '0');
      }
    }
    return map;
  }, [draft.documentConfig.stationSectionOrder]);

  const f = draft.documentConfig.footer;
  const h = draft.documentConfig.headings;
  const tx = draft.documentConfig.staticTexts;
  const st = draft.stationDefaults;
  const od = draft.offerDefaults;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pattern-config-title"
    >
      <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <LayoutTemplate className="h-5 w-5 shrink-0 text-[#004a99]" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="pattern-config-title" className="text-base font-bold text-slate-900">
                  Konfigurator wzoru dokumentu — {activeType}
                </h2>
                {isDirty && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 whitespace-nowrap">
                    Niezapisane zmiany
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Centralny wzorzec dla nowych ofert i nowych pozycji {activeType}. Plik:{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-700">
                  {storagePath || 'data/bazy/wzory-dokumentu.json'}
                </code>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Independent NZ / BEK / ZKSN Switcher */}
            <div
              role="tablist"
              aria-label="Wybór typu stacji wzoru"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1"
            >
              {(['NZ', 'BEK', 'ZKSN'] as const).map((typeKey) => (
                <button
                  key={typeKey}
                  type="button"
                  role="tab"
                  aria-selected={activeType === typeKey}
                  data-testid={`pattern-switch-${typeKey}`}
                  onClick={() => void handleSwitchStationType(typeKey)}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    activeType === typeKey
                      ? 'bg-[#004a99] text-white shadow-sm'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  Wzór {typeKey}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-label="Zamknij konfigurator wzoru dokumentu"
              onClick={() => void handleRequestClose()}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 5 Primary Configurator Tabs */}
        <div
          role="tablist"
          aria-label="Sekcje konfiguratora wzoru dokumentu"
          className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-6 py-2.5"
        >
          {(
            [
              { id: 'station', label: 'Domyślna konfiguracja stacji', icon: Sliders },
              { id: 'static', label: 'Stałe elementy dokumentu', icon: FileCode2 },
              { id: 'headings', label: 'Nagłówki i kolejność sekcji', icon: ListOrdered },
              { id: 'footer', label: 'Stopka dokumentu', icon: LayoutTemplate },
              { id: 'preview', label: 'Podgląd wzoru', icon: Eye },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              data-testid={`pattern-tab-${id}`}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto bg-slate-50/40 p-6">
          {/* TAB 1: DOMYŚLNA KONFIGURACJA STACJI */}
          {activeTab === 'station' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
                <div className="flex flex-wrap gap-1.5" role="tablist">
                  {(
                    [
                      { id: 'general', label: 'Ogólne, OWH i Domyślna Oferta' },
                      { id: 'building', label: 'Obudowa / Budynek' },
                      { id: 'sn', label: 'Rozdzielnica SN' },
                      { id: 'nn', label: 'Rozdzielnica nN / Pomiar' },
                      { id: 'tele', label: 'Telemechanika, Mosty, Dostawa' },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      role="tab"
                      aria-selected={stationSubTab === sub.id}
                      onClick={() => setStationSubTab(sub.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        stationSubTab === sub.id
                          ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-500">
                  Dotyczy wyłącznie nowo tworzonych pozycji i ofert <strong>{activeType}</strong>
                </span>
              </div>

              {stationSubTab === 'general' && (
                <div className="space-y-5">
                  <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Domyślne parametry pozycji {activeType} i widoczność sekcji
                    </h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="pat-post-temat"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Domyślne oznaczenie stacji (pierwsza pozycja)
                        </label>
                        <input
                          id="pat-post-temat"
                          type="text"
                          value={st.post_temat}
                          onChange={(e) =>
                            updateStationDefaults({ ...st, post_temat: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pat-station-banner"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Własny nagłówek pozycji (opcjonalnie)
                        </label>
                        <input
                          id="pat-station-banner"
                          type="text"
                          value={st.naglowek_stacji_tekst || ''}
                          placeholder="Puste = automatycznie z nazwy stacji"
                          onChange={(e) =>
                            updateStationDefaults({
                              ...st,
                              naglowek_stacji_tekst: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pat-price-netto"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Domyślna cena netto pozycji [PLN]
                        </label>
                        <input
                          id="pat-price-netto"
                          type="text"
                          value={st.cena.cena_netto}
                          onChange={(e) =>
                            updateStationDefaults({
                              ...st,
                              cena: {
                                ...st.cena,
                                cena_netto: e.target.value,
                                cena_brutto: computeBruttoStringFromNetto(e.target.value),
                              },
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-700">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={st.pomin_budynek_stacji}
                          onChange={(e) =>
                            updateStationDefaults({
                              ...st,
                              pomin_budynek_stacji: e.target.checked,
                            })
                          }
                        />
                        <span>Domyślnie pomiń obudowę</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={st.pomin_rozdzielnice_SN}
                          onChange={(e) =>
                            updateStationDefaults({
                              ...st,
                              pomin_rozdzielnice_SN: e.target.checked,
                            })
                          }
                        />
                        <span>Domyślnie pomiń rozdzielnicę SN</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={st.pomin_rozdzielnice_NN}
                          onChange={(e) =>
                            updateStationDefaults({
                              ...st,
                              pomin_rozdzielnice_NN: e.target.checked,
                            })
                          }
                        />
                        <span>Domyślnie pomiń rozdzielnicę nN</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={st.pomin_tablice_licznikowa}
                          onChange={(e) =>
                            updateStationDefaults({
                              ...st,
                              pomin_tablice_licznikowa: e.target.checked,
                            })
                          }
                        />
                        <span>Domyślnie pomiń tablicę licznikową</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={st.pomin_telemechanike}
                          onChange={(e) =>
                            updateStationDefaults(
                              updateStationTelemechanics(
                                st,
                                { ...st.telemechanika, wlaczone: !e.target.checked },
                                e.target.checked
                              )
                            )
                          }
                        />
                        <span>Domyślnie pomiń telemechanikę</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={st.pomin_polaczenia_kablowe}
                          onChange={(e) =>
                            updateStationDefaults({
                              ...st,
                              pomin_polaczenia_kablowe: e.target.checked,
                            })
                          }
                        />
                        <span>Domyślnie pomiń połączenia kablowe</span>
                      </label>
                    </div>
                  </section>

                  <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Domyślne teksty oferty i Warunki Handlowe (OWH) dla nowej oferty {activeType}
                    </h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="pat-offer-title"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Domyślny tytuł oferty
                        </label>
                        <input
                          id="pat-offer-title"
                          type="text"
                          value={od.tytul_oferty}
                          onChange={(e) => updateOfferDefaults({ tytul_oferty: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pat-offer-dot"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Domyślny temat oferty (linia „Dot.”)
                        </label>
                        <input
                          id="pat-offer-dot"
                          type="text"
                          value={od.dot_tekst}
                          onChange={(e) => updateOfferDefaults({ dot_tekst: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <label
                          htmlFor="pat-termin"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Termin dostawy
                        </label>
                        <input
                          id="pat-termin"
                          type="text"
                          value={od.termin_dostawy}
                          onChange={(e) => updateOfferDefaults({ termin_dostawy: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pat-warunki-dostawy"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Warunki dostawy
                        </label>
                        <input
                          id="pat-warunki-dostawy"
                          type="text"
                          value={od.warunki_dostawy}
                          onChange={(e) =>
                            updateOfferDefaults({ warunki_dostawy: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pat-gwarancja"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Warunki gwarancji
                        </label>
                        <input
                          id="pat-gwarancja"
                          type="text"
                          value={od.warunki_gwarancji}
                          onChange={(e) =>
                            updateOfferDefaults({ warunki_gwarancji: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pat-platnosc"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Warunki płatności
                        </label>
                        <input
                          id="pat-platnosc"
                          type="text"
                          value={od.warunki_platnosci}
                          onChange={(e) =>
                            updateOfferDefaults({ warunki_platnosci: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pat-waznosc"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Ważność oferty
                        </label>
                        <input
                          id="pat-waznosc"
                          type="text"
                          value={od.waznosc_oferty}
                          onChange={(e) => updateOfferDefaults({ waznosc_oferty: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pat-uwagi"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Domyślne uwagi handlowe
                        </label>
                        <input
                          id="pat-uwagi"
                          type="text"
                          value={od.uwagi_handlowe}
                          onChange={(e) => updateOfferDefaults({ uwagi_handlowe: e.target.value })}
                          placeholder="opcjonalnie"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-4 space-y-4">
                      {/* Domyślna osoba autoryzująca */}
                      <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-800">
                              Domyślne „Ofertę autoryzował”
                            </span>
                            <button
                              type="button"
                              aria-label="Domyślnie pokazuj Ofertę autoryzował"
                              aria-pressed={od.pokaz_autoryzacje !== false}
                              onClick={() =>
                                updateOfferDefaults({
                                  pokaz_autoryzacje: od.pokaz_autoryzacje === false,
                                })
                              }
                              className={`rounded border px-2 py-0.5 text-[11px] font-bold ${
                                od.pokaz_autoryzacje !== false
                                  ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                                  : 'border-slate-300 bg-white text-slate-500'
                              }`}
                            >
                              {od.pokaz_autoryzacje !== false ? 'TAK' : 'NIE'}
                            </button>
                          </div>
                          {authorizers.length > 0 && (
                            <select
                              aria-label="Wstaw domyślną osobę autoryzującą z bazy"
                              value=""
                              onChange={(e) => {
                                const found = authorizers.find((a) => a.id === e.target.value);
                                if (!found) return;
                                updateOfferDefaults({
                                  pokaz_autoryzacje: true,
                                  osoba_zatwierdzajaca: found.imie_nazwisko,
                                  osoba_zatwierdzajaca_stanowisko: found.stanowisko || '',
                                  osoba_zatwierdzajaca_telefon: found.telefon || '',
                                  osoba_zatwierdzajaca_email: found.email || '',
                                });
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
                            >
                              <option value="">Wstaw z bazy osób...</option>
                              {authorizers.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.imie_nazwisko}{a.stanowisko ? ` (${a.stanowisko})` : ''}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <input
                            type="text"
                            aria-label="Imię i nazwisko osoby autoryzującej"
                            value={od.osoba_zatwierdzajaca}
                            placeholder="Imię i nazwisko"
                            onChange={(e) =>
                              updateOfferDefaults({ osoba_zatwierdzajaca: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                          />
                          <input
                            type="text"
                            aria-label="Stanowisko osoby autoryzującej"
                            value={od.osoba_zatwierdzajaca_stanowisko}
                            placeholder="Stanowisko"
                            onChange={(e) =>
                              updateOfferDefaults({
                                osoba_zatwierdzajaca_stanowisko: e.target.value,
                              })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                          />
                          <input
                            type="text"
                            aria-label="Telefon osoby autoryzującej"
                            value={od.osoba_zatwierdzajaca_telefon}
                            placeholder="Telefon"
                            onChange={(e) =>
                              updateOfferDefaults({ osoba_zatwierdzajaca_telefon: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                          />
                          <input
                            type="text"
                            aria-label="Email osoby autoryzującej"
                            value={od.osoba_zatwierdzajaca_email}
                            placeholder="E-mail"
                            onChange={(e) =>
                              updateOfferDefaults({ osoba_zatwierdzajaca_email: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Domyślna osoba przygotowująca */}
                      <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-800">
                              Domyślne „Ofertę przygotował”
                            </span>
                            <button
                              type="button"
                              aria-label="Domyślnie pokazuj Ofertę przygotował"
                              aria-pressed={od.pokaz_przygotowal !== false}
                              onClick={() =>
                                updateOfferDefaults({
                                  pokaz_przygotowal: od.pokaz_przygotowal === false,
                                })
                              }
                              className={`rounded border px-2 py-0.5 text-[11px] font-bold ${
                                od.pokaz_przygotowal !== false
                                  ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                                  : 'border-slate-300 bg-white text-slate-500'
                              }`}
                            >
                              {od.pokaz_przygotowal !== false ? 'TAK' : 'NIE'}
                            </button>
                          </div>
                          {authorizers.length > 0 && (
                            <select
                              aria-label="Wstaw domyślną osobę przygotowującą z bazy"
                              value=""
                              onChange={(e) => {
                                const found = authorizers.find((a) => a.id === e.target.value);
                                if (!found) return;
                                updateOfferDefaults({
                                  pokaz_przygotowal: true,
                                  osoba_przygotowujaca: found.imie_nazwisko,
                                  osoba_przygotowujaca_stanowisko: found.stanowisko || '',
                                  osoba_przygotowujaca_telefon: found.telefon || '',
                                  osoba_przygotowujaca_email: found.email || '',
                                });
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
                            >
                              <option value="">Wstaw z bazy osób...</option>
                              {authorizers.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.imie_nazwisko}{a.stanowisko ? ` (${a.stanowisko})` : ''}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <input
                            type="text"
                            aria-label="Imię i nazwisko osoby przygotowującej"
                            value={od.osoba_przygotowujaca || ''}
                            placeholder="Imię i nazwisko"
                            onChange={(e) =>
                              updateOfferDefaults({ osoba_przygotowujaca: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                          />
                          <input
                            type="text"
                            aria-label="Stanowisko osoby przygotowującej"
                            value={od.osoba_przygotowujaca_stanowisko || ''}
                            placeholder="Stanowisko (opcjonalnie)"
                            onChange={(e) =>
                              updateOfferDefaults({
                                osoba_przygotowujaca_stanowisko: e.target.value,
                              })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                          />
                          <input
                            type="text"
                            aria-label="Telefon osoby przygotowującej"
                            value={od.osoba_przygotowujaca_telefon || ''}
                            placeholder="Telefon"
                            onChange={(e) =>
                              updateOfferDefaults({ osoba_przygotowujaca_telefon: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                          />
                          <input
                            type="text"
                            aria-label="Email osoby przygotowującej"
                            value={od.osoba_przygotowujaca_email || ''}
                            placeholder="E-mail"
                            onChange={(e) =>
                              updateOfferDefaults({ osoba_przygotowujaca_email: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {stationSubTab === 'building' && (
                <BuildingSection
                  station={st}
                  constants={constants}
                  onAddConstant={onAddConstant}
                  onChangeStation={updateStationDefaults}
                  lockPrimaryType
                />
              )}

              {stationSubTab === 'sn' && (
                <MvSwitchgearSection
                  station={st}
                  constants={constants}
                  onAddConstant={onAddConstant}
                  onChangeStation={updateStationDefaults}
                />
              )}

              {stationSubTab === 'nn' && (
                <LvSwitchgearSection
                  station={st}
                  constants={constants}
                  onAddConstant={onAddConstant}
                  onChangeStation={updateStationDefaults}
                />
              )}

              {stationSubTab === 'tele' && (
                <TeleCablesSection
                  station={st}
                  constants={constants}
                  onAddConstant={onAddConstant}
                  onChangeStation={updateStationDefaults}
                />
              )}
            </div>
          )}

          {/* TAB 2: STAŁE ELEMENTY DOKUMENTU */}
          {activeTab === 'static' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-slate-700">
                Tutaj edytujesz stałe opisy i etykiety dokumentu dla stacji{' '}
                <strong>{activeType}</strong>. Dynamiczne tabele pól SN/nN, dane Zamawiającego oraz
                zestawienie cen są generowane automatycznie z oferty i chronione przed usunięciem.
              </div>

              <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Nagłówek strony i strona tytułowa
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label
                      htmlFor="pat-st-doctype"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Typ dokumentu (prawy górny róg)
                    </label>
                    <input
                      id="pat-st-doctype"
                      type="text"
                      value={tx.headerDocType}
                      onChange={(e) => updateStaticTexts({ headerDocType: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pat-st-buyer"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Etykieta sekcji Zamawiającego
                    </label>
                    <input
                      id="pat-st-buyer"
                      type="text"
                      value={tx.coverBuyerLabel}
                      onChange={(e) => updateStaticTexts({ coverBuyerLabel: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pat-st-subject"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Etykieta ramki przedmiotu oferty
                    </label>
                    <input
                      id="pat-st-subject"
                      type="text"
                      value={tx.coverSubjectLabel}
                      onChange={(e) => updateStaticTexts({ coverSubjectLabel: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pat-st-title-def"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Domyślny nagłówek strony 1
                    </label>
                    <input
                      id="pat-st-title-def"
                      type="text"
                      value={tx.offerTitleDefault}
                      onChange={(e) => updateStaticTexts({ offerTitleDefault: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="pat-st-intro"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Domyślny tekst wstępny (opcjonalnie — puste pole używa automatycznego zdania z liczbą stacji)
                  </label>
                  <textarea
                    id="pat-st-intro"
                    rows={2}
                    value={tx.introTextDefault}
                    placeholder="Pozostaw puste, aby zachować automatyczne zdanie ENCO zależne od liczby pozycji..."
                    onChange={(e) => updateStaticTexts({ introTextDefault: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                  />
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Stałe punkty techniczne obudowy i tablicy licznikowej
                </h3>

                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tx.showBuildingFoundation}
                      onChange={(e) =>
                        updateStaticTexts({ showBuildingFoundation: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
                    />
                    <span>Uwzględnij stały punkt o fundamencie w sekcji obudowy</span>
                  </label>
                  {tx.showBuildingFoundation && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        aria-label="Etykieta fundamentu"
                        value={tx.buildingFoundationLabel}
                        onChange={(e) =>
                          updateStaticTexts({ buildingFoundationLabel: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
                      />
                      <input
                        type="text"
                        aria-label="Treść opisu fundamentu"
                        value={tx.buildingFoundationText}
                        onChange={(e) =>
                          updateStaticTexts({ buildingFoundationText: e.target.value })
                        }
                        className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tx.showBuildingInternalInst}
                      onChange={(e) =>
                        updateStaticTexts({ showBuildingInternalInst: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
                    />
                    <span>Uwzględnij stały punkt o wewnętrznej instalacji</span>
                  </label>
                  {tx.showBuildingInternalInst && (
                    <input
                      type="text"
                      aria-label="Opis wewnętrznej instalacji"
                      value={tx.buildingInternalInstText}
                      onChange={(e) =>
                        updateStaticTexts({ buildingInternalInstText: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Opis powłoki antygraffiti
                    </label>
                    <input
                      type="text"
                      value={tx.buildingAntigraffitiText}
                      onChange={(e) =>
                        updateStaticTexts({ buildingAntigraffitiText: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Podgrupa przepustów
                    </label>
                    <input
                      type="text"
                      value={tx.buildingConduitsHeading}
                      onChange={(e) =>
                        updateStaticTexts({ buildingConduitsHeading: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Podgrupa kolorystyki RAL
                    </label>
                    <input
                      type="text"
                      value={tx.buildingRalHeading}
                      onChange={(e) => updateStaticTexts({ buildingRalHeading: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Podgrupa stolarki drzwiowej
                    </label>
                    <input
                      type="text"
                      value={tx.buildingDoorsHeading}
                      onChange={(e) =>
                        updateStaticTexts({ buildingDoorsHeading: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="pat-st-metering"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Domyślny opis tablicy licznikowej / pomiarowej
                  </label>
                  <textarea
                    id="pat-st-metering"
                    rows={2}
                    value={tx.meteringDefaultText}
                    onChange={(e) => updateStaticTexts({ meteringDefaultText: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                  />
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Etykiety cen, uwagi końcowe i strefa podpisu
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Etykieta ceny pozycji
                    </label>
                    <input
                      type="text"
                      value={tx.itemPriceLabelDefault}
                      onChange={(e) => updateStaticTexts({ itemPriceLabelDefault: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Etykieta sumy netto (1 stacja)
                    </label>
                    <input
                      type="text"
                      value={tx.totalsNettoLabelDefault}
                      onChange={(e) =>
                        updateStaticTexts({ totalsNettoLabelDefault: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Etykieta sumy netto (wiele stacji)
                    </label>
                    <input
                      type="text"
                      value={tx.totalsMultiNettoLabelDefault}
                      onChange={(e) =>
                        updateStaticTexts({ totalsMultiNettoLabelDefault: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Zamykająca nota pod Ogólnymi Warunkami Handlowymi
                  </label>
                  <textarea
                    rows={2}
                    value={tx.commercialClosingNote}
                    onChange={(e) => updateStaticTexts({ commercialClosingNote: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Podpis pod danymi osoby autoryzującej
                    </label>
                    <input
                      type="text"
                      value={tx.authStampLabel}
                      onChange={(e) => updateStaticTexts({ authStampLabel: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Etykieta ramki podpisu i pieczątki
                    </label>
                    <input
                      type="text"
                      value={tx.authSignatureLabel}
                      onChange={(e) => updateStaticTexts({ authSignatureLabel: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: NAGŁÓWKI I KOLEJNOŚĆ SEKCJI */}
          {activeTab === 'headings' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-slate-700">
                Przeciągnij wiersz lub użyj przycisków <strong>↑ / ↓</strong>, aby zmienić kolejność sekcji we wzorze <strong>{activeType}</strong>. Numeracja sekcji (01, 02, 03…) w dokumencie i eksporcie przeliczy się automatycznie. Strona tytułowa zawsze pozostaje na początku dokumentu.
              </div>

              {/* Station technical section order + inline heading inputs */}
              <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Kolejność i nagłówki sekcji pozycji stacji ({activeType})
                </h3>

                <div className="space-y-2">
                  {draft.documentConfig.stationSectionOrder.map((secKey, idx) => {
                    const headingProp = STATION_HEADING_KEY_MAP[secKey];
                    const totalLen = draft.documentConfig.stationSectionOrder.length;
                    return (
                      <div
                        key={secKey}
                        draggable
                        data-testid={`station-order-row-${secKey}`}
                        onDragStart={() => setDraggingStationIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (draggingStationIdx !== null && draggingStationIdx !== idx) {
                            setStationOrder(
                              moveListItem(
                                draft.documentConfig.stationSectionOrder,
                                draggingStationIdx,
                                idx
                              )
                            );
                          }
                          setDraggingStationIdx(null);
                        }}
                        onDragEnd={() => setDraggingStationIdx(null)}
                        className={`flex flex-wrap items-center gap-3 rounded-lg border bg-white px-3 py-2.5 transition-colors ${
                          draggingStationIdx === idx
                            ? 'border-[#004a99] bg-blue-50/50'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-400" />
                        <span className="w-7 shrink-0 rounded bg-slate-100 py-0.5 text-center font-mono text-xs font-bold text-[#004a99] tabular-nums">
                          {sectionPreviewNumbers[secKey]}
                        </span>
                        <div className="w-56 shrink-0 text-xs font-semibold text-slate-800">
                          {STATION_SECTION_LABELS[secKey]}
                        </div>

                        <div className="min-w-[220px] flex-1">
                          {headingProp ? (
                            <input
                              type="text"
                              aria-label={`Nagłówek sekcji ${STATION_SECTION_LABELS[secKey]}`}
                              value={h[headingProp]}
                              onChange={(e) => updateHeadings({ [headingProp]: e.target.value })}
                              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#004a99] focus:outline-none"
                            />
                          ) : (
                            <span className="text-xs italic text-slate-500">
                              Blok ceny jednostkowej (etykieta edytowalna w „Stałych elementach”)
                            </span>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label={`Przesuń ${STATION_SECTION_LABELS[secKey]} wyżej`}
                            data-testid={`station-order-up-${secKey}`}
                            onClick={() =>
                              setStationOrder(
                                moveListItemUp(draft.documentConfig.stationSectionOrder, idx)
                              )
                            }
                            className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === totalLen - 1}
                            aria-label={`Przesuń ${STATION_SECTION_LABELS[secKey]} niżej`}
                            data-testid={`station-order-down-${secKey}`}
                            onClick={() =>
                              setStationOrder(
                                moveListItemDown(draft.documentConfig.stationSectionOrder, idx)
                              )
                            }
                            className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Secondary multi-unit headings */}
                <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Nagłówek wielu budynków
                    </label>
                    <input
                      type="text"
                      value={h.buildingMultiTitle}
                      onChange={(e) => updateHeadings({ buildingMultiTitle: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Nagłówek wielu rozdzielnic SN
                    </label>
                    <input
                      type="text"
                      value={h.snMultiTitle}
                      onChange={(e) => updateHeadings({ snMultiTitle: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Nagłówek wyposażenia dodatkowego SN
                    </label>
                    <input
                      type="text"
                      value={h.snExtrasTitle}
                      onChange={(e) => updateHeadings({ snExtrasTitle: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Nagłówek wielu rozdzielnic nN
                    </label>
                    <input
                      type="text"
                      value={h.nnMultiTitle}
                      onChange={(e) => updateHeadings({ nnMultiTitle: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
              </section>

              {/* Closing sections order + headings */}
              <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Kolejność i nagłówki sekcji końcowych oferty ({activeType})
                </h3>
                <div className="space-y-2">
                  {draft.documentConfig.closingSectionOrder.map((cKey, idx) => {
                    const headingProp = CLOSING_HEADING_KEY_MAP[cKey];
                    const totalLen = draft.documentConfig.closingSectionOrder.length;
                    return (
                      <div
                        key={cKey}
                        draggable
                        data-testid={`closing-order-row-${cKey}`}
                        onDragStart={() => setDraggingClosingIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (draggingClosingIdx !== null && draggingClosingIdx !== idx) {
                            setClosingOrder(
                              moveListItem(
                                draft.documentConfig.closingSectionOrder,
                                draggingClosingIdx,
                                idx
                              )
                            );
                          }
                          setDraggingClosingIdx(null);
                        }}
                        onDragEnd={() => setDraggingClosingIdx(null)}
                        className={`flex flex-wrap items-center gap-3 rounded-lg border bg-white px-3 py-2.5 transition-colors ${
                          draggingClosingIdx === idx
                            ? 'border-[#004a99] bg-blue-50/50'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-400" />
                        <span className="w-7 shrink-0 rounded bg-slate-100 py-0.5 text-center font-mono text-xs font-bold text-slate-600 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="w-56 shrink-0 text-xs font-semibold text-slate-800">
                          {CLOSING_SECTION_LABELS[cKey]}
                        </div>
                        <div className="min-w-[220px] flex-1">
                          {cKey === 'authorization' ? (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <input
                                type="text"
                                aria-label="Nagłówek Ofertę autoryzował"
                                value={h.authorizationHeading}
                                onChange={(e) =>
                                  updateHeadings({ authorizationHeading: e.target.value })
                                }
                                placeholder="Ofertę autoryzował"
                                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#004a99] focus:outline-none"
                              />
                              <input
                                type="text"
                                aria-label="Nagłówek Ofertę przygotował"
                                value={h.preparerHeading ?? 'Ofertę przygotował'}
                                onChange={(e) =>
                                  updateHeadings({ preparerHeading: e.target.value })
                                }
                                placeholder="Ofertę przygotował"
                                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#004a99] focus:outline-none"
                              />
                            </div>
                          ) : (
                            <input
                              type="text"
                              aria-label={`Nagłówek sekcji ${CLOSING_SECTION_LABELS[cKey]}`}
                              value={h[headingProp] || ''}
                              onChange={(e) => updateHeadings({ [headingProp]: e.target.value })}
                              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#004a99] focus:outline-none"
                            />
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label={`Przesuń ${CLOSING_SECTION_LABELS[cKey]} wyżej`}
                            onClick={() =>
                              setClosingOrder(
                                moveListItemUp(draft.documentConfig.closingSectionOrder, idx)
                              )
                            }
                            className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === totalLen - 1}
                            aria-label={`Przesuń ${CLOSING_SECTION_LABELS[cKey]} niżej`}
                            onClick={() =>
                              setClosingOrder(
                                moveListItemDown(draft.documentConfig.closingSectionOrder, idx)
                              )
                            }
                            className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* TAB 4: STOPKA DOKUMENTU */}
          {activeTab === 'footer' && (
            <div className="space-y-5">
              <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Dane stopki dokumentu (A4, PDF, DOCX) dla wzoru {activeType}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Zmiany w stopce są niezależne pomiędzy wzorami NZ, BEK i ZKSN i obowiązują w podglądzie wydruku, eksporcie PDF oraz DOCX.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label
                      htmlFor="pat-f-company"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Pełna nazwa firmy <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="pat-f-company"
                      type="text"
                      value={f.companyName}
                      onChange={(e) => updateFooter({ companyName: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pat-f-short"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Nazwa skrócona (nagłówek DOCX / fallback)
                    </label>
                    <input
                      id="pat-f-short"
                      type="text"
                      value={f.shortName}
                      onChange={(e) => updateFooter({ shortName: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pat-f-address"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Adres siedziby / oddziału
                    </label>
                    <input
                      id="pat-f-address"
                      type="text"
                      value={f.address}
                      onChange={(e) => updateFooter({ address: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pat-f-nip"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      NIP
                    </label>
                    <input
                      id="pat-f-nip"
                      type="text"
                      value={f.nip}
                      onChange={(e) => updateFooter({ nip: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pat-f-regon"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      REGON
                    </label>
                    <input
                      id="pat-f-regon"
                      type="text"
                      value={f.regon}
                      onChange={(e) => updateFooter({ regon: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pat-f-phone"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Telefon kontaktowy
                    </label>
                    <input
                      id="pat-f-phone"
                      type="text"
                      value={f.phone}
                      onChange={(e) => updateFooter({ phone: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pat-f-email"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      E-mail
                    </label>
                    <input
                      id="pat-f-email"
                      type="text"
                      value={f.email}
                      onChange={(e) => updateFooter({ email: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pat-f-web"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Strona WWW / dopisek
                    </label>
                    <input
                      id="pat-f-web"
                      type="text"
                      value={f.website}
                      onChange={(e) => updateFooter({ website: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pat-f-page"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Etykieta numeracji stron
                    </label>
                    <input
                      id="pat-f-page"
                      type="text"
                      value={f.pageLabel}
                      onChange={(e) => updateFooter({ pageLabel: e.target.value })}
                      placeholder="np. Strona"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                </div>
              </section>

              {/* Live Footer Card Preview */}
              <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  Podgląd paska stopki na stronie A4
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-slate-300 pt-3">
                  <div className="text-[11px] leading-snug text-slate-500">
                    <div className="font-semibold text-slate-700">
                      {[f.companyName, f.address, f.nip ? `NIP: ${f.nip}` : '', f.regon ? `REGON: ${f.regon}` : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    <div>
                      {[f.phone ? `Tel.: ${f.phone}` : '', f.email ? `E-mail: ${f.email}` : '', f.website]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                    {f.pageLabel || 'Strona'} 1 z 3
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TAB 5: PODGLĄD WZORU */}
          {activeTab === 'preview' && (
            <div className="flex h-full flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <span className="font-bold">Podgląd A4 wzoru {activeType}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                    {previewPageCount} str.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="pat-preview-zoom" className="text-slate-500">
                    Skala:
                  </label>
                  <select
                    id="pat-preview-zoom"
                    value={String(previewScale)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPreviewScale(val === 'auto' ? 'auto' : Number(val));
                    }}
                    className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs tabular-nums"
                  >
                    <option value="auto">Dopasuj</option>
                    <option value="0.55">55%</option>
                    <option value="0.62">62%</option>
                    <option value="0.75">75%</option>
                    <option value="0.85">85%</option>
                  </select>
                </div>
              </div>

              <div
                data-testid="pattern-preview-canvas"
                className="flex-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-200/70 p-4"
              >
                <A4PaginatorView
                  offer={previewOffer}
                  scale={previewScale}
                  printRoot={false}
                  onPageCountChange={setPreviewPageCount}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={resetting || saving}
              onClick={() => void handleResetToFactory()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Przywróć wzór początkowy</span>
            </button>
            <button
              type="button"
              disabled={!isDirty || saving || resetting}
              onClick={handleRestoreSaved}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <span>Przywróć ustawienia zapisane wcześniej</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRequestClose()}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Anuluj zmiany
            </button>
            <button
              type="button"
              disabled={saving || resetting}
              data-testid="pattern-save-btn"
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-4 py-2 text-xs font-semibold text-white hover:bg-[#003773] disabled:opacity-60"
            >
              {saving ? (
                <span>Zapisywanie...</span>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>Zapisz wzór ({activeType})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
