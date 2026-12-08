/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { ENCO_COMPANY_SETTINGS } from '../domain/constants';
import {
  ensureHeadingWithColon,
  formatAuthEmailLine,
  formatAuthPhoneLine,
  resolveAuthorizationParties,
} from '../domain/documentGenerator';
import { DocumentBlock, UnifiedOffer } from '../domain/types';

const ENCO_BLUE = '004A99';
const SLATE_DARK = '1E293B';
const SLATE_MUTED = '64748B';
const BORDER_LIGHT = 'CBD5E1';
const BG_LIGHT = 'F8FAFC';

function decodeBase64DataUrl(src: string): { bytes: Uint8Array; type: 'png' | 'jpg' | 'gif' | 'bmp' } | null {
  try {
    const match = src.match(/^data:image\/(png|jpeg|jpg|gif|bmp);base64,(.+)$/i);
    if (!match) return null;
    const rawExt = match[1].toLowerCase();
    const imgType: 'png' | 'jpg' | 'gif' | 'bmp' = rawExt === 'jpeg' ? 'jpg' : (rawExt as any);
    const binStr =
      typeof atob === 'function'
        ? atob(match[2])
        : Buffer.from(match[2], 'base64').toString('binary');
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return { bytes, type: imgType };
  } catch {
    return null;
  }
}

function makeSimpleCell(
  text: string,
  options?: {
    bold?: boolean;
    color?: string;
    bg?: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    widthPercent?: number;
  }
): TableCell {
  return new TableCell({
    width: options?.widthPercent ? { size: options.widthPercent, type: WidthType.PERCENTAGE } : undefined,
    shading: options?.bg ? { type: ShadingType.CLEAR, fill: options.bg } : undefined,
    margins: { top: 80, bottom: 80, left: 110, right: 110 },
    children: [
      new Paragraph({
        alignment: options?.align ?? AlignmentType.LEFT,
        children: [
          new TextRun({
            text: text || '—',
            bold: Boolean(options?.bold),
            color: options?.color || SLATE_DARK,
            size: 18, // 9pt
            font: 'Calibri',
          }),
        ],
      }),
    ],
  });
}

