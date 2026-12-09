/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  FileSpreadsheet,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Printer,
  Save,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import { ConstantLists, DEFAULT_CONSTANT_LISTS } from './domain/constants';
import {
  generateDocumentBlocksFromOffer,
  refreshBlockFromUpstream,
  syncDocumentWithOffer,
} from './domain/documentGenerator';
import { instantiateStationFromFavorite } from './domain/favorites';
import { createDefaultUnifiedOffer, makeId, migrateLegacyOffer } from './domain/migration';
import {
  buildOfferFromPattern,
  createFactoryPatternsStore,
  resolvePatternType,
} from './domain/patterns';
import { getHighestOfferNumber, generateNextOfferNumber } from './domain/numbering';
import { getOfferDisplayName, hasExplicitOfferName } from './domain/offerNaming';
import {
  AuthorizerRecord,
  ClientRecord,
  FavoriteStationType,
  PatternStationType,
  StationFavorite,
  StationItem,
  StationPatternRecord,
  StationPatternsStore,
  StationTemplateType,
  StorageInfoResponse,
  UnifiedOffer,
  WorkMode,
} from './domain/types';
import { validateOfferForExport } from './domain/validation';
import {
  deleteAuthorizer as apiDeleteAuthorizer,
  deleteClient as apiDeleteClient,
  deleteFavorite as apiDeleteFavorite,
  deleteOffer as apiDeleteOffer,
  deleteTemplate as apiDeleteTemplate,
  enhanceTextWithAI,
  fetchAuthorizers,
  fetchClients,
  fetchConstants,
  fetchFavorites,
  fetchOffers,
  fetchPatterns,
  fetchStorageInfo,
  fetchTemplates,
  renameOffer as apiRenameOffer,
  resetPattern as apiResetPattern,
  saveAuthorizer as apiSaveAuthorizer,
  saveClient as apiSaveClient,
  saveConstants,
  saveFavorite as apiSaveFavorite,
  saveOffer as apiSaveOffer,
  savePattern as apiSavePattern,
  saveTemplate,
  updateFavorite as apiUpdateFavorite,
} from './services/api';
import { exportOfferToDocx } from './exporters/docxExporter';
import { buildOfferPdf, exportOfferToPdf } from './exporters/pdfExporter';
import { DialogProvider, useDialog } from './components/ui/DialogProvider';
import OffersSidebar from './components/sidebar/OffersSidebar';
import TableModeEditor from './components/modes/TableModeEditor';
import DetailedModeEditor from './components/modes/DetailedModeEditor';
import LiveDocumentEditor from './components/modes/LiveDocumentEditor';
import A4PaginatorView from './components/document/A4PaginatorView';
import ConstantDataEditor from './components/ConstantDataEditor';
import ClientsDatabaseModal from './components/ClientsDatabaseModal';
import AuthorizersDatabaseModal from './components/AuthorizersDatabaseModal';
import FavoritesModal from './components/FavoritesModal';
import PatternConfiguratorModal from './components/PatternConfiguratorModal';
import StorageBackupModal from './components/StorageBackupModal';
import ValidationExportModal from './components/ValidationExportModal';
import PdfPreviewModal from './components/PdfPreviewModal';
import OfferNameModal, { OfferNameModalMode } from './components/OfferNameModal';

