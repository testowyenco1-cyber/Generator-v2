/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Edit3,
  FilePlus2,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { ConstantLists } from '../domain/constants';
import {
  resolveDefaultFavorite,
  resolveStationFavoriteGroup,
  sanitizeStationForFavorite,
  summarizeFavoriteStation,
} from '../domain/favorites';
import { computeBruttoStringFromNetto } from '../domain/pricing';
import {
  FavoriteStationType,
  StationFavorite,
  StationItem,
  UnifiedOffer,
} from '../domain/types';
import { useDialog } from './ui/DialogProvider';
import BuildingSection from './modes/detailed/BuildingSection';
import MvSwitchgearSection from './modes/detailed/MvSwitchgearSection';
import LvSwitchgearSection from './modes/detailed/LvSwitchgearSection';
import TeleCablesSection from './modes/detailed/TeleCablesSection';

interface FavoritesModalProps {
  initialMode: 'save' | 'manage';
  activeOffer: UnifiedOffer | null;
  activeStationId?: string;
  favorites: StationFavorite[];
  constants: ConstantLists;
  storagePath?: string;
  onAddConstant: (listKey: keyof ConstantLists, val: string) => void;
  onSaveFavorite: (payload: {
    id?: string;
    name: string;
    stationType: FavoriteStationType;
    isDefault: boolean;
    description?: string;
    station: StationItem;
  }) => Promise<StationFavorite>;
  onUpdateFavorite: (
    id: string,
    patch: Partial<{
      name: string;
      stationType: FavoriteStationType;
      isDefault: boolean;
      description: string;
      station: StationItem;
    }>
  ) => Promise<StationFavorite>;
  onDeleteFavorite: (id: string) => Promise<void>;
  onInsertFavoriteAsNewStation: (favorite: StationFavorite) => void;
  onLoadFavoriteIntoActiveStation?: (favorite: StationFavorite) => void;
  onCreateOfferFromFavorite: (favorite: StationFavorite) => void;
  onClose: () => void;
}

type EditorTab = 'building' | 'sn' | 'nn' | 'tele';

