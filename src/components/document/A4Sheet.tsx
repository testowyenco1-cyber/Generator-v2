/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ENCO_COMPANY_SETTINGS } from '../../domain/constants';
import {
  ensureHeadingWithColon,
  formatAuthEmailLine,
  formatAuthPhoneLine,
  resolveAuthorizationParties,
} from '../../domain/documentGenerator';
import { DocumentBlock, UnifiedOffer } from '../../domain/types';
import { PageBlockSlice, splitLongParagraphText } from '../../pagination/paginator';
import EncoLogo from '../EncoLogo';

interface A4SheetFrameProps {
  offer: UnifiedOffer;
  pageNumber: number;
  totalPages: number;
  isCoverPage?: boolean;
  children: React.ReactNode;
}

export function A4SheetFrame({
  offer,
  pageNumber,
  totalPages,
  isCoverPage = false,
  children,
}: A4SheetFrameProps) {
  const footerCfg = offer.documentConfig?.footer;
  const headerDocType = offer.documentConfig?.staticTexts?.headerDocType || 'OFERTA HANDLOWA';
  const companyName = footerCfg?.companyName || ENCO_COMPANY_SETTINGS.name;
  const address = footerCfg?.address || ENCO_COMPANY_SETTINGS.address;
  const nip = footerCfg?.nip || ENCO_COMPANY_SETTINGS.nip;
  const regon = footerCfg?.regon || ENCO_COMPANY_SETTINGS.regon;
  const phone = footerCfg?.phone || ENCO_COMPANY_SETTINGS.phoneMain;
  const email = footerCfg?.email || ENCO_COMPANY_SETTINGS.email;
  const website = footerCfg?.website || ENCO_COMPANY_SETTINGS.website;
  const pageLabel = footerCfg?.pageLabel || 'Strona';

  return (
    <div
      className="a4-sheet"
      data-page-number={pageNumber}
      data-total-pages={totalPages}
      data-cover-page={isCoverPage ? 'true' : 'false'}
    >
      {/* Reserved Header */}
      <header className="a4-sheet-header">
        <div className="flex items-center gap-3">
          <EncoLogo className={isCoverPage ? 'h-9 w-auto' : 'h-7 w-auto'} />
        </div>
        <div className="text-right leading-tight">
          <div className="font-heading text-[11px] font-bold tracking-wide text-[#004a99] uppercase">
            {headerDocType}
          </div>
          <div className="mt-0.5 font-mono text-[10px] font-semibold text-slate-800 tabular-nums">
            {offer.numer_oferty || '—'}
            {offer.wersja ? ` · wer. ${offer.wersja}` : ''}
          </div>
          <div className="font-mono text-[9px] text-slate-500 tabular-nums">
            Data: {offer.data_oferty || '—'}
          </div>
        </div>
      </header>

      {/* Main Content Zone */}
      <div className="a4-sheet-body flex flex-col gap-2.5">{children}</div>

      {/* Reserved Footer */}
      <footer className="a4-sheet-footer">
        <div className="text-[7.5pt] leading-snug text-slate-500 max-w-[140mm]">
          <div className="font-semibold text-slate-700">
            {[companyName, address, nip ? `NIP: ${nip}` : '', regon ? `REGON: ${regon}` : '']
              .filter(Boolean)
              .join(' · ')}
          </div>
          <div>
            {[
              phone ? `Tel.: ${phone}` : '',
              email ? `E-mail: ${email}` : '',
              website || '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        </div>
        <div className="shrink-0 font-mono text-[8pt] font-semibold text-slate-700 tabular-nums">
          {pageLabel} {pageNumber} z {totalPages}
        </div>
      </footer>
    </div>
  );
}

/**
 * Renders a static (print/preview/probe) DocumentBlock or PageBlockSlice.
 */
export function StaticBlockView({
  slice,
  isProbe = false,
}: {
  slice: PageBlockSlice;
  isProbe?: boolean;
}) {
  const { block, isContinuation, continuationTitle } = slice;

  switch (block.kind) {
    case 'page_break':
      return null;

    case 'cover': {
      const c = block.cover;
      if (!c) return null;
      return (
        <div className="flex flex-col gap-3 pb-2 text-[10pt] text-slate-800 border-b border-slate-200">
          {/* Client Block (left) & Offer Metadata (right) */}
          <div className="flex items-start justify-between gap-6">
            <div className="min-w-0 flex-1">
              <div className="text-[7.5pt] font-bold uppercase tracking-wider text-[#004a99]">
                {c.buyer_label || 'DLA / ZAMAWIAJĄCY'}
              </div>
              <div className="mt-1 text-[11pt] font-bold text-slate-900 leading-snug">
                {c.klient_nazwa || '—'}
              </div>
              {(c.klient_adres || c.klient_miejscowosc_kod) && (
                <div className="mt-0.5 text-[9.5pt] text-slate-700">
                  {[c.klient_adres, c.klient_miejscowosc_kod].filter(Boolean).join(', ')}
                </div>
              )}
              {(c.klient_osoba_kontaktowa || c.klient_telefon || c.klient_email) && (
                <div className="mt-2 text-[8.5pt] text-slate-600 space-y-0.5">
                  {c.klient_osoba_kontaktowa && (
                    <div className="font-semibold text-slate-800">{c.klient_osoba_kontaktowa}</div>
                  )}
                  {c.klient_telefon && <div className="tabular-nums">tel. {c.klient_telefon}</div>}
                  {c.klient_email && <div>e-mail: {c.klient_email}</div>}
                </div>
              )}
            </div>

            <div className="shrink-0 text-right text-[8.5pt] text-slate-600 tabular-nums space-y-0.5 pt-0.5">
              <div>
                Nr oferty: <strong className="font-mono text-slate-900">{c.numer_oferty}</strong>
              </div>
              <div>
                Data: <strong className="text-slate-900">{c.data_oferty}</strong>
              </div>
              <div>
                Ważność: <strong className="text-slate-900">{c.waznosc_oferty}</strong>
              </div>
            </div>
          </div>

          {/* Full-Width Offer Subject */}
          <div className="w-full rounded border border-[#004a99]/25 bg-slate-50/80 px-3.5 py-2.5">
            <div className="text-[7.5pt] font-bold uppercase tracking-wider text-[#004a99]">
              {c.subject_label || 'PRZEDMIOT OFERTY'}
            </div>
            <div className="mt-0.5 text-[10.5pt] font-bold text-slate-900 leading-snug">
              {c.dot_tekst}
            </div>
          </div>

          {/* Centered Document Title */}
          <h1 className="pt-0.5 text-center font-heading text-[15pt] font-extrabold tracking-wide text-[#004a99] uppercase">
            {c.tytul_oferty || 'OFERTA DO ZAKUPU'}
          </h1>

          {/* Full-Width Intro Paragraph */}
          <p className="w-full text-[9.5pt] leading-relaxed text-slate-700">
            {c.wstep_tekst}
          </p>
        </div>
      );
    }

    case 'station_banner':
      return (
        <div className="mt-1 border-b-2 border-[#004a99] pb-1.5">
          <h2 className="font-heading text-[12pt] font-extrabold tracking-normal text-[#004a99] uppercase">
            {block.title}
          </h2>
        </div>
      );

    case 'heading':
      return (
        <div className="pt-1">
          <h3
            className={`font-heading font-bold ${
              block.level === 3
                ? 'text-[10pt] text-slate-800'
                : 'text-[11pt] text-[#004a99]'
            }`}
          >
            {block.title}
          </h3>
          {block.subtitle && (
            <div className="mt-0.5 text-[9pt] font-medium text-slate-600">
              {block.subtitle}
            </div>
          )}
        </div>
      );

    case 'paragraph': {
      const text = slice.paragraphTextOverride ?? block.text ?? '';
      if (isProbe) {
        const chunks = splitLongParagraphText(text, 220);
        if (chunks.length > 1) {
          return (
            <div className="text-[9.5pt] leading-[1.45] text-slate-800">
              {chunks.map((chunk, idx) => (
                <div
                  key={idx}
                  data-probe-part="para-chunk"
                  data-chunk-text={chunk}
                  className="mb-0.5"
                >
                  {chunk}
                </div>
              ))}
            </div>
          );
        }
      }
      return (
        <p
          className={`text-[9.5pt] leading-[1.45] whitespace-pre-line ${
            block.tone === 'info'
              ? 'rounded border border-slate-200 bg-slate-50 px-3 py-2 text-slate-800'
              : block.tone === 'warning'
              ? 'rounded border border-amber-200 bg-amber-50/40 px-3 py-2 text-slate-800'
              : 'text-slate-800'
          }`}
        >
          {text}
        </p>
      );
    }

    case 'bullet_list': {
      const items = slice.listItemsSubset ?? block.items ?? [];
      const title = continuationTitle ?? block.title;
      return (
        <div className="space-y-1">
          {title && (
            <div
              data-probe-part="list-title"
              className="text-[9.5pt] font-bold text-slate-800"
            >
              {title}
            </div>
          )}
          <ul
            className={`space-y-1 pl-4 text-[9.5pt] leading-[1.4] ${
              block.tone === 'warning'
                ? 'rounded border border-slate-200 bg-slate-50/80 py-2 pr-3 pl-6 text-slate-700'
                : 'text-slate-800'
            } list-disc`}
          >
            {items.map((it) => (
              <li
                key={it.id}
                data-probe-part="list-item"
                className={it.level === 1 ? 'ml-5 list-[circle]' : undefined}
              >
                {it.label && (
                  <strong className="font-semibold text-slate-900">
                    {it.label}
                    {it.text ? ': ' : ':'}
                  </strong>
                )}
                {it.text && <span>{it.text}</span>}
              </li>
            ))}
          </ul>
        </div>
      );
    }

    case 'table': {
      const tbl = block.table;
      if (!tbl) return null;
      const rows = slice.tableRowsSubset ?? tbl.rows ?? [];
      const title = continuationTitle ?? tbl.title;
      const aligns = tbl.columnAligns || [];
      const hideHeader =
        tbl.hideHeader ??
        Boolean(block.sourceKey?.endsWith(':sn:table') || block.sourceKey?.endsWith(':nn:table'));
      const normHeaders = tbl.headers.map((h) => String(h || '').trim().toLowerCase());
      const colWidthsPct: string[] | null = (() => {
        if (tbl.headers.length === 4) {
          if (normHeaders[3].includes('wartość') || normHeaders[3].includes('cena')) {
            return ['6%', '45%', '29%', '20%'];
          }
          if (normHeaders[3].includes('ilość') || normHeaders[3] === 'szt.') {
            return ['6%', '32%', '50%', '12%'];
          }
          if (normHeaders[2].includes('ilość') || normHeaders[2] === 'szt.') {
            return ['6%', '25%', '11%', '58%'];
          }
        }
        if (tbl.headers.length === 3) {
          if (normHeaders[1].includes('ilość') || normHeaders[1] === 'szt.') {
            return ['26%', '12%', '62%'];
          }
          if (normHeaders[2].includes('ilość') || normHeaders[2] === 'szt.') {
            return ['32%', '56%', '12%'];
          }
        }
        return null;
      })();
      return (
        <div className="w-full">
          {(title || isContinuation) && (
            <div
              data-probe-part="table-title"
              className="mb-1 text-[8.5pt] font-bold uppercase tracking-wide text-slate-600"
            >
              {title || 'CIĄG DALSZY TABELI'}
            </div>
          )}
          <table className="w-full border-collapse border border-slate-300 text-[8.8pt] leading-snug">
            {colWidthsPct && (
              <colgroup>
                {colWidthsPct.map((w, idx) => (
                  <col key={idx} style={{ width: w }} />
                ))}
              </colgroup>
            )}
            {!hideHeader && (
              <thead>
                <tr className="bg-[#004a99] text-white">
                  {tbl.headers.map((h, idx) => (
                    <th
                      key={idx}
                      className={`border border-[#004a99] px-2.5 py-1.5 font-semibold ${
                        aligns[idx] === 'right'
                          ? 'text-right whitespace-nowrap'
                          : aligns[idx] === 'center'
                          ? 'text-center whitespace-nowrap'
                          : 'text-left'
                      }`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`border border-slate-200 px-2.5 py-1.5 align-top text-slate-800 ${
                        aligns[cIdx] === 'right'
                          ? 'text-right font-mono tabular-nums font-semibold whitespace-nowrap'
                          : aligns[cIdx] === 'center'
                          ? `text-center font-mono tabular-nums ${cell.length <= 14 ? 'whitespace-nowrap' : ''}`
                          : 'text-left'
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    case 'price_box': {
      const pb = block.priceBox;
      if (!pb) return null;
      return (
        <div className="flex items-center justify-between rounded border border-slate-300 bg-slate-50 px-4 py-2.5">
          <div>
            <div className="text-[9.5pt] font-bold text-slate-900">{pb.label}</div>
            {pb.subLabel && <div className="text-[8pt] text-slate-500">{pb.subLabel}</div>}
          </div>
          <div className="text-right tabular-nums">
            <div className="font-mono text-[12pt] font-extrabold text-[#004a99]">
              {pb.nettoFormatted}
            </div>
            {pb.bruttoFormatted && (
              <div className="font-mono text-[8pt] text-slate-500">{pb.bruttoFormatted}</div>
            )}
          </div>
        </div>
      );
    }

    case 'totals_box': {
      const tb = block.totalsBox;
      if (!tb) return null;
      return (
        <div className="ml-auto w-[105mm] rounded border border-slate-300 bg-slate-50 px-4 py-3 text-right tabular-nums">
          <div className="text-[8pt] font-bold uppercase tracking-wide text-slate-500">
            {tb.label}
          </div>
          <div className="mt-1 font-mono text-[15pt] font-extrabold text-[#004a99]">
            {tb.nettoFormatted} <span className="text-[9.5pt]">NETTO</span>
          </div>
          {tb.vatFormatted && tb.bruttoFormatted && (
            <div className="mt-1 font-mono text-[8.5pt] font-semibold text-slate-600">
              VAT 23%: {tb.vatFormatted} · BRUTTO: {tb.bruttoFormatted}
            </div>
          )}
        </div>
      );
    }

    case 'commercial_terms': {
      const ct = block.commercialTerms;
      if (!ct) return null;
      return (
        <div data-testid="commercial-terms-block" className="space-y-1 pt-0.5">
          <h3 className="font-heading text-[8.5pt] font-bold text-[#004a99]">
            {ct.heading}
          </h3>
          <table
            data-testid="commercial-terms-table"
            className="w-full border-collapse border border-slate-300 text-[7.5pt] leading-[1.2]"
          >
            <tbody>
              {ct.items.map((it, idx) => (
                <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                  <td className="border border-slate-200 px-2 py-[2px] font-semibold text-slate-700 w-[30%]">
                    {it.label}
                  </td>
                  <td className="border border-slate-200 px-2 py-[2px] text-slate-900">
                    {it.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {ct.closingNote && (
            <p className="text-[7.5pt] italic leading-snug text-slate-600 pt-0.5">
              {ct.closingNote}
            </p>
          )}
        </div>
      );
    }

    case 'authorization': {
      const auth = block.authorization;
      if (!auth) return null;
      const { showAuthorizer, showPreparer } = resolveAuthorizationParties(auth);
      if (!showAuthorizer && !showPreparer) return null;

      const sigLabel = auth.signatureLabel ?? 'Podpis i pieczątka';

      if (showAuthorizer && showPreparer) {
        const authPhone = formatAuthPhoneLine(auth.phone);
        const authEmail = formatAuthEmailLine(auth.email);
        const prepPhone = formatAuthPhoneLine(auth.preparerPhone);
        const prepEmail = formatAuthEmailLine(auth.preparerEmail);

        return (
          <div
            data-testid="offer-authorization-block"
            className="mt-2 grid grid-cols-2 divide-x divide-dashed divide-slate-300 rounded-md border border-dashed border-slate-300 bg-slate-50/30 text-[8.5pt]"
          >
            {/* Left: Ofertę autoryzował */}
            <div data-testid="offer-authorizer-col" className="flex flex-col justify-between px-3.5 py-2.5 text-left">
              <div>
                <div className="text-[8pt] font-medium text-slate-600">
                  {ensureHeadingWithColon(auth.heading, 'Ofertę autoryzował')}
                </div>
                <div className="mt-0.5 text-[10pt] font-bold text-slate-900">{auth.person}</div>
                {auth.role && <div className="text-[8pt] text-slate-600">{auth.role}</div>}
                {authPhone && (
                  <div className="mt-0.5 font-mono text-[8pt] text-slate-700 tabular-nums">
                    {authPhone}
                  </div>
                )}
                {authEmail && <div className="text-[8pt] text-slate-700">{authEmail}</div>}
              </div>
              <div className="mt-5 border-t border-dotted border-slate-400 pt-1 text-[7.5pt] text-slate-500">
                {sigLabel}
              </div>
            </div>

            {/* Right: Ofertę przygotował */}
            <div data-testid="offer-preparer-col" className="flex flex-col justify-between px-3.5 py-2.5 text-left">
              <div>
                <div className="text-[8pt] font-medium text-slate-600">
                  {ensureHeadingWithColon(auth.preparerHeading, 'Ofertę przygotował')}
                </div>
                <div className="mt-0.5 text-[10pt] font-bold text-slate-900">
                  {auth.preparerPerson || ''}
                </div>
                {auth.preparerRole && (
                  <div className="text-[8pt] text-slate-600">{auth.preparerRole}</div>
                )}
                {prepPhone && (
                  <div className="mt-0.5 font-mono text-[8pt] text-slate-700 tabular-nums">
                    {prepPhone}
                  </div>
                )}
                {prepEmail && <div className="text-[8pt] text-slate-700">{prepEmail}</div>}
              </div>
              <div className="mt-5 border-t border-dotted border-slate-400 pt-1 text-[7.5pt] text-slate-500">
                {sigLabel}
              </div>
            </div>
          </div>
        );
      }

      const singleHeading = showAuthorizer
        ? ensureHeadingWithColon(auth.heading, 'Ofertę autoryzował')
        : ensureHeadingWithColon(auth.preparerHeading, 'Ofertę przygotował');
      const singlePerson = showAuthorizer ? auth.person : auth.preparerPerson || '';
      const singleRole = showAuthorizer ? auth.role : auth.preparerRole;
      const singlePhone = formatAuthPhoneLine(showAuthorizer ? auth.phone : auth.preparerPhone);
      const singleEmail = formatAuthEmailLine(showAuthorizer ? auth.email : auth.preparerEmail);

      return (
        <div
          data-testid="offer-authorization-block"
          className="mt-2 flex items-stretch justify-between gap-6 border-t border-slate-200 pt-3.5 text-[9pt]"
        >
          <div className="flex flex-1 flex-col justify-between text-left">
            <div>
              <div className="text-[8pt] uppercase tracking-wider text-slate-500">
                {singleHeading}
              </div>
              <div className="mt-0.5 text-[10.5pt] font-bold text-slate-900">{singlePerson}</div>
              {singleRole && <div className="text-[8.5pt] text-slate-600">{singleRole}</div>}
              {singlePhone && (
                <div className="font-mono text-[8.5pt] text-slate-600 tabular-nums">
                  {singlePhone}
                </div>
              )}
              {singleEmail && <div className="text-[8.5pt] text-slate-600">{singleEmail}</div>}
            </div>
            {auth.stampLabel && (
              <div className="pt-2 text-[7.5pt] text-slate-400">{auth.stampLabel}</div>
            )}
          </div>
          <div
            data-testid="offer-signature-stamp-box"
            className="flex h-[25mm] w-[72mm] shrink-0 flex-col justify-end rounded-md border border-dashed border-slate-300 bg-slate-50/40 px-4 pb-2 pt-3"
          >
            <div className="w-full border-t border-dotted border-slate-400 pt-1 text-center text-[7.5pt] tracking-wide text-slate-500">
              {sigLabel}
            </div>
          </div>
        </div>
      );
    }

    case 'image': {
      const img = block.image;
      if (!img) return null;
      return (
        <figure className="flex flex-col items-center py-1">
          <img
            src={img.src}
            alt={img.caption || 'Rysunek techniczny'}
            referrerPolicy="no-referrer"
            style={{
              width: `${Math.min(100, Math.max(30, img.widthPercent || 85))}%`,
              maxHeight: slice.clampedImageMaxHeightPx
                ? `${slice.clampedImageMaxHeightPx}px`
                : '185mm',
            }}
            className="h-auto object-contain rounded border border-slate-200 bg-white"
          />
          {img.caption && (
            <figcaption
              data-probe-part="img-caption"
              className="mt-1 text-center text-[8.5pt] italic text-slate-600"
            >
              {img.caption}
            </figcaption>
          )}
        </figure>
      );
    }

    default:
      return null;
  }
}

export function getBlockSummaryName(block: DocumentBlock): string {
  switch (block.kind) {
    case 'cover':
      return 'Strona tytułowa oferty';
    case 'station_banner':
      return block.title || 'Nagłówek stacji';
    case 'heading':
      return block.title || 'Nagłówek sekcji';
    case 'paragraph':
      return 'Akapit tekstu';
    case 'bullet_list':
      return block.title || 'Lista punktowana';
    case 'table':
      return block.table?.title || 'Tabela techniczna';
    case 'price_box':
      return 'Blok ceny pozycji';
    case 'totals_box':
      return 'Podsumowanie finansowe';
    case 'commercial_terms':
      return 'Ogólne Warunki Handlowe';
    case 'authorization':
      return 'Autoryzacja ENCO';
    case 'image':
      return block.image?.caption || 'Rysunek / Grafika';
    case 'page_break':
      return 'Podział strony';
  }
}
