/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ConstantLists } from '../domain/constants';
import { normalizeAndMigrateConstants } from '../domain/mvDictionaries';
import {
  AuthorizerRecord,
  ClientRecord,
  FavoriteStationType,
  FullBackupPayload,
  PatternStationType,
  StationFavorite,
  StationItem,
  StationPatternRecord,
  StationPatternsStore,
  StorageInfoResponse,
  UnifiedOffer,
} from '../domain/types';
import { migrateLegacyOffer, normalizeStationItem } from '../domain/migration';
import { normalizePatternsStore } from '../domain/patterns';
import { refreshBlockFromUpstream, syncDocumentWithOffer } from '../domain/documentGenerator';

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as any)?.error || `Błąd serwera (${res.status})`);
  }
  return data as T;
}

export async function fetchOffers(): Promise<UnifiedOffer[]> {
  const res = await fetch('/api/offers');
  const raw = await parseJsonResponse<any[]>(res);
  return (Array.isArray(raw) ? raw : []).map((item) => {
    const migrated = migrateLegacyOffer(item);
    if (migrated.documentState.blocks.length === 0) {
      return syncDocumentWithOffer(migrated).offer;
    }
    let current = migrated;
    const legacyAuthBlock = current.documentState.blocks.find(
      (b) =>
        b.sourceKey === 'closing:auth' &&
        !b.isManuallyEdited &&
        b.authorization &&
        b.authorization.showPreparer === undefined
    );
    if (legacyAuthBlock) {
      current = refreshBlockFromUpstream(current, legacyAuthBlock.id);
    }
    const staleBuildingListBlocks = current.documentState.blocks.filter(
      (b) =>
        !b.isManuallyEdited &&
        b.sourceKey?.endsWith(':building:list') &&
        Array.isArray(b.items) &&
        b.items.some(
          (it) =>
            (it.id.startsWith('b-conduits-') &&
              it.id !== 'b-conduits-heading' &&
              /^0+(?:[.,]0+)?×/.test(String(it.text || '').trim())) ||
            (it.id.startsWith('b-ral-') &&
              it.id !== 'b-ral-heading' &&
              /^(brak|standard)$/i.test(String(it.text || '').trim()))
        )
    );
    for (const blk of staleBuildingListBlocks) {
      current = refreshBlockFromUpstream(current, blk.id);
    }
    const staleBuildingHeadingBlocks = current.documentState.blocks.filter(
      (b) =>
        !b.isManuallyEdited &&
        /:building(?::\d+)?:heading$/.test(b.sourceKey || '') &&
        /\((?:\d+×\s*)?(?:NZ|BEK)(?:\s*·\s*\d+\s*szt\.)?\)$/i.test(String(b.title || '').trim())
    );
    for (const blk of staleBuildingHeadingBlocks) {
      current = refreshBlockFromUpstream(current, blk.id);
    }
    return current;
  });
}