export default function FavoritesModal({
  initialMode,
  activeOffer,
  activeStationId,
  favorites,
  constants,
  storagePath,
  onAddConstant,
  onSaveFavorite,
  onUpdateFavorite,
  onDeleteFavorite,
  onInsertFavoriteAsNewStation,
  onLoadFavoriteIntoActiveStation,
  onCreateOfferFromFavorite,
  onClose,
}: FavoritesModalProps) {
  const { confirm, toast } = useDialog();
  const stations = activeOffer?.stations || [];
  const defaultSourceStation = useMemo(
    () => stations.find((s) => s.id === activeStationId) || stations[0] || null,
    [stations, activeStationId]
  );

  const [mode, setMode] = useState<'save' | 'manage'>(
    initialMode === 'save' && defaultSourceStation ? 'save' : 'manage'
  );

  // --- Save form state ---
  const [sourceStationId, setSourceStationId] = useState<string>(
    defaultSourceStation?.id || ''
  );
  const selectedSourceStation = useMemo(
    () => stations.find((s) => s.id === sourceStationId) || defaultSourceStation,
    [stations, sourceStationId, defaultSourceStation]
  );
  const [saveType, setSaveType] = useState<FavoriteStationType>(() =>
    resolveStationFavoriteGroup(defaultSourceStation || activeOffer?.offer_type)
  );
  const [saveName, setSaveName] = useState('');
  const [saveDescription, setSaveDescription] = useState('');
  const [saveStationTitle, setSaveStationTitle] = useState(
    defaultSourceStation?.post_temat || ''
  );
  const [saveAsDefaultTouched, setSaveAsDefaultTouched] = useState(false);
  const [saveAsDefault, setSaveAsDefault] = useState<boolean>(() => {
    const grp = resolveStationFavoriteGroup(defaultSourceStation || activeOffer?.offer_type);
    return !resolveDefaultFavorite(favorites, grp);
  });
  const [savingNew, setSavingNew] = useState(false);

  // --- Manage list state ---
  const [activeGroupTab, setActiveGroupTab] = useState<FavoriteStationType>(() =>
    resolveStationFavoriteGroup(defaultSourceStation || activeOffer?.offer_type)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // --- Embedded Favorite Configuration Editor state ---
  const [editingFavorite, setEditingFavorite] = useState<StationFavorite | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<FavoriteStationType>('NZ');
  const [editDescription, setEditDescription] = useState('');
  const [editIsDefault, setEditIsDefault] = useState(false);
  const [editStationDraft, setEditStationDraft] = useState<StationItem | null>(null);
  const [editTab, setEditTab] = useState<EditorTab>('building');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!selectedSourceStation) return;
    const detected = resolveStationFavoriteGroup(selectedSourceStation);
    setSaveType(detected);
    setSaveStationTitle(selectedSourceStation.post_temat || '');
  }, [selectedSourceStation?.id]);

  useEffect(() => {
    if (!saveAsDefaultTouched) {
      setSaveAsDefault(!resolveDefaultFavorite(favorites, saveType));
    }
  }, [saveType, favorites, saveAsDefaultTouched]);

  const nzFavorites = useMemo(
    () => favorites.filter((f) => f.stationType === 'NZ'),
    [favorites]
  );
  const bekFavorites = useMemo(
    () => favorites.filter((f) => f.stationType === 'BEK'),
    [favorites]
  );

  const nzDefault = useMemo(() => resolveDefaultFavorite(favorites, 'NZ'), [favorites]);
  const bekDefault = useMemo(() => resolveDefaultFavorite(favorites, 'BEK'), [favorites]);

  const visibleGroupFavorites = useMemo(() => {
    const groupList = activeGroupTab === 'BEK' ? bekFavorites : nzFavorites;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groupList;
    return groupList.filter((f) => {
      const hay = [
        f.name,
        f.description || '',
        f.station?.post_temat || '',
        summarizeFavoriteStation(f.station),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [activeGroupTab, nzFavorites, bekFavorites, searchQuery]);

  const existingDefaultInSaveGroup = saveType === 'BEK' ? bekDefault : nzDefault;

  const handleConfirmSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSourceStation) {
      toast('Brak wybranej stacji do zapisania.', 'error');
      return;
    }
    const trimmedName = saveName.trim();
    if (!trimmedName) {
      toast('Podaj nazwę ulubionej konfiguracji.', 'error');
      return;
    }
    setSavingNew(true);
    try {
      const stationToSave = sanitizeStationForFavorite(
        {
          ...selectedSourceStation,
          post_temat: saveStationTitle.trim() || selectedSourceStation.post_temat,
        },
        saveType
      );
      await onSaveFavorite({
        name: trimmedName,
        stationType: saveType,
        isDefault: saveAsDefault,
        description: saveDescription.trim() || undefined,
        station: stationToSave,
      });
      setActiveGroupTab(saveType);
      setSaveName('');
      setSaveDescription('');
      setSaveAsDefaultTouched(false);
      onClose();
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zapisać ulubionej konfiguracji.', 'error');
    } finally {
      setSavingNew(false);
    }
  };

  const startRename = (fav: StationFavorite) => {
    setRenamingId(fav.id);
    setRenameDraft(fav.name);
  };

  const commitRename = async (fav: StationFavorite) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      toast('Nazwa ulubionej nie może być pusta.', 'error');
      return;
    }
    if (trimmed === fav.name) {
      setRenamingId(null);
      return;
    }
    setBusyId(fav.id);
    try {
      await onUpdateFavorite(fav.id, { name: trimmed });
      setRenamingId(null);
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zmienić nazwy.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleDefault = async (fav: StationFavorite) => {
    setBusyId(fav.id);
    try {
      await onUpdateFavorite(fav.id, { isDefault: !fav.isDefault });
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zaktualizować konfiguracji domyślnej.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (fav: StationFavorite) => {
    const ok = await confirm({
      title: 'Usuń ulubioną konfigurację',
      message: `Czy na pewno chcesz usunąć ulubioną konfigurację „${fav.name}” (${fav.stationType})? Wcześniej utworzone oferty pozostaną nienaruszone.`,
      danger: true,
      confirmLabel: 'Usuń ulubioną',
    });
    if (!ok) return;
    setBusyId(fav.id);
    try {
      await onDeleteFavorite(fav.id);
    } catch (err: any) {
      toast(err?.message || 'Nie udało się usunąć ulubionej konfiguracji.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openEditor = (fav: StationFavorite) => {
    setEditingFavorite(fav);
    setEditName(fav.name);
    setEditType(fav.stationType);
    setEditDescription(fav.description || '');
    setEditIsDefault(fav.isDefault);
    setEditStationDraft(JSON.parse(JSON.stringify(fav.station)));
    setEditTab('building');
  };

  const handleSaveEditedFavorite = async () => {
    if (!editingFavorite || !editStationDraft) return;
    const trimmedName = editName.trim();
    if (!trimmedName) {
      toast('Nazwa ulubionej konfiguracji jest wymagana.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      await onUpdateFavorite(editingFavorite.id, {
        name: trimmedName,
        stationType: editType,
        description: editDescription.trim(),
        isDefault: editIsDefault,
        station: sanitizeStationForFavorite(editStationDraft, editType),
      });
      setActiveGroupTab(editType);
      setEditingFavorite(null);
      setEditStationDraft(null);
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zapisać zmian w ulubionej konfiguracji.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="favorites-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Star className="h-5 w-5 shrink-0 text-[#004a99]" />
            <div className="min-w-0">
              <h2 id="favorites-modal-title" className="text-base font-bold text-slate-900">
                Ulubione konfiguracje stacji (NZ / BEK)
              </h2>
              <p className="text-xs text-slate-500">
                Wzorce stacji zapisywane trwale na serwerze w folderze{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-700">
                  {storagePath || 'data/bazy/ulubione.json'}
                </code>
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Zamknij okno ulubionych konfiguracji"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Top Mode Tabs (hidden while editing a favorite's detailed configuration) */}
        {!editingFavorite && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-6 py-2.5">
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
              {defaultSourceStation && (
                <button
                  type="button"
                  onClick={() => setMode('save')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    mode === 'save'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5 text-[#004a99]" />
                  <span>Zapisz bieżącą pozycję</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setMode('manage')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'manage'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5 text-[#004a99]" />
                <span>Zapisane ulubione ({favorites.length})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span>
                Domyślna NZ:{' '}
                <strong className="text-slate-900">
                  {nzDefault ? nzDefault.name : 'brak (fabryczna)'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Domyślna BEK:{' '}
                <strong className="text-slate-900">
                  {bekDefault ? bekDefault.name : 'brak (fabryczna)'}
                </strong>
              </span>
            </div>
          </div>
        )}

        {/* VIEW 1: SAVE CURRENT STATION AS FAVORITE */}
        {!editingFavorite && mode === 'save' && selectedSourceStation && (
          <form onSubmit={handleConfirmSaveNew} className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {stations.length > 1 && (
                <div>
                  <label
                    htmlFor="fav-source-station"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Pozycja z bieżącej oferty do zapisania jako wzorzec
                  </label>
                  <select
                    id="fav-source-station"
                    value={selectedSourceStation.id}
                    onChange={(e) => setSourceStationId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                  >
                    {stations.map((st, idx) => (
                      <option key={st.id} value={st.id}>
                        {idx + 1}. {st.post_temat || `Stacja ${idx + 1}`} ({st.budynek?.typ_budynku || 'NZ'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Group selection: NZ vs BEK */}
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Grupa stacji (rozdzielenie konfiguracji NZ i BEK)
                </span>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setSaveType('NZ')}
                    className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                      saveType === 'NZ'
                        ? 'border-[#004a99] bg-blue-50/60'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="fav-station-type"
                      checked={saveType === 'NZ'}
                      onChange={() => setSaveType('NZ')}
                      className="mt-0.5 h-4 w-4 text-[#004a99]"
                    />
                    <div>
                      <div className="text-sm font-bold text-slate-900">Stacja NZ</div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Zapisz w grupie NZ (oddzielne wzorce i własna domyślna dla NZ).
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSaveType('BEK')}
                    className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                      saveType === 'BEK'
                        ? 'border-[#004a99] bg-blue-50/60'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="fav-station-type"
                      checked={saveType === 'BEK'}
                      onChange={() => setSaveType('BEK')}
                      className="mt-0.5 h-4 w-4 text-[#004a99]"
                    />
                    <div>
                      <div className="text-sm font-bold text-slate-900">Stacja BEK</div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Zapisz w grupie BEK (oddzielne wzorce i własna domyślna dla BEK).
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Name & Station Name */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="fav-save-name"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Nazwa ulubionej konfiguracji <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="fav-save-name"
                    type="text"
                    required
                    autoFocus
                    value={saveName}
                    onChange={(e) => setSaveName(e.target.value)}
                    placeholder={
                      saveType === 'BEK'
                        ? 'np. BEK – rozbudowana NN'
                        : 'np. NZ210/240 – standardowa'
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="fav-save-post-temat"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Domyślna nazwa pozycji we wstawianej stacji
                  </label>
                  <input
                    id="fav-save-post-temat"
                    type="text"
                    value={saveStationTitle}
                    onChange={(e) => setSaveStationTitle(e.target.value)}
                    placeholder={saveType === 'BEK' ? 'STACJA BEK-1' : 'POST NZ-1'}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="fav-save-desc"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Opis / notatka (opcjonalnie)
                </label>
                <input
                  id="fav-save-desc"
                  type="text"
                  value={saveDescription}
                  onChange={(e) => setSaveDescription(e.target.value)}
                  placeholder="np. 3-drzwiowa, AirSet 4-polowa, ARS2 Smart Pro 400A"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:outline-none"
                />
              </div>

              {/* Default toggle */}
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 hover:bg-slate-100/70 transition-colors">
                <input
                  type="checkbox"
                  checked={saveAsDefault}
                  onChange={(e) => {
                    setSaveAsDefaultTouched(true);
                    setSaveAsDefault(e.target.checked);
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#004a99] focus:ring-[#004a99]"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900">
                    Ustaw jako domyślną konfigurację dla stacji {saveType}
                  </div>
                  <p className="mt-0.5 text-slate-500">
                    {existingDefaultInSaveGroup
                      ? `Obecnie domyślna ${saveType} to „${existingDefaultInSaveGroup.name}”. Zaznaczenie zmieni domyślną wyłącznie dla grupy ${saveType} (konfiguracje ${saveType === 'NZ' ? 'BEK' : 'NZ'} pozostaną bez zmian).`
                      : `Każda nowa oferta lub nowa pozycja ${saveType} automatycznie użyje tej konfiguracji jako punktu wyjścia.`}
                  </p>
                </div>
              </label>

              {/* Config Snapshot Summary */}
              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  Zapisywana zawartość wzorca
                </div>
                <div className="mt-1 text-xs font-medium text-slate-800">
                  {summarizeFavoriteStation(selectedSourceStation)}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Zapisywana jest pełna konfiguracja obudowy, rozdzielnic SN i nN, telemechaniki, połączeń kablowych, wyposażenia dodatkowego i wykluczeń. Kolejne użycia tworzą niezależne kopie.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3">
              <button
                type="button"
                onClick={() => setMode('manage')}
                className="text-xs font-semibold text-[#004a99] hover:underline"
              >
                Przeglądaj zapisane ulubione ({favorites.length})
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={savingNew}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-4 py-2 text-xs font-semibold text-white hover:bg-[#003773] disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{savingNew ? 'Zapisywanie...' : 'Zapisz ulubioną'}</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* VIEW 2: EDIT FAVORITE CONFIGURATION */}
        {editingFavorite && editStationDraft && (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingFavorite(null);
                    setEditStationDraft(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Wróć do listy</span>
                </button>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Edycja wzorca: {editingFavorite.name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Zmiany w tym miejscu dotyczą wyłącznie wzorca ulubionej i nie zmieniają istniejących ofert.
                  </div>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Metadata card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="fav-edit-name"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Nazwa ulubionej
                    </label>
                    <input
                      id="fav-edit-name"
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="fav-edit-type"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Typ stacji
                    </label>
                    <select
                      id="fav-edit-type"
                      value={editType}
                      onChange={(e) => setEditType(e.target.value as FavoriteStationType)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-[#004a99] focus:outline-none"
                    >
                      <option value="NZ">Stacja NZ</option>
                      <option value="BEK">Stacja BEK</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="fav-edit-post-temat"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Domyślna nazwa pozycji
                    </label>
                    <input
                      id="fav-edit-post-temat"
                      type="text"
                      value={editStationDraft.post_temat}
                      onChange={(e) =>
                        setEditStationDraft({
                          ...editStationDraft,
                          post_temat: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="fav-edit-price"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Domyślna cena netto [PLN]
                    </label>
                    <input
                      id="fav-edit-price"
                      type="text"
                      value={editStationDraft.cena.cena_netto}
                      onChange={(e) =>
                        setEditStationDraft({
                          ...editStationDraft,
                          cena: {
                            ...editStationDraft.cena,
                            cena_netto: e.target.value,
                            cena_brutto: computeBruttoStringFromNetto(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 tabular-nums focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="fav-edit-desc"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Opis / notatka
                    </label>
                    <input
                      id="fav-edit-desc"
                      type="text"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                    <input
                      type="checkbox"
                      checked={editIsDefault}
                      onChange={(e) => setEditIsDefault(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#004a99]"
                    />
                    <span>Ustaw jako domyślną konfigurację dla grupy {editType}</span>
                  </label>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editStationDraft.pomin_budynek_stacji}
                        onChange={(e) =>
                          setEditStationDraft({
                            ...editStationDraft,
                            pomin_budynek_stacji: e.target.checked,
                          })
                        }
                      />
                      <span>Pomiń budynek</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editStationDraft.pomin_rozdzielnice_SN}
                        onChange={(e) =>
                          setEditStationDraft({
                            ...editStationDraft,
                            pomin_rozdzielnice_SN: e.target.checked,
                          })
                        }
                      />
                      <span>Pomiń SN</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editStationDraft.pomin_rozdzielnice_NN}
                        onChange={(e) =>
                          setEditStationDraft({
                            ...editStationDraft,
                            pomin_rozdzielnice_NN: e.target.checked,
                          })
                        }
                      />
                      <span>Pomiń nN</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editStationDraft.pomin_telemechanike}
                        onChange={(e) =>
                          setEditStationDraft({
                            ...editStationDraft,
                            pomin_telemechanike: e.target.checked,
                          })
                        }
                      />
                      <span>Pomiń telemechanikę</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Technical sub-tabs reusing exact Detailed sections */}
              <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2" role="tablist">
                {(
                  [
                    { id: 'building', label: 'Obudowa' },
                    { id: 'sn', label: 'Rozdzielnica SN' },
                    { id: 'nn', label: 'Rozdzielnica nN' },
                    { id: 'tele', label: 'Telemechanika i Zakres' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={editTab === tab.id}
                    onClick={() => setEditTab(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      editTab === tab.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {editTab === 'building' && (
                <BuildingSection
                  station={editStationDraft}
                  constants={constants}
                  onAddConstant={onAddConstant}
                  onChangeStation={setEditStationDraft}
                />
              )}
              {editTab === 'sn' && (
                <MvSwitchgearSection
                  station={editStationDraft}
                  constants={constants}
                  onAddConstant={onAddConstant}
                  onChangeStation={setEditStationDraft}
                />
              )}
              {editTab === 'nn' && (
                <LvSwitchgearSection
                  station={editStationDraft}
                  constants={constants}
                  onAddConstant={onAddConstant}
                  onChangeStation={setEditStationDraft}
                />
              )}
              {editTab === 'tele' && (
                <TeleCablesSection
                  station={editStationDraft}
                  constants={constants}
                  onAddConstant={onAddConstant}
                  onChangeStation={setEditStationDraft}
                />
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
              <button
                type="button"
                onClick={() => {
                  setEditingFavorite(null);
                  setEditStationDraft(null);
                }}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Anuluj zmiany
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={handleSaveEditedFavorite}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-4 py-2 text-xs font-semibold text-white hover:bg-[#003773] disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{savingEdit ? 'Zapisywanie...' : 'Zapisz zmiany w ulubionej'}</span>
              </button>
            </div>
          </div>
        )}

        {/* VIEW 3: MANAGE NZ & BEK FAVORITES LIST */}
        {!editingFavorite && mode === 'manage' && (
          <div className="flex flex-1 flex-col overflow-hidden">
            {/* Group tabs + Search */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-3">
              <div className="inline-flex items-center gap-1.5" role="tablist" aria-label="Grupy stacji NZ i BEK">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeGroupTab === 'NZ'}
                  onClick={() => setActiveGroupTab('NZ')}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    activeGroupTab === 'NZ'
                      ? 'border-[#004a99] bg-[#004a99] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>Stacje NZ</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      activeGroupTab === 'NZ'
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {nzFavorites.length}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeGroupTab === 'BEK'}
                  onClick={() => setActiveGroupTab('BEK')}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    activeGroupTab === 'BEK'
                      ? 'border-[#004a99] bg-[#004a99] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>Stacje BEK</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      activeGroupTab === 'BEK'
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {bekFavorites.length}
                  </span>
                </button>
              </div>

              <div className="flex flex-1 items-center justify-end gap-2 min-w-[220px]">
                <div className="relative w-full max-w-xs">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    aria-label="Szukaj w ulubionych konfiguracjach"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Szukaj w grupie ${activeGroupTab}...`}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#004a99] focus:bg-white focus:outline-none"
                  />
                </div>
                {defaultSourceStation && (
                  <button
                    type="button"
                    onClick={() => {
                      setSaveType(activeGroupTab);
                      setMode('save');
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#004a99] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#003773]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Zapisz bieżącą</span>
                  </button>
                )}
              </div>
            </div>

            {/* Favorites List */}
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {visibleGroupFavorites.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center space-y-2.5">
                  <Star className="mx-auto h-8 w-8 text-slate-300" />
                  <div className="text-sm font-bold text-slate-800">
                    {searchQuery
                      ? `Brak ulubionych konfiguracji ${activeGroupTab} pasujących do wyszukiwania.`
                      : `Brak zapisanych ulubionych konfiguracji dla stacji ${activeGroupTab}.`}
                  </div>
                  <p className="mx-auto max-w-md text-xs text-slate-500">
                    {searchQuery
                      ? 'Spróbuj zmienić frazę wyszukiwania lub wyczyść filtr.'
                      : `Możesz zapisać dowolną stację ${activeGroupTab} przyciskiem „Zapisz ulubioną” oraz oznaczyć jedną z nich jako domyślną dla wszystkich nowych pozycji ${activeGroupTab}.`}
                  </p>
                  {defaultSourceStation && !searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSaveType(activeGroupTab);
                        setMode('save');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#003773]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Zapisz bieżącą stację jako ulubioną {activeGroupTab}</span>
                    </button>
                  )}
                </div>
              ) : (
                visibleGroupFavorites.map((fav) => {
                  const isRenaming = renamingId === fav.id;
                  const isBusy = busyId === fav.id;
                  return (
                    <div
                      key={fav.id}
                      data-testid={`favorite-card-${fav.id}`}
                      className={`rounded-xl border p-4 transition-colors ${
                        fav.isDefault
                          ? 'border-[#004a99]/50 bg-blue-50/35'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                              {fav.stationType}
                            </span>
                            {fav.isDefault && (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                                <Star className="h-3 w-3 fill-amber-500 text-amber-600" />
                                <span>Domyślna {fav.stationType}</span>
                              </span>
                            )}

                            {isRenaming ? (
                              <div className="flex flex-1 items-center gap-1.5 min-w-[220px]">
                                <input
                                  type="text"
                                  aria-label={`Nowa nazwa dla ${fav.name}`}
                                  autoFocus
                                  value={renameDraft}
                                  onChange={(e) => setRenameDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitRename(fav);
                                    if (e.key === 'Escape') setRenamingId(null);
                                  }}
                                  className="min-w-0 flex-1 rounded-md border border-[#004a99] bg-white px-2.5 py-1 text-sm font-bold text-slate-900 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => commitRename(fav)}
                                  className="rounded-md bg-[#004a99] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#003773]"
                                >
                                  Zapisz
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRenamingId(null)}
                                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                                >
                                  Anuluj
                                </button>
                              </div>
                            ) : (
                              <h3 className="text-sm font-bold text-slate-900">{fav.name}</h3>
                            )}
                          </div>

                          <div className="text-xs font-medium text-slate-700">
                            {summarizeFavoriteStation(fav.station)}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            <span>
                              Pozycja: <strong className="text-slate-700">{fav.station.post_temat || '—'}</strong>
                            </span>
                            {fav.station.cena?.cena_netto && fav.station.cena.cena_netto !== '0' && (
                              <span>
                                Cena netto: <strong className="font-mono text-slate-700">{fav.station.cena.cena_netto} PLN</strong>
                              </span>
                            )}
                            {fav.description && <span>· {fav.description}</span>}
                          </div>
                        </div>

                        {/* Use & Manage Actions */}
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {activeOffer && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onInsertFavoriteAsNewStation(fav);
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#004a99] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#003773]"
                              >
                                <FolderPlus className="h-3.5 w-3.5" />
                                <span>Dodaj do oferty</span>
                              </button>
                              {onLoadFavoriteIntoActiveStation && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onLoadFavoriteIntoActiveStation(fav);
                                    onClose();
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#004a99]/35 bg-blue-50/70 px-2.5 py-1.5 text-xs font-semibold text-[#004a99] hover:bg-blue-100"
                                >
                                  <span>Wczytaj do aktywnej</span>
                                </button>
                              )}
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              onCreateOfferFromFavorite(fav);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <FilePlus2 className="h-3.5 w-3.5 text-[#004a99]" />
                            <span>Nowa oferta</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleDefault(fav)}
                            title={
                              fav.isDefault
                                ? `Usuń status domyślnej dla ${fav.stationType}`
                                : `Ustaw jako domyślną konfigurację dla ${fav.stationType}`
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                              fav.isDefault
                                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                fav.isDefault ? 'fill-amber-500 text-amber-600' : 'text-slate-400'
                              }`}
                            />
                            <span>
                              {fav.isDefault
                                ? 'Usuń domyślność'
                                : `Ustaw domyślną ${fav.stationType}`}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => startRename(fav)}
                            title="Zmień nazwę ulubionej"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Zmień nazwę</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditor(fav)}
                            title="Edytuj zapisaną konfigurację"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-[#004a99]" />
                            <span>Edytuj</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Usuń ulubioną ${fav.name}`}
                            onClick={() => handleDelete(fav)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-rose-700 hover:border-rose-200 hover:bg-rose-50"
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

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3">
              <p className="text-[11px] text-slate-500">
                Użycie ulubionej wstawia niezależną kopię pozycji do oferty — dalsza edycja oferty nie zmienia zapisanego wzorca.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Zamknij
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
