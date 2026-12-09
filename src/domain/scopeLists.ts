/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ChecklistSection, ScopeListItem } from './types';

function makeScopeId(prefix: string, index: number): string {
  return `${prefix}-${index + 1}-${Math.random().toString(36).substring(2, 7)}`;
}

/**
 * Resolves the canonical ordered list of dynamic items from either the new `items` array
 * or legacy `{ selected, custom }` fields for backward compatibility.
 */
export function getScopeSectionItems(
  section: ChecklistSection | undefined | null,
  idPrefix = 'scope'
): ScopeListItem[] {
  if (!section) return [];

  if (Array.isArray(section.items)) {
    return section.items.map((item, idx) => ({
      id: item?.id ? String(item.id) : makeScopeId(idPrefix, idx),
      tekst: String(item?.tekst ?? ''),
      ...(item?.autoSource === 'telemechanika' ? { autoSource: 'telemechanika' as const } : {}),
    }));
  }

  const items: ScopeListItem[] = [];
  if (Array.isArray(section.selected)) {
    section.selected.forEach((entry, idx) => {
      const text = String(entry ?? '');
      if (text.trim()) {
        items.push({
          id: `${idPrefix}-legacy-${idx + 1}`,
          tekst: text,
        });
      }
    });
  }

  const legacyCustom = typeof section.custom === 'string' ? section.custom.trim() : '';
  if (legacyCustom) {
    items.push({
      id: `${idPrefix}-legacy-custom`,
      tekst: legacyCustom,
    });
  }

  return items;
}

/**
 * Normalizes a ChecklistSection during station load/migration.
 * Preserves explicit empty arrays (`items: []`) without resurrecting legacy items,
 * and upgrades legacy `{ selected, custom }` sections lacking `items`.
 */
export function normalizeScopeSection(
  rawSection: any,
  fallbackSection: any,
  idPrefix: string
): ChecklistSection {
  const source =
    rawSection && typeof rawSection === 'object'
      ? rawSection
      : fallbackSection && typeof fallbackSection === 'object'
      ? fallbackSection
      : null;

  const items = getScopeSectionItems(source, idPrefix);

  return {
    items,
    selected: items.map((i) => i.tekst).filter((t) => t.trim().length > 0),
    custom: '',
  };
}

/**
 * Returns trimmed non-empty strings in exact display order for document generation.
 * Blank entries are omitted so they never generate empty bullets.
 */
export function getScopeSectionDocumentTexts(
  section: ChecklistSection | undefined | null
): string[] {
  return getScopeSectionItems(section)
    .map((item) => item.tekst.trim())
    .filter((text) => text.length > 0);
}

export function withScopeItems(items: ScopeListItem[]): ChecklistSection {
  const normalized = items.map((item, idx) => ({
    id: item.id || makeScopeId('scope', idx),
    tekst: String(item.tekst ?? ''),
    ...(item.autoSource === 'telemechanika' ? { autoSource: 'telemechanika' as const } : {}),
  }));
  return {
    items: normalized,
    selected: normalized.map((i) => i.tekst).filter((t) => t.trim().length > 0),
    custom: '',
  };
}

export function addScopeItem(
  section: ChecklistSection | undefined | null,
  newId: string,
  initialText = '',
  idPrefix = 'scope'
): ChecklistSection {
  const current = getScopeSectionItems(section, idPrefix);
  return withScopeItems([...current, { id: newId, tekst: initialText }]);
}

export function updateScopeItemText(
  section: ChecklistSection | undefined | null,
  itemId: string,
  tekst: string,
  idPrefix = 'scope'
): ChecklistSection {
  const current = getScopeSectionItems(section, idPrefix);
  return withScopeItems(
    current.map((item) => {
      if (item.id !== itemId) return item;
      if (item.tekst === tekst) return item;
      return { id: item.id, tekst };
    })
  );
}

export function removeScopeItem(
  section: ChecklistSection | undefined | null,
  itemId: string,
  idPrefix = 'scope'
): ChecklistSection {
  const current = getScopeSectionItems(section, idPrefix);
  return withScopeItems(current.filter((item) => item.id !== itemId));
}

export function reorderScopeItems(
  section: ChecklistSection | undefined | null,
  fromIndex: number,
  toIndex: number,
  idPrefix = 'scope'
): ChecklistSection {
  const current = [...getScopeSectionItems(section, idPrefix)];
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= current.length ||
    toIndex >= current.length ||
    fromIndex === toIndex
  ) {
    return withScopeItems(current);
  }
  const [moved] = current.splice(fromIndex, 1);
  current.splice(toIndex, 0, moved);
  return withScopeItems(current);
}

export function moveScopeItemUp(
  section: ChecklistSection | undefined | null,
  index: number,
  idPrefix = 'scope'
): ChecklistSection {
  if (index <= 0) return withScopeItems(getScopeSectionItems(section, idPrefix));
  return reorderScopeItems(section, index, index - 1, idPrefix);
}

export function moveScopeItemDown(
  section: ChecklistSection | undefined | null,
  index: number,
  idPrefix = 'scope'
): ChecklistSection {
  const current = getScopeSectionItems(section, idPrefix);
  if (index < 0 || index >= current.length - 1) return withScopeItems(current);
  return reorderScopeItems(section, index, index + 1, idPrefix);
}

/**
 * Normalizes text for case- and diacritic-insensitive dictionary filtering (including Polish ł).
 */
export function normalizeDictionarySearch(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Filters dictionary entries by whitespace-separated tokens (case- and diacritic-insensitive).
 */
export function filterScopeDictionary(
  entries: readonly string[] | undefined | null,
  query: string
): string[] {
  const cleanEntries = Array.isArray(entries)
    ? entries.map((e) => String(e ?? '').trim()).filter((e) => e.length > 0)
    : [];
  const normalizedQuery = normalizeDictionarySearch(query);
  if (!normalizedQuery) return cleanEntries;

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  return cleanEntries.filter((entry) => {
    const normalizedEntry = normalizeDictionarySearch(entry);
    return tokens.every((token) => normalizedEntry.includes(token));
  });
}

/**
 * Copies a dictionary entry string into an independent ScopeListItem on the offer,
 * ensuring future edits or deletions in the dictionary never affect saved offers.
 */
export function addScopeItemFromDictionary(
  section: ChecklistSection | undefined | null,
  newId: string,
  dictionaryText: string,
  idPrefix = 'scope'
): ChecklistSection {
  return addScopeItem(section, newId, String(dictionaryText ?? '').trim(), idPrefix);
}