export async function saveOffer(offer: UnifiedOffer): Promise<UnifiedOffer> {
  const payload: UnifiedOffer = {
    ...offer,
    updatedAt: new Date().toISOString(),
  };
  const res = await fetch('/api/offers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<{ offer: any }>(res);
  return migrateLegacyOffer(data.offer);
}

export async function renameOffer(id: string, offerName: string): Promise<UnifiedOffer> {
  const res = await fetch(`/api/offers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ offerName: offerName.trim() }),
  });
  const data = await parseJsonResponse<{ offer: any }>(res);
  return migrateLegacyOffer(data.offer);
}

export async function deleteOffer(id: string): Promise<void> {
  const res = await fetch(`/api/offers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJsonResponse<{ status: string }>(res);
}

export async function fetchConstants(): Promise<ConstantLists> {
  const res = await fetch('/api/constants');
  const raw = await parseJsonResponse<unknown>(res);
  return normalizeAndMigrateConstants(raw);
}

export async function saveConstants(lists: ConstantLists): Promise<ConstantLists> {
  const res = await fetch('/api/constants', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(lists),
  });
  const raw = await parseJsonResponse<unknown>(res);
  return normalizeAndMigrateConstants(raw);
}

export async function fetchTemplates(): Promise<Record<string, UnifiedOffer>> {
  const res = await fetch('/api/templates');
  const raw = await parseJsonResponse<Record<string, any>>(res);
  const out: Record<string, UnifiedOffer> = {};
  for (const [k, v] of Object.entries(raw || {})) {
    out[k] = migrateLegacyOffer(v);
  }
  return out;
}

export async function saveTemplate(
  key: string,
  template: UnifiedOffer
): Promise<Record<string, UnifiedOffer>> {
  const res = await fetch('/api/templates', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, template }),
  });
  const data = await parseJsonResponse<{ templates: Record<string, any> }>(res);
  const out: Record<string, UnifiedOffer> = {};
  for (const [k, v] of Object.entries(data.templates || {})) {
    out[k] = migrateLegacyOffer(v);
  }
  return out;
}

export async function deleteTemplate(key: string): Promise<Record<string, UnifiedOffer>> {
  const res = await fetch(`/api/templates/${encodeURIComponent(key)}`, {
    method: 'DELETE',
  });
  const data = await parseJsonResponse<{ templates: Record<string, any> }>(res);
  const out: Record<string, UnifiedOffer> = {};
  for (const [k, v] of Object.entries(data.templates || {})) {
    out[k] = migrateLegacyOffer(v);
  }
  return out;
}

export async function enhanceTextWithAI(text: string, context?: string): Promise<string> {
  const res = await fetch('/api/gemini/enhance', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, context }),
  });
  const data = await parseJsonResponse<{ enhancedText: string }>(res);
  return data.enhancedText;
}

export async function fetchClients(): Promise<ClientRecord[]> {
  const res = await fetch('/api/clients');
  const raw = await parseJsonResponse<ClientRecord[]>(res);
  return Array.isArray(raw) ? raw : [];
}

export async function saveClient(
  client: Omit<ClientRecord, 'id'> & { id?: string }
): Promise<{ client: ClientRecord; clients: ClientRecord[] }> {
  const res = await fetch('/api/clients', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(client),
  });
  return parseJsonResponse<{ client: ClientRecord; clients: ClientRecord[] }>(res);
}