function blockToDocxChildren(block: DocumentBlock): Array<Paragraph | Table> {
  const nodes: Array<Paragraph | Table> = [];

  if (block.kind === 'page_break') {
    nodes.push(new Paragraph({ children: [new PageBreak()] }));
    return nodes;
  }

  if (block.pageBreakBefore && block.kind !== 'cover') {
    nodes.push(new Paragraph({ children: [new PageBreak()] }));
  }

  switch (block.kind) {
    case 'cover': {
      const c = block.cover;
      if (!c) break;

      // Client (left) + Offer Metadata (right)
      nodes.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.NONE },
            bottom: { style: BorderStyle.NONE },
            left: { style: BorderStyle.NONE },
            right: { style: BorderStyle.NONE },
            insideHorizontal: { style: BorderStyle.NONE },
            insideVertical: { style: BorderStyle.NONE },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 65, type: WidthType.PERCENTAGE },
                  margins: { top: 40, bottom: 80, left: 0, right: 120 },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: (c.buyer_label || 'DLA / ZAMAWIAJĄCY').toUpperCase(), bold: true, size: 16, color: ENCO_BLUE, font: 'Calibri' })],
                    }),
                    new Paragraph({
                      spacing: { before: 40 },
                      children: [new TextRun({ text: c.klient_nazwa, bold: true, size: 22, color: SLATE_DARK, font: 'Calibri' })],
                    }),
                    ...(c.klient_adres || c.klient_miejscowosc_kod
                      ? [
                          new Paragraph({
                            children: [
                              new TextRun({
                                text: [c.klient_adres, c.klient_miejscowosc_kod].filter(Boolean).join(', '),
                                size: 19,
                                color: SLATE_DARK,
                                font: 'Calibri',
                              }),
                            ],
                          }),
                        ]
                      : []),
                    ...(c.klient_osoba_kontaktowa
                      ? [
                          new Paragraph({
                            spacing: { before: 80 },
                            children: [new TextRun({ text: c.klient_osoba_kontaktowa, bold: true, size: 18, color: SLATE_DARK, font: 'Calibri' })],
                          }),
                        ]
                      : []),
                    ...(c.klient_telefon || c.klient_email
                      ? [
                          new Paragraph({
                            children: [
                              new TextRun({
                                text: [
                                  c.klient_telefon ? `tel. ${c.klient_telefon}` : '',
                                  c.klient_email ? `e-mail: ${c.klient_email}` : '',
                                ]
                                  .filter(Boolean)
                                  .join('  ·  '),
                                size: 17,
                                color: SLATE_MUTED,
                                font: 'Calibri',
                              }),
                            ],
                          }),
                        ]
                      : []),
                  ],
                }),
                new TableCell({
                  width: { size: 35, type: WidthType.PERCENTAGE },
                  margins: { top: 40, bottom: 80, left: 80, right: 0 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [new TextRun({ text: `Nr oferty: ${c.numer_oferty}`, size: 17, color: SLATE_MUTED, font: 'Calibri' })],
                    }),
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [new TextRun({ text: `Data: ${c.data_oferty}`, size: 17, color: SLATE_MUTED, font: 'Calibri' })],
                    }),
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [new TextRun({ text: `Ważność: ${c.waznosc_oferty}`, size: 17, color: SLATE_MUTED, font: 'Calibri' })],
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );

      // Full-Width Subject Box
      nodes.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 6, color: BORDER_LIGHT },
            bottom: { style: BorderStyle.SINGLE, size: 6, color: BORDER_LIGHT },
            left: { style: BorderStyle.SINGLE, size: 6, color: BORDER_LIGHT },
            right: { style: BorderStyle.SINGLE, size: 6, color: BORDER_LIGHT },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 100, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.CLEAR, fill: BG_LIGHT },
                  margins: { top: 90, bottom: 90, left: 140, right: 140 },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: (c.subject_label || 'PRZEDMIOT OFERTY').toUpperCase(), bold: true, size: 15, color: ENCO_BLUE, font: 'Calibri' })],
                    }),
                    new Paragraph({
                      spacing: { before: 40 },
                      children: [new TextRun({ text: c.dot_tekst, bold: true, size: 21, color: SLATE_DARK, font: 'Calibri' })],
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 180, after: 100 },
          children: [
            new TextRun({
              text: (c.tytul_oferty || 'OFERTA DO ZAKUPU').toUpperCase(),
              bold: true,
              size: 30,
              color: ENCO_BLUE,
              font: 'Calibri',
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: 140 },
          border: {
            bottom: { style: BorderStyle.SINGLE, size: 6, color: BORDER_LIGHT },
          },
          children: [new TextRun({ text: c.wstep_tekst, size: 19, color: SLATE_DARK, font: 'Calibri' })],
        })
      );
      break;
    }

    case 'station_banner': {
      nodes.push(
        new Paragraph({
          spacing: { before: 180, after: 100 },
          keepNext: true,
          border: {
            bottom: { style: BorderStyle.SINGLE, size: 12, color: ENCO_BLUE },
          },
          children: [
            new TextRun({
              text: block.title || 'POZYCJA OFERTY',
              bold: true,
              size: 24,
              color: ENCO_BLUE,
              font: 'Calibri',
            }),
          ],
        })
      );
      break;
    }

    case 'heading': {
      nodes.push(
        new Paragraph({
          spacing: { before: 160, after: 60 },
          keepNext: true,
          children: [
            new TextRun({
              text: block.title || '',
              bold: true,
              size: block.level === 3 ? 20 : 22,
              color: block.level === 3 ? SLATE_DARK : ENCO_BLUE,
              font: 'Calibri',
            }),
            ...(block.subtitle
              ? [
                  new TextRun({
                    text: `   (${block.subtitle})`,
                    size: 18,
                    color: SLATE_MUTED,
                    font: 'Calibri',
                  }),
                ]
              : []),
          ],
        })
      );
      break;
    }

    case 'paragraph': {
      const lines = (block.text || '').split('\n');
      nodes.push(
        new Paragraph({
          spacing: { before: 40, after: 100 },
          children: lines.map(
            (line, idx) =>
              new TextRun({
                text: line,
                break: idx > 0 ? 1 : undefined,
                size: 20,
                color: SLATE_DARK,
                font: 'Calibri',
              })
          ),
        })
      );
      break;
    }

    case 'bullet_list': {
      if (block.title) {
        nodes.push(
          new Paragraph({
            spacing: { before: 100, after: 40 },
            keepNext: true,
            children: [
              new TextRun({
                text: block.title,
                bold: true,
                size: 19,
                color: SLATE_DARK,
                font: 'Calibri',
              }),
            ],
          })
        );
      }
      (block.items || []).forEach((item) => {
        const level = item.level === 1 ? 1 : 0;
        const labelText = item.label ? (item.text ? `${item.label}: ` : `${item.label}:`) : '';
        nodes.push(
          new Paragraph({
            bullet: { level },
            spacing: { after: 40 },
            children: [
              ...(labelText
                ? [new TextRun({ text: labelText, bold: true, size: 19, color: SLATE_DARK, font: 'Calibri' })]
                : []),
              ...(item.text
                ? [new TextRun({ text: item.text, size: 19, color: SLATE_DARK, font: 'Calibri' })]
                : []),
            ],
          })
        );
      });
      break;
    }

    case 'table': {
      const tbl = block.table;
      if (!tbl) break;
      if (tbl.title) {
        nodes.push(
          new Paragraph({
            spacing: { before: 100, after: 40 },
            keepNext: true,
            children: [new TextRun({ text: tbl.title, bold: true, size: 19, color: SLATE_DARK, font: 'Calibri' })],
          })
        );
      }
      const aligns = tbl.columnAligns || [];
      const toDocxAlign = (a?: 'left' | 'right' | 'center') =>
        a === 'right' ? AlignmentType.RIGHT : a === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT;

      const hideHeader =
        tbl.hideHeader ??
        Boolean(block.sourceKey?.endsWith(':sn:table') || block.sourceKey?.endsWith(':nn:table'));

      nodes.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            ...(!hideHeader
              ? [
                  new TableRow({
                    tableHeader: true,
                    cantSplit: true,
                    children: tbl.headers.map((h, idx) =>
                      makeSimpleCell(h, {
                        bold: true,
                        color: 'FFFFFF',
                        bg: ENCO_BLUE,
                        align: toDocxAlign(aligns[idx]),
                      })
                    ),
                  }),
                ]
              : []),
            ...tbl.rows.map(
              (row, rIdx) =>
                new TableRow({
                  cantSplit: true,
                  children: row.map((cell, cIdx) =>
                    makeSimpleCell(cell, {
                      bg: rIdx % 2 === 1 ? BG_LIGHT : undefined,
                      align: toDocxAlign(aligns[cIdx]),
                    })
                  ),
                })
            ),
          ],
        }),
        new Paragraph({ spacing: { after: 80 }, children: [] })
      );
      break;
    }

    case 'price_box': {
      const pb = block.priceBox;
      if (!pb) break;
      nodes.push(
        new Paragraph({
          spacing: { before: 120, after: 120 },
          shading: { type: ShadingType.CLEAR, fill: BG_LIGHT },
          border: {
            top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_LIGHT },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_LIGHT },
          },
          children: [
            new TextRun({ text: `${pb.label} `, bold: true, size: 20, color: SLATE_DARK, font: 'Calibri' }),
            new TextRun({ text: pb.nettoFormatted, bold: true, size: 22, color: ENCO_BLUE, font: 'Calibri' }),
            ...(pb.bruttoFormatted
              ? [new TextRun({ text: `   (${pb.bruttoFormatted})`, size: 18, color: SLATE_MUTED, font: 'Calibri' })]
              : []),
          ],
        })
      );
      break;
    }

    case 'totals_box': {
      const tb = block.totalsBox;
      if (!tb) break;
      nodes.push(
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { before: 140, after: 40 },
          children: [new TextRun({ text: tb.label, bold: true, size: 18, color: SLATE_MUTED, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { after: 40 },
          children: [new TextRun({ text: `${tb.nettoFormatted} NETTO`, bold: true, size: 28, color: ENCO_BLUE, font: 'Calibri' })],
        }),
        ...(tb.vatFormatted && tb.bruttoFormatted
          ? [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { after: 140 },
                children: [
                  new TextRun({
                    text: `VAT 23%: ${tb.vatFormatted}   |   BRUTTO: ${tb.bruttoFormatted}`,
                    bold: true,
                    size: 19,
                    color: SLATE_DARK,
                    font: 'Calibri',
                  }),
                ],
              }),
            ]
          : [])
      );
      break;
    }

    case 'commercial_terms': {
      const ct = block.commercialTerms;
      if (!ct) break;
      const makeCompactTermCell = (
        text: string,
        opts: { bold?: boolean; bg?: string; widthPercent: number }
      ) =>
        new TableCell({
          width: { size: opts.widthPercent, type: WidthType.PERCENTAGE },
          shading: opts.bg ? { type: ShadingType.CLEAR, fill: opts.bg } : undefined,
          margins: { top: 28, bottom: 28, left: 80, right: 80 },
          children: [
            new Paragraph({
              spacing: { before: 0, after: 0 },
              children: [
                new TextRun({
                  text: text || '—',
                  bold: Boolean(opts.bold),
                  color: SLATE_DARK,
                  size: 14, // 7pt
                  font: 'Calibri',
                }),
              ],
            }),
          ],
        });

      nodes.push(
        new Paragraph({
          spacing: { before: 100, after: 40 },
          keepNext: true,
          children: [new TextRun({ text: ct.heading, bold: true, size: 17, color: ENCO_BLUE, font: 'Calibri' })],
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: ct.items.map(
            (it, idx) =>
              new TableRow({
                cantSplit: true,
                children: [
                  makeCompactTermCell(it.label, { bold: true, widthPercent: 30, bg: idx % 2 === 1 ? BG_LIGHT : undefined }),
                  makeCompactTermCell(it.value, { widthPercent: 70, bg: idx % 2 === 1 ? BG_LIGHT : undefined }),
                ],
              })
          ),
        }),
        new Paragraph({
          spacing: { before: 50, after: 70 },
          children: [new TextRun({ text: ct.closingNote, italics: true, size: 15, color: SLATE_MUTED, font: 'Calibri' })],
        })
      );
      break;
    }

    case 'authorization': {
      const auth = block.authorization;
      if (!auth) break;
      const { showAuthorizer, showPreparer } = resolveAuthorizationParties(auth);
      if (!showAuthorizer && !showPreparer) break;

      const sigLabel = auth.signatureLabel ?? 'Podpis i pieczątka';

      const buildDualPartyParagraphs = (
        headingText: string,
        personName: string,
        roleText: string | undefined,
        phoneText: string | undefined,
        emailText: string | undefined
      ): Paragraph[] => {
        const list: Paragraph[] = [
          new Paragraph({
            spacing: { before: 20, after: 20 },
            children: [
              new TextRun({
                text: headingText,
                size: 17,
                color: SLATE_MUTED,
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 20 },
            children: [
              new TextRun({
                text: personName,
                bold: true,
                size: 21,
                color: SLATE_DARK,
                font: 'Calibri',
              }),
            ],
          }),
        ];
        if (roleText) {
          list.push(
            new Paragraph({
              spacing: { after: 20 },
              children: [
                new TextRun({ text: roleText, size: 17, color: SLATE_MUTED, font: 'Calibri' }),
              ],
            })
          );
        }
        const pLine = formatAuthPhoneLine(phoneText);
        if (pLine) {
          list.push(
            new Paragraph({
              spacing: { after: 15 },
              children: [new TextRun({ text: pLine, size: 17, color: SLATE_DARK, font: 'Calibri' })],
            })
          );
        }
        const eLine = formatAuthEmailLine(emailText);
        if (eLine) {
          list.push(
            new Paragraph({
              spacing: { after: 20 },
              children: [new TextRun({ text: eLine, size: 17, color: SLATE_DARK, font: 'Calibri' })],
            })
          );
        }
        list.push(
          new Paragraph({ spacing: { before: 340, after: 20 }, children: [] }),
          new Paragraph({
            border: {
              top: { style: BorderStyle.DOTTED, size: 6, color: SLATE_MUTED },
            },
            spacing: { before: 30, after: 0 },
            children: [
              new TextRun({ text: sigLabel, size: 15, color: SLATE_MUTED, font: 'Calibri' }),
            ],
          })
        );
        return list;
      };

      if (showAuthorizer && showPreparer) {
        nodes.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.DASHED, size: 6, color: BORDER_LIGHT },
              bottom: { style: BorderStyle.DASHED, size: 6, color: BORDER_LIGHT },
              left: { style: BorderStyle.DASHED, size: 6, color: BORDER_LIGHT },
              right: { style: BorderStyle.DASHED, size: 6, color: BORDER_LIGHT },
              insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
              insideVertical: { style: BorderStyle.DASHED, size: 6, color: BORDER_LIGHT },
            },
            rows: [
              new TableRow({
                cantSplit: true,
                children: [
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    shading: { type: ShadingType.CLEAR, fill: BG_LIGHT },
                    margins: { top: 100, bottom: 90, left: 140, right: 140 },
                    children: buildDualPartyParagraphs(
                      ensureHeadingWithColon(auth.heading, 'Ofertę autoryzował'),
                      auth.person,
                      auth.role,
                      auth.phone,
                      auth.email
                    ),
                  }),
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    shading: { type: ShadingType.CLEAR, fill: BG_LIGHT },
                    margins: { top: 100, bottom: 90, left: 140, right: 140 },
                    children: buildDualPartyParagraphs(
                      ensureHeadingWithColon(auth.preparerHeading, 'Ofertę przygotował'),
                      auth.preparerPerson || '',
                      auth.preparerRole,
                      auth.preparerPhone,
                      auth.preparerEmail
                    ),
                  }),
                ],
              }),
            ],
          })
        );
        break;
      }

      const singleHeading = showAuthorizer
        ? ensureHeadingWithColon(auth.heading, 'Ofertę autoryzował')
        : ensureHeadingWithColon(auth.preparerHeading, 'Ofertę przygotował');
      const singlePerson = showAuthorizer ? auth.person : auth.preparerPerson || '';
      const singleRole = showAuthorizer ? auth.role : auth.preparerRole;
      const singlePhone = formatAuthPhoneLine(showAuthorizer ? auth.phone : auth.preparerPhone);
      const singleEmail = formatAuthEmailLine(showAuthorizer ? auth.email : auth.preparerEmail);

      const leftParagraphs: Paragraph[] = [
        new Paragraph({
          spacing: { before: 40, after: 20 },
          children: [
            new TextRun({
              text: singleHeading.toUpperCase(),
              size: 16,
              color: SLATE_MUTED,
              font: 'Calibri',
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: 20 },
          children: [
            new TextRun({
              text: singlePerson,
              bold: true,
              size: 22,
              color: SLATE_DARK,
              font: 'Calibri',
            }),
          ],
        }),
      ];

      if (singleRole) {
        leftParagraphs.push(
          new Paragraph({
            spacing: { after: 20 },
            children: [
              new TextRun({ text: singleRole, size: 18, color: SLATE_MUTED, font: 'Calibri' }),
            ],
          })
        );
      }

      if (singlePhone) {
        leftParagraphs.push(
          new Paragraph({
            spacing: { after: 15 },
            children: [
              new TextRun({ text: singlePhone, size: 17, color: SLATE_MUTED, font: 'Calibri' }),
            ],
          })
        );
      }

      if (singleEmail) {
        leftParagraphs.push(
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({ text: singleEmail, size: 17, color: SLATE_MUTED, font: 'Calibri' }),
            ],
          })
        );
      }

      if (auth.stampLabel) {
        leftParagraphs.push(
          new Paragraph({
            spacing: { before: 40, after: 0 },
            children: [
              new TextRun({ text: auth.stampLabel, size: 15, color: SLATE_MUTED, font: 'Calibri' }),
            ],
          })
        );
      }

      nodes.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_LIGHT },
            bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          },
          rows: [
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  width: { size: 56, type: WidthType.PERCENTAGE },
                  margins: { top: 140, bottom: 40, left: 0, right: 180 },
                  borders: {
                    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                    bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                  },
                  children: leftParagraphs,
                }),
                new TableCell({
                  width: { size: 44, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.CLEAR, fill: BG_LIGHT },
                  margins: { top: 120, bottom: 100, left: 160, right: 160 },
                  borders: {
                    top: { style: BorderStyle.DASHED, size: 6, color: BORDER_LIGHT },
                    bottom: { style: BorderStyle.DASHED, size: 6, color: BORDER_LIGHT },
                    left: { style: BorderStyle.DASHED, size: 6, color: BORDER_LIGHT },
                    right: { style: BorderStyle.DASHED, size: 6, color: BORDER_LIGHT },
                  },
                  children: [
                    new Paragraph({ spacing: { before: 420, after: 40 }, children: [] }),
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      border: {
                        top: { style: BorderStyle.DOTTED, size: 6, color: SLATE_MUTED },
                      },
                      spacing: { before: 40, after: 0 },
                      children: [
                        new TextRun({
                          text: sigLabel,
                          size: 15,
                          color: SLATE_MUTED,
                          font: 'Calibri',
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );
      break;
    }

    case 'image': {
      const img = block.image;
      if (!img) break;
      const decoded = decodeBase64DataUrl(img.src);
      if (decoded) {
        const targetW = Math.round(480 * (Math.min(100, Math.max(30, img.widthPercent || 80)) / 100));
        const ratio = img.aspectRatio && img.aspectRatio > 0 ? img.aspectRatio : 1.5;
        const targetH = Math.min(540, Math.round(targetW / ratio));
        nodes.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 40 },
            children: [
              new ImageRun({
                data: decoded.bytes,
                transformation: { width: targetW, height: targetH },
                type: decoded.type,
              }),
            ],
          })
        );
      }
      if (img.caption) {
        nodes.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 120 },
            children: [new TextRun({ text: img.caption, italics: true, size: 17, color: SLATE_MUTED, font: 'Calibri' })],
          })
        );
      }
      break;
    }
  }

  return nodes;
}

