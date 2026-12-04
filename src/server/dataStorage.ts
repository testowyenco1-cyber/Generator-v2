/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { ConstantLists, DEFAULT_CONSTANT_LISTS } from '../domain/constants';
import {
  enforceSingleDefaultPerGroup,
  migrateLegacyDefaultTemplatesToFavorites,
  resolveStationFavoriteGroup,
  sanitizeStationForFavorite,
  sortFavoritesList,
} from '../domain/favorites';
import { FavoriteStationType, StationFavorite } from '../domain/types';
import { INITIAL_SAMPLE_OFFERS } from './initialSeed';

export interface StoragePaths {
  appRoot: string;
  dataDir: string;
  envSource: 'ENCO_DATA_DIR' | 'DATA_DIR' | 'default';
  databasesDir: string;
  offersDir: string;
  constantsFile: string;
  clientsFile: string;
  authorizersFile: string;
  favoritesFile: string;
  offersFile: string;
  templatesFile: string;
  legacyFiles: {
    constants: string;
    clients: string;
    authorizers: string;
    favorites: string;
    offers: string;
    templates: string;
  };
}

export interface StorageFileEntry {
  key: 'constants' | 'clients' | 'authorizers' | 'favorites' | 'offers' | 'templates';
  label: string;
  description: string;
  filePath: string;
  relativePath: string;
  exists: boolean;
  recordCount: number;
  sizeBytes: number;
  updatedAt: string | null;
}

export interface StorageInfoResponse {
  dataDir: string;
  databasesDir: string;
  offersDir: string;
  envSource: 'ENCO_DATA_DIR' | 'DATA_DIR' | 'default';
  isExternalDir: boolean;
  files: StorageFileEntry[];
}

export function resolveStoragePaths(options?: {
  cwd?: string;
  env?: Record<string, string | undefined>;
}): StoragePaths {
  const appRoot = options?.cwd || process.cwd();
  const env = options?.env || process.env;
  const encoEnv = (env.ENCO_DATA_DIR || '').trim();
  const dataEnv = (env.DATA_DIR || '').trim();

  let dataDir = path.join(appRoot, 'data');
  let envSource: StoragePaths['envSource'] = 'default';

  if (encoEnv) {
    dataDir = path.resolve(appRoot, encoEnv);
    envSource = 'ENCO_DATA_DIR';
  } else if (dataEnv) {
    dataDir = path.resolve(appRoot, dataEnv);
    envSource = 'DATA_DIR';
  }

  const databasesDir = path.join(dataDir, 'bazy');
  const offersDir = path.join(dataDir, 'oferty');

  return {
    appRoot,
    dataDir,
    envSource,
    databasesDir,
    offersDir,
    constantsFile: path.join(databasesDir, 'slowniki.json'),
    clientsFile: path.join(databasesDir, 'klienci.json'),
    authorizersFile: path.join(databasesDir, 'osoby-autoryzujace.json'),
    favoritesFile: path.join(databasesDir, 'ulubione.json'),
    offersFile: path.join(offersDir, 'oferty.json'),
    templatesFile: path.join(offersDir, 'szablony.json'),
    legacyFiles: {
      constants: path.join(appRoot, 'constants.json'),
      clients: path.join(appRoot, 'clients.json'),
      authorizers: path.join(appRoot, 'authorizers.json'),
      favorites: path.join(appRoot, 'favorites.json'),
      offers: path.join(appRoot, 'offers.json'),
      templates: path.join(appRoot, 'templates.json'),
    },
  };
}

export function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) {
      return fallback;
    }
    const data = fs.readFileSync(filePath, 'utf-8');
    if (!data.trim()) {
      return fallback;
    }
    return JSON.parse(data) as T;
  } catch (error) {
    console.error(`Error reading ${path.basename(filePath)}, returning fallback:`, error);
    return fallback;
  }
}

export function writeJsonFileAtomic(filePath: string, payload: unknown): boolean {
  const dir = path.dirname(filePath);
  const tmpPath = path.join(
    dir,
    `.${path.basename(filePath)}.tmp-${process.pid}-${Date.now()}`
  );
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch (error) {
    console.error(`Error writing ${path.basename(filePath)}:`, error);
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup failure
    }
    return false;
  }
}