function AppWorkspace() {
  const [offers, setOffers] = useState<UnifiedOffer[]>([]);
  const [selectedOfferId, setSelectedOfferId] = useState<string>('');
  const [activeStationId, setActiveStationId] = useState<string>('');
  const [workMode, setWorkMode] = useState<WorkMode>('table');
  const [constants, setConstants] = useState<ConstantLists>(DEFAULT_CONSTANT_LISTS);
  const [templates, setTemplates] = useState<Record<string, UnifiedOffer>>({});
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [authorizers, setAuthorizers] = useState<AuthorizerRecord[]>([]);
  const [favorites, setFavorites] = useState<StationFavorite[]>([]);
  const [patterns, setPatterns] = useState<StationPatternsStore>(() => createFactoryPatternsStore());
  const [storageInfo, setStorageInfo] = useState<StorageInfoResponse | null>(null);
  const [loadingStorageInfo, setLoadingStorageInfo] = useState(false);
  const [conflictedBlockIds, setConflictedBlockIds] = useState<string[]>([]);
  const [dirtyOfferIds, setDirtyOfferIds] = useState<Set<string>>(new Set());
  const [persistedOfferIds, setPersistedOfferIds] = useState<Set<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingOfferName, setSavingOfferName] = useState(false);
  const [offerNameModal, setOfferNameModal] = useState<{
    mode: OfferNameModalMode;
    offer: UnifiedOffer;
  } | null>(null);
  const [showDictionaries, setShowDictionaries] = useState(false);
  const [showClientsModal, setShowClientsModal] = useState(false);
  const [showAuthorizersModal, setShowAuthorizersModal] = useState(false);
  const [showStorageModal, setShowStorageModal] = useState(false);
  const [showPatternConfigurator, setShowPatternConfigurator] = useState(false);
  const [favoritesModalMode, setFavoritesModalMode] = useState<'save' | 'manage' | null>(null);
  const [showValidationModal, setShowValidationModal] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfPreviewState, setPdfPreviewState] = useState<{
    blob: Blob;
    filename: string;
    pageCount: number;
  } | null>(null);
  const [showSidePreviewByMode, setShowSidePreviewByMode] = useState<{
    table: boolean;
    detailed: boolean;
  }>({
    table: false,
    detailed: true,
  });
  const [previewScale, setPreviewScale] = useState<number | 'auto'>('auto');

  const showSidePreview =
    workMode === 'table'
      ? showSidePreviewByMode.table
      : workMode === 'detailed'
      ? showSidePreviewByMode.detailed
      : false;

  const { prompt, toast } = useDialog();

  const loadAll = useCallback(async (keepLoadingSpinner = true) => {
    if (keepLoadingSpinner) setLoading(true);
    try {
      const [
        loadedOffers,
        loadedConstants,
        loadedTemplates,
        loadedClients,
        loadedAuthorizers,
        loadedFavorites,
        loadedPatterns,
        loadedStorageInfo,
      ] = await Promise.all([
        fetchOffers(),
        fetchConstants(),
        fetchTemplates(),
        fetchClients().catch(() => []),
        fetchAuthorizers().catch(() => []),
        fetchFavorites().catch(() => []),
        fetchPatterns().catch(() => createFactoryPatternsStore()),
        fetchStorageInfo().catch(() => null),
      ]);

      setConstants(loadedConstants);
      setTemplates(loadedTemplates);
      setClients(loadedClients);
      setAuthorizers(loadedAuthorizers);
      setFavorites(loadedFavorites);
      setPatterns(loadedPatterns);
      setStorageInfo(loadedStorageInfo);

      if (loadedOffers.length > 0) {
        setOffers(loadedOffers);
        setPersistedOfferIds(new Set(loadedOffers.map((o) => o.id)));
        setSelectedOfferId((prev) =>
          prev && loadedOffers.some((o) => o.id === prev) ? prev : loadedOffers[0].id
        );
        setActiveStationId((prev) => {
          const matchingOffer = loadedOffers[0];
          return prev && loadedOffers.some((o) => o.stations.some((s) => s.id === prev))
            ? prev
            : matchingOffer.stations[0]?.id || '';
        });
      } else {
        const starter = syncDocumentWithOffer(
          buildOfferFromPattern('stacja_nz', loadedPatterns)
        ).offer;
        setOffers([starter]);
        setPersistedOfferIds(new Set());
        setSelectedOfferId(starter.id);
        setActiveStationId(starter.stations[0]?.id || '');
      }
    } catch (err: any) {
      toast(err?.message || 'Nie udało się pobrać danych z serwera.', 'error');
      const fallback = syncDocumentWithOffer(createDefaultUnifiedOffer('stacja_nz')).offer;
      setOffers([fallback]);
      setSelectedOfferId(fallback.id);
      setActiveStationId(fallback.stations[0]?.id || '');
    } finally {
      if (keepLoadingSpinner) setLoading(false);
    }
  }, [toast]);

  const refreshStorageInfo = useCallback(async () => {
    setLoadingStorageInfo(true);
    try {
      const info = await fetchStorageInfo();
      setStorageInfo(info);
    } catch (err: any) {
      toast(err?.message || 'Nie udało się pobrać informacji o plikach baz.', 'error');
    } finally {
      setLoadingStorageInfo(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll(true);
  }, [loadAll]);

  const activeOffer = useMemo(
    () => offers.find((o) => o.id === selectedOfferId) || offers[0] || null,
    [offers, selectedOfferId]
  );

  const updateOfferInList = useCallback((updated: UnifiedOffer, markDirty = true) => {
    setOffers((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    if (markDirty) {
      setDirtyOfferIds((prev) => new Set(prev).add(updated.id));
    }
  }, []);

  /**
   * Used by Mode 1 (Table) and Mode 2 (Detailed):
   * Automatically synchronizes untouched blocks in documentState while preserving
   * manually edited blocks and collecting any upstream conflicts.
   */
  const handleStructuredOfferChange = useCallback(
    (nextOffer: UnifiedOffer) => {
      const syncResult = syncDocumentWithOffer(nextOffer);
      setConflictedBlockIds(syncResult.conflictedBlockIds);
      updateOfferInList(syncResult.offer, true);
    },
    [updateOfferInList]
  );

  /**
   * Used by Mode 3 (Live Document Editor):
   * Updates documentState directly without overwriting manual block edits.
   */
  const handleDocumentOnlyChange = useCallback(
    (nextOffer: UnifiedOffer) => {
      updateOfferInList(nextOffer, true);
    },
    [updateOfferInList]
  );

  const handleSelectOffer = (id: string) => {
    setSelectedOfferId(id);
    const found = offers.find((o) => o.id === id);
    setActiveStationId(found?.stations[0]?.id || '');
    setConflictedBlockIds([]);
  };

  const handleCreateOffer = (
    type: StationTemplateType,
    templateKey?: string,
    explicitFavoriteId?: string
  ) => {
    const highest = getHighestOfferNumber(offers);
    const tpl = templateKey ? templates[templateKey] : null;
    const explicitFav =
      !tpl && explicitFavoriteId
        ? favorites.find((f) => f.id === explicitFavoriteId) || null
        : null;
    const favStation = explicitFav ? instantiateStationFromFavorite(explicitFav, 0) : null;

    const rawNew = tpl
      ? createDefaultUnifiedOffer(type, highest, tpl, null)
      : buildOfferFromPattern(type, patterns, highest, favStation);
    const synced = syncDocumentWithOffer(rawNew).offer;
    setOffers((prev) => [synced, ...prev]);
    setSelectedOfferId(synced.id);
    setActiveStationId(synced.stations[0]?.id || '');
    setConflictedBlockIds([]);
    setDirtyOfferIds((prev) => new Set(prev).add(synced.id));
    const patType = resolvePatternType(type);
    toast(
      explicitFav
        ? `Utworzono nową ofertę ${synced.numer_oferty} na bazie ulubionej „${explicitFav.name}”.`
        : !tpl && patType
        ? `Utworzono nową ofertę ${synced.numer_oferty} na bazie wzoru ${patType}.`
        : `Utworzono nową ofertę ${synced.numer_oferty}.`,
      'success'
    );
  };

  const handleDuplicateOffer = (source: UnifiedOffer) => {
    setOfferNameModal({ mode: 'clone', offer: source });
  };

  const handleDeleteOffer = async (target: UnifiedOffer) => {
    try {
      await apiDeleteOffer(target.id).catch(() => {
        // Might be unsaved client-only offer
      });
      setPersistedOfferIds((prev) => {
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
      const remaining = offers.filter((o) => o.id !== target.id);
      if (remaining.length === 0) {
        const fresh = syncDocumentWithOffer(createDefaultUnifiedOffer('stacja_nz')).offer;
        setOffers([fresh]);
        setSelectedOfferId(fresh.id);
        setActiveStationId(fresh.stations[0]?.id || '');
      } else {
        setOffers(remaining);
        if (selectedOfferId === target.id) {
          setSelectedOfferId(remaining[0].id);
          setActiveStationId(remaining[0].stations[0]?.id || '');
        }
      }
      toast(`Usunięto ofertę „${getOfferDisplayName(target)}” (${target.numer_oferty}).`, 'info');
    } catch (err: any) {
      toast(err?.message || 'Nie udało się usunąć oferty.', 'error');
    }
  };

  const persistOffer = async (offerToSave: UnifiedOffer) => {
    setSaving(true);
    try {
      const saved = await apiSaveOffer(offerToSave);
      updateOfferInList(saved, false);
      setPersistedOfferIds((prev) => new Set(prev).add(saved.id));
      setDirtyOfferIds((prev) => {
        const next = new Set(prev);
        next.delete(saved.id);
        return next;
      });
      toast(`Zapisano ofertę „${getOfferDisplayName(saved)}” (${saved.numer_oferty}).`, 'success');
      return saved;
    } catch (err: any) {
      toast(err?.message || 'Błąd podczas zapisu oferty.', 'error');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOffer = async () => {
    if (!activeOffer) return;
    if (!hasExplicitOfferName(activeOffer)) {
      setOfferNameModal({ mode: 'first-save', offer: activeOffer });
      return;
    }
    await persistOffer(activeOffer);
  };

  const handleOpenRenameModal = () => {
    if (!activeOffer) return;
    setOfferNameModal({ mode: 'rename', offer: activeOffer });
  };

  const handleConfirmOfferNameModal = async (enteredName: string) => {
    if (!offerNameModal) return;
    const { mode, offer: modalOffer } = offerNameModal;
    setSavingOfferName(true);
    try {
      if (mode === 'first-save') {
        const latestOffer =
          activeOffer && activeOffer.id === modalOffer.id ? activeOffer : modalOffer;
        const saved = await persistOffer({
          ...latestOffer,
          offerName: enteredName,
        });
        if (saved) {
          setOfferNameModal(null);
        }
        return;
      }

      if (mode === 'rename') {
        const target = offers.find((o) => o.id === modalOffer.id) || modalOffer;
        if (persistedOfferIds.has(target.id)) {
          const updatedFromServer = await apiRenameOffer(target.id, enteredName);
          // Update ONLY independent offerName & timestamp in memory so unrelated edits & dirty state remain untouched
          setOffers((prev) =>
            prev.map((o) =>
              o.id === target.id
                ? {
                    ...o,
                    offerName: updatedFromServer.offerName || enteredName,
                    updatedAt: updatedFromServer.updatedAt,
                  }
                : o
            )
          );
        } else {
          setOffers((prev) =>
            prev.map((o) => (o.id === target.id ? { ...o, offerName: enteredName } : o))
          );
        }
        toast(`Zmieniono nazwę oferty na „${enteredName}”.`, 'success');
        setOfferNameModal(null);
        return;
      }

      if (mode === 'clone') {
        const highest = getHighestOfferNumber(offers);
        const cloned: UnifiedOffer = JSON.parse(JSON.stringify(modalOffer));
        cloned.id = makeId('enco');
        cloned.offerName = enteredName;
        cloned.numer_oferty = generateNextOfferNumber(highest);
        cloned.data_oferty = new Date().toLocaleDateString('pl-PL');
        cloned.stations = (cloned.stations || []).map((st, i) => ({
          ...st,
          id: makeId(`st-${i + 1}`),
        }));
        const synced = syncDocumentWithOffer({
          ...cloned,
          documentState: { blocks: [] },
        }).offer;
        const savedClone = await apiSaveOffer(synced);
        setOffers((prev) => [savedClone, ...prev]);
        setPersistedOfferIds((prev) => new Set(prev).add(savedClone.id));
        setSelectedOfferId(savedClone.id);
        setActiveStationId(savedClone.stations[0]?.id || '');
        setConflictedBlockIds([]);
        toast(
          `Utworzono kopię oferty „${getOfferDisplayName(savedClone)}” (${savedClone.numer_oferty}).`,
          'success'
        );
        setOfferNameModal(null);
      }
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zapisać nazwy oferty.', 'error');
    } finally {
      setSavingOfferName(false);
    }
  };

  const handleImportOffers = async (rawList: any[]) => {
    try {
      const migrated = rawList.map((item) => {
        const u = migrateLegacyOffer(item);
        u.id = makeId('enco');
        return u.documentState.blocks.length === 0 ? syncDocumentWithOffer(u).offer : u;
      });
      for (const item of migrated) {
        await apiSaveOffer(item);
      }
      setOffers((prev) => [...migrated, ...prev]);
      setPersistedOfferIds((prev) => {
        const next = new Set(prev);
        migrated.forEach((m) => next.add(m.id));
        return next;
      });
      if (migrated[0]) {
        setSelectedOfferId(migrated[0].id);
        setActiveStationId(migrated[0].stations[0]?.id || '');
      }
      toast(`Zaimportowano ${migrated.length} ofert(y).`, 'success');
    } catch (err: any) {
      toast(err?.message || 'Błąd podczas importu ofert.', 'error');
    }
  };

  const handleAddConstant = async (listKey: keyof ConstantLists, val: string) => {
    const clean = val.trim();
    if (!clean) return;
    const existing = constants[listKey] || [];
    if (existing.includes(clean)) return;
    const next: ConstantLists = {
      ...constants,
      [listKey]: [...existing, clean],
    };
    setConstants(next);
    try {
      await saveConstants(next);
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zapisać słownika na serwerze.', 'error');
    }
  };

  const handleSaveConstants = async (next: ConstantLists) => {
    const saved = await saveConstants(next);
    setConstants(saved);
  };

  const handleSaveAsTemplate = async () => {
    if (!activeOffer) return;
    const name = await prompt({
      title: 'Zapisz jako szablon ENCO',
      message: 'Podaj nazwę szablonu (np. "Stacja BEK 4-polowa z RTU").',
      defaultValue: `${activeOffer.stations[0]?.budynek?.typ_budynku || 'Stacja'} — Szablon`,
      confirmLabel: 'Zapisz szablon',
    });
    if (!name) return;
    try {
      const updatedTemplates = await saveTemplate(name, activeOffer);
      setTemplates(updatedTemplates);
      toast(`Zapisano szablon "${name}" na serwerze.`, 'success');
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zapisać szablonu.', 'error');
    }
  };

  const handleDeleteTemplate = async (key: string) => {
    try {
      const next = await apiDeleteTemplate(key);
      setTemplates(next);
      toast(`Usunięto szablon "${key}".`, 'info');
    } catch (err: any) {
      toast(err?.message || 'Nie udało się usunąć szablonu.', 'error');
    }
  };

  const handleSaveClient = async (
    draft: Omit<ClientRecord, 'id'> & { id?: string }
  ): Promise<ClientRecord> => {
    const res = await apiSaveClient(draft);
    setClients(res.clients);
    return res.client;
  };

  const handleDeleteClient = async (id: string) => {
    const next = await apiDeleteClient(id);
    setClients(next);
  };

  const handleApplyClientToOffer = useCallback(
    (client: ClientRecord) => {
      if (!activeOffer) return;
      handleStructuredOfferChange({
        ...activeOffer,
        klient_nazwa: client.nazwa,
        klient_adres: client.adres,
        klient_miejscowosc_kod: client.miejscowosc_kod,
        klient_nip: client.nip || '',
        klient_osoba_kontaktowa: client.osoba_kontaktowa,
        klient_stanowisko: client.stanowisko || '',
        klient_telefon: client.telefon,
        klient_email: client.email,
      });
      toast(`Wstawiono klienta „${client.nazwa}” do bieżącej oferty.`, 'success');
    },
    [activeOffer, handleStructuredOfferChange, toast]
  );

  const handleSaveActiveOfferClientToDb = useCallback(async () => {
    if (!activeOffer || !activeOffer.klient_nazwa?.trim()) {
      toast('Uzupełnij najpierw nazwę firmy Zamawiającego.', 'error');
      return;
    }
    const cleanName = activeOffer.klient_nazwa.trim().toLowerCase();
    const cleanNip = (activeOffer.klient_nip || '').trim();
    const existing = clients.find(
      (c) =>
        (cleanNip && (c.nip || '').trim() === cleanNip) ||
        c.nazwa.trim().toLowerCase() === cleanName
    );
    try {
      const res = await apiSaveClient({
        id: existing?.id,
        nazwa: activeOffer.klient_nazwa,
        adres: activeOffer.klient_adres,
        miejscowosc_kod: activeOffer.klient_miejscowosc_kod,
        nip: activeOffer.klient_nip || '',
        osoba_kontaktowa: activeOffer.klient_osoba_kontaktowa,
        stanowisko: activeOffer.klient_stanowisko || '',
        telefon: activeOffer.klient_telefon,
        email: activeOffer.klient_email,
        notatki: existing?.notatki || '',
      });
      setClients(res.clients);
      toast(
        existing
          ? `Zaktualizowano klienta „${res.client.nazwa}” w bazie.`
          : `Dodano klienta „${res.client.nazwa}” do bazy.`,
        'success'
      );
    } catch (err: any) {
      toast(err?.message || 'Nie udało się zapisać klienta w bazie.', 'error');
    }
  }, [activeOffer, clients, toast]);

  const handleSaveAuthorizer = async (
    draft: Omit<AuthorizerRecord, 'id'> & { id?: string }
  ): Promise<AuthorizerRecord> => {
    const res = await apiSaveAuthorizer(draft);
    setAuthorizers(res.authorizers);
    return res.authorizer;
  };

  const handleDeleteAuthorizer = async (id: string) => {
    const next = await apiDeleteAuthorizer(id);
    setAuthorizers(next);
  };

  const handleApplyAuthorizerToOffer = useCallback(
    (authorizer: AuthorizerRecord) => {
      if (!activeOffer) return;
      handleStructuredOfferChange({
        ...activeOffer,
        pokaz_autoryzacje: true,
        osoba_zatwierdzajaca: authorizer.imie_nazwisko,
        osoba_zatwierdzajaca_stanowisko: authorizer.stanowisko || '',
        osoba_zatwierdzajaca_telefon: authorizer.telefon || '',
        osoba_zatwierdzajaca_email: authorizer.email || '',
      });
      toast(`Wstawiono osobę autoryzującą „${authorizer.imie_nazwisko}” do oferty.`, 'success');
    },
    [activeOffer, handleStructuredOfferChange, toast]
  );

  const handleApplyPreparerToOffer = useCallback(
    (preparer: AuthorizerRecord) => {
      if (!activeOffer) return;
      handleStructuredOfferChange({
        ...activeOffer,
        pokaz_przygotowal: true,
        osoba_przygotowujaca: preparer.imie_nazwisko,
        osoba_przygotowujaca_stanowisko: preparer.stanowisko || '',
        osoba_przygotowujaca_telefon: preparer.telefon || '',
        osoba_przygotowujaca_email: preparer.email || '',
      });
      toast(`Wstawiono osobę przygotowującą „${preparer.imie_nazwisko}” do oferty.`, 'success');
    },
    [activeOffer, handleStructuredOfferChange, toast]
  );

  const handleSavePersonFromOfferToDb = useCallback(
    async (role: 'authorizer' | 'preparer') => {
      if (!activeOffer) return;
      const name =
        role === 'authorizer'
          ? activeOffer.osoba_zatwierdzajaca
          : activeOffer.osoba_przygotowujaca || '';
      const position =
        role === 'authorizer'
          ? activeOffer.osoba_zatwierdzajaca_stanowisko || ''
          : activeOffer.osoba_przygotowujaca_stanowisko || '';
      const phone =
        role === 'authorizer'
          ? activeOffer.osoba_zatwierdzajaca_telefon || ''
          : activeOffer.osoba_przygotowujaca_telefon || '';
      const email =
        role === 'authorizer'
          ? activeOffer.osoba_zatwierdzajaca_email || ''
          : activeOffer.osoba_przygotowujaca_email || '';

      if (!name.trim()) {
        toast(
          role === 'authorizer'
            ? 'Uzupełnij najpierw imię i nazwisko osoby autoryzującej.'
            : 'Uzupełnij najpierw imię i nazwisko osoby przygotowującej.',
          'error'
        );
        return;
      }
      const cleanName = name.trim().toLowerCase();
      const cleanEmail = email.trim().toLowerCase();
      const existing = authorizers.find(
        (a) =>
          (cleanEmail && (a.email || '').trim().toLowerCase() === cleanEmail) ||
          a.imie_nazwisko.trim().toLowerCase() === cleanName
      );
      try {
        const res = await apiSaveAuthorizer({
          id: existing?.id,
          imie_nazwisko: name,
          stanowisko: position,
          telefon: phone,
          email,
          notatki: existing?.notatki || '',
        });
        setAuthorizers(res.authorizers);
        toast(
          existing
            ? `Zaktualizowano osobę „${res.authorizer.imie_nazwisko}” w bazie.`
            : `Dodano osobę „${res.authorizer.imie_nazwisko}” do bazy.`,
          'success'
        );
      } catch (err: any) {
        toast(err?.message || 'Nie udało się zapisać osoby w bazie.', 'error');
      }
    },
    [activeOffer, authorizers, toast]
  );

  const handleSaveActiveOfferAuthorizerToDb = useCallback(
    () => handleSavePersonFromOfferToDb('authorizer'),
    [handleSavePersonFromOfferToDb]
  );

  const handleSaveActiveOfferPreparerToDb = useCallback(
    () => handleSavePersonFromOfferToDb('preparer'),
    [handleSavePersonFromOfferToDb]
  );

  const handleSaveFavorite = async (payload: {
    id?: string;
    name: string;
    stationType: FavoriteStationType;
    isDefault: boolean;
    description?: string;
    station: StationItem;
  }): Promise<StationFavorite> => {
    const res = await apiSaveFavorite(payload);
    setFavorites(res.favorites);
    toast(
      `Zapisano ulubioną „${res.favorite.name}” (${res.favorite.stationType}).`,
      'success'
    );
    return res.favorite;
  };

  const handleUpdateFavorite = async (
    id: string,
    patch: Partial<{
      name: string;
      stationType: FavoriteStationType;
      isDefault: boolean;
      description: string;
      station: StationItem;
    }>
  ): Promise<StationFavorite> => {
    const res = await apiUpdateFavorite(id, patch);
    setFavorites(res.favorites);
    toast(`Zaktualizowano ulubioną „${res.favorite.name}”.`, 'success');
    return res.favorite;
  };

  const handleDeleteFavorite = async (id: string): Promise<void> => {
    const next = await apiDeleteFavorite(id);
    setFavorites(next);
    toast('Usunięto ulubioną konfigurację.', 'info');
  };

  const handleInsertFavoriteAsNewStation = (favorite: StationFavorite) => {
    if (!activeOffer) return;
    const existingNames = (activeOffer.stations || []).map((s) => s.post_temat);
    const clonedStation = instantiateStationFromFavorite(
      favorite,
      (activeOffer.stations || []).length,
      { existingPostTemats: existingNames }
    );
    handleStructuredOfferChange({
      ...activeOffer,
      stations: [...(activeOffer.stations || []), clonedStation],
    });
    setActiveStationId(clonedStation.id);
    toast(
      `Dodano nową pozycję na bazie ulubionej „${favorite.name}”.`,
      'success'
    );
  };

  const handleLoadFavoriteIntoActiveStation = (favorite: StationFavorite) => {
    if (!activeOffer) return;
    const stations = activeOffer.stations || [];
    const targetIdx = Math.max(
      0,
      stations.findIndex((s) => s.id === activeStationId)
    );
    const targetStation = stations[targetIdx];
    if (!targetStation) {
      handleInsertFavoriteAsNewStation(favorite);
      return;
    }
    const existingNames = stations
      .filter((s) => s.id !== targetStation.id)
      .map((s) => s.post_temat);
    const clonedStation = instantiateStationFromFavorite(favorite, targetIdx, {
      preserveId: targetStation.id,
      existingPostTemats: existingNames,
    });
    const nextStations = stations.map((s, idx) => (idx === targetIdx ? clonedStation : s));
    handleStructuredOfferChange({
      ...activeOffer,
      stations: nextStations,
    });
    toast(
      `Wczytano wzorzec „${favorite.name}” do aktywnej pozycji (niezależna kopia).`,
      'success'
    );
  };

  const handleCreateOfferFromFavorite = (favorite: StationFavorite) => {
    const offerType =
      favorite.stationType === 'ZKSN'
        ? 'zksn'
        : favorite.stationType === 'BEK'
        ? 'stacja_bek'
        : 'stacja_nz';
    handleCreateOffer(offerType, undefined, favorite.id);
  };

  const handleSavePattern = async (
    stationType: PatternStationType,
    pattern: StationPatternRecord
  ): Promise<StationPatternsStore> => {
    const res = await apiSavePattern(stationType, pattern);
    setPatterns(res.patterns);
    toast(
      `Zapisano wzór dokumentu ${stationType}. Nowe pozycje i oferty ${stationType} będą z niego korzystać automatycznie.`,
      'success'
    );
    return res.patterns;
  };

  const handleResetPattern = async (
    stationType: PatternStationType
  ): Promise<StationPatternsStore> => {
    const res = await apiResetPattern(stationType);
    setPatterns(res.patterns);
    toast(`Przywrócono ustawienia fabryczne wzoru ${stationType}.`, 'info');
    return res.patterns;
  };

  const handleAiEnhance = async (
    text: string,
    context: string,
    apply: (val: string) => void
  ) => {
    try {
      toast('Redagowanie tekstu przez AI...', 'info');
      const enhanced = await enhanceTextWithAI(text, context);
      apply(enhanced);
      toast('Zaktualizowano treść techniczną.', 'success');
    } catch (err: any) {
      toast(err?.message || 'Błąd usługi AI.', 'error');
    }
  };

  const handleRefreshBlock = (blockId: string) => {
    if (!activeOffer) return;
    const refreshed = refreshBlockFromUpstream(activeOffer, blockId);
    setConflictedBlockIds((prev) => prev.filter((id) => id !== blockId));
    updateOfferInList(refreshed, true);
  };

  const handleResetAllBlocks = () => {
    if (!activeOffer) return;
    const freshBlocks = generateDocumentBlocksFromOffer(activeOffer);
    setConflictedBlockIds([]);
    updateOfferInList(
      {
        ...activeOffer,
        documentState: { blocks: freshBlocks },
      },
      true
    );
  };

  const closePdfPreview = () => {
    setPdfPreviewState(null);
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleDownloadPdf = async () => {
    if (!activeOffer) return;
    if (pdfPreviewState) {
      triggerBlobDownload(pdfPreviewState.blob, pdfPreviewState.filename);
      toast(
        `Pobrano wygenerowany PDF (${pdfPreviewState.pageCount} str.): ${pdfPreviewState.filename}`,
        'success'
      );
      return;
    }
    setGeneratingPdf(true);
    try {
      const res = await exportOfferToPdf(activeOffer);
      setShowValidationModal(false);
      toast(`Wygenerowano i pobrano PDF (${res.pageCount} str.): ${res.filename}`, 'success');
    } catch (err: any) {
      toast(err?.message || 'Nie udało się wygenerować pliku PDF.', 'error');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleOpenPdfPreview = async () => {
    if (!activeOffer) return;
    setGeneratingPdf(true);
    try {
      const res = await buildOfferPdf(activeOffer);
      setShowValidationModal(false);
      setPdfPreviewState({
        blob: res.blob,
        filename: res.filename,
        pageCount: res.pageCount,
      });
    } catch (err: any) {
      toast(err?.message || 'Nie udało się wygenerować podglądu PDF.', 'error');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handlePrintPdf = () => {
    closePdfPreview();
    setShowValidationModal(false);
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const handleExportDocx = async () => {
    if (!activeOffer) return;
    setShowValidationModal(false);
    try {
      await exportOfferToDocx(activeOffer);
      toast('Wygenerowano i pobrano dokument DOCX.', 'success');
    } catch (err: any) {
      toast(err?.message || 'Nie udało się wygenerować pliku DOCX.', 'error');
    }
  };

  const validationReport = useMemo(
    () => (activeOffer ? validateOfferForExport(activeOffer) : null),
    [activeOffer]
  );

  const isDirty = activeOffer ? dirtyOfferIds.has(activeOffer.id) : false;

  if (loading && !activeOffer) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Ładowanie Generatora Ofert ENCO...
      </div>
    );
  }

  return (
    <div id="app-shell-root" className="flex h-screen flex-col overflow-hidden bg-slate-100">
      {/* Top Bar Contract: Clean 3-zone header */}
      <header className="no-print flex h-14 shrink-0 items-center justify-between gap-8 border-b border-slate-200 bg-white px-5">
        <div className="font-heading text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Generator Ofert <span className="text-[#004a99]">ENCO</span>
        </div>

        {activeOffer && (
          <div className="hidden md:flex items-center gap-2.5 text-xs text-slate-500 min-w-0">
            <div className="flex items-center gap-1 min-w-0 rounded-md border border-slate-200 bg-slate-50/80 px-2.5 py-1">
              <span
                data-testid="active-offer-name"
                title={
                  hasExplicitOfferName(activeOffer)
                    ? activeOffer.offerName
                    : persistedOfferIds.has(activeOffer.id)
                    ? `${getOfferDisplayName(activeOffer)} (starsza oferta bez nazwy własnej)`
                    : 'Nowa oferta — nazwa zostanie nadana przy pierwszym zapisie'
                }
                className={`truncate max-w-[240px] text-xs font-semibold ${
                  hasExplicitOfferName(activeOffer)
                    ? 'text-slate-900'
                    : 'text-slate-600 italic'
                }`}
              >
                {hasExplicitOfferName(activeOffer)
                  ? activeOffer.offerName
                  : persistedOfferIds.has(activeOffer.id)
                  ? getOfferDisplayName(activeOffer)
                  : 'Nowa oferta (bez nazwy)'}
              </span>
              {(persistedOfferIds.has(activeOffer.id) || hasExplicitOfferName(activeOffer)) && (
                <button
                  type="button"
                  onClick={handleOpenRenameModal}
                  aria-label="Zmień nazwę oferty"
                  title="Zmień nazwę oferty"
                  className="ml-0.5 shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-[#004a99] transition-colors"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <span className="font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
              {activeOffer.numer_oferty}
            </span>
            {(hasExplicitOfferName(activeOffer) ||
              !persistedOfferIds.has(activeOffer.id) ||
              getOfferDisplayName(activeOffer) !== (activeOffer.klient_nazwa?.trim() || '')) && (
              <>
                <span aria-hidden="true">/</span>
                <span className="truncate max-w-[200px]">
                  {activeOffer.klient_nazwa || 'Nowy klient'}
                </span>
              </>
            )}
            {isDirty && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-700 whitespace-nowrap">Niezapisane zmiany</span>
              </>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={saving || !activeOffer}
            onClick={handleSaveOffer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5 text-[#004a99]" />
            <span>{saving ? 'Zapisywanie...' : 'Zapisz ofertę'}</span>
          </button>

          <button
            type="button"
            disabled={!activeOffer}
            onClick={handleExportDocx}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-slate-600" />
            <span>Eksport DOCX</span>
          </button>

          <button
            type="button"
            disabled={!activeOffer}
            onClick={() => setShowValidationModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#003773] whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Generuj PDF</span>
          </button>
        </div>
      </header>

      {/* Main Split Body */}
      <div className="print-flow-reset flex flex-1 overflow-hidden">
        <OffersSidebar
          offers={offers}
          selectedOfferId={activeOffer?.id || ''}
          templates={templates}
          favorites={favorites}
          onSelectOffer={handleSelectOffer}
          onCreateOffer={handleCreateOffer}
          onDuplicateOffer={handleDuplicateOffer}
          onDeleteOffer={handleDeleteOffer}
          onImportOffers={handleImportOffers}
          onOpenFavorites={() => setFavoritesModalMode('manage')}
          onOpenPatternConfigurator={() => setShowPatternConfigurator(true)}
          onOpenDictionaries={() => setShowDictionaries(true)}
          onOpenClientsDatabase={() => setShowClientsModal(true)}
          onOpenAuthorizersDatabase={() => setShowAuthorizersModal(true)}
          onOpenStorageBackup={() => {
            refreshStorageInfo();
            setShowStorageModal(true);
          }}
          clientsCount={clients.length}
          authorizersCount={authorizers.length}
          onDeleteTemplate={handleDeleteTemplate}
        />

        {/* Workspace Canvas */}
        <main className="print-flow-reset flex flex-1 flex-col overflow-hidden">
          {/* Workspace Toolbar: 3 Working Modes + Validation Indicator + Side Preview Toggle */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-2.5">
            <div
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
              role="tablist"
              aria-label="Tryby pracy z ofertą"
            >
              <button
                type="button"
                role="tab"
                aria-selected={workMode === 'table'}
                onClick={() => setWorkMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  workMode === 'table'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#004a99]" />
                <span>Tryb 1: Tabela</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={workMode === 'detailed'}
                onClick={() => setWorkMode('detailed')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  workMode === 'detailed'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#004a99]" />
                <span>Tryb 2: Konfigurator</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={workMode === 'document'}
                onClick={() => setWorkMode('document')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  workMode === 'document'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="h-3.5 w-3.5 text-[#004a99]" />
                <span>Tryb 3: Dokument na żywo</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              {validationReport && (
                <button
                  type="button"
                  onClick={() => setShowValidationModal(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <CheckCircle2
                    className={`h-3.5 w-3.5 ${
                      validationReport.overall === 'ok'
                        ? 'text-emerald-600'
                        : validationReport.overall === 'warning'
                        ? 'text-amber-600'
                        : 'text-rose-600'
                    }`}
                  />
                  <span>
                    {validationReport.errorCount > 0
                      ? `Braki wymagane: ${validationReport.errorCount}`
                      : validationReport.warningCount > 0
                      ? `Uwagi: ${validationReport.warningCount}`
                      : 'Oferta kompletna'}
                  </span>
                </button>
              )}

              {activeOffer && workMode !== 'table' && (
                <button
                  type="button"
                  onClick={() => setFavoritesModalMode('save')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#004a99]/30 bg-blue-50/70 px-2.5 py-1.5 text-xs font-semibold text-[#004a99] hover:bg-blue-100 transition-colors whitespace-nowrap"
                >
                  <Star className="h-3.5 w-3.5" />
                  <span>Zapisz ulubioną</span>
                </button>
              )}

              {workMode !== 'document' && (
                <button
                  type="button"
                  onClick={() =>
                    setShowSidePreviewByMode((prev) => ({
                      ...prev,
                      [workMode]: !prev[workMode as 'table' | 'detailed'],
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {showSidePreview ? (
                    <>
                      <PanelRightClose className="h-3.5 w-3.5" />
                      <span>Ukryj podgląd A4</span>
                    </>
                  ) : (
                    <>
                      <PanelRightOpen className="h-3.5 w-3.5" />
                      <span>Pokaż podgląd A4</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Content Split: Editor + Optional Live A4 Preview */}
          {activeOffer && (
            <div className="print-flow-reset flex flex-1 overflow-hidden">
              {workMode === 'document' ? (
                <div className="print-flow-reset flex-1 overflow-y-auto px-6 pb-6 pt-0">
                  <LiveDocumentEditor
                    offer={activeOffer}
                    conflictedBlockIds={conflictedBlockIds}
                    onChangeOffer={handleDocumentOnlyChange}
                    onRefreshBlock={handleRefreshBlock}
                    onResetAllToAuto={handleResetAllBlocks}
                  />
                </div>
              ) : (
                <>
                  {/* Left: Mode 1 or Mode 2 Editor */}
                  <div
                    className={
                      workMode === 'detailed'
                        ? 'no-print flex-1 overflow-hidden min-w-0'
                        : 'no-print flex-1 overflow-y-auto p-5 min-w-0'
                    }
                  >
                    {workMode === 'table' ? (
                      <TableModeEditor
                        offer={activeOffer}
                        constants={constants}
                        clients={clients}
                        authorizers={authorizers}
                        favorites={favorites}
                        patterns={patterns}
                        onAddConstant={handleAddConstant}
                        onChangeOffer={handleStructuredOfferChange}
                        onOpenDetailedStation={(stationId) => {
                          setActiveStationId(stationId);
                          setWorkMode('detailed');
                        }}
                        onOpenClientsDatabase={() => setShowClientsModal(true)}
                        onApplyClientToOffer={handleApplyClientToOffer}
                        onApplyAuthorizerToOffer={handleApplyAuthorizerToOffer}
                        onApplyPreparerToOffer={handleApplyPreparerToOffer}
                        onOpenAuthorizersDatabase={() => setShowAuthorizersModal(true)}
                        onOpenSaveFavoriteModal={() => setFavoritesModalMode('save')}
                        onOpenManageFavoritesModal={() => setFavoritesModalMode('manage')}
                        onInsertFavoriteStation={handleInsertFavoriteAsNewStation}
                      />
                    ) : (
                      <DetailedModeEditor
                        offer={activeOffer}
                        activeStationId={activeStationId}
                        onSelectStation={setActiveStationId}
                        constants={constants}
                        clients={clients}
                        authorizers={authorizers}
                        favorites={favorites}
                        patterns={patterns}
                        onAddConstant={handleAddConstant}
                        onChangeOffer={handleStructuredOfferChange}
                        onSaveAsTemplate={handleSaveAsTemplate}
                        onOpenSaveFavoriteModal={() => setFavoritesModalMode('save')}
                        onOpenManageFavoritesModal={() => setFavoritesModalMode('manage')}
                        onInsertFavoriteStation={handleInsertFavoriteAsNewStation}
                        onApplyClientToOffer={handleApplyClientToOffer}
                        onSaveClientFromOffer={handleSaveActiveOfferClientToDb}
                        onOpenClientsDatabase={() => setShowClientsModal(true)}
                        onApplyAuthorizerToOffer={handleApplyAuthorizerToOffer}
                        onSaveAuthorizerFromOffer={handleSaveActiveOfferAuthorizerToDb}
                        onApplyPreparerToOffer={handleApplyPreparerToOffer}
                        onSavePreparerFromOffer={handleSaveActiveOfferPreparerToDb}
                        onOpenAuthorizersDatabase={() => setShowAuthorizersModal(true)}
                        onAiEnhance={handleAiEnhance}
                      />
                    )}
                  </div>

                  {/* Right: Real-time A4 Preview (also serves as print target when printing from Modes 1/2) */}
                  <div
                    className={`${
                      showSidePreview
                        ? 'hidden md:flex md:w-[350px] lg:w-[420px] xl:w-[500px] 2xl:w-[580px] shrink-0 flex-col border-l border-slate-200 bg-slate-200/60 print:block print:w-auto print:border-0 print:bg-white'
                        : 'pointer-events-none fixed -left-[9999px] top-0 w-[210mm] opacity-0 print:static print:left-0 print:w-auto print:opacity-100 print:pointer-events-auto print:block'
                    }`}
                  >
                    <div className="no-print flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2 text-xs">
                      <span className="font-semibold text-slate-700">
                        Podgląd A4 na żywo
                      </span>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor="preview-zoom" className="text-slate-500">
                          Skala:
                        </label>
                        <select
                          id="preview-zoom"
                          value={String(previewScale)}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPreviewScale(val === 'auto' ? 'auto' : Number(val));
                          }}
                          className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs tabular-nums"
                        >
                          <option value="auto">Dopasuj</option>
                          <option value="0.55">55%</option>
                          <option value="0.62">62%</option>
                          <option value="0.75">75%</option>
                          <option value="0.85">85%</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto overflow-x-auto p-3 print:overflow-visible print:p-0">
                      <A4PaginatorView offer={activeOffer} scale={previewScale} />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Dictionary Modal */}
      {showDictionaries && (
        <ConstantDataEditor
          constants={constants}
          storagePath={storageInfo?.files.find((f) => f.key === 'constants')?.relativePath}
          onSaveConstants={handleSaveConstants}
          onClose={() => setShowDictionaries(false)}
        />
      )}

      {/* Customer Database Modal */}
      {showClientsModal && (
        <ClientsDatabaseModal
          clients={clients}
          activeOffer={activeOffer}
          storagePath={storageInfo?.files.find((f) => f.key === 'clients')?.relativePath}
          onSaveClient={handleSaveClient}
          onDeleteClient={handleDeleteClient}
          onApplyClientToOffer={handleApplyClientToOffer}
          onClose={() => setShowClientsModal(false)}
        />
      )}

      {/* Authorizers Database Modal */}
      {showAuthorizersModal && (
        <AuthorizersDatabaseModal
          authorizers={authorizers}
          activeOffer={activeOffer}
          storagePath={storageInfo?.files.find((f) => f.key === 'authorizers')?.relativePath}
          onSaveAuthorizer={handleSaveAuthorizer}
          onDeleteAuthorizer={handleDeleteAuthorizer}
          onApplyAuthorizerToOffer={handleApplyAuthorizerToOffer}
          onClose={() => setShowAuthorizersModal(false)}
        />
      )}

      {/* Storage Paths & Full Backup Modal */}
      {showStorageModal && (
        <StorageBackupModal
          storageInfo={storageInfo}
          loadingInfo={loadingStorageInfo}
          onRefreshInfo={refreshStorageInfo}
          onAfterRestore={async () => {
            await loadAll(false);
          }}
          onClose={() => setShowStorageModal(false)}
        />
      )}

      {/* Station Favorites Modal (NZ / BEK) */}
      {favoritesModalMode && (
        <FavoritesModal
          initialMode={favoritesModalMode}
          activeOffer={activeOffer}
          activeStationId={activeStationId}
          favorites={favorites}
          constants={constants}
          storagePath={storageInfo?.files.find((f) => f.key === 'favorites')?.relativePath}
          onAddConstant={handleAddConstant}
          onSaveFavorite={handleSaveFavorite}
          onUpdateFavorite={handleUpdateFavorite}
          onDeleteFavorite={handleDeleteFavorite}
          onInsertFavoriteAsNewStation={handleInsertFavoriteAsNewStation}
          onLoadFavoriteIntoActiveStation={handleLoadFavoriteIntoActiveStation}
          onCreateOfferFromFavorite={handleCreateOfferFromFavorite}
          onClose={() => setFavoritesModalMode(null)}
        />
      )}

      {/* Document Pattern Configurator Modal (NZ / BEK / ZKSN) */}
      {showPatternConfigurator && (
        <PatternConfiguratorModal
          patterns={patterns}
          constants={constants}
          authorizers={authorizers}
          storagePath={storageInfo?.files.find((f) => f.key === 'patterns')?.relativePath}
          initialStationType={
            resolvePatternType(
              activeOffer?.stations?.[0]?.budynek?.typ_budynku || activeOffer?.offer_type
            ) || 'NZ'
          }
          onAddConstant={handleAddConstant}
          onSavePattern={handleSavePattern}
          onResetPattern={handleResetPattern}
          onClose={() => setShowPatternConfigurator(false)}
        />
      )}

      {/* Validation & Export Modal */}
      {showValidationModal && validationReport && (
        <ValidationExportModal
          report={validationReport}
          generatingPdf={generatingPdf}
          onClose={() => setShowValidationModal(false)}
          onConfirmDownloadPdf={handleDownloadPdf}
          onConfirmPreviewPdf={handleOpenPdfPreview}
          onConfirmExportDocx={handleExportDocx}
        />
      )}

      {/* In-App Vector PDF Viewer Modal */}
      {pdfPreviewState && activeOffer && (
        <PdfPreviewModal
          offer={activeOffer}
          filename={pdfPreviewState.filename}
          pageCount={pdfPreviewState.pageCount}
          sizeBytes={pdfPreviewState.blob.size}
          onClose={closePdfPreview}
          onDownload={handleDownloadPdf}
          onSystemPrint={handlePrintPdf}
        />
      )}
      {/* Offer Name Modal (First save / Rename / Clone) */}
      {offerNameModal && (
        <OfferNameModal
          mode={offerNameModal.mode}
          initialValue={
            offerNameModal.mode === 'rename'
              ? offerNameModal.offer.offerName?.trim() ||
                getOfferDisplayName(offerNameModal.offer)
              : ''
          }
          contextLabel={
            offerNameModal.mode === 'clone'
              ? `Źródło: ${getOfferDisplayName(offerNameModal.offer)} (${offerNameModal.offer.numer_oferty})`
              : `${offerNameModal.offer.numer_oferty}${
                  offerNameModal.offer.klient_nazwa?.trim()
                    ? ` · ${offerNameModal.offer.klient_nazwa.trim()}`
                    : ''
                }`
          }
          submitting={savingOfferName}
          onCancel={() => {
            if (!savingOfferName) setOfferNameModal(null);
          }}
          onConfirm={handleConfirmOfferNameModal}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <DialogProvider>
      <AppWorkspace />
    </DialogProvider>
  );
}