export function buildDocxDocument(offer: UnifiedOffer): Document {
  const blocks = offer.documentState?.blocks || [];
  const children: Array<Paragraph | Table> = [];
  for (const blk of blocks) {
    children.push(...blockToDocxChildren(blk));
  }

  const footerCfg = offer.documentConfig?.footer;
  const headerDocType = offer.documentConfig?.staticTexts?.headerDocType || 'OFERTA HANDLOWA';
  const shortName = footerCfg?.shortName || ENCO_COMPANY_SETTINGS.shortName;
  const companyName = footerCfg?.companyName || ENCO_COMPANY_SETTINGS.name;
  const address = footerCfg?.address || ENCO_COMPANY_SETTINGS.address;
  const nip = footerCfg?.nip || ENCO_COMPANY_SETTINGS.nip;
  const regon = footerCfg?.regon || ENCO_COMPANY_SETTINGS.regon;
  const phone = footerCfg?.phone || ENCO_COMPANY_SETTINGS.phoneMain;
  const email = footerCfg?.email || ENCO_COMPANY_SETTINGS.email;
  const website = footerCfg?.website || ENCO_COMPANY_SETTINGS.website;
  const pageLabel = footerCfg?.pageLabel || 'Strona';

  const footerLineLeft = [
    [companyName, address].filter(Boolean).join(', '),
    [nip ? `NIP: ${nip}` : '', regon ? `REGON: ${regon}` : ''].filter(Boolean).join(', '),
    phone ? `Tel: ${phone}` : '',
    email || '',
    website || '',
  ]
    .filter(Boolean)
    .join(' | ');

  const header = new Header({
    children: [
      new Paragraph({
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: BORDER_LIGHT } },
        spacing: { after: 80 },
        children: [
          new TextRun({ text: `${shortName}   `, bold: true, size: 22, color: ENCO_BLUE, font: 'Calibri' }),
          new TextRun({ text: `${headerDocType.toUpperCase()}   |   `, bold: true, size: 18, color: SLATE_DARK, font: 'Calibri' }),
          new TextRun({
            text: `${offer.numer_oferty || '—'}   |   ${offer.data_oferty || '—'}`,
            size: 18,
            color: SLATE_MUTED,
            font: 'Calibri',
          }),
        ],
      }),
    ],
  });

  const footer = new Footer({
    children: [
      new Paragraph({
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_LIGHT } },
        spacing: { before: 80 },
        children: [
          new TextRun({
            text: `${footerLineLeft}      ${pageLabel} `,
            size: 15,
            color: SLATE_MUTED,
            font: 'Calibri',
          }),
          new TextRun({ children: [PageNumber.CURRENT], size: 15, bold: true, color: SLATE_DARK, font: 'Calibri' }),
          new TextRun({ text: ' z ', size: 15, color: SLATE_MUTED, font: 'Calibri' }),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 15, bold: true, color: SLATE_DARK, font: 'Calibri' }),
        ],
      }),
    ],
  });

  return new Document({
    creator: companyName,
    title: `${offer.numer_oferty} - ${offer.klient_nazwa}`,
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4 portrait in twips
            margin: { top: 1440, right: 1020, bottom: 1440, left: 1020 },
          },
        },
        headers: { default: header },
        footers: { default: footer },
        children,
      },
    ],
  });
}

export async function exportOfferToDocx(offer: UnifiedOffer): Promise<void> {
  const doc = buildDocxDocument(offer);
  const blob = await Packer.toBlob(doc);
  const safeNum = (offer.numer_oferty || 'oferta').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const filename = `Oferta_${safeNum}.docx`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