export function sanitizeConstantsPayload(payload: unknown): ConstantLists {
  const source =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};
  const sanitized: ConstantLists = { ...DEFAULT_CONSTANT_LISTS };
  for (const key of Object.keys(DEFAULT_CONSTANT_LISTS) as Array<keyof ConstantLists>) {
    if (Array.isArray(source[key])) {
      sanitized[key] = source[key]
        .filter((item: unknown): item is string => typeof item === 'string')
        .map((item: string) => item.trim())
        .filter(Boolean);
    }
  }
  return sanitized;
}

export function sortClientsAlphabetically(list: any[]): any[] {
  return [...list].sort((a, b) =>
    String(a?.nazwa || '').localeCompare(String(b?.nazwa || ''), 'pl')
  );
}

export function sortAuthorizersAlphabetically(list: any[]): any[] {
  return [...list].sort((a, b) =>
    String(a?.imie_nazwisko || '').localeCompare(String(b?.imie_nazwisko || ''), 'pl')
  );
}

function buildSeedClientsFromOffers(offers: any[]): any[] {
  const seen = new Set<string>();
  const seeded: any[] = [];
  for (const o of offers) {
    const name = String(o?.klient_nazwa || '').trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    seeded.push({
      id: `cli-seed-${seeded.length + 1}`,
      nazwa: name,
      adres: String(o?.klient_adres || '').trim(),
      miejscowosc_kod: String(o?.klient_miejscowosc_kod || '').trim(),
      nip: String(o?.klient_nip || '').trim(),
      osoba_kontaktowa: String(o?.klient_osoba_kontaktowa || '').trim(),
      stanowisko: String(o?.klient_stanowisko || '').trim(),
      telefon: String(o?.klient_telefon || '').trim(),
      email: String(o?.klient_email || '').trim(),
      notatki: '',
      updatedAt: new Date().toISOString(),
    });
  }
  return sortClientsAlphabetically(seeded);
}

function buildSeedAuthorizersFromOffers(offers: any[]): any[] {
  const seen = new Set<string>();
  const seeded: any[] = [];
  for (const o of offers) {
    const name = String(o?.osoba_zatwierdzajaca || '').trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    seeded.push({
      id: `auth-seed-${seeded.length + 1}`,
      imie_nazwisko: name,
      stanowisko: String(
        o?.osoba_zatwierdzajaca_stanowisko || 'Specjalista ds. Ofertowania'
      ).trim(),
      telefon: String(o?.osoba_zatwierdzajaca_telefon || '').trim(),
      email: String(o?.osoba_zatwierdzajaca_email || '').trim(),
      notatki: '',
      updatedAt: new Date().toISOString(),
    });
  }
  if (!seen.has('barbara baprawska')) {
    seeded.push({
      id: `auth-seed-${seeded.length + 1}`,
      imie_nazwisko: 'Barbara Baprawska',
      stanowisko: 'Specjalista ds. Ofertowania',
      telefon: '(22) 543 72 31',
      email: 'bbaprawska@grupaenco.pl',
      notatki: '',
      updatedAt: new Date().toISOString(),
    });
  }
  return sortAuthorizersAlphabetically(seeded);
}

/**
 * Ensures dedicated separated folders/files exist inside DATA_DIR.
 * Never overwrites existing files in DATA_DIR — only copies legacy root JSONs
 * or seeds defaults when a file does not exist yet.
 */