export async function deleteClient(id: string): Promise<ClientRecord[]> {
  const res = await fetch(`/api/clients/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = await parseJsonResponse<{ clients: ClientRecord[] }>(res);
  return Array.isArray(data.clients) ? data.clients : [];
}

export async function fetchAuthorizers(): Promise<AuthorizerRecord[]> {
  const res = await fetch('/api/authorizers');
  const raw = await parseJsonResponse<AuthorizerRecord[]>(res);
  return Array.isArray(raw) ? raw : [];
}

export async function saveAuthorizer(
  authorizer: Omit<AuthorizerRecord, 'id'> & { id?: string }
): Promise<{ authorizer: AuthorizerRecord; authorizers: AuthorizerRecord[] }> {
  const res = await fetch('/api/authorizers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(authorizer),
  });
  return parseJsonResponse<{ authorizer: AuthorizerRecord; authorizers: AuthorizerRecord[] }>(res);
}

export async function deleteAuthorizer(id: string): Promise<AuthorizerRecord[]> {
  const res = await fetch(`/api/authorizers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = await parseJsonResponse<{ authorizers: AuthorizerRecord[] }>(res);
  return Array.isArray(data.authorizers) ? data.authorizers : [];
}

function normalizeFavoriteFromServer(raw: StationFavorite): StationFavorite {
  return {
    ...raw,
    station: normalizeStationItem(raw.station, null, 0),
  };
}

export async function fetchFavorites(): Promise<StationFavorite[]> {
  const res = await fetch('/api/favorites');
  const raw = await parseJsonResponse<StationFavorite[]>(res);
  return (Array.isArray(raw) ? raw : []).map(normalizeFavoriteFromServer);
}

export async function saveFavorite(payload: {
  id?: string;
  name: string;
  stationType: FavoriteStationType;
  isDefault: boolean;
  description?: string;
  station: StationItem;
}): Promise<{ favorite: StationFavorite; favorites: StationFavorite[] }> {
  const res = await fetch('/api/favorites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<{
    favorite: StationFavorite;
    favorites: StationFavorite[];
  }>(res);
  return {
    favorite: normalizeFavoriteFromServer(data.favorite),
    favorites: (Array.isArray(data.favorites) ? data.favorites : []).map(normalizeFavoriteFromServer),
  };
}

export async function updateFavorite(
  id: string,
  patch: Partial<{
    name: string;
    stationType: FavoriteStationType;
    isDefault: boolean;
    description: string;
    station: StationItem;
  }>
): Promise<{ favorite: StationFavorite; favorites: StationFavorite[] }> {
  const res = await fetch(`/api/favorites/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await parseJsonResponse<{
    favorite: StationFavorite;
    favorites: StationFavorite[];
  }>(res);
  return {
    favorite: normalizeFavoriteFromServer(data.favorite),
    favorites: (Array.isArray(data.favorites) ? data.favorites : []).map(normalizeFavoriteFromServer),
  };
}

export async function deleteFavorite(id: string): Promise<StationFavorite[]> {
  const res = await fetch(`/api/favorites/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = await parseJsonResponse<{ favorites: StationFavorite[] }>(res);
  return (Array.isArray(data.favorites) ? data.favorites : []).map(normalizeFavoriteFromServer);
}

export async function fetchPatterns(): Promise<StationPatternsStore> {
  const res = await fetch('/api/patterns');
  const raw = await parseJsonResponse<unknown>(res);
  return normalizePatternsStore(raw);
}

export async function savePattern(
  stationType: PatternStationType,
  pattern: StationPatternRecord
): Promise<{ pattern: StationPatternRecord; patterns: StationPatternsStore }> {
  const res = await fetch(`/api/patterns/${encodeURIComponent(stationType)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(pattern),
  });
  const data = await parseJsonResponse<{
    pattern: StationPatternRecord;
    patterns: StationPatternsStore;
  }>(res);
  const normalizedStore = normalizePatternsStore(data.patterns);
  return {
    pattern: normalizedStore[stationType],
    patterns: normalizedStore,
  };
}

export async function resetPattern(
  stationType: PatternStationType
): Promise<{ pattern: StationPatternRecord; patterns: StationPatternsStore }> {
  const res = await fetch(`/api/patterns/${encodeURIComponent(stationType)}/reset`, {
    method: 'POST',
  });
  const data = await parseJsonResponse<{
    pattern: StationPatternRecord;
    patterns: StationPatternsStore;
  }>(res);
  const normalizedStore = normalizePatternsStore(data.patterns);
  return {
    pattern: normalizedStore[stationType],
    patterns: normalizedStore,
  };
}

export async function fetchStorageInfo(): Promise<StorageInfoResponse> {
  const res = await fetch('/api/storage-info');
  return parseJsonResponse<StorageInfoResponse>(res);
}

export async function fetchFullBackup(): Promise<FullBackupPayload> {
  const res = await fetch('/api/backup');
  return parseJsonResponse<FullBackupPayload>(res);
}

export async function restoreFullBackup(
  backup: unknown,
  includeOffers = true
): Promise<{
  status: string;
  restoredKeys: Array<
    'constants' | 'clients' | 'authorizers' | 'favorites' | 'patterns' | 'templates' | 'offers'
  >;
  storageInfo: StorageInfoResponse;
}> {
  const res = await fetch('/api/backup/restore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ backup, includeOffers }),
  });
  return parseJsonResponse(res);
}
