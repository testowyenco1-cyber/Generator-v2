/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  FolderTree,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { StorageInfoResponse } from '../domain/types';
import { fetchFullBackup, restoreFullBackup } from '../services/api';
import { useDialog } from './ui/DialogProvider';

interface StorageBackupModalProps {
  storageInfo: StorageInfoResponse | null;
  loadingInfo: boolean;
  onRefreshInfo: () => Promise<void>;
  onAfterRestore: () => Promise<void>;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pl-PL', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function StorageBackupModal({
  storageInfo,
  loadingInfo,
  onRefreshInfo,
  onAfterRestore,
  onClose,
}: StorageBackupModalProps) {
  const { confirm, toast } = useDialog();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [includeOffersOnRestore, setIncludeOffersOnRestore] = useState(true);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
      toast('Skopiowano ścieżkę do schowka.', 'info');
    } catch {
      toast('Nie udało się skopiować do schowka.', 'error');
    }
  };

  const handleDownloadFullBackup = async () => {
    setDownloading(true);
    try {
      const payload = await fetchFullBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `enco_kopia_baz_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('Pobrano pełną kopię zapasową wszystkich baz (JSON).', 'success');
    } catch (err: any) {
      toast(err?.message || 'Nie udało się pobrać kopii zapasowej.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    let parsed: any = null;
    try {
      const raw = await file.text();
      parsed = JSON.parse(raw);
    } catch {
      toast('Wybrany plik nie jest prawidłowym plikiem JSON.', 'error');
      return;
    }

    const ok = await confirm({
      title: 'Przywrócić bazy z kopii zapasowej?',
      message: includeOffersOnRestore
        ? 'Z pliku kopii zostaną przywrócone: słowniki, klienci, osoby autoryzujące, ulubione stacje, wzory dokumentów NZ/BEK/ZKSN, szablony oraz oferty. Obecne dane w tych plikach zostaną zastąpione.'
        : 'Z pliku kopii zostaną przywrócone: słowniki, klienci, osoby autoryzujące, ulubione stacje, wzory dokumentów NZ/BEK/ZKSN oraz szablony. Istniejące oferty pozostaną bez zmian.',
      danger: true,
      confirmLabel: 'Przywróć bazy',
    });
    if (!ok) return;

    setRestoring(true);
    try {
      const res = await restoreFullBackup(parsed, includeOffersOnRestore);
      await onAfterRestore();
      toast(
        `Przywrócono bazy z kopii (${res.restoredKeys.length} plików).`,
        'success'
      );
    } catch (err: any) {
      toast(err?.message || 'Nie udało się przywrócić kopii zapasowej.', 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="storage-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-[#004a99]" />
            <div>
              <h2 id="storage-modal-title" className="text-base font-bold text-slate-900">
                Lokalizacja plików baz danych i kopia zapasowa
              </h2>
              <p className="text-xs text-slate-500">
                Oddzielone pliki słowników, klientów, osób autoryzujących, ulubionych stacji, wzorów dokumentów NZ/BEK/ZKSN, szablonów oraz ofert na serwerze.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Zamknij okno lokalizacji baz"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Active Data Root Banner */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <FolderTree className="h-4 w-4 text-[#004a99]" />
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Aktywny folder główny danych serwera
                  </span>
                  <span className="rounded bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-[#004a99]">
                    {storageInfo?.envSource === 'default'
                      ? 'Domyślny katalog ./data'
                      : `Zmienna ${storageInfo?.envSource || 'DATA_DIR'}`}
                  </span>
                  {storageInfo?.isExternalDir && (
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      Folder zewnętrzny (poza kodem aplikacji)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <code className="block truncate rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900">
                    {storageInfo?.dataDir || 'Ładowanie...'}
                  </code>
                  {storageInfo?.dataDir && (
                    <button
                      type="button"
                      onClick={() => handleCopy('root', storageInfo.dataDir)}
                      title="Kopiuj ścieżkę folderu głównego"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {copiedKey === 'root' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>Kopiuj</span>
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={loadingInfo}
                onClick={onRefreshInfo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingInfo ? 'animate-spin' : ''}`} />
                <span>Odśwież stan</span>
              </button>
            </div>
          </div>

          {/* Separated Files Table/Cards */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Oddzielone pliki baz danych (JSON)
            </h3>

            <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {(storageInfo?.files || []).map((entry) => (
                <div
                  key={entry.key}
                  className="flex flex-col gap-2.5 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Database className="h-4 w-4 shrink-0 text-[#004a99]" />
                      <span className="text-sm font-bold text-slate-900">{entry.label}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                        {entry.recordCount} poz.
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {formatBytes(entry.sizeBytes)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">{entry.description}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-800">
                        {entry.relativePath}
                      </code>
                      <span className="truncate font-mono text-[11px] text-slate-400">
                        ({entry.filePath})
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      Zmiana: {formatDateTime(entry.updatedAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(entry.key, entry.filePath)}
                      aria-label={`Kopiuj ścieżkę pliku ${entry.label}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {copiedKey === entry.key ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>Kopiuj ścieżkę</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Server Update Protection Instructions */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="space-y-1.5 text-xs text-slate-700">
                <p className="font-bold text-slate-900">
                  Jak zabezpieczyć bazy przed resetem podczas aktualizacji serwera?
                </p>
                <ul className="list-disc space-y-1 pl-4">
                  <li>
                    Wszystkie dane znajdują się w osobnym folderze{' '}
                    <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">data/</code>{' '}
                    (podfoldery <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">data/bazy/</code> oraz{' '}
                    <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">data/oferty/</code>),
                    który jest wykluczony z repozytorium (`.gitignore`) i nigdy nie jest nadpisywany przy starcie serwera.
                  </li>
                  <li>
                    Jeśli aktualizacje serwera nadpisują cały katalog projektu lub uruchamiasz aplikację w kontenerze/Dockerze,
                    ustaw zmienną środowiskową{' '}
                    <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">
                      ENCO_DATA_DIR=/sciezka/poza/kodem
                    </code>{' '}
                    (np. podpięty wolumen) lub zachowaj katalog{' '}
                    <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">data/</code> pomiędzy wdrożeniami.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Footer: Full Backup & Restore */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadFullBackup}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#004a99] px-4 py-2 text-xs font-semibold text-white hover:bg-[#003773] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{downloading ? 'Pakowanie...' : 'Pobierz kopię wszystkich baz (JSON)'}</span>
            </button>

            <button
              type="button"
              disabled={restoring}
              onClick={() => restoreInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5 text-[#004a99]" />
              <span>{restoring ? 'Przywracanie...' : 'Przywróć z pliku kopii (JSON)'}</span>
            </button>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreFileChange}
              className="hidden"
            />

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeOffersOnRestore}
                onChange={(e) => setIncludeOffersOnRestore(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99] focus:ring-[#004a99]"
              />
              <span>Uwzględnij również oferty</span>
            </label>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Zamknij
          </button>
        </div>
      </div>
    </div>
  );
}