export function ensureStorageInitialized(paths: StoragePaths): void {
  fs.mkdirSync(paths.databasesDir, { recursive: true });
  fs.mkdirSync(paths.offersDir, { recursive: true });

  // 1. Offers
  if (!fs.existsSync(paths.offersFile)) {
    const legacyOffers = fs.existsSync(paths.legacyFiles.offers)
      ? readJsonFile<unknown>(paths.legacyFiles.offers, INITIAL_SAMPLE_OFFERS)
      : INITIAL_SAMPLE_OFFERS;
    writeJsonFileAtomic(
      paths.offersFile,
      Array.isArray(legacyOffers) ? legacyOffers : INITIAL_SAMPLE_OFFERS
    );
  }

  const currentOffers = readOffers(paths);

  // 2. Templates / default offers
  if (!fs.existsSync(paths.templatesFile)) {
    const legacyTemplates = fs.existsSync(paths.legacyFiles.templates)
      ? readJsonFile<unknown>(paths.legacyFiles.templates, {})
      : {};
    const validTemplates =
      legacyTemplates && typeof legacyTemplates === 'object' && !Array.isArray(legacyTemplates)
        ? legacyTemplates
        : {};
    writeJsonFileAtomic(paths.templatesFile, validTemplates);
  }

  // 3. Technical dictionaries (Słowniki)
  if (!fs.existsSync(paths.constantsFile)) {
    const legacyConstants = fs.existsSync(paths.legacyFiles.constants)
      ? readJsonFile<unknown>(paths.legacyFiles.constants, {})
      : {};
    writeJsonFileAtomic(paths.constantsFile, sanitizeConstantsPayload(legacyConstants));
  }

  // 4. Clients database (Baza klientów)
  if (!fs.existsSync(paths.clientsFile)) {
    const legacyClients = fs.existsSync(paths.legacyFiles.clients)
      ? readJsonFile<unknown>(paths.legacyFiles.clients, null)
      : null;
    const seededClients = Array.isArray(legacyClients)
      ? sortClientsAlphabetically(legacyClients)
      : buildSeedClientsFromOffers(currentOffers);
    writeJsonFileAtomic(paths.clientsFile, seededClients);
  }

  // 5. Authorizers database (Baza osób autoryzujących)
  if (!fs.existsSync(paths.authorizersFile)) {
    const legacyAuthorizers = fs.existsSync(paths.legacyFiles.authorizers)
      ? readJsonFile<unknown>(paths.legacyFiles.authorizers, null)
      : null;
    const seededAuthorizers = Array.isArray(legacyAuthorizers)
      ? sortAuthorizersAlphabetically(legacyAuthorizers)
      : buildSeedAuthorizersFromOffers(currentOffers);
    writeJsonFileAtomic(paths.authorizersFile, seededAuthorizers);
  }

  // 6. Station favorites (Baza ulubionych konfiguracji NZ / BEK)
  if (!fs.existsSync(paths.favoritesFile)) {
    const legacyFavorites = fs.existsSync(paths.legacyFiles.favorites)
      ? readJsonFile<unknown>(paths.legacyFiles.favorites, null)
      : null;
    const initialFavorites = Array.isArray(legacyFavorites)
      ? normalizeFavoritesCollection(legacyFavorites)
      : migrateLegacyDefaultTemplatesToFavorites(readTemplates(paths));
    writeJsonFileAtomic(paths.favoritesFile, initialFavorites);
  }
}

