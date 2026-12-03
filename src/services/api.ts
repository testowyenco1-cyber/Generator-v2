/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ConstantLists } from '../domain/constants';
import {
  AuthorizerRecord,
  ClientRecord,
  FullBackupPayload,
  StorageInfoResponse,
  UnifiedOffer,
} from '../domain/types';
import { migrateLegacyOffer } from '../domain/migration';
import { syncDocumentWithOffer } from '../domain/documentGenerator';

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
    return migrated.documentState.blocks.length === 0
      ? syncDocumentWithOffer(migrated).offer
      : migrated;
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

export async function deleteOffer(id: string): Promise<void> {
  const res = await fetch(`/api/offers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJsonResponse<{ status: string }>(res);
}

export async function fetchConstants(): Promise<ConstantLists> {
  const res = await fetch('/api/constants');
  return parseJsonResponse<ConstantLists>(res);
}

export async function saveConstants(lists: ConstantLists): Promise<ConstantLists> {
  const res = await fetch('/api/constants', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(lists),
  });
  return parseJsonResponse<ConstantLists>(res);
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
  restoredKeys: Array<'constants' | 'clients' | 'authorizers' | 'templates' | 'offers'>;
  storageInfo: StorageInfoResponse;
}> {
  const res = await fetch('/api/backup/restore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ backup, includeOffers }),
  });
  return parseJsonResponse(res);
}
