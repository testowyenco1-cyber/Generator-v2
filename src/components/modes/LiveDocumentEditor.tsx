/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ImagePlus,
  ListPlus,
  Pilcrow,
  RefreshCw,
  Scissors,
  Table2,
  Trash2,
} from 'lucide-react';
import { DocumentBlock, UnifiedOffer } from '../../domain/types';
import { makeId } from '../../domain/migration';
import { PageBlockSlice } from '../../pagination/paginator';
import { useDialog } from '../ui/DialogProvider';
import A4PaginatorView from '../document/A4PaginatorView';
import { StaticBlockView, getBlockSummaryName } from '../document/A4Sheet';

interface LiveDocumentEditorProps {
  offer: UnifiedOffer;
  conflictedBlockIds: string[];
  onChangeOffer: (next: UnifiedOffer) => void;
  onRefreshBlock: (blockId: string) => void;
  onResetAllToAuto: () => void;
}

export default function LiveDocumentEditor({
  offer,
  conflictedBlockIds,
  onChangeOffer,
  onRefreshBlock,
  onResetAllToAuto,
}: LiveDocumentEditorProps) {
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(1);
  const [activeNavStationId, setActiveNavStationId] = useState<string>(
    () => offer.stations?.[0]?.id || ''
  );
  const imageInputRef = useRef<HTMLInputElement>(null);
  const { confirm, toast } = useDialog();

  const blocks = offer.documentState?.blocks || [];
  const stations = offer.stations || [];
  const currentNavStation =
    stations.find((s) => s.id === activeNavStationId) || stations[0] || null;

  const jumpToBlockBySourceKey = (sourceKey: string) => {
    const targetBlock = blocks.find((b) => b.sourceKey === sourceKey);
    if (!targetBlock) return;
    setSelectedBlockId(targetBlock.id);
    const el = document.querySelector(
      `[data-live-block-id="${targetBlock.id}"]`
    ) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const updateBlock = (blockId: string, updater: (blk: DocumentBlock) => DocumentBlock) => {
    const nextBlocks = blocks.map((b) => (b.id === blockId ? updater(b) : b));
    onChangeOffer({
      ...offer,
      documentState: { blocks: nextBlocks },
    });
  };

  const insertBlockAfterSelected = (newBlock: DocumentBlock) => {
    const nextBlocks = [...blocks];
    if (selectedBlockId) {
      const idx = nextBlocks.findIndex((b) => b.id === selectedBlockId);
      if (idx >= 0) {
        nextBlocks.splice(idx + 1, 0, newBlock);
      } else {
        nextBlocks.push(newBlock);
      }
    } else {
      const summaryIdx = nextBlocks.findIndex((b) => b.sourceKey === 'summary:heading');
      const idx = summaryIdx >= 0 ? summaryIdx : nextBlocks.length;
      nextBlocks.splice(idx, 0, newBlock);
    }
    onChangeOffer({
      ...offer,
      documentState: { blocks: nextBlocks },
    });
    setSelectedBlockId(newBlock.id);
    if (newBlock.kind !== 'page_break' && newBlock.kind !== 'image') {
      setEditingBlockId(newBlock.id);
    }
  };

  const handleAddParagraph = () => {
    insertBlockAfterSelected({
      id: makeId('blk'),
      kind: 'paragraph',
      isManuallyEdited: true,
      pageBreakBefore: false,
      keepWithNext: false,
      text: 'Nowy akapit opisu technicznego lub handlowego. Kliknij, aby edytować treść bezpośrednio w dokumencie.',
    });
  };

  const handleAddBulletList = () => {
    insertBlockAfterSelected({
      id: makeId('blk'),
      kind: 'bullet_list',
      isManuallyEdited: true,
      pageBreakBefore: false,
      keepWithNext: false,
      title: 'Dodatkowe informacje techniczne',
      items: [
        { id: makeId('li'), label: 'Punkt 1', text: 'Szczegółowy opis wymagania technicznego.' },
        { id: makeId('li'), label: 'Punkt 2', text: 'Dodatkowy parametr lub uwaga do dostawy.' },
      ],
    });
  };

  const handleAddTable = () => {
    insertBlockAfterSelected({
      id: makeId('blk'),
      kind: 'table',
      isManuallyEdited: true,
      pageBreakBefore: false,
      keepWithNext: false,
      table: {
        title: 'Dodatkowe zestawienie parametrów',
        headers: ['Lp.', 'Parametr / Pozycja', 'Wartość / Opis'],
        columnAligns: ['center', 'left', 'left'],
        rows: [
          ['1', 'Przykładowy parametr', 'Wartość zgodna z projektem'],
          ['2', 'Wykonanie specjalne', 'Standard ENCO'],
        ],
      },
    });
  };

  const handleAddPageBreak = () => {
    insertBlockAfterSelected({
      id: makeId('blk'),
      kind: 'page_break',
      isManuallyEdited: true,
      pageBreakBefore: false,
      keepWithNext: false,
    });
    toast('Dodano ręczny podział strony.', 'info');
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || '');
      const imgEl = new Image();
      imgEl.onload = () => {
        const aspect = imgEl.naturalHeight > 0 ? imgEl.naturalWidth / imgEl.naturalHeight : 1.5;
        insertBlockAfterSelected({
          id: makeId('blk'),
          kind: 'image',
          isManuallyEdited: true,
          pageBreakBefore: false,
          keepWithNext: false,
          image: {
            src,
            caption: file.name.replace(/\.[^.]+$/, ''),
            widthPercent: 80,
            aspectRatio: aspect,
          },
        });
        toast('Dodano rysunek / obraz do dokumentu.', 'success');
      };
      imgEl.src = src;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleMoveBlock = (blockId: string, dir: -1 | 1) => {
    const idx = blocks.findIndex((b) => b.id === blockId);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= blocks.length) return;
    // Keep cover pinned to index 0
    if (blocks[idx].kind === 'cover' || blocks[target].kind === 'cover') return;
    const next = [...blocks];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    onChangeOffer({ ...offer, documentState: { blocks: next } });
  };

  const handleDeleteBlock = async (blk: DocumentBlock) => {
    if (blk.kind === 'cover') {
      toast('Strona tytułowa oferty jest wymagana i nie może zostać usunięta.', 'error');
      return;
    }
    const ok = await confirm({
      title: 'Usuń blok z dokumentu',
      message: `Czy na pewno usunąć "${getBlockSummaryName(blk)}" z podglądu dokumentu?`,
      danger: true,
      confirmLabel: 'Usuń blok',
    });
    if (!ok) return;
    onChangeOffer({
      ...offer,
      documentState: { blocks: blocks.filter((b) => b.id !== blk.id) },
    });
    if (selectedBlockId === blk.id) setSelectedBlockId(null);
    if (editingBlockId === blk.id) setEditingBlockId(null);
  };

  // List any manual page_break blocks as chips in a compact outline strip so users can also remove them
  const pageBreakBlocks = blocks.filter((b) => b.kind === 'page_break');
  const selectedBlock = blocks.find((b) => b.id === selectedBlockId) || null;
  const conflictedBlocks = blocks.filter((b) => conflictedBlockIds.includes(b.id));

  const renderEditableBlock = (slice: PageBlockSlice) => {
    const blk = slice.block;
    const isEditing = editingBlockId === blk.id;
    const isSelected = selectedBlockId === blk.id;
    const hasConflict = conflictedBlockIds.includes(blk.id);

    const markEdited = (patch: Partial<DocumentBlock>) => {
      updateBlock(blk.id, (prev) => ({
        ...prev,
        ...patch,
        isManuallyEdited: true,
      }));
    };

    // Zero-flow-height floating overlay badge/bar so editing status never shifts A4 pagination height on screen
    const overlayBadge = (isSelected || isEditing || hasConflict || blk.isManuallyEdited) && (
      <div
        className="no-print absolute -top-2.5 right-1 z-10 flex items-center gap-1 rounded border border-slate-200 bg-white/95 px-1.5 py-0.5 text-[10px] shadow-sm"
        onClick={(e) => e.stopPropagation()}
      >
        {hasConflict ? (
          <>
            <span className="font-semibold text-rose-700">Zmieniono w danych</span>
            {blk.sourceKey && (
              <button
                type="button"
                onClick={() => {
                  onRefreshBlock(blk.id);
                  setEditingBlockId(null);
                  toast('Zaktualizowano blok zgodnie z danymi konfiguratora.', 'success');
                }}
                className="inline-flex items-center gap-0.5 rounded bg-[#004a99] px-1.5 py-0.5 font-semibold text-white hover:bg-[#003773]"
              >
                <RefreshCw className="h-2.5 w-2.5" />
                <span>Odśwież z danych</span>
              </button>
            )}
          </>
        ) : blk.isManuallyEdited ? (
          <span className="font-semibold text-amber-700">Edytowano ręcznie</span>
        ) : (
          <span className="font-medium text-slate-500">{getBlockSummaryName(blk)}</span>
        )}

        <button
          type="button"
          onClick={() => {
            setSelectedBlockId(blk.id);
            setEditingBlockId(isEditing ? null : blk.id);
          }}
          className="inline-flex items-center gap-0.5 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-semibold text-slate-800 hover:bg-slate-100"
        >
          {isEditing ? (
            <>
              <Check className="h-2.5 w-2.5 text-emerald-700" />
              <span>Zatwierdź</span>
            </>
          ) : (
            <span>Edytuj treść</span>
          )}
        </button>
      </div>
    );

    const renderInlineEditor = () => {
      if (blk.kind === 'heading' || blk.kind === 'station_banner') {
        return (
          <div className="space-y-2 rounded border border-[#004a99] bg-blue-50/30 p-2.5">
            <input
              type="text"
              autoFocus
              aria-label="Edytuj nagłówek"
              value={blk.title || ''}
              onChange={(e) => markEdited({ title: e.target.value })}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-heading text-sm font-bold text-[#004a99]"
            />
            {blk.kind === 'heading' && (
              <input
                type="text"
                aria-label="Edytuj podtytuł nagłówka"
                placeholder="Opcjonalny podtytuł..."
                value={blk.subtitle || ''}
                onChange={(e) => markEdited({ subtitle: e.target.value })}
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
              />
            )}
          </div>
        );
      }

      if (blk.kind === 'paragraph') {
        return (
          <textarea
            autoFocus
            aria-label="Edytuj treść akapitu"
            rows={4}
            value={blk.text || ''}
            onChange={(e) => markEdited({ text: e.target.value })}
            className="w-full rounded border border-[#004a99] bg-white px-3 py-2 text-[9.5pt] leading-relaxed text-slate-900 focus:outline-none"
          />
        );
      }

      if (blk.kind === 'bullet_list') {
        const items = blk.items || [];
        return (
          <div className="space-y-2 rounded border border-[#004a99] bg-blue-50/20 p-3">
            <input
              type="text"
              aria-label="Tytuł listy"
              placeholder="Opcjonalny tytuł listy..."
              value={blk.title || ''}
              onChange={(e) => markEdited({ title: e.target.value })}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold"
            />
            {items.map((it, idx) => (
              <div
                key={it.id}
                className={`flex items-center gap-1.5 ${it.level === 1 ? 'pl-5' : ''}`}
              >
                <button
                  type="button"
                  title={it.level === 1 ? 'Przełącz na punkt główny' : 'Przełącz na podpunkt'}
                  aria-label={`Poziom punktu ${idx + 1}`}
                  onClick={() => {
                    const next = items.map((x) =>
                      x.id === it.id ? { ...x, level: (x.level === 1 ? 0 : 1) as 0 | 1 } : x
                    );
                    markEdited({ items: next });
                  }}
                  className="shrink-0 rounded border border-slate-200 bg-white px-1.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  {it.level === 1 ? '◦' : '•'}
                </button>
                <input
                  type="text"
                  aria-label={`Etykieta punktu ${idx + 1}`}
                  placeholder="Etykieta (opcj.)"
                  value={it.label || ''}
                  onChange={(e) => {
                    const next = items.map((x) =>
                      x.id === it.id ? { ...x, label: e.target.value } : x
                    );
                    markEdited({ items: next });
                  }}
                  className="w-1/3 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                />
                <input
                  type="text"
                  aria-label={`Treść punktu ${idx + 1}`}
                  value={it.text}
                  onChange={(e) => {
                    const next = items.map((x) =>
                      x.id === it.id ? { ...x, text: e.target.value } : x
                    );
                    markEdited({ items: next });
                  }}
                  className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  aria-label={`Usuń punkt ${idx + 1}`}
                  onClick={() => markEdited({ items: items.filter((x) => x.id !== it.id) })}
                  className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                markEdited({
                  items: [...items, { id: makeId('li'), text: 'Nowy punkt specyfikacji' }],
                })
              }
              className="text-xs font-semibold text-[#004a99] hover:underline"
            >
              + Dodaj punkt
            </button>
          </div>
        );
      }

      if (blk.kind === 'table' && blk.table) {
        const tbl = blk.table;
        const isHeaderHidden =
          tbl.hideHeader ??
          Boolean(blk.sourceKey?.endsWith(':sn:table') || blk.sourceKey?.endsWith(':nn:table'));
        return (
          <div className="space-y-2 rounded border border-[#004a99] bg-blue-50/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                aria-label="Tytuł tabeli"
                placeholder="Opcjonalny tytuł tabeli..."
                value={tbl.title || ''}
                onChange={(e) => markEdited({ table: { ...tbl, title: e.target.value } })}
                className="flex-1 min-w-[180px] rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold"
              />
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!isHeaderHidden}
                  onChange={(e) =>
                    markEdited({ table: { ...tbl, hideHeader: !e.target.checked } })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
                />
                <span>Pokaż nagłówek kolumn</span>
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr>
                    {tbl.headers.map((h, cIdx) => (
                      <th key={cIdx} className="p-1">
                        <input
                          type="text"
                          aria-label={`Nagłówek kolumny ${cIdx + 1}`}
                          value={h}
                          onChange={(e) => {
                            const nextHeaders = tbl.headers.map((x, i) =>
                              i === cIdx ? e.target.value : x
                            );
                            markEdited({ table: { ...tbl, headers: nextHeaders } });
                          }}
                          className="w-full rounded border border-[#004a99]/40 bg-white px-2 py-1 font-bold"
                        />
                      </th>
                    ))}
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {tbl.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="p-1">
                          <input
                            type="text"
                            aria-label={`Komórka wiersz ${rIdx + 1} kolumna ${cIdx + 1}`}
                            value={cell}
                            onChange={(e) => {
                              const nextRows = tbl.rows.map((r, ri) =>
                                ri === rIdx
                                  ? r.map((c, ci) => (ci === cIdx ? e.target.value : c))
                                  : r
                              );
                              markEdited({ table: { ...tbl, rows: nextRows } });
                            }}
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                          />
                        </td>
                      ))}
                      <td className="p-1 text-center">
                        <button
                          type="button"
                          aria-label={`Usuń wiersz ${rIdx + 1}`}
                          onClick={() =>
                            markEdited({
                              table: {
                                ...tbl,
                                rows: tbl.rows.filter((_, i) => i !== rIdx),
                              },
                            })
                          }
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() =>
                markEdited({
                  table: {
                    ...tbl,
                    rows: [
                      ...tbl.rows,
                      tbl.headers.map((_, i) => (i === 0 ? String(tbl.rows.length + 1) : '')),
                    ],
                  },
                })
              }
              className="text-xs font-semibold text-[#004a99] hover:underline"
            >
              + Dodaj wiersz tabeli
            </button>
          </div>
        );
      }

      if (blk.kind === 'cover' && blk.cover) {
        const c = blk.cover;
        return (
          <div className="space-y-3 rounded border border-[#004a99] bg-blue-50/20 p-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold">Tytuł oferty</label>
                <input
                  type="text"
                  value={c.tytul_oferty}
                  onChange={(e) =>
                    markEdited({ cover: { ...c, tytul_oferty: e.target.value } })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1"
                />
              </div>
              <div>
                <label className="font-semibold">Klient</label>
                <input
                  type="text"
                  value={c.klient_nazwa}
                  onChange={(e) =>
                    markEdited({ cover: { ...c, klient_nazwa: e.target.value } })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold">Przedmiot oferty (Dot.)</label>
              <input
                type="text"
                value={c.dot_tekst}
                onChange={(e) => markEdited({ cover: { ...c, dot_tekst: e.target.value } })}
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1"
              />
            </div>
            <div>
              <label className="font-semibold">Tekst wstępny</label>
              <textarea
                rows={3}
                value={c.wstep_tekst}
                onChange={(e) => markEdited({ cover: { ...c, wstep_tekst: e.target.value } })}
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1"
              />
            </div>
          </div>
        );
      }

      if (blk.kind === 'commercial_terms' && blk.commercialTerms) {
        const ct = blk.commercialTerms;
        return (
          <div className="space-y-2 rounded border border-[#004a99] bg-blue-50/20 p-3 text-xs">
            <input
              type="text"
              value={ct.heading}
              onChange={(e) =>
                markEdited({ commercialTerms: { ...ct, heading: e.target.value } })
              }
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-bold"
            />
            {ct.items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={it.label}
                  onChange={(e) => {
                    const next = ct.items.map((x, i) =>
                      i === idx ? { ...x, label: e.target.value } : x
                    );
                    markEdited({ commercialTerms: { ...ct, items: next } });
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-1 font-semibold"
                />
                <input
                  type="text"
                  value={it.value}
                  onChange={(e) => {
                    const next = ct.items.map((x, i) =>
                      i === idx ? { ...x, value: e.target.value } : x
                    );
                    markEdited({ commercialTerms: { ...ct, items: next } });
                  }}
                  className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1"
                />
              </div>
            ))}
            <textarea
              rows={2}
              value={ct.closingNote}
              onChange={(e) =>
                markEdited({ commercialTerms: { ...ct, closingNote: e.target.value } })
              }
              className="w-full rounded border border-slate-300 bg-white px-2 py-1"
            />
          </div>
        );
      }

      if (blk.kind === 'image' && blk.image) {
        const img = blk.image;
        return (
          <div className="space-y-2 rounded border border-[#004a99] bg-blue-50/20 p-3 text-xs">
            <div className="flex items-center gap-3">
              <label className="font-semibold">Szerokość na stronie ({img.widthPercent}%):</label>
              <input
                type="range"
                min={30}
                max={100}
                value={img.widthPercent}
                onChange={(e) =>
                  markEdited({ image: { ...img, widthPercent: Number(e.target.value) } })
                }
              />
            </div>
            <input
              type="text"
              placeholder="Podpis pod rysunkiem..."
              value={img.caption}
              onChange={(e) => markEdited({ image: { ...img, caption: e.target.value } })}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1"
            />
            <StaticBlockView slice={slice} />
          </div>
        );
      }

      if (blk.kind === 'authorization' && blk.authorization) {
        const auth = blk.authorization;
        const showAuth = auth.showAuthorizer !== false;
        const showPrep = Boolean(auth.showPreparer);
        return (
          <div className="space-y-3 rounded border border-[#004a99] bg-blue-50/20 p-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 rounded border border-slate-200 bg-white p-2.5">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAuth}
                    onChange={(e) =>
                      markEdited({
                        authorization: { ...auth, showAuthorizer: e.target.checked },
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
                  />
                  <span>Ofertę autoryzował</span>
                </label>
                {showAuth && (
                  <div className="grid grid-cols-1 gap-1.5">
                    <input
                      type="text"
                      value={auth.person}
                      onChange={(e) =>
                        markEdited({ authorization: { ...auth, person: e.target.value } })
                      }
                      placeholder="Imię i nazwisko"
                      className="rounded border border-slate-300 bg-white px-2 py-1 font-bold"
                    />
                    <input
                      type="text"
                      value={auth.role || ''}
                      onChange={(e) =>
                        markEdited({ authorization: { ...auth, role: e.target.value } })
                      }
                      placeholder="Stanowisko (opcjonalnie)"
                      className="rounded border border-slate-300 bg-white px-2 py-1"
                    />
                    <input
                      type="text"
                      value={auth.phone}
                      onChange={(e) =>
                        markEdited({ authorization: { ...auth, phone: e.target.value } })
                      }
                      placeholder="Telefon"
                      className="rounded border border-slate-300 bg-white px-2 py-1"
                    />
                    <input
                      type="text"
                      value={auth.email}
                      onChange={(e) =>
                        markEdited({ authorization: { ...auth, email: e.target.value } })
                      }
                      placeholder="E-mail"
                      className="rounded border border-slate-300 bg-white px-2 py-1"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5 rounded border border-slate-200 bg-white p-2.5">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPrep}
                    onChange={(e) =>
                      markEdited({
                        authorization: { ...auth, showPreparer: e.target.checked },
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#004a99]"
                  />
                  <span>Ofertę przygotował</span>
                </label>
                {showPrep && (
                  <div className="grid grid-cols-1 gap-1.5">
                    <input
                      type="text"
                      value={auth.preparerPerson || ''}
                      onChange={(e) =>
                        markEdited({ authorization: { ...auth, preparerPerson: e.target.value } })
                      }
                      placeholder="Imię i nazwisko"
                      className="rounded border border-slate-300 bg-white px-2 py-1 font-bold"
                    />
                    <input
                      type="text"
                      value={auth.preparerRole || ''}
                      onChange={(e) =>
                        markEdited({ authorization: { ...auth, preparerRole: e.target.value } })
                      }
                      placeholder="Stanowisko (opcjonalnie)"
                      className="rounded border border-slate-300 bg-white px-2 py-1"
                    />
                    <input
                      type="text"
                      value={auth.preparerPhone || ''}
                      onChange={(e) =>
                        markEdited({ authorization: { ...auth, preparerPhone: e.target.value } })
                      }
                      placeholder="Telefon"
                      className="rounded border border-slate-300 bg-white px-2 py-1"
                    />
                    <input
                      type="text"
                      value={auth.preparerEmail || ''}
                      onChange={(e) =>
                        markEdited({ authorization: { ...auth, preparerEmail: e.target.value } })
                      }
                      placeholder="E-mail"
                      className="rounded border border-slate-300 bg-white px-2 py-1"
                    />
                  </div>
                )}
              </div>
            </div>

            <input
              type="text"
              value={auth.signatureLabel ?? 'Podpis i pieczątka'}
              onChange={(e) =>
                markEdited({ authorization: { ...auth, signatureLabel: e.target.value } })
              }
              placeholder="Etykieta miejsca na podpis / pieczątkę"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-slate-700"
            />
          </div>
        );
      }

      if (blk.kind === 'price_box' && blk.priceBox) {
        const pb = blk.priceBox;
        return (
          <div className="grid grid-cols-2 gap-2 rounded border border-[#004a99] bg-blue-50/20 p-3 text-xs">
            <input
              type="text"
              value={pb.label}
              onChange={(e) => markEdited({ priceBox: { ...pb, label: e.target.value } })}
              className="rounded border border-slate-300 bg-white px-2 py-1 font-bold"
            />
            <input
              type="text"
              value={pb.nettoFormatted}
              onChange={(e) =>
                markEdited({ priceBox: { ...pb, nettoFormatted: e.target.value } })
              }
              className="rounded border border-slate-300 bg-white px-2 py-1 font-mono"
            />
          </div>
        );
      }

      if (blk.kind === 'totals_box' && blk.totalsBox) {
        const tb = blk.totalsBox;
        return (
          <div className="grid grid-cols-2 gap-2 rounded border border-[#004a99] bg-blue-50/20 p-3 text-xs">
            <input
              type="text"
              value={tb.label}
              onChange={(e) => markEdited({ totalsBox: { ...tb, label: e.target.value } })}
              className="rounded border border-slate-300 bg-white px-2 py-1 font-bold"
            />
            <input
              type="text"
              value={tb.nettoFormatted}
              onChange={(e) =>
                markEdited({ totalsBox: { ...tb, nettoFormatted: e.target.value } })
              }
              className="rounded border border-slate-300 bg-white px-2 py-1 font-mono"
            />
          </div>
        );
      }

      return <StaticBlockView slice={slice} />;
    };

    return (
      <div
        onClick={() => setSelectedBlockId(blk.id)}
        onDoubleClick={() => {
          setSelectedBlockId(blk.id);
          setEditingBlockId(blk.id);
        }}
        data-live-block-id={blk.id}
        className={`group relative rounded transition-all ${
          isSelected || isEditing
            ? 'ring-1 ring-[#004a99]/70 bg-blue-50/10 print:ring-0 print:bg-transparent'
            : hasConflict
            ? 'ring-1 ring-rose-400 print:ring-0'
            : 'hover:ring-1 hover:ring-slate-300 print:ring-0'
        }`}
      >
        {overlayBadge}
        {isEditing ? renderInlineEditor() : <StaticBlockView slice={slice} />}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Live Editor Toolbar */}
      <div className="no-print sticky top-0 z-20 bg-slate-100 pt-4 pb-2">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleAddParagraph}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Pilcrow className="h-3.5 w-3.5 text-[#004a99]" />
              <span>Dodaj akapit</span>
            </button>
            <button
              type="button"
              onClick={handleAddBulletList}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ListPlus className="h-3.5 w-3.5 text-[#004a99]" />
              <span>Dodaj listę</span>
            </button>
            <button
              type="button"
              onClick={handleAddTable}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Table2 className="h-3.5 w-3.5 text-[#004a99]" />
              <span>Dodaj tabelę</span>
            </button>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ImagePlus className="h-3.5 w-3.5 text-[#004a99]" />
              <span>Dodaj rysunek</span>
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleAddPageBreak}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Scissors className="h-3.5 w-3.5 text-slate-600" />
              <span>Podział strony</span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Stron A4: <strong className="text-slate-900">{pageCount}</strong>
            </span>
            {conflictedBlockIds.length > 0 && (
              <span className="font-semibold text-rose-700 tabular-nums">
                Konflikty synchronizacji: {conflictedBlockIds.length}
              </span>
            )}
            <button
              type="button"
              onClick={async () => {
                const ok = await confirm({
                  title: 'Przebuduj dokument z danych',
                  message:
                    'Spowoduje to zastąpienie ręcznych zmian w dokumentach najnowszymi danymi z tabeli i konfiguratora.',
                  danger: true,
                  confirmLabel: 'Przebuduj całość',
                });
                if (ok) {
                  onResetAllToAuto();
                  setEditingBlockId(null);
                  toast('Dokument został zsynchronizowany z danymi technicznymi.', 'success');
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Synchronizuj całość</span>
            </button>
          </div>
        </div>

        {/* Persistent Offer Position & Section Quick-Jump Navigation */}
        <nav
          aria-label="Szybka nawigacja po sekcjach dokumentu"
          data-testid="live-doc-nav-bar"
          className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-xs"
        >
          {stations.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pr-2 border-r border-slate-200">
              <span className="text-[11px] font-semibold text-slate-400 mr-1">Pozycje:</span>
              {stations.map((st, idx) => {
                const isActive = currentNavStation?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setActiveNavStationId(st.id);
                      jumpToBlockBySourceKey(`station:${st.id}:banner`);
                    }}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#004a99] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {idx + 1}. {st.post_temat || `Stacja ${idx + 1}`}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1">
            {[
              { label: 'Strona główna', key: 'cover' },
              ...(currentNavStation
                ? [
                    { label: 'Obudowa', key: `station:${currentNavStation.id}:building:heading` },
                    { label: 'SN', key: `station:${currentNavStation.id}:sn:heading` },
                    { label: 'nN', key: `station:${currentNavStation.id}:nn:heading` },
                    { label: 'Pomiar', key: `station:${currentNavStation.id}:metering:heading` },
                    { label: 'Potrzeby własne', key: `station:${currentNavStation.id}:auxpower:heading` },
                    { label: 'Telemechanika', key: `station:${currentNavStation.id}:tele:heading` },
                    { label: 'Mosty', key: `station:${currentNavStation.id}:cables:heading` },
                    { label: 'Zakres', key: `station:${currentNavStation.id}:extras:heading` },
                  ]
                : []),
              { label: 'Zestawienie', key: 'summary:heading' },
              { label: 'OWH', key: 'closing:owh' },
              { label: 'Autoryzacja', key: 'closing:auth' },
            ]
              .filter((item) => blocks.some((b) => b.sourceKey === item.key))
              .map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => jumpToBlockBySourceKey(item.key)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-[#004a99] hover:text-[#004a99] transition-colors whitespace-nowrap"
                >
                  {item.label}
                </button>
              ))}
          </div>
        </nav>

        {/* Selected Block Controls Strip (pinned in toolbar, zero layout shift on A4 sheet) */}
        {selectedBlock && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-800">
                Wybrany blok: {getBlockSummaryName(selectedBlock)}
              </span>
              {selectedBlock.isManuallyEdited && (
                <span className="font-semibold text-amber-700">· Edytowano ręcznie</span>
              )}
              {conflictedBlockIds.includes(selectedBlock.id) && (
                <span className="font-semibold text-rose-700">
                  · Konflikt z danymi z formularza
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedBlock.isManuallyEdited && selectedBlock.sourceKey && (
                <button
                  type="button"
                  onClick={() => {
                    onRefreshBlock(selectedBlock.id);
                    setEditingBlockId(null);
                    toast('Przywrócono automatyczną treść bloku.', 'info');
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Przywróć auto</span>
                </button>
              )}
              {selectedBlock.kind !== 'cover' && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      updateBlock(selectedBlock.id, (prev) => ({
                        ...prev,
                        pageBreakBefore: !prev.pageBreakBefore,
                      }))
                    }
                    className={`rounded border px-2 py-1 font-medium ${
                      selectedBlock.pageBreakBefore
                        ? 'border-[#004a99] bg-blue-50 text-[#004a99]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {selectedBlock.pageBreakBefore ? 'Nowa strona przed: TAK' : 'Nowa strona przed'}
                  </button>
                  <button
                    type="button"
                    aria-label="Przesuń blok w górę"
                    onClick={() => handleMoveBlock(selectedBlock.id, -1)}
                    className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Przesuń blok w dół"
                    onClick={() => handleMoveBlock(selectedBlock.id, 1)}
                    className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Usuń wybrany blok ${getBlockSummaryName(selectedBlock)}`}
                    onClick={() => handleDeleteBlock(selectedBlock)}
                    className="rounded border border-slate-200 bg-white p-1 text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Conflicted Blocks Quick List */}
        {conflictedBlocks.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-rose-100 pt-2 text-xs">
            <span className="font-semibold text-rose-700">
              Bloki wymagające decyzji po zmianie danych:
            </span>
            {conflictedBlocks.map((cb) => (
              <span
                key={cb.id}
                className="inline-flex items-center gap-1.5 rounded border border-rose-200 bg-rose-50/50 px-2 py-0.5 text-slate-800"
              >
                <span>{getBlockSummaryName(cb)}</span>
                <button
                  type="button"
                  onClick={() => {
                    onRefreshBlock(cb.id);
                    setEditingBlockId(null);
                    toast('Zaktualizowano blok zgodnie z danymi konfiguratora.', 'success');
                  }}
                  className="font-semibold text-[#004a99] hover:underline"
                >
                  Odśwież
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Manual Page Break Strip */}
        {pageBreakBlocks.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-xs">
            <span className="text-slate-500 font-medium">Wstawione podziały stron:</span>
            {pageBreakBlocks.map((pb, idx) => (
              <span
                key={pb.id}
                className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-700"
              >
                <span>Podział #{idx + 1}</span>
                <button
                  type="button"
                  aria-label={`Usuń podział strony ${idx + 1}`}
                  onClick={() =>
                    onChangeOffer({
                      ...offer,
                      documentState: { blocks: blocks.filter((b) => b.id !== pb.id) },
                    })
                  }
                  className="text-rose-600 hover:text-rose-800"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
        </div>
      </div>

      {/* Live A4 Paginated Canvas */}
      <div className="pb-8">
        <A4PaginatorView
          offer={offer}
          scale="auto"
          onPageCountChange={setPageCount}
          renderInteractiveSlice={(slice) => renderEditableBlock(slice)}
        />
      </div>
    </div>
  );
}
