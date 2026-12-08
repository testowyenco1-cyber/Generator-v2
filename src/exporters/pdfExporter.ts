/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from 'jspdf';
import { ENCO_COMPANY_SETTINGS } from '../domain/constants';
import { DocumentBlock, UnifiedOffer } from '../domain/types';
import {
  ensureHeadingWithColon,
  formatAuthEmailLine,
  formatAuthPhoneLine,
  generateDocumentBlocksFromOffer,
  resolveAuthorizationParties,
} from '../domain/documentGenerator';

export interface GeneratedPdfResult {
  blob: Blob;
  arrayBuffer: ArrayBuffer;
  filename: string;
  pageCount: number;
}

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 18;
const CONTENT_W = PAGE_W - 2 * MARGIN_X; // 174 mm
const BODY_TOP = 32;
const BODY_BOTTOM = 264; // Leaves 33 mm for safety + footer (269..289)
const LINE_H_FACTOR = 1.38;

const ENCO_BLUE: [number, number, number] = [0, 74, 153];
const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_800: [number, number, number] = [30, 41, 59];
const SLATE_600: [number, number, number] = [71, 85, 105];
const SLATE_500: [number, number, number] = [100, 116, 139];
const SLATE_300: [number, number, number] = [203, 213, 225];
const SLATE_200: [number, number, number] = [226, 232, 240];
const SLATE_100: [number, number, number] = [241, 245, 249];
const SLATE_50: [number, number, number] = [248, 250, 252];
const AMBER_BG: [number, number, number] = [255, 251, 235];
const AMBER_BORDER: [number, number, number] = [253, 230, 138];

interface CachedFontAssets {
  regular?: string;
  bold?: string;
  italic?: string;
  logoDataUrl?: string;
  logoRatio?: number;
}

let cachedAssets: CachedFontAssets | null = null;

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchAsBase64(url: string): Promise<string | undefined> {
  try {
    const res = await fetch(url);
    if (!res.ok) return undefined;
    const buf = await res.arrayBuffer();
    return arrayBufferToBase64(buf);
  } catch {
    return undefined;
  }
}

const ENCO_LOGO_URL = '/assets/aistudio/Enco_logo-200_ffb4e042.png';

async function loadLogoDataUrl(): Promise<{ dataUrl?: string; ratio: number }> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return { ratio: 200 / 47 };
  }
  try {
    const res = await fetch(ENCO_LOGO_URL);
    if (!res.ok) return { ratio: 200 / 47 };
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);

    try {
      const rendered = await new Promise<{ dataUrl?: string; ratio: number }>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const w = img.naturalWidth || 200;
          const h = img.naturalHeight || 47;
          const ratio = h > 0 ? w / h : 200 / 47;

          // Render onto a solid white 3x canvas and export as genuine lossless PNG
          // so WebP bytes or alpha transparency never produce black/gray JPEG artifacts in jsPDF.
          const scale = 3;
          const canvas = document.createElement('canvas');
          canvas.width = w * scale;
          canvas.height = h * scale;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ ratio });
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          resolve({
            dataUrl: canvas.toDataURL('image/png'),
            ratio,
          });
        };
        img.onerror = () => resolve({ ratio: 200 / 47 });
        img.src = objectUrl;
      });
      return rendered;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return { ratio: 200 / 47 };
  }
}

async function ensureAssetsLoaded(): Promise<CachedFontAssets> {
  if (cachedAssets) return cachedAssets;
  if (typeof window === 'undefined') {
    cachedAssets = {};
    return cachedAssets;
  }

  const [regular, bold, italic, logo] = await Promise.all([
    fetchAsBase64('/fonts/LiberationSans-Regular.ttf'),
    fetchAsBase64('/fonts/LiberationSans-Bold.ttf'),
    fetchAsBase64('/fonts/LiberationSans-Italic.ttf'),
    loadLogoDataUrl(),
  ]);

  cachedAssets = {
    regular,
    bold,
    italic,
    logoDataUrl: logo.dataUrl,
    logoRatio: logo.ratio,
  };
  return cachedAssets;
}

function ptToMm(pt: number): number {
  return pt * 0.352778;
}

function lineMm(pt: number, factor = LINE_H_FACTOR): number {
  return ptToMm(pt) * factor;
}

function registerFonts(doc: jsPDF, assets: CachedFontAssets): string {
  if (assets.regular) {
    doc.addFileToVFS('LiberationSans-Regular.ttf', assets.regular);
    doc.addFont('LiberationSans-Regular.ttf', 'LiberationSans', 'normal');
    if (assets.bold) {
      doc.addFileToVFS('LiberationSans-Bold.ttf', assets.bold);
      doc.addFont('LiberationSans-Bold.ttf', 'LiberationSans', 'bold');
    }
    if (assets.italic) {
      doc.addFileToVFS('LiberationSans-Italic.ttf', assets.italic);
      doc.addFont('LiberationSans-Italic.ttf', 'LiberationSans', 'italic');
    }
    doc.setFont('LiberationSans', 'normal');
    return 'LiberationSans';
  }
  doc.setFont('helvetica', 'normal');
  return 'helvetica';
}