export function readOffers(paths: StoragePaths): any[] {
  const parsed = readJsonFile<unknown>(paths.offersFile, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function writeOffers(paths: StoragePaths, offers: any[]): boolean {
  return writeJsonFileAtomic(paths.offersFile, offers);
}

export function readConstants(paths: StoragePaths): ConstantLists {
  const stored = readJsonFile<Partial<ConstantLists>>(paths.constantsFile, {});
  const storedObj = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  const merged: ConstantLists = { ...DEFAULT_CONSTANT_LISTS };
  for (const key of Object.keys(DEFAULT_CONSTANT_LISTS) as Array<keyof ConstantLists>) {
    if (Array.isArray(storedObj[key])) {
      merged[key] = storedObj[key] as string[];
    }
  }
  return merged;
}

export function writeConstants(paths: StoragePaths, lists: ConstantLists): boolean {
  return writeJsonFileAtomic(paths.constantsFile, lists);
}

export function readTemplates(paths: StoragePaths): Record<string, any> {
  const stored = readJsonFile<Record<string, any>>(paths.templatesFile, {});
  return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
}

export function writeTemplates(paths: StoragePaths, templates: Record<string, any>): boolean {
  return writeJsonFileAtomic(paths.templatesFile, templates);
}

export function readClients(paths: StoragePaths): any[] {
  const parsed = readJsonFile<unknown>(paths.clientsFile, []);
  return sortClientsAlphabetically(Array.isArray(parsed) ? parsed : []);
}

export function writeClients(paths: StoragePaths, clients: any[]): boolean {
  return writeJsonFileAtomic(paths.clientsFile, sortClientsAlphabetically(clients));
}

export function readAuthorizers(paths: StoragePaths): any[] {
  const parsed = readJsonFile<unknown>(paths.authorizersFile, []);
  return sortAuthorizersAlphabetically(Array.isArray(parsed) ? parsed : []);
}

export function writeAuthorizers(paths: StoragePaths, authorizers: any[]): boolean {
  return writeJsonFileAtomic(paths.authorizersFile, sortAuthorizersAlphabetically(authorizers));
}

export function sanitizeFavoriteRecord(raw: unknown): StationFavorite | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const name = typeof src.name === 'string' ? src.name.trim().slice(0, 160) : '';
  if (!name) return null;

  const rawStation = src.station;
  if (!rawStation || typeof rawStation !== 'object' || Array.isArray(rawStation)) {
    return null;
  }

  const rawType = typeof src.stationType === 'string' ? src.stationType.trim().toUpperCase() : '';
  const stationType: FavoriteStationType =
    rawType === 'BEK' || rawType === 'NZ'
      ? (rawType as FavoriteStationType)
      : resolveStationFavoriteGroup(rawStation as any);

  const now = new Date().toISOString();
  const id =
    typeof src.id === 'string' && src.id.trim()
      ? src.id.trim().slice(0, 100)
      : `fav-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const description =
    typeof src.description === 'string' ? src.description.trim().slice(0, 500) : '';

  return {
    id,
    name,
    stationType,
    isDefault: Boolean(src.isDefault),
    ...(description ? { description } : {}),
    station: sanitizeStationForFavorite(rawStation as any, stationType),
    createdAt: typeof src.createdAt === 'string' && src.createdAt.trim() ? src.createdAt : now,
    updatedAt: typeof src.updatedAt === 'string' && src.updatedAt.trim() ? src.updatedAt : now,
  };
}

export function normalizeFavoritesCollection(rawList: unknown[]): StationFavorite[] {
  const seenIds = new Set<string>();
  const defaultSeen: Record<FavoriteStationType, boolean> = { NZ: false, BEK: false };
  const cleaned: StationFavorite[] = [];

  for (const item of rawList) {
    const rec = sanitizeFavoriteRecord(item);
    if (!rec || seenIds.has(rec.id)) continue;
    seenIds.add(rec.id);
    let isDefault = rec.isDefault;
    if (isDefault) {
      if (defaultSeen[rec.stationType]) {
        isDefault = false;
      } else {
        defaultSeen[rec.stationType] = true;
      }
    }
    cleaned.push({ ...rec, isDefault });
  }

  return sortFavoritesList(cleaned);
}

export function readFavorites(paths: StoragePaths): StationFavorite[] {
  const parsed = readJsonFile<unknown>(paths.favoritesFile, []);
  return normalizeFavoritesCollection(Array.isArray(parsed) ? parsed : []);
}

export function writeFavorites(paths: StoragePaths, favorites: StationFavorite[]): boolean {
  return writeJsonFileAtomic(paths.favoritesFile, normalizeFavoritesCollection(favorites));
}

export function upsertFavoriteRecord(
  paths: StoragePaths,
  rawPayload: unknown
): { favorite: StationFavorite; favorites: StationFavorite[] } {
  const sanitized = sanitizeFavoriteRecord(rawPayload);
  if (!sanitized) {
    throw new Error('Nazwa ulubionej oraz konfiguracja stacji są wymagane.');
  }

  const now = new Date().toISOString();
  const current = readFavorites(paths);
  const existingIdx = current.findIndex((f) => f.id === sanitized.id);
  const record: StationFavorite = {
    ...sanitized,
    createdAt: existingIdx >= 0 ? current[existingIdx].createdAt || now : now,
    updatedAt: now,
  };

  let next = [...current];
  if (existingIdx >= 0) {
    next[existingIdx] = record;
  } else {
    next.push(record);
  }

  next = enforceSingleDefaultPerGroup(next, record.id, record.stationType, record.isDefault);
  const sorted = sortFavoritesList(next);
  if (!writeFavorites(paths, sorted)) {
    throw new Error('Nie udało się zapisać ulubionej konfiguracji na serwerze.');
  }
  const savedFavorite = sorted.find((f) => f.id === record.id) || record;
  return { favorite: savedFavorite, favorites: sorted };
}

export function patchFavoriteRecord(
  paths: StoragePaths,
  id: string,
  rawPatch: unknown
): { favorite: StationFavorite; favorites: StationFavorite[] } | null {
  if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) {
    throw new Error('Nieprawidłowe dane aktualizacji ulubionej.');
  }
  const current = readFavorites(paths);
  const existingIdx = current.findIndex((f) => f.id === id);
  if (existingIdx < 0) return null;

  const existing = current[existingIdx];
  const patch = rawPatch as Record<string, unknown>;

  const nextName =
    patch.name !== undefined
      ? typeof patch.name === 'string'
        ? patch.name.trim().slice(0, 160)
        : ''
      : existing.name;
  if (!nextName) {
    throw new Error('Nazwa ulubionej konfiguracji nie może być pusta.');
  }

  const rawType =
    typeof patch.stationType === 'string' ? patch.stationType.trim().toUpperCase() : '';
  const nextType: FavoriteStationType =
    rawType === 'BEK' || rawType === 'NZ'
      ? (rawType as FavoriteStationType)
      : existing.stationType;

  const nextDescription =
    patch.description !== undefined
      ? typeof patch.description === 'string'
        ? patch.description.trim().slice(0, 500)
        : ''
      : existing.description || '';

  const nextStationRaw =
    patch.station && typeof patch.station === 'object' && !Array.isArray(patch.station)
      ? patch.station
      : existing.station;

  const nextIsDefault =
    patch.isDefault !== undefined ? Boolean(patch.isDefault) : existing.isDefault;

  const updated: StationFavorite = {
    id: existing.id,
    name: nextName,
    stationType: nextType,
    isDefault: nextIsDefault,
    ...(nextDescription ? { description: nextDescription } : {}),
    station: sanitizeStationForFavorite(nextStationRaw as any, nextType),
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  };

  let next = current.map((f) => (f.id === id ? updated : f));
  next = enforceSingleDefaultPerGroup(next, updated.id, updated.stationType, updated.isDefault);
  const sorted = sortFavoritesList(next);
  if (!writeFavorites(paths, sorted)) {
    throw new Error('Nie udało się zaktualizować ulubionej konfiguracji na serwerze.');
  }
  const savedFavorite = sorted.find((f) => f.id === updated.id) || updated;
  return { favorite: savedFavorite, favorites: sorted };
}

export function deleteFavoriteRecord(
  paths: StoragePaths,
  id: string
): StationFavorite[] | null {
  const current = readFavorites(paths);
  const filtered = current.filter((f) => f.id !== id);
  if (filtered.length === current.length) return null;
  if (!writeFavorites(paths, filtered)) {
    throw new Error('Nie udało się usunąć ulubionej konfiguracji.');
  }
  return sortFavoritesList(filtered);
}

function inspectFileEntry(
  paths: StoragePaths,
  key: StorageFileEntry['key'],
  label: string,
  description: string,
  filePath: string,
  recordCount: number
): StorageFileEntry {
  const exists = fs.existsSync(filePath);
  let sizeBytes = 0;
  let updatedAt: string | null = null;
  if (exists) {
    try {
      const stat = fs.statSync(filePath);
      sizeBytes = stat.size;
      updatedAt = stat.mtime.toISOString();
    } catch {
      // ignore stat errors
    }
  }
  const rel = path.relative(paths.appRoot, filePath);
  const relativePath = rel && !rel.startsWith('..') ? rel : filePath;
  return {
    key,
    label,
    description,
    filePath,
    relativePath,
    exists,
    recordCount,
    sizeBytes,
    updatedAt,
  };
}

export function getStorageInfo(paths: StoragePaths): StorageInfoResponse {
  const constants = readConstants(paths);
  const constantsEntriesCount = Object.values(constants).reduce(
    (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
    0
  );
  const clients = readClients(paths);
  const authorizers = readAuthorizers(paths);
  const favorites = readFavorites(paths);
  const offers = readOffers(paths);
  const templates = readTemplates(paths);

  const relDataDir = path.relative(paths.appRoot, paths.dataDir);
  const isExternalDir =
    relDataDir !== '' && (relDataDir.startsWith('..') || path.isAbsolute(relDataDir));

  return {
    dataDir: paths.dataDir,
    databasesDir: paths.databasesDir,
    offersDir: paths.offersDir,
    envSource: paths.envSource,
    isExternalDir,
    files: [
      inspectFileEntry(
        paths,
        'constants',
        'Baza słowników technicznych',
        'Listy podpowiedzi technicznych, rozdzielnic, aparatury i opisów ENCO.',
        paths.constantsFile,
        constantsEntriesCount
      ),
      inspectFileEntry(
        paths,
        'clients',
        'Baza klientów ENCO',
        'Dane zamawiających, adresy, NIP i osoby kontaktowe.',
        paths.clientsFile,
        clients.length
      ),
      inspectFileEntry(
        paths,
        'authorizers',
        'Baza osób autoryzujących',
        'Lista osób upoważnionych do podpisywania ofert wraz z danymi kontaktowymi.',
        paths.authorizersFile,
        authorizers.length
      ),
      inspectFileEntry(
        paths,
        'favorites',
        'Ulubione konfiguracje stacji (NZ / BEK)',
        'Zapisane wzorce stacji NZ i BEK oraz przypisane im konfiguracje domyślne.',
        paths.favoritesFile,
        favorites.length
      ),
      inspectFileEntry(
        paths,
        'offers',
        'Baza ofert handlowych',
        'Wszystkie zapisane oferty wraz z konfiguracjami stacji i dokumentami.',
        paths.offersFile,
        offers.length
      ),
      inspectFileEntry(
        paths,
        'templates',
        'Wzory ofert ENCO',
        'Zapisane pełne szablony dokumentów ofertowych.',
        paths.templatesFile,
        Object.keys(templates).length
      ),
    ],
  };
}

export interface FullBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  constants: ConstantLists;
  clients: any[];
  authorizers: any[];
  favorites: StationFavorite[];
  templates: Record<string, any>;
  offers: any[];
}

export function exportFullBackup(paths: StoragePaths): FullBackupPayload {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    constants: readConstants(paths),
    clients: readClients(paths),
    authorizers: readAuthorizers(paths),
    favorites: readFavorites(paths),
    templates: readTemplates(paths),
    offers: readOffers(paths),
  };
}

export function restoreFullBackup(
  paths: StoragePaths,
  payload: unknown,
  options?: { includeOffers?: boolean }
): {
  restoredKeys: Array<
    'constants' | 'clients' | 'authorizers' | 'favorites' | 'templates' | 'offers'
  >;
} {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Nieprawidłowy format pliku kopii zapasowej JSON.');
  }
  const src = payload as Record<string, unknown>;
  const restoredKeys: Array<
    'constants' | 'clients' | 'authorizers' | 'favorites' | 'templates' | 'offers'
  > = [];

  if (src.constants && typeof src.constants === 'object' && !Array.isArray(src.constants)) {
    if (!writeConstants(paths, sanitizeConstantsPayload(src.constants))) {
      throw new Error('Nie udało się zapisać bazy słowników.');
    }
    restoredKeys.push('constants');
  }

  if (Array.isArray(src.clients)) {
    const validClients = src.clients.filter(
      (c) => c && typeof c === 'object' && typeof c.nazwa === 'string' && c.nazwa.trim()
    );
    if (!writeClients(paths, validClients)) {
      throw new Error('Nie udało się zapisać bazy klientów.');
    }
    restoredKeys.push('clients');
  }

  if (Array.isArray(src.authorizers)) {
    const validAuthorizers = src.authorizers.filter(
      (a) =>
        a &&
        typeof a === 'object' &&
        typeof a.imie_nazwisko === 'string' &&
        a.imie_nazwisko.trim()
    );
    if (!writeAuthorizers(paths, validAuthorizers)) {
      throw new Error('Nie udało się zapisać bazy osób autoryzujących.');
    }
    restoredKeys.push('authorizers');
  }

  if (Array.isArray(src.favorites)) {
    const normalizedFavorites = normalizeFavoritesCollection(src.favorites);
    if (!writeFavorites(paths, normalizedFavorites)) {
      throw new Error('Nie udało się zapisać ulubionych konfiguracji.');
    }
    restoredKeys.push('favorites');
  }

  if (src.templates && typeof src.templates === 'object' && !Array.isArray(src.templates)) {
    if (!writeTemplates(paths, src.templates as Record<string, any>)) {
      throw new Error('Nie udało się zapisać wzorów ofert.');
    }
    restoredKeys.push('templates');
  }

  if (options?.includeOffers !== false && Array.isArray(src.offers)) {
    const validOffers = src.offers.filter(
      (o) => o && typeof o === 'object' && typeof o.id === 'string' && o.id.trim()
    );
    if (!writeOffers(paths, validOffers)) {
      throw new Error('Nie udało się zapisać bazy ofert.');
    }
    restoredKeys.push('offers');
  }

  if (restoredKeys.length === 0) {
    throw new Error('Plik kopii zapasowej nie zawiera rozpoznawalnych baz danych ENCO.');
  }

  return { restoredKeys };
}