function safeFileSegment(raw: string): string {
  return (raw || 'ENCO')
    .replace(/[^a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function drawPageHeaderFooter(
  doc: jsPDF,
  offer: UnifiedOffer,
  fontName: string,
  assets: CachedFontAssets,
  pageNumber: number,
  totalPages: number
) {
  const isCover = pageNumber === 1;

  const footerCfg = offer.documentConfig?.footer;
  const headerDocType = offer.documentConfig?.staticTexts?.headerDocType || 'OFERTA HANDLOWA';
  const shortName = footerCfg?.shortName || 'ENCO';
  const companyName = footerCfg?.companyName || ENCO_COMPANY_SETTINGS.name;
  const address = footerCfg?.address || ENCO_COMPANY_SETTINGS.address;
  const nip = footerCfg?.nip || ENCO_COMPANY_SETTINGS.nip;
  const regon = footerCfg?.regon || ENCO_COMPANY_SETTINGS.regon;
  const phone = footerCfg?.phone || ENCO_COMPANY_SETTINGS.phoneMain;
  const email = footerCfg?.email || ENCO_COMPANY_SETTINGS.email;
  const website = footerCfg?.website || ENCO_COMPANY_SETTINGS.website;
  const pageLabel = footerCfg?.pageLabel || 'Strona';

  // Header logo or vector ENCO wordmark
  if (assets.logoDataUrl) {
    const logoH = isCover ? 9.5 : 7.5;
    const logoW = logoH * (assets.logoRatio || 200 / 47);
    const yLogo = isCover ? 11 : 12;
    try {
      doc.addImage(assets.logoDataUrl, 'PNG', MARGIN_X, yLogo, logoW, logoH, 'enco-logo', 'NONE');
    } catch {
      doc.setFont(fontName, 'bold');
      doc.setFontSize(16);
      doc.setTextColor(...ENCO_BLUE);
      doc.text(shortName, MARGIN_X, 18);
    }
  } else {
    doc.setFont(fontName, 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...ENCO_BLUE);
    doc.text(shortName, MARGIN_X, 18);
  }

  // Right header metadata
  doc.setFont(fontName, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...ENCO_BLUE);
  doc.text(headerDocType.toUpperCase(), PAGE_W - MARGIN_X, 13.5, { align: 'right' });

  doc.setFont(fontName, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_800);
  const numStr = `${offer.numer_oferty || '—'}${offer.wersja ? ` · wer. ${offer.wersja}` : ''}`;
  doc.text(numStr, PAGE_W - MARGIN_X, 18, { align: 'right' });

  doc.setFont(fontName, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_500);
  doc.text(`Data: ${offer.data_oferty || '—'}`, PAGE_W - MARGIN_X, 22, { align: 'right' });

  // Header bottom rule
  doc.setDrawColor(...SLATE_300);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_X, 27.5, PAGE_W - MARGIN_X, 27.5);

  // Footer top rule
  doc.setDrawColor(...SLATE_300);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_X, 269, PAGE_W - MARGIN_X, 269);

  doc.setFont(fontName, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_800);
  doc.text(
    [companyName, address, nip ? `NIP: ${nip}` : '', regon ? `REGON: ${regon}` : '']
      .filter(Boolean)
      .join(' · '),
    MARGIN_X,
    275.5
  );

  doc.setFont(fontName, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_500);
  doc.text(
    [phone ? `Tel.: ${phone}` : '', email ? `E-mail: ${email}` : '', website || '']
      .filter(Boolean)
      .join(' · '),
    MARGIN_X,
    279.8
  );

  doc.setFont(fontName, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_800);
  doc.text(`${pageLabel} ${pageNumber} z ${totalPages}`, PAGE_W - MARGIN_X, 277.5, { align: 'right' });
}

function estimateMinNextHeight(
  blocks: DocumentBlock[],
  nextIndex: number,
  depth = 0
): number {
  const next = blocks[nextIndex];
  if (!next || depth > 2 || next.kind === 'page_break' || next.kind === 'cover') return 0;
  if (next.keepWithNext) {
    return 12 + estimateMinNextHeight(blocks, nextIndex + 1, depth + 1);
  }
  if (next.kind === 'table') return 26;
  if (next.kind === 'bullet_list') return 18;
  if (next.kind === 'paragraph') return 14;
  return 20;
}

export function computePdfTableColumnWidths(
  headers: string[],
  totalWidth = CONTENT_W
): number[] {
  const cols = headers.length;
  if (cols === 0) return [];
  const norm = headers.map((h) => String(h || '').trim().toLowerCase());

  // 4-column tables: distinguish Summary, LV (NN), MV (SN), and generic Lp. tables
  if (cols === 4) {
    if (norm[3].includes('wartość') || norm[3].includes('cena')) {
      const lpW = totalWidth * (11 / 174);
      const posW = totalWidth * (78 / 174);
      const dimW = totalWidth * (51 / 174);
      return [lpW, posW, dimW, totalWidth - lpW - posW - dimW];
    }
    if (norm[3].includes('ilość') || norm[3] === 'szt.') {
      // NN Switchgear table: ['Lp.', 'Sekcja / Pole nN', 'Aparatura / Parametry', 'Ilość']
      const lpW = totalWidth * (11 / 174);
      const secW = totalWidth * (56 / 174);
      const qtyW = totalWidth * (20 / 174);
      return [lpW, secW, totalWidth - lpW - secW - qtyW, qtyW];
    }
    if (norm[2].includes('ilość') || norm[2] === 'szt.') {
      // SN Switchgear table: ['Lp.', 'Nazwa pola SN', 'Ilość', 'Wyposażenie i parametry aparatu']
      const lpW = totalWidth * (11 / 174);
      const nameW = totalWidth * (44 / 174);
      const qtyW = totalWidth * (18 / 174);
      return [lpW, nameW, qtyW, totalWidth - lpW - nameW - qtyW];
    }
    if (norm[0] === 'lp.' || norm[0] === 'lp') {
      const lpW = totalWidth * (11 / 174);
      const c1W = totalWidth * (52 / 174);
      const c3W = totalWidth * (32 / 174);
      return [lpW, c1W, totalWidth - lpW - c1W - c3W, c3W];
    }
  }

  if (cols === 3) {
    if (norm[0] === 'lp.' || norm[0] === 'lp') {
      const lpW = totalWidth * (12 / 174);
      const c1W = totalWidth * (62 / 174);
      return [lpW, c1W, totalWidth - lpW - c1W];
    }
    if (norm[1].includes('ilość') || norm[1] === 'szt.') {
      // SN Switchgear 3-col table: ['Nazwa pola SN', 'Ilość', 'Wyposażenie i parametry aparatu']
      const nameW = totalWidth * (46 / 174);
      const qtyW = totalWidth * (20 / 174);
      return [nameW, qtyW, totalWidth - nameW - qtyW];
    }
    if (norm[2].includes('ilość') || norm[2] === 'szt.') {
      // NN Switchgear 3-col table: ['Sekcja / Pole nN', 'Aparatura / Parametry', 'Ilość']
      const secW = totalWidth * (56 / 174);
      const qtyW = totalWidth * (22 / 174);
      return [secW, totalWidth - secW - qtyW, qtyW];
    }
    if (norm[2].includes('wartość')) {
      const c2W = totalWidth * (26 / 174);
      const c0W = totalWidth * (56 / 174);
      return [c0W, totalWidth - c0W - c2W, c2W];
    }
  }

  return Array.from({ length: cols }, () => totalWidth / cols);
}

export async function buildOfferPdf(offer: UnifiedOffer): Promise<GeneratedPdfResult> {
  const assets = await ensureAssetsLoaded();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const fontName = registerFonts(doc, assets);
  const blocks =
    offer.documentState?.blocks && offer.documentState.blocks.length > 0
      ? offer.documentState.blocks
      : generateDocumentBlocksFromOffer(offer);

  let y = BODY_TOP;
  let pageHasContent = false;

  const ensureSpace = (neededMm: number) => {
    if (pageHasContent && y + neededMm > BODY_BOTTOM) {
      doc.addPage('a4', 'portrait');
      y = BODY_TOP;
      pageHasContent = false;
    }
  };

  const forceNewPage = () => {
    if (pageHasContent) {
      doc.addPage('a4', 'portrait');
      y = BODY_TOP;
      pageHasContent = false;
    }
  };

  const hasVisibleAfter = (idx: number): boolean => {
    for (let j = idx + 1; j < blocks.length; j++) {
      if (blocks[j].kind !== 'page_break') return true;
    }
    return false;
  };

  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];

    if (blk.kind === 'page_break') {
      if (pageHasContent && hasVisibleAfter(i)) {
        forceNewPage();
      }
      continue;
    }

    if (blk.pageBreakBefore && pageHasContent && blk.kind !== 'cover') {
      forceNewPage();
    }

    if (blk.kind === 'cover' && blk.cover) {
      if (pageHasContent) forceNewPage();
      const c = blk.cover;

      // Top row: Client details (left 64%) + Offer metadata (right, right-aligned)
      const clientMaxW = CONTENT_W * 0.64;
      const startY = y;

      let cy = startY + 2.5;
      doc.setFont(fontName, 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...ENCO_BLUE);
      doc.text((c.buyer_label || 'DLA / ZAMAWIAJĄCY').toUpperCase(), MARGIN_X, cy);
      cy += 4.5;

      doc.setFont(fontName, 'bold');
      doc.setFontSize(10.8);
      doc.setTextColor(...SLATE_900);
      const clientNameLines = doc.splitTextToSize(c.klient_nazwa || '—', clientMaxW);
      doc.text(clientNameLines, MARGIN_X, cy);
      cy += clientNameLines.length * lineMm(10.8);

      const addrStr = [c.klient_adres, c.klient_miejscowosc_kod].filter(Boolean).join(', ');
      if (addrStr) {
        cy += 0.8;
        doc.setFont(fontName, 'normal');
        doc.setFontSize(9.2);
        doc.setTextColor(...SLATE_800);
        const addrLines = doc.splitTextToSize(addrStr, clientMaxW);
        doc.text(addrLines, MARGIN_X, cy);
        cy += addrLines.length * lineMm(9.2);
      }

      if (c.klient_osoba_kontaktowa || c.klient_telefon || c.klient_email) {
        cy += 2.5;
        if (c.klient_osoba_kontaktowa) {
          doc.setFont(fontName, 'bold');
          doc.setFontSize(8.8);
          doc.setTextColor(...SLATE_800);
          const contactPersonLines = doc.splitTextToSize(c.klient_osoba_kontaktowa, clientMaxW);
          doc.text(contactPersonLines, MARGIN_X, cy);
          cy += contactPersonLines.length * lineMm(8.8);
        }
        const subContacts = [
          c.klient_telefon ? `tel. ${c.klient_telefon}` : '',
          c.klient_email ? `e-mail: ${c.klient_email}` : '',
        ].filter(Boolean);
        if (subContacts.length) {
          doc.setFont(fontName, 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(...SLATE_600);
          const subLines = subContacts.flatMap((line) => doc.splitTextToSize(line, clientMaxW));
          doc.text(subLines, MARGIN_X, cy);
          cy += subLines.length * lineMm(8.5);
        }
      }

      // Right-aligned metadata
      let my = startY + 2.5;
      doc.setFont(fontName, 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...SLATE_600);
      doc.text(`Nr oferty: ${c.numer_oferty}`, PAGE_W - MARGIN_X, my, { align: 'right' });
      my += 4.3;
      doc.text(`Data: ${c.data_oferty}`, PAGE_W - MARGIN_X, my, { align: 'right' });
      my += 4.3;
      doc.text(`Ważność: ${c.waznosc_oferty}`, PAGE_W - MARGIN_X, my, { align: 'right' });
      my += 4.3;

      y = Math.max(cy, my) + 3.5;

      // Full-Width Subject Box (Przedmiot oferty)
      const subjPadX = 3.5;
      const subjPadY = 2.8;
      doc.setFont(fontName, 'bold');
      doc.setFontSize(10);
      const dotLines = doc.splitTextToSize(c.dot_tekst || '', CONTENT_W - subjPadX * 2);
      const subjBoxH = subjPadY * 2 + 4.5 + dotLines.length * lineMm(10, 1.28);

      doc.setFillColor(...SLATE_50);
      doc.setDrawColor(...ENCO_BLUE);
      doc.setLineWidth(0.25);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, subjBoxH, 1.2, 1.2, 'FD');

      doc.setFont(fontName, 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...ENCO_BLUE);
      doc.text((c.subject_label || 'PRZEDMIOT OFERTY').toUpperCase(), MARGIN_X + subjPadX, y + subjPadY + 2.2);

      doc.setFont(fontName, 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...SLATE_900);
      doc.text(dotLines, MARGIN_X + subjPadX, y + subjPadY + 6.5);

      y += subjBoxH + 6;

      // Centered Offer Title
      doc.setFont(fontName, 'bold');
      doc.setFontSize(14.5);
      doc.setTextColor(...ENCO_BLUE);
      const titleLines = doc.splitTextToSize(
        (c.tytul_oferty || 'OFERTA DO ZAKUPU').toUpperCase(),
        CONTENT_W
      );
      doc.text(titleLines, PAGE_W / 2, y, { align: 'center' });
      y += titleLines.length * lineMm(14.5, 1.18) + 2.5;

      // Full-Width Intro Paragraph
      doc.setFont(fontName, 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(...SLATE_800);
      const wstepLines = doc.splitTextToSize(c.wstep_tekst || '', CONTENT_W);
      doc.text(wstepLines, MARGIN_X, y);
      y += wstepLines.length * lineMm(9.2, 1.38) + 2;

      doc.setDrawColor(...SLATE_200);
      doc.setLineWidth(0.35);
      doc.line(MARGIN_X, y, PAGE_W - MARGIN_X, y);
      y += 5;

      pageHasContent = true;
      continue;
    }

    if (blk.kind === 'station_banner') {
      const titleLines = doc.splitTextToSize(blk.title || '', CONTENT_W);
      const h = titleLines.length * lineMm(11.5, 1.25) + 4;
      ensureSpace(h + estimateMinNextHeight(blocks, i + 1));

      doc.setFont(fontName, 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(...ENCO_BLUE);
      doc.text(titleLines, MARGIN_X, y + 4);
      y += titleLines.length * lineMm(11.5, 1.25) + 1.5;

      doc.setDrawColor(...ENCO_BLUE);
      doc.setLineWidth(0.55);
      doc.line(MARGIN_X, y, PAGE_W - MARGIN_X, y);
      y += 4.5;
      pageHasContent = true;
      continue;
    }

    if (blk.kind === 'heading') {
      const fontSize = blk.level === 3 ? 9.8 : 10.8;
      doc.setFont(fontName, 'bold');
      doc.setFontSize(fontSize);
      const tLines = doc.splitTextToSize(blk.title || '', CONTENT_W);
      const subLines = blk.subtitle ? doc.splitTextToSize(blk.subtitle, CONTENT_W) : [];
      const h =
        tLines.length * lineMm(fontSize, 1.25) +
        (subLines.length ? subLines.length * lineMm(8.8) + 1 : 0) +
        3;

      ensureSpace(h + estimateMinNextHeight(blocks, i + 1));

      doc.setFont(fontName, 'bold');
      doc.setFontSize(fontSize);
      doc.setTextColor(...(blk.level === 3 ? SLATE_800 : ENCO_BLUE));
      doc.text(tLines, MARGIN_X, y + 3.5);
      y += tLines.length * lineMm(fontSize, 1.25) + 1;

      if (subLines.length) {
        doc.setFont(fontName, 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(...SLATE_600);
        doc.text(subLines, MARGIN_X, y + 2);
        y += subLines.length * lineMm(8.8) + 1.5;
      }
      y += 2;
      pageHasContent = true;
      continue;
    }

    if (blk.kind === 'paragraph') {
      const rawText = blk.text || '';
      const hasBox = blk.tone === 'info' || blk.tone === 'warning';
      const padX = hasBox ? 3.5 : 0;
      const padY = hasBox ? 3 : 0;
      doc.setFont(fontName, 'normal');
      doc.setFontSize(9.2);
      const allLines: string[] = rawText
        .split('\n')
        .flatMap((para) =>
          para.trim() ? doc.splitTextToSize(para, CONTENT_W - padX * 2) : ['']
        );
      const lh = lineMm(9.2, 1.4);

      if (hasBox && allLines.length * lh + padY * 2 < BODY_BOTTOM - BODY_TOP) {
        const totalH = allLines.length * lh + padY * 2;
        ensureSpace(totalH + 2);
        doc.setFillColor(...(blk.tone === 'warning' ? AMBER_BG : SLATE_50));
        doc.setDrawColor(...(blk.tone === 'warning' ? AMBER_BORDER : SLATE_200));
        doc.setLineWidth(0.3);
        doc.roundedRect(MARGIN_X, y, CONTENT_W, totalH, 1.2, 1.2, 'FD');

        doc.setTextColor(...SLATE_800);
        doc.text(allLines, MARGIN_X + padX, y + padY + 3.2);
        y += totalH + 3.5;
        pageHasContent = true;
        continue;
      }

      // Multi-page flowing paragraph
      let cursor = 0;
      while (cursor < allLines.length) {
        if (pageHasContent && y + lh * 2 > BODY_BOTTOM) {
          forceNewPage();
        }
        const availLines = Math.max(1, Math.floor((BODY_BOTTOM - y) / lh));
        const slice = allLines.slice(cursor, cursor + availLines);
        doc.setFont(fontName, 'normal');
        doc.setFontSize(9.2);
        doc.setTextColor(...SLATE_800);
        doc.text(slice, MARGIN_X, y + 3.2);
        y += slice.length * lh + 1.5;
        cursor += slice.length;
        pageHasContent = true;
        if (cursor < allLines.length) {
          forceNewPage();
        }
      }
      y += 2;
      continue;
    }

    if (blk.kind === 'bullet_list') {
      const items = blk.items || [];
      const hasWarningBox = blk.tone === 'warning';
      const padX = hasWarningBox ? 4 : 1;
      const textStartOffset = padX + 3.5;
      const availW = CONTENT_W - textStartOffset - (hasWarningBox ? 3 : 0);
      const lh = lineMm(9.2, 1.38);

      const measureItem = (it: { label?: string; text: string; level?: 0 | 1 }) => {
        const subIndent = it.level === 1 ? 5 : 0;
        const itemAvailW = availW - subIndent;
        const full = it.label ? (it.text ? `${it.label}: ${it.text}` : `${it.label}:`) : it.text;
        doc.setFont(fontName, !it.text && it.label ? 'bold' : 'normal');
        doc.setFontSize(9.2);
        const lines = doc.splitTextToSize(full, itemAvailW);
        return { lines, h: lines.length * lh + 1.4, subIndent, itemAvailW };
      };

      const titleH = blk.title ? 6 : 0;
      const firstTwoH = items
        .slice(0, Math.min(2, items.length))
        .reduce((acc, it) => acc + measureItem(it).h, 0);
      ensureSpace(titleH + firstTwoH + 4);

      if (blk.title) {
        doc.setFont(fontName, 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(...SLATE_800);
        doc.text(blk.title, MARGIN_X, y + 3.5);
        y += 5.5;
      }

      let cursor = 0;
      while (cursor < items.length) {
        const chunk: Array<{
          label?: string;
          text: string;
          level?: 0 | 1;
          lines: string[];
          h: number;
          subIndent: number;
          itemAvailW: number;
        }> = [];
        let accH = hasWarningBox ? 4 : 0;

        while (cursor < items.length) {
          const it = items[cursor];
          const m = measureItem(it);
          if (chunk.length > 0 && y + accH + m.h > BODY_BOTTOM) {
            break;
          }
          if (pageHasContent && chunk.length === 0 && y + accH + m.h > BODY_BOTTOM) {
            forceNewPage();
            continue;
          }
          chunk.push({ ...it, ...m });
          accH += m.h;
          cursor++;
        }

        if (hasWarningBox && chunk.length > 0) {
          doc.setFillColor(...SLATE_50);
          doc.setDrawColor(...SLATE_200);
          doc.setLineWidth(0.3);
          doc.roundedRect(MARGIN_X, y, CONTENT_W, accH, 1.2, 1.2, 'FD');
          y += 2;
        }

        for (const ch of chunk) {
          const xBullet = MARGIN_X + padX + ch.subIndent;
          const xText = MARGIN_X + textStartOffset + ch.subIndent;
          doc.setFont(fontName, 'bold');
          doc.setFontSize(9.2);
          doc.setTextColor(...SLATE_800);
          if (ch.level === 1) {
            doc.setDrawColor(...SLATE_800);
            doc.setLineWidth(0.28);
            doc.circle(xBullet + 0.9, y + 2.2, 0.7, 'S');
          } else {
            doc.text('•', xBullet, y + 3.2);
          }

          if (ch.label && !ch.text) {
            doc.setFont(fontName, 'bold');
            doc.text(ch.lines, xText, y + 3.2);
          } else if (ch.label) {
            // Render wrapped lines; bold prefix on first line when fitting cleanly
            const prefix = `${ch.label}: `;
            doc.setFont(fontName, 'bold');
            const prefixW = doc.getTextWidth(prefix);
            if (prefixW < ch.itemAvailW * 0.65 && ch.lines.length >= 1) {
              const firstLine = ch.lines[0];
              const restFirst = firstLine.startsWith(prefix)
                ? firstLine.slice(prefix.length)
                : '';
              doc.text(prefix, xText, y + 3.2);
              doc.setFont(fontName, 'normal');
              if (restFirst) {
                doc.text(restFirst, xText + prefixW, y + 3.2);
              }
              if (ch.lines.length > 1) {
                doc.text(ch.lines.slice(1), xText, y + 3.2 + lh);
              }
            } else {
              doc.setFont(fontName, 'normal');
              doc.text(ch.lines, xText, y + 3.2);
            }
          } else {
            doc.setFont(fontName, 'normal');
            doc.text(ch.lines, xText, y + 3.2);
          }
          y += ch.h;
        }

        if (hasWarningBox) y += 2;
        pageHasContent = true;
        if (cursor < items.length) {
          forceNewPage();
        }
      }
      y += 2.5;
      continue;
    }

    if (blk.kind === 'table' && blk.table) {
      const tbl = blk.table;
      const aligns = tbl.columnAligns || [];
      const colWidths = computePdfTableColumnWidths(tbl.headers, CONTENT_W);
      const hideHeader =
        tbl.hideHeader ??
        Boolean(blk.sourceKey?.endsWith(':sn:table') || blk.sourceKey?.endsWith(':nn:table'));

      doc.setFont(fontName, 'bold');
      doc.setFontSize(8.4);
      let maxHeaderLines = 1;
      const headerLinesPerCol = hideHeader
        ? []
        : tbl.headers.map((h, cIdx) => {
            const w = Math.max(8, colWidths[cIdx] - 4);
            const lines = doc.splitTextToSize(String(h || ''), w);
            if (lines.length > maxHeaderLines) maxHeaderLines = lines.length;
            return lines;
          });
      const theadH = hideHeader
        ? 0
        : Math.max(7.5, maxHeaderLines * lineMm(8.4, 1.22) + 3.2);
      const titleH = tbl.title ? 5.5 : 0;

      const measureRow = (row: string[]) => {
        doc.setFont(fontName, 'normal');
        doc.setFontSize(8.5);
        let maxLines = 1;
        const cellLines = row.map((cell, cIdx) => {
          const w = Math.max(8, colWidths[cIdx] - 4);
          const lines = doc.splitTextToSize(String(cell || ''), w);
          if (lines.length > maxLines) maxLines = lines.length;
          return lines;
        });
        return { cellLines, rowH: maxLines * lineMm(8.5, 1.32) + 3.4 };
      };

      const rows = tbl.rows || [];
      const firstRowH = rows.length > 0 ? measureRow(rows[0]).rowH : 8;
      ensureSpace(titleH + theadH + firstRowH + 3);

      let cursor = 0;
      let partIdx = 0;

      while (cursor < rows.length || (rows.length === 0 && partIdx === 0)) {
        const isFirst = partIdx === 0;
        const activeTitle = isFirst
          ? tbl.title
          : tbl.title
          ? `${tbl.title} — CIĄG DALSZY`
          : 'CIĄG DALSZY TABELI';

        const headerTotalH = (activeTitle ? 5.5 : 0) + theadH;
        const nextRowM = rows[cursor] ? measureRow(rows[cursor]) : { cellLines: [], rowH: 0 };
        if (pageHasContent && y + headerTotalH + nextRowM.rowH > BODY_BOTTOM) {
          forceNewPage();
        }

        if (activeTitle) {
          doc.setFont(fontName, 'bold');
          doc.setFontSize(8.2);
          doc.setTextColor(...SLATE_600);
          doc.text(activeTitle.toUpperCase(), MARGIN_X, y + 3.5);
          y += 5;
        }

        if (!hideHeader) {
          // Draw Table Header
          doc.setFillColor(...ENCO_BLUE);
          doc.setDrawColor(...ENCO_BLUE);
          doc.setLineWidth(0.25);
          doc.rect(MARGIN_X, y, CONTENT_W, theadH, 'FD');

          let cx = MARGIN_X;
          doc.setFont(fontName, 'bold');
          doc.setFontSize(8.4);
          doc.setTextColor(255, 255, 255);
          tbl.headers.forEach((_, cIdx) => {
            const w = colWidths[cIdx];
            const al = aligns[cIdx];
            const hLines = headerLinesPerCol[cIdx];
            if (al === 'right') {
              doc.text(hLines, cx + w - 2.5, y + 4.8, { align: 'right' });
            } else if (al === 'center') {
              doc.text(hLines, cx + w / 2, y + 4.8, { align: 'center' });
            } else {
              doc.text(hLines, cx + 2.5, y + 4.8);
            }
            if (cIdx > 0) {
              doc.setDrawColor(255, 255, 255);
              doc.line(cx, y, cx, y + theadH);
            }
            cx += w;
          });
          y += theadH;
        }

        if (rows.length === 0) {
          partIdx++;
          break;
        }

        let drawnOnPage = 0;
        while (cursor < rows.length) {
          const rm = measureRow(rows[cursor]);
          if (drawnOnPage > 0 && y + rm.rowH > BODY_BOTTOM) {
            break;
          }
          doc.setFillColor(
            drawnOnPage % 2 === 1 ? 248 : 255,
            drawnOnPage % 2 === 1 ? 250 : 255,
            drawnOnPage % 2 === 1 ? 252 : 255
          );
          doc.setDrawColor(...SLATE_200);
          doc.rect(MARGIN_X, y, CONTENT_W, rm.rowH, 'FD');

          let rx = MARGIN_X;
          rm.cellLines.forEach((lines, cIdx) => {
            const w = colWidths[cIdx];
            const al = aligns[cIdx];
            doc.setFont(fontName, al === 'right' ? 'bold' : 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(...SLATE_800);

            if (al === 'right') {
              doc.text(lines, rx + w - 2.5, y + 4.2, { align: 'right' });
            } else if (al === 'center') {
              doc.text(lines, rx + w / 2, y + 4.2, { align: 'center' });
            } else {
              doc.text(lines, rx + 2.5, y + 4.2);
            }
            if (cIdx > 0) {
              doc.setDrawColor(...SLATE_200);
              doc.line(rx, y, rx, y + rm.rowH);
            }
            rx += w;
          });

          y += rm.rowH;
          cursor++;
          drawnOnPage++;
        }

        pageHasContent = true;
        partIdx++;
        if (cursor < rows.length) {
          forceNewPage();
        }
      }
      y += 3.5;
      continue;
    }

    if (blk.kind === 'price_box' && blk.priceBox) {
      const pb = blk.priceBox;
      const h = 15;
      ensureSpace(h + 2);

      doc.setFillColor(...SLATE_50);
      doc.setDrawColor(...SLATE_300);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, h, 1.2, 1.2, 'FD');

      doc.setFont(fontName, 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(...SLATE_900);
      doc.text(pb.label, MARGIN_X + 4, y + 6.5);

      if (pb.subLabel) {
        doc.setFont(fontName, 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(...SLATE_500);
        doc.text(pb.subLabel, MARGIN_X + 4, y + 11.2);
      }

      doc.setFont(fontName, 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(...ENCO_BLUE);
      doc.text(pb.nettoFormatted, PAGE_W - MARGIN_X - 4, y + 7, { align: 'right' });

      if (pb.bruttoFormatted) {
        doc.setFont(fontName, 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(...SLATE_500);
        doc.text(pb.bruttoFormatted, PAGE_W - MARGIN_X - 4, y + 11.8, { align: 'right' });
      }

      y += h + 3.5;
      pageHasContent = true;
      continue;
    }

    if (blk.kind === 'totals_box' && blk.totalsBox) {
      const tb = blk.totalsBox;
      const boxW = 105;
      const boxX = PAGE_W - MARGIN_X - boxW;
      const h = 22;
      ensureSpace(h + 3);

      doc.setFillColor(...SLATE_50);
      doc.setDrawColor(...SLATE_300);
      doc.setLineWidth(0.35);
      doc.roundedRect(boxX, y, boxW, h, 1.5, 1.5, 'FD');

      doc.setFont(fontName, 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...SLATE_500);
      doc.text(tb.label.toUpperCase(), PAGE_W - MARGIN_X - 4, y + 6, { align: 'right' });

      doc.setFont(fontName, 'bold');
      doc.setFontSize(14);
      doc.setTextColor(...ENCO_BLUE);
      doc.text(`${tb.nettoFormatted} NETTO`, PAGE_W - MARGIN_X - 4, y + 13, { align: 'right' });

      if (tb.vatFormatted && tb.bruttoFormatted) {
        doc.setFont(fontName, 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(...SLATE_600);
        doc.text(
          `VAT 23%: ${tb.vatFormatted} · BRUTTO: ${tb.bruttoFormatted}`,
          PAGE_W - MARGIN_X - 4,
          y + 18.5,
          { align: 'right' }
        );
      }

      y += h + 4;
      pageHasContent = true;
      continue;
    }

    if (blk.kind === 'commercial_terms' && blk.commercialTerms) {
      const ct = blk.commercialTerms;
      const keyW = CONTENT_W * 0.3;
      const valW = CONTENT_W * 0.7;
      const termFontSize = 7.2;

      const measuredRows = ct.items.map((it) => {
        doc.setFont(fontName, 'normal');
        doc.setFontSize(termFontSize);
        const kLines = doc.splitTextToSize(it.label, keyW - 4);
        const vLines = doc.splitTextToSize(it.value, valW - 4);
        return {
          kLines,
          vLines,
          rowH: Math.max(kLines.length, vLines.length) * lineMm(termFontSize) + 1.3,
        };
      });
      doc.setFont(fontName, 'italic');
      doc.setFontSize(7.4);
      const noteLines = ct.closingNote
        ? doc.splitTextToSize(ct.closingNote, CONTENT_W)
        : [];
      const totalH =
        5 +
        measuredRows.reduce((a, r) => a + r.rowH, 0) +
        (noteLines.length ? noteLines.length * lineMm(7.4) + 2.5 : 0);

      ensureSpace(totalH + 1);

      doc.setFont(fontName, 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...ENCO_BLUE);
      doc.text(ct.heading, MARGIN_X, y + 3);
      y += 4.3;

      measuredRows.forEach((mr, rIdx) => {
        doc.setFillColor(rIdx % 2 === 1 ? 248 : 255, rIdx % 2 === 1 ? 250 : 255, rIdx % 2 === 1 ? 252 : 255);
        doc.setDrawColor(...SLATE_200);
        doc.rect(MARGIN_X, y, CONTENT_W, mr.rowH, 'FD');
        doc.line(MARGIN_X + keyW, y, MARGIN_X + keyW, y + mr.rowH);

        doc.setFont(fontName, 'bold');
        doc.setFontSize(termFontSize);
        doc.setTextColor(...SLATE_800);
        doc.text(mr.kLines, MARGIN_X + 2, y + 2.9);

        doc.setFont(fontName, 'normal');
        doc.setTextColor(...SLATE_900);
        doc.text(mr.vLines, MARGIN_X + keyW + 2, y + 2.9);

        y += mr.rowH;
      });

      if (noteLines.length) {
        y += 2.5;
        doc.setFont(fontName, 'italic');
        doc.setFontSize(7.4);
        doc.setTextColor(...SLATE_600);
        doc.text(noteLines, MARGIN_X, y);
        y += noteLines.length * lineMm(7.4) + 1;
      }

      y += 2;
      pageHasContent = true;
      continue;
    }

    if (blk.kind === 'authorization' && blk.authorization) {
      const auth = blk.authorization;
      const { showAuthorizer, showPreparer } = resolveAuthorizationParties(auth);
      if (!showAuthorizer && !showPreparer) {
        continue;
      }

      const sigLabel = auth.signatureLabel ?? 'Podpis i pieczątka';

      if (showAuthorizer && showPreparer) {
        const boxH = 40;
        ensureSpace(boxH + 4);
        const startY = y + 2;
        const halfW = CONTENT_W / 2;

        doc.setFillColor(...SLATE_50);
        doc.setDrawColor(...SLATE_300);
        doc.setLineWidth(0.28);
        if (typeof (doc as any).setLineDashPattern === 'function') {
          (doc as any).setLineDashPattern([1.2, 1.2], 0);
        }
        doc.roundedRect(MARGIN_X, startY, CONTENT_W, boxH, 1.2, 1.2, 'FD');
        doc.line(MARGIN_X + halfW, startY, MARGIN_X + halfW, startY + boxH);

        const drawPartyCol = (
          colX: number,
          colW: number,
          headingText: string,
          personName: string,
          roleText: string | undefined,
          phoneText: string | undefined,
          emailText: string | undefined
        ) => {
          const padX = colX + 4;
          const maxTextW = colW - 8;

          doc.setFont(fontName, 'normal');
          doc.setFontSize(8.0);
          doc.setTextColor(...SLATE_600);
          doc.text(headingText, padX, startY + 5.5);

          doc.setFont(fontName, 'bold');
          doc.setFontSize(9.8);
          doc.setTextColor(...SLATE_900);
          doc.text(personName || '', padX, startY + 10.5);

          let curY = startY + 14.8;
          if (roleText) {
            doc.setFont(fontName, 'normal');
            doc.setFontSize(8.0);
            doc.setTextColor(...SLATE_600);
            doc.text(doc.splitTextToSize(roleText, maxTextW).slice(0, 1), padX, curY);
            curY += 4.0;
          }
          const pLine = formatAuthPhoneLine(phoneText);
          if (pLine) {
            doc.setFont(fontName, 'normal');
            doc.setFontSize(8.0);
            doc.setTextColor(...SLATE_800);
            doc.text(doc.splitTextToSize(pLine, maxTextW).slice(0, 1), padX, curY);
            curY += 4.0;
          }
          const eLine = formatAuthEmailLine(emailText);
          if (eLine) {
            doc.setFont(fontName, 'normal');
            doc.setFontSize(8.0);
            doc.setTextColor(...SLATE_800);
            doc.text(doc.splitTextToSize(eLine, maxTextW).slice(0, 1), padX, curY);
          }

          // Dotted signature line at bottom of column
          const sigLineY = startY + boxH - 6.5;
          doc.setDrawColor(...SLATE_500);
          if (typeof (doc as any).setLineDashPattern === 'function') {
            (doc as any).setLineDashPattern([0.8, 0.8], 0);
          }
          doc.line(padX, sigLineY, colX + colW - 4, sigLineY);
          if (typeof (doc as any).setLineDashPattern === 'function') {
            (doc as any).setLineDashPattern([], 0);
          }

          doc.setFont(fontName, 'normal');
          doc.setFontSize(7.4);
          doc.setTextColor(...SLATE_500);
          doc.text(sigLabel, padX, startY + boxH - 2.3);
        };

        drawPartyCol(
          MARGIN_X,
          halfW,
          ensureHeadingWithColon(auth.heading, 'Ofertę autoryzował'),
          auth.person,
          auth.role,
          auth.phone,
          auth.email
        );
        drawPartyCol(
          MARGIN_X + halfW,
          halfW,
          ensureHeadingWithColon(auth.preparerHeading, 'Ofertę przygotował'),
          auth.preparerPerson || '',
          auth.preparerRole,
          auth.preparerPhone,
          auth.preparerEmail
        );

        y = startY + boxH + 3;
        pageHasContent = true;
        continue;
      }

      const h = 35;
      ensureSpace(h + 2);

      doc.setDrawColor(...SLATE_200);
      doc.setLineWidth(0.3);
      doc.line(MARGIN_X, y + 2, PAGE_W - MARGIN_X, y + 2);

      const singleHeading = showAuthorizer
        ? ensureHeadingWithColon(auth.heading, 'Ofertę autoryzował')
        : ensureHeadingWithColon(auth.preparerHeading, 'Ofertę przygotował');
      const singlePerson = showAuthorizer ? auth.person : auth.preparerPerson || '';
      const singleRole = showAuthorizer ? auth.role : auth.preparerRole;
      const singlePhone = formatAuthPhoneLine(showAuthorizer ? auth.phone : auth.preparerPhone);
      const singleEmail = formatAuthEmailLine(showAuthorizer ? auth.email : auth.preparerEmail);

      // Left side: active party details
      doc.setFont(fontName, 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(...SLATE_500);
      doc.text(singleHeading.toUpperCase(), MARGIN_X, y + 7.5);

      doc.setFont(fontName, 'bold');
      doc.setFontSize(10.2);
      doc.setTextColor(...SLATE_900);
      doc.text(singlePerson || '', MARGIN_X, y + 12.5);

      let infoY = y + 17;
      if (singleRole) {
        doc.setFont(fontName, 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(...SLATE_600);
        doc.text(singleRole, MARGIN_X, infoY);
        infoY += 4.2;
      }

      if (singlePhone) {
        doc.setFont(fontName, 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(...SLATE_600);
        doc.text(singlePhone, MARGIN_X, infoY);
        infoY += 4.0;
      }

      if (singleEmail) {
        doc.setFont(fontName, 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(...SLATE_600);
        doc.text(singleEmail, MARGIN_X, infoY);
      }

      if (auth.stampLabel || 'Dokument elektroniczny ENCO') {
        doc.setFont(fontName, 'normal');
        doc.setFontSize(7.4);
        doc.setTextColor(...SLATE_500);
        doc.text(auth.stampLabel || 'Dokument elektroniczny ENCO', MARGIN_X, y + 31.0);
      }

      // Right side: dedicated space for physical stamp & signature
      const boxW = 72;
      const boxH = 25;
      const boxX = PAGE_W - MARGIN_X - boxW;
      const boxY = y + 5;

      doc.setFillColor(...SLATE_50);
      doc.setDrawColor(...SLATE_300);
      doc.setLineWidth(0.28);
      if (typeof (doc as any).setLineDashPattern === 'function') {
        (doc as any).setLineDashPattern([1.2, 1.2], 0);
      }
      doc.roundedRect(boxX, boxY, boxW, boxH, 1.5, 1.5, 'FD');

      // Dotted signature line near bottom of box
      const sigLineY = boxY + boxH - 6.5;
      doc.setDrawColor(...SLATE_500);
      if (typeof (doc as any).setLineDashPattern === 'function') {
        (doc as any).setLineDashPattern([0.8, 0.8], 0);
      }
      doc.line(boxX + 6, sigLineY, boxX + boxW - 6, sigLineY);
      if (typeof (doc as any).setLineDashPattern === 'function') {
        (doc as any).setLineDashPattern([], 0);
      }

      doc.setFont(fontName, 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...SLATE_500);
      doc.text(sigLabel, boxX + boxW / 2, boxY + boxH - 2.3, { align: 'center' });

      y += h + 2;
      pageHasContent = true;
      continue;
    }

    if (blk.kind === 'image' && blk.image) {
      const img = blk.image;
      const maxImgW = (CONTENT_W * Math.min(100, Math.max(30, img.widthPercent || 85))) / 100;
      const aspect = img.aspectRatio && img.aspectRatio > 0 ? img.aspectRatio : 1.5;
      let drawW = maxImgW;
      let drawH = drawW / aspect;
      const maxAllowH = 185;
      if (drawH > maxAllowH) {
        drawH = maxAllowH;
        drawW = drawH * aspect;
      }
      const capH = img.caption ? 7 : 0;
      ensureSpace(drawH + capH + 4);

      const imgX = MARGIN_X + (CONTENT_W - drawW) / 2;
      const fmt = img.src.startsWith('data:image/jpeg') || img.src.startsWith('data:image/jpg') ? 'JPEG' : 'PNG';
      try {
        doc.addImage(img.src, fmt, imgX, y + 1, drawW, drawH);
      } catch {
        // Ignore broken data URI silently without crashing export
      }
      y += drawH + 2;

      if (img.caption) {
        doc.setFont(fontName, 'italic');
        doc.setFontSize(8.5);
        doc.setTextColor(...SLATE_600);
        doc.text(img.caption, PAGE_W / 2, y + 3, { align: 'center' });
        y += 6;
      }
      y += 2;
      pageHasContent = true;
      continue;
    }
  }

  // Pass 2: Stamp consistent ENCO header & footer with Strona X z Y across every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawPageHeaderFooter(doc, offer, fontName, assets, p, totalPages);
  }

  const arrayBuffer = doc.output('arraybuffer');
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  const filename = `Oferta_${safeFileSegment(offer.numer_oferty || 'ENCO')}.pdf`;

  return {
    blob,
    arrayBuffer,
    filename,
    pageCount: totalPages,
  };
}

export async function exportOfferToPdf(offer: UnifiedOffer): Promise<GeneratedPdfResult> {
  const result = await buildOfferPdf(offer);
  const url = URL.createObjectURL(result.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = result.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return result;
}
