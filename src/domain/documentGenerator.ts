/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BuildingSpec,
  DEFAULT_AUXILIARY_POWER_DESCRIPTION,
  DocumentBlock,
  DocumentBulletItem,
  LvSwitchgearSpec,
  MvSwitchgearSpec,
  StationItem,
  UnifiedOffer,
} from './types';
import { computeOfferTotals, formatPLN, formatPriceField, parsePrice } from './pricing';
import { makeId, splitDoorAndVentilationLines } from './migration';
import {
  countLvTotalPoles,
  countMvTotalPoles,
  formatLvOutgoingPolesLabel,
  formatLvTotalPolesLabel,
  formatMvTotalPolesLabel,
  hasLvThreeSlotGeneratorPole,
  parsePoleCount,
} from './switchgear';
import { formatTelemechanicsDocumentText } from './telemechanics';
import {
  countTotalBuildingUnits,
  countTotalLvUnits,
  countTotalMvUnits,
  formatStationBuildingsSummaryCell,
  getStationBuildings,
  getStationLvSwitchgears,
  getStationMvSwitchgears,
  parseUnitMultiplier,
  pluralizePolishBuildings,
} from './multiUnit';
import { getScopeSectionDocumentTexts } from './scopeLists';

export function hashBlockContent(block: Omit<DocumentBlock, 'id' | 'lastSyncedHash' | 'isManuallyEdited' | 'pageBreakBefore'>): string {
  const payload = JSON.stringify({
    kind: block.kind,
    title: block.title,
    subtitle: block.subtitle,
    level: block.level,
    text: block.text,
    tone: block.tone,
    items: block.items,
    cover: block.cover,
    table: block.table,
    priceBox: block.priceBox,
    totalsBox: block.totalsBox,
    commercialTerms: block.commercialTerms,
    authorization: block.authorization,
  });
  let hash = 5381;
  for (let i = 0; i < payload.length; i++) {
    hash = ((hash << 5) + hash) ^ payload.charCodeAt(i);
  }
  return (hash >>> 0).toString(16);
}

export function getStationDisplayTitle(st: StationItem, idx: number): string {
  if (st.naglowek_stacji_tekst && st.naglowek_stacji_tekst.trim() !== '') {
    return st.naglowek_stacji_tekst.trim();
  }
  const typeStr = st.offer_type?.toLowerCase().includes('komponenty')
    ? 'KOMPONENTY'
    : `${(st.offer_type || st.budynek?.typ_budynku || 'STACJA').replace(/_/g, ' ').toUpperCase()}`;
  const postStr = st.post_temat ? ` (${st.post_temat.toUpperCase()})` : '';
  return `OPIS TECHNICZNY DLA POZYCJI ${idx + 1}: ${typeStr}${postStr}`;
}

function makeGeneratedBlock(
  sourceKey: string,
  partial: Omit<DocumentBlock, 'id' | 'sourceKey' | 'lastSyncedHash' | 'isManuallyEdited' | 'pageBreakBefore'>
): DocumentBlock {
  const hash = hashBlockContent(partial);
  return {
    ...partial,
    id: makeId('blk'),
    sourceKey,
    lastSyncedHash: hash,
    isManuallyEdited: false,
    pageBreakBefore: false,
  };
}

export function buildDefaultOfferSubjectLine(offer: Pick<UnifiedOffer, 'post_temat' | 'inwestycja_nazwa'>): string {
  const offerSubject = (offer.post_temat || '').trim();
  if (offerSubject) {
    return /^dot\./i.test(offerSubject)
      ? offerSubject
      : `Dot. dostawy stacji transformatorowej do ${offerSubject}`;
  }
  if (offer.inwestycja_nazwa?.trim()) {
    return `Dot. dostawy stacji transformatorowej — ${offer.inwestycja_nazwa.trim()}`;
  }
  return 'Dot. dostawy stacji transformatorowej';
}

export function generateDocumentBlocksFromOffer(offer: UnifiedOffer): DocumentBlock[] {
  const blocks: DocumentBlock[] = [];
  const stations = offer.stations || [];
  const totals = computeOfferTotals(stations);

  // 1. Cover Block
  const defaultDot = buildDefaultOfferSubjectLine(offer);
  const defaultWstep = `ENCO Sp. z o.o. ${
    (offer.tytul_oferty || 'OFERTA DO ZAKUPU').toUpperCase().includes('ZAKUP')
      ? 'niniejszym składa ofertę do zakupu'
      : 'niniejszym składa ofertę'
  } na dostawę ${
    stations.length > 1
      ? `stacji transformatorowych w ilości ${stations.length} szt.`
      : 'stacji transformatorowej'
  }, zgodnie z przedstawionymi założeniami i poniższym opisem technicznym.`;

  blocks.push(
    makeGeneratedBlock('cover', {
      kind: 'cover',
      keepWithNext: false,
      cover: {
        numer_oferty: offer.numer_oferty || '__________',
        data_oferty: offer.data_oferty || '__________',
        klient_nazwa: offer.klient_nazwa || 'Nazwa Klienta',
        klient_adres: offer.klient_adres || '',
        klient_miejscowosc_kod: offer.klient_miejscowosc_kod || '',
        klient_osoba_kontaktowa: offer.klient_osoba_kontaktowa || '',
        klient_telefon: offer.klient_telefon || '',
        klient_email: offer.klient_email || '',
        dot_tekst:
          offer.dot_tekst !== undefined && offer.dot_tekst.trim() !== ''
            ? offer.dot_tekst
            : defaultDot,
        tytul_oferty: offer.tytul_oferty || 'OFERTA DO ZAKUPU',
        wstep_tekst:
          offer.wstep_tekst !== undefined && offer.wstep_tekst.trim() !== ''
            ? offer.wstep_tekst
            : defaultWstep,
        summaryRows: [],
        totalNettoFormatted:
          totals.totalNetto > 0
            ? formatPLN(totals.totalNetto)
            : stations[0]?.cena?.cena_netto
            ? formatPriceField(stations[0].cena.cena_netto)
            : '0,00 zł',
        totalVatFormatted: formatPLN(totals.totalVat),
        totalBruttoFormatted: formatPLN(totals.totalBrutto),
        waznosc_oferty: offer.waznosc_oferty || '30 dni',
      },
    })
  );

  // 2. Per-station blocks
  stations.forEach((st, stIdx) => {
    const prefix = `station:${st.id}`;
    blocks.push(
      makeGeneratedBlock(`${prefix}:banner`, {
        kind: 'station_banner',
        keepWithNext: true,
        title: getStationDisplayTitle(st, stIdx),
        subtitle: st.post_temat,
      })
    );

    let secNum = 1;
    const isBuildingOmitted =
      st.offer_type?.toLowerCase().includes('komponenty') || Boolean(st.pomin_budynek_stacji);

    // Building(s)
    const buildings = getStationBuildings(st);
    const buildBuildingBulletItems = (b: BuildingSpec, qty: number): DocumentBulletItem[] => {
      const buildingItems: DocumentBulletItem[] = [];
      if (qty > 1) {
        buildingItems.push({
          id: 'b-qty',
          label: 'Liczba budynków / modułów',
          text: `${pluralizePolishBuildings(qty)} o parametrach jak niżej (dla pojedynczego modułu)`,
        });
      }
      buildingItems.push({
        id: 'b-constr',
        label: 'Konstrukcja budynku',
        text: b.konstrukcja_budynku || 'żelbetowa z betonu C35/45',
      });

      if (
        b.sciany_rei120_ilosc &&
        b.sciany_rei120_ilosc !== '0' &&
        b.sciany_rei120_ilosc !== 'brak' &&
        b.sciany_rei120_ilosc.trim() !== ''
      ) {
        buildingItems.push({
          id: 'b-rei',
          label: `Ściany o klasie odporności ogniowej ${b.sciany_rei_klasa || 'REI 120'}`,
          text: b.sciany_rei120_ilosc,
        });
      }

      buildingItems.push({
        id: 'b-dims',
        label: qty > 1 ? 'Wymiary pojedynczego budynku' : 'Wymiary',
        text: `${b.wymiary_dlugosc || '0'} m × ${b.wymiary_szerokosc || '0'} m × ${b.wymiary_wysokosc || '0'} m (${
          b.wymiary_wysokosc_typ === 'wewnetrzna' ? 'wys. wewnętrzna' : 'wys. zewnętrzna'
        })`,
      });

      const dachText = `${
        b.typ_dachu === 'brak' ? 'brak dachu' : `${b.typ_dachu || 'kopertowy'} dach betonowy`
      }${
        b.dach_rei120 && b.typ_dachu !== 'brak'
          ? ` o klasie odporności ogniowej ${b.dach_rei_klasa || 'REI 120'}`
          : ''
      }`;
      buildingItems.push({ id: 'b-roof', label: 'Dach', text: dachText });

      buildingItems.push({
        id: 'b-found',
        label: 'Fundament',
        text: 'monolityczny z wydzieloną misą olejową i systemem przepustów',
      });

      buildingItems.push({
        id: 'b-conduits-heading',
        label: 'Przepusty kablowe',
        text: '',
        level: 0,
      });
      buildingItems.push({
        id: 'b-conduits-nn',
        label: 'nN',
        text: `${b.przepusty_nn || '0'}× ${b.przepusty_nn_typ || 'BWS 100'}`,
        level: 1,
      });
      buildingItems.push({
        id: 'b-conduits-sn',
        label: 'SN',
        text: `${b.przepusty_sn || '0'}× ${b.przepusty_sn_typ || 'BWS 150'}`,
        level: 1,
      });
      buildingItems.push({
        id: 'b-conduits-earth',
        label: 'Uziemienie',
        text: `${b.przepusty_uziemienie || '0'}× ${b.przepusty_uziemienie_typ || 'HEA'}`,
        level: 1,
      });

      buildingItems.push({
        id: 'b-inst',
        text: 'Wewnętrzna instalacja uziemiająca i oświetleniowa',
      });

      if (b.powloka_antygraffiti) {
        buildingItems.push({
          id: 'b-graffiti',
          text: 'Powłoka antygraffiti na elewacji zewnętrznej w standardzie',
        });
      }

      buildingItems.push({
        id: 'b-ral-heading',
        label: 'Kolorystyka RAL',
        text: '',
        level: 0,
      });
      buildingItems.push({
        id: 'b-ral-obudowa',
        label: 'Obudowa',
        text: b.kolor_obudowa || 'standard',
        level: 1,
      });
      buildingItems.push({
        id: 'b-ral-stolarka',
        label: 'Stolarka i drzwi',
        text: b.kolor_slusarka || 'standard',
        level: 1,
      });
      buildingItems.push({
        id: 'b-ral-dach',
        label: 'Dach',
        text: b.kolor_dach || b.kolor_slusarka || 'standard',
        level: 1,
      });

      const doorLines = splitDoorAndVentilationLines(b.drzwi_typ_ilosc || '');
      if (doorLines.length > 0) {
        buildingItems.push({
          id: 'b-door-heading',
          label: 'Stolarka drzwiowa i kratki wentylacyjne',
          text: '',
          level: 0,
        });
        doorLines.forEach((line, idx) => {
          buildingItems.push({
            id: `b-door-${idx}`,
            text: line,
            level: 1,
          });
        });
      }

      if (Number(b.wentylatory_nawiew) > 0 || Number(b.wentylatory_wywiew) > 0) {
        buildingItems.push({
          id: 'b-fans',
          label: 'Wentylacja mechaniczna',
          text: `nawiew: ${b.wentylatory_nawiew || '0'} szt., wywiew: ${b.wentylatory_wywiew || '0'} szt.`,
        });
      }

      (b.dodatkowe_punkty || []).forEach((pt, idx) => {
        if (pt && pt.trim()) {
          buildingItems.push({ id: `b-extra-${idx}`, text: pt.trim() });
        }
      });

      return buildingItems;
    };

    if (!isBuildingOmitted && buildings.length > 0) {
      const numStr = String(secNum++).padStart(2, '0');
      const totalBuildingQty = countTotalBuildingUnits(st);

      if (buildings.length === 1) {
        const b = buildings[0];
        const qty = parseUnitMultiplier(b.ilosc_sztuk);
        blocks.push(
          makeGeneratedBlock(`${prefix}:building:heading`, {
            kind: 'heading',
            level: 2,
            keepWithNext: true,
            title:
              qty > 1
                ? `${numStr} — OBUDOWA / BUDYNKI STACJI (${qty}× ${b.typ_budynku || 'ŻELBETOWY'})`
                : `${numStr} — OBUDOWA / BUDYNEK STACJI (${b.typ_budynku || 'ŻELBETOWY'})`,
          })
        );
        blocks.push(
          makeGeneratedBlock(`${prefix}:building:list`, {
            kind: 'bullet_list',
            keepWithNext: false,
            items: buildBuildingBulletItems(b, qty),
          })
        );
      } else {
        blocks.push(
          makeGeneratedBlock(`${prefix}:building:heading`, {
            kind: 'heading',
            level: 2,
            keepWithNext: true,
            title: `${numStr} — OBUDOWY / BUDYNKI STACJI (${pluralizePolishBuildings(totalBuildingQty)})`,
          })
        );
        buildings.forEach((b, bIdx) => {
          const qty = parseUnitMultiplier(b.ilosc_sztuk);
          const subLabel = b.nazwa?.trim() || `Budynek ${bIdx + 1}`;
          blocks.push(
            makeGeneratedBlock(`${prefix}:building:${bIdx}:heading`, {
              kind: 'heading',
              level: 3,
              keepWithNext: true,
              title: `${numStr}.${bIdx + 1} — ${subLabel} (${b.typ_budynku || 'NZ'}${qty > 1 ? ` · ${qty} szt.` : ''})`,
            })
          );
          blocks.push(
            makeGeneratedBlock(`${prefix}:building:${bIdx}:list`, {
              kind: 'bullet_list',
              keepWithNext: false,
              items: buildBuildingBulletItems(b, qty),
            })
          );
        });
      }
    }

    // MV Switchgear(s) (SN)
    const mvUnits = getStationMvSwitchgears(st);
    const emitSingleMvUnit = (
      sn: MvSwitchgearSpec,
      keyScope: string,
      headingLevel: 2 | 3,
      headingTitle: string
    ) => {
      const qty = parseUnitMultiplier(sn.ilosc_sztuk);
      const baseSubtitle = `${sn.parametry || '24 kV, 630 A'}${sn.izolacja ? ` · Izolacja: ${sn.izolacja}` : ''}`;
      blocks.push(
        makeGeneratedBlock(`${keyScope}:sn:heading`, {
          kind: 'heading',
          level: headingLevel,
          keepWithNext: true,
          title: headingTitle,
          subtitle:
            qty > 1
              ? `Ilość: ${qty} kpl. (identyczna konfiguracja) · ${baseSubtitle}`
              : baseSubtitle,
        })
      );

      if (sn.pola && sn.pola.length > 0) {
        blocks.push(
          makeGeneratedBlock(`${keyScope}:sn:table`, {
            kind: 'table',
            keepWithNext: false,
            table: {
              headers: ['Nazwa pola SN', 'Ilość', 'Wyposażenie i parametry aparatu'],
              columnAligns: ['left', 'center', 'left'],
              hideHeader: true,
              rows: sn.pola.map((p) => [
                p.nazwa || 'Pole',
                p.ilosc ? (p.ilosc.includes('szt') ? p.ilosc : `${p.ilosc} szt.`) : '1 szt.',
                p.wyposazenie || '—',
              ]),
            },
          })
        );
      } else {
        const fallbackItems: DocumentBulletItem[] = [];
        if (sn.pol_liniowe) fallbackItems.push({ id: 'sn-f1', label: 'Pola liniowe', text: sn.pol_liniowe });
        if (sn.pol_transformatorowe)
          fallbackItems.push({ id: 'sn-f2', label: 'Pole transformatorowe', text: sn.pol_transformatorowe });
        if (sn.pol_niestandardowe)
          fallbackItems.push({ id: 'sn-f3', label: 'Uwagi', text: sn.pol_niestandardowe });
        if (fallbackItems.length > 0) {
          blocks.push(
            makeGeneratedBlock(`${keyScope}:sn:fallback`, {
              kind: 'bullet_list',
              keepWithNext: false,
              items: fallbackItems,
            })
          );
        }
      }

      const snExtras = (sn.dodatkowe_wyposazenie || []).filter((x) => x && x.trim());
      if (snExtras.length > 0) {
        blocks.push(
          makeGeneratedBlock(`${keyScope}:sn:extras`, {
            kind: 'bullet_list',
            keepWithNext: false,
            title: 'Pozostałe elementy wyposażenia SN',
            items: snExtras.map((item, i) => ({
              id: `sn-ex-${i}`,
              text: item.trim(),
              accent: 'blue',
            })),
          })
        );
      }
    };

    if (!st.pomin_rozdzielnice_SN && mvUnits.length > 0) {
      const numStr = String(secNum++).padStart(2, '0');
      if (mvUnits.length === 1) {
        const sn = mvUnits[0];
        const qty = parseUnitMultiplier(sn.ilosc_sztuk);
        const snModel = sn.typ_custom_opis || sn.typ || 'Siemens';
        const snTotalCount =
          sn.pola && sn.pola.length > 0
            ? countMvTotalPoles(sn.pola)
            : parsePoleCount(sn.ilosc_pol) ?? 0;
        const polesLabel = formatMvTotalPolesLabel(snTotalCount);
        const title =
          qty > 1
            ? `${numStr} — ROZDZIELNICE SN (${qty} kpl. × ${polesLabel}) — ${snModel}`
            : `${numStr} — ROZDZIELNICA SN (${polesLabel}) — ${snModel}`;
        emitSingleMvUnit(sn, prefix, 2, title);
      } else {
        const totalMvQty = countTotalMvUnits(st);
        blocks.push(
          makeGeneratedBlock(`${prefix}:sn:heading`, {
            kind: 'heading',
            level: 2,
            keepWithNext: true,
            title: `${numStr} — ROZDZIELNICE SN (łącznie ${totalMvQty} kpl.)`,
          })
        );
        mvUnits.forEach((sn, uIdx) => {
          const qty = parseUnitMultiplier(sn.ilosc_sztuk);
          const snModel = sn.typ_custom_opis || sn.typ || 'Siemens';
          const snTotalCount =
            sn.pola && sn.pola.length > 0
              ? countMvTotalPoles(sn.pola)
              : parsePoleCount(sn.ilosc_pol) ?? 0;
          const unitName = sn.nazwa?.trim() || `Rozdzielnica SN ${uIdx + 1}`;
          const qtyBadge = qty > 1 ? ` (${qty} kpl.)` : '';
          emitSingleMvUnit(
            sn,
            `${prefix}:sn-u${uIdx}`,
            3,
            `${numStr}.${uIdx + 1} — ${unitName}${qtyBadge} (${formatMvTotalPolesLabel(snTotalCount)}) — ${snModel}`
          );
        });
      }
    }

    // LV Switchgear(s) (nN)
    const lvUnits = getStationLvSwitchgears(st);
    const emitSingleLvUnit = (
      nn: LvSwitchgearSpec,
      keyScope: string,
      headingLevel: 2 | 3,
      headingTitle: string
    ) => {
      const qty = parseUnitMultiplier(nn.ilosc_sztuk);
      blocks.push(
        makeGeneratedBlock(`${keyScope}:nn:heading`, {
          kind: 'heading',
          level: headingLevel,
          keepWithNext: true,
          title: headingTitle,
          ...(qty > 1 ? { subtitle: `Ilość: ${qty} kpl.` } : {}),
        })
      );

      if (nn.pola && nn.pola.length > 0) {
        blocks.push(
          makeGeneratedBlock(`${keyScope}:nn:table`, {
            kind: 'table',
            keepWithNext: false,
            table: {
              headers: ['Sekcja / Pole nN', 'Aparatura / Parametry', 'Ilość'],
              columnAligns: ['left', 'left', 'center'],
              hideHeader: true,
              rows: nn.pola.map((p) => [
                p.nazwa || 'Wyposażenie',
                p.parametry || '—',
                p.ilosc || '1',
              ]),
            },
          })
        );
      }
    };

    if (!st.pomin_rozdzielnice_NN && lvUnits.length > 0) {
      const numStr = String(secNum++).padStart(2, '0');
      if (lvUnits.length === 1) {
        const nn = lvUnits[0];
        const qty = parseUnitMultiplier(nn.ilosc_sztuk);
        const nnHasThreeSlotGen =
          nn.pola && nn.pola.length > 0 ? hasLvThreeSlotGeneratorPole(nn.pola) : false;
        const nnTotalCount =
          nn.pola && nn.pola.length > 0
            ? countLvTotalPoles(nn.pola)
            : parsePoleCount(nn.ilosc_pol) ?? 12;
        const iloscPolLabel = nnHasThreeSlotGen
          ? formatLvTotalPolesLabel(nnTotalCount)
          : formatLvOutgoingPolesLabel(nnTotalCount);
        const title =
          qty > 1
            ? `${numStr} — ROZDZIELNICE nN (${qty} kpl. × ${iloscPolLabel})`
            : `${numStr} — ROZDZIELNICA nN (${iloscPolLabel})`;
        emitSingleLvUnit(nn, prefix, 2, title);
      } else {
        const totalLvQty = countTotalLvUnits(st);
        blocks.push(
          makeGeneratedBlock(`${prefix}:nn:heading`, {
            kind: 'heading',
            level: 2,
            keepWithNext: true,
            title: `${numStr} — ROZDZIELNICE nN (łącznie ${totalLvQty} kpl.)`,
          })
        );
        lvUnits.forEach((nn, uIdx) => {
          const qty = parseUnitMultiplier(nn.ilosc_sztuk);
          const nnHasThreeSlotGen =
            nn.pola && nn.pola.length > 0 ? hasLvThreeSlotGeneratorPole(nn.pola) : false;
          const nnTotalCount =
            nn.pola && nn.pola.length > 0
              ? countLvTotalPoles(nn.pola)
              : parsePoleCount(nn.ilosc_pol) ?? 12;
          const iloscPolLabel = nnHasThreeSlotGen
            ? formatLvTotalPolesLabel(nnTotalCount)
            : formatLvOutgoingPolesLabel(nnTotalCount);
          const unitName = nn.nazwa?.trim() || `Rozdzielnica nN ${uIdx + 1}`;
          const qtyBadge = qty > 1 ? ` (${qty} kpl.)` : '';
          emitSingleLvUnit(
            nn,
            `${prefix}:nn-u${uIdx}`,
            3,
            `${numStr}.${uIdx + 1} — ${unitName}${qtyBadge} (${iloscPolLabel})`
          );
        });
      }
    }

    // Metering board
    const hasTablica =
      !st.pomin_tablice_licznikowa && (!st.pomin_rozdzielnice_SN || !st.pomin_rozdzielnice_NN);
    if (hasTablica) {
      const numStr = String(secNum++).padStart(2, '0');
      blocks.push(
        makeGeneratedBlock(`${prefix}:metering:heading`, {
          kind: 'heading',
          level: 2,
          keepWithNext: true,
          title: `${numStr} — ${st.tablica_licznikowa_tytul || 'TABLICA LICZNIKOWA / POMIAR'}`,
        })
      );
      blocks.push(
        makeGeneratedBlock(`${prefix}:metering:body`, {
          kind: 'paragraph',
          keepWithNext: false,
          text:
            st.tablica_licznikowa_tekst ||
            'Zintegrowana tablica licznikowa uchylna z listwą kontrolno-pomiarową (SKa), przygotowana fabrycznie pod montaż układów pomiarowych ZE.',
        })
      );
    }

    // Auxiliary power switchgear + transformer (only when TAK)
    if (st.potrzeby_wlasne?.wlaczone) {
      const numStr = String(secNum++).padStart(2, '0');
      blocks.push(
        makeGeneratedBlock(`${prefix}:auxpower:heading`, {
          kind: 'heading',
          level: 2,
          keepWithNext: true,
          title: `${numStr} — ROZDZIELNICA POTRZEB WŁASNYCH + TRANSFORMATOR POTRZEB WŁASNYCH`,
        })
      );
      blocks.push(
        makeGeneratedBlock(`${prefix}:auxpower:body`, {
          kind: 'paragraph',
          keepWithNext: false,
          text:
            st.potrzeby_wlasne.opis !== undefined
              ? st.potrzeby_wlasne.opis
              : DEFAULT_AUXILIARY_POWER_DESCRIPTION,
        })
      );
    }

    // Telemechanics
    if (!st.pomin_telemechanike && st.telemechanika?.wlaczone) {
      const numStr = String(secNum++).padStart(2, '0');
      blocks.push(
        makeGeneratedBlock(`${prefix}:tele:heading`, {
          kind: 'heading',
          level: 2,
          keepWithNext: true,
          title: `${numStr} — TELEMECHANIKA I TELEMETRIA`,
        })
      );
      blocks.push(
        makeGeneratedBlock(`${prefix}:tele:body`, {
          kind: 'paragraph',
          tone: 'info',
          keepWithNext: false,
          text: formatTelemechanicsDocumentText(st.telemechanika),
        })
      );
    }

    // Cable connections
    if (!st.pomin_polaczenia_kablowe && st.polaczenia_kablowe) {
      const kabelItems: DocumentBulletItem[] = [];
      if (st.polaczenia_kablowe.most_sn && st.polaczenia_kablowe.most_sn !== 'brak') {
        kabelItems.push({ id: 'k-sn', label: 'Most kablowy SN', text: st.polaczenia_kablowe.most_sn });
      }
      if (st.polaczenia_kablowe.most_nn && st.polaczenia_kablowe.most_nn !== 'brak') {
        kabelItems.push({ id: 'k-nn', label: 'Most kablowy nN', text: st.polaczenia_kablowe.most_nn });
      }
      if (st.polaczenia_kablowe.inne && st.polaczenia_kablowe.inne !== 'brak') {
        st.polaczenia_kablowe.inne
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .forEach((line, i) => {
            kabelItems.push({ id: `k-in-${i}`, text: line });
          });
      }

      if (kabelItems.length > 0) {
        const numStr = String(secNum++).padStart(2, '0');
        blocks.push(
          makeGeneratedBlock(`${prefix}:cables:heading`, {
            kind: 'heading',
            level: 2,
            keepWithNext: true,
            title: `${numStr} — MOSTY I POŁĄCZENIA KABLOWE`,
          })
        );
        blocks.push(
          makeGeneratedBlock(`${prefix}:cables:list`, {
            kind: 'bullet_list',
            keepWithNext: false,
            items: kabelItems,
          })
        );
      }
    }

    // Additional elements
    const extraItems: DocumentBulletItem[] = getScopeSectionDocumentTexts(st.dodatkowe_elementy).map(
      (text, i) => ({
        id: `ext-${i}`,
        text,
        accent: 'emerald',
      })
    );
    if (extraItems.length > 0) {
      const numStr = String(secNum++).padStart(2, '0');
      blocks.push(
        makeGeneratedBlock(`${prefix}:extras:heading`, {
          kind: 'heading',
          level: 2,
          keepWithNext: true,
          title: `${numStr} — DOSTAWA OBEJMUJE`,
        })
      );
      blocks.push(
        makeGeneratedBlock(`${prefix}:extras:list`, {
          kind: 'bullet_list',
          keepWithNext: false,
          items: extraItems,
        })
      );
    }

    // Exclusions
    const exclItems: DocumentBulletItem[] = getScopeSectionDocumentTexts(
      st.dostawa_nie_obejmuje
    ).map((text, i) => ({
      id: `exc-${i}`,
      text,
      accent: 'rose',
    }));
    if (exclItems.length > 0) {
      blocks.push(
        makeGeneratedBlock(`${prefix}:exclusions:heading`, {
          kind: 'heading',
          level: 3,
          keepWithNext: true,
          title: 'DOSTAWA NIE OBEJMUJE',
        })
      );
      blocks.push(
        makeGeneratedBlock(`${prefix}:exclusions:list`, {
          kind: 'bullet_list',
          tone: 'warning',
          keepWithNext: false,
          items: exclItems,
        })
      );
    }

    // Unit price box
    const nettoNum = parsePrice(st.cena?.cena_netto);
    const bruttoRaw =
      parsePrice(st.cena?.cena_brutto) > 0
        ? st.cena.cena_brutto
        : String(Math.round(nettoNum * 1.23));

    blocks.push(
      makeGeneratedBlock(`${prefix}:price`, {
        kind: 'price_box',
        keepWithNext: false,
        priceBox: {
          label:
            st.cena?.etykieta_ceny && st.cena.etykieta_ceny.trim() !== ''
              ? st.cena.etykieta_ceny
              : 'Cena pozycji netto:',
          subLabel:
            st.cena?.opis_ceny && st.cena.opis_ceny.trim() !== ''
              ? st.cena.opis_ceny
              : `(${getStationDisplayTitle(st, stIdx)})`,
          nettoFormatted: formatPriceField(st.cena?.cena_netto, ' netto'),
          bruttoFormatted:
            nettoNum > 0 ? `+ VAT 23% = ${formatPriceField(bruttoRaw, ' brutto')}` : undefined,
        },
      })
    );
  });

  // 3. Closing Summary Table
  blocks.push(
    makeGeneratedBlock('summary:heading', {
      kind: 'heading',
      level: 2,
      keepWithNext: true,
      title: 'ZESTAWIENIE OFERTOWE POZYCJI I WARTOŚCI',
    })
  );

  blocks.push(
    makeGeneratedBlock('summary:table', {
      kind: 'table',
      keepWithNext: false,
      table: {
        headers: ['Lp.', 'Pozycja / Oznaczenie stacji', 'Typ i wymiary', 'Wartość netto'],
        columnAligns: ['center', 'left', 'left', 'right'],
        rows: stations.map((st, idx) => [
          String(idx + 1),
          getStationDisplayTitle(st, idx),
          formatStationBuildingsSummaryCell(st),
          formatPriceField(st.cena?.cena_netto),
        ]),
      },
    })
  );

  blocks.push(
    makeGeneratedBlock('summary:totals', {
      kind: 'totals_box',
      keepWithNext: false,
      totalsBox: {
        label:
          offer.cena_netto_etykieta && offer.cena_netto_etykieta.trim() !== ''
            ? offer.cena_netto_etykieta
            : stations.length > 1
            ? 'ŁĄCZNA WARTOŚĆ NETTO CAŁOŚCI OFEROWANYCH URZĄDZEŃ:'
            : 'ŁĄCZNA WARTOŚĆ OFERTY NETTO:',
        nettoFormatted:
          totals.totalNetto > 0
            ? formatPLN(totals.totalNetto)
            : stations[0]?.cena?.cena_netto || '0,00 zł',
        vatFormatted: totals.totalNetto > 0 ? formatPLN(totals.totalVat) : undefined,
        bruttoFormatted: totals.totalNetto > 0 ? formatPLN(totals.totalBrutto) : undefined,
      },
    })
  );

  // 4. Commercial terms & authorization
  blocks.push(
    makeGeneratedBlock('closing:owh', {
      kind: 'commercial_terms',
      keepWithNext: true,
      commercialTerms: {
        heading: 'OGÓLNE WARUNKI HANDLOWE',
        items: [
          {
            label: 'Termin dostawy',
            value: offer.termin_dostawy || '12 tygodni od zamówienia i zatwierdzenia rysunków',
          },
          {
            label: 'Warunki dostawy',
            value: offer.warunki_dostawy || 'na miejsce wskazane przez Zamawiającego (DAP)',
          },
          {
            label: 'Warunki gwarancji',
            value: offer.warunki_gwarancji || '36 miesięcy od daty odbioru',
          },
          {
            label: 'Warunki płatności',
            value: offer.warunki_platnosci || 'przelew 30 dni',
          },
          {
            label: 'Ważność oferty',
            value: offer.waznosc_oferty || '30 dni od daty wystawienia',
          },
          ...(offer.uwagi_handlowe?.trim()
            ? [{ label: 'Uwagi handlowe', value: offer.uwagi_handlowe.trim() }]
            : []),
        ],
        closingNote:
          'Mamy nadzieję, że przedstawiona oferta spełni Państwa wymagania techniczne i handlowe. Z przyjemnością odpowiemy na dodatkowe pytania.',
      },
    })
  );

  blocks.push(
    makeGeneratedBlock('closing:auth', {
      kind: 'authorization',
      keepWithNext: false,
      authorization: {
        heading: 'Ofertę autoryzował',
        person: offer.osoba_zatwierdzajaca || 'Barbara Baprawska',
        role: offer.osoba_zatwierdzajaca_stanowisko || 'Specjalista ds. Ofertowania',
        phone: offer.osoba_zatwierdzajaca_telefon || '(22) 543 72 31',
        email: offer.osoba_zatwierdzajaca_email || 'bbaprawska@grupaenco.pl',
        stampLabel: 'Dokument elektroniczny ENCO',
        signatureLabel: 'Podpis i pieczątka',
      },
    })
  );

  return blocks;
}

export interface SyncDocumentResult {
  offer: UnifiedOffer;
  changedBlockIds: string[];
  conflictedBlockIds: string[];
  upstreamBlocksBySourceKey: Record<string, DocumentBlock>;
}

/**
 * Synchronizes technical/commercial data from `offer` into `offer.documentState.blocks`
 * while strictly preserving manual edits (`isManuallyEdited: true`) and custom user-added blocks.
 */
export function syncDocumentWithOffer(offer: UnifiedOffer): SyncDocumentResult {
  const generated = generateDocumentBlocksFromOffer(offer);
  const existingBlocks = offer.documentState?.blocks || [];

  const upstreamBlocksBySourceKey: Record<string, DocumentBlock> = {};
  generated.forEach((g) => {
    if (g.sourceKey) upstreamBlocksBySourceKey[g.sourceKey] = g;
  });

  if (existingBlocks.length === 0) {
    return {
      offer: {
        ...offer,
        documentState: { blocks: generated },
      },
      changedBlockIds: generated.map((b) => b.id),
      conflictedBlockIds: [],
      upstreamBlocksBySourceKey,
    };
  }

  const existingBySourceKey = new Map<string, DocumentBlock>();
  existingBlocks.forEach((b) => {
    if (b.sourceKey) {
      existingBySourceKey.set(b.sourceKey, b);
    }
  });

  const changedBlockIds: string[] = [];
  const conflictedBlockIds: string[] = [];
  const generatedSourceKeys = new Set(generated.map((g) => g.sourceKey).filter(Boolean) as string[]);

  // Retain custom blocks (no sourceKey) in their relative positions, and merge generated blocks
  const mergedBlocks: DocumentBlock[] = [];
  const consumedGeneratedKeys = new Set<string>();

  for (const existing of existingBlocks) {
    if (!existing.sourceKey) {
      // Pure user-added block (paragraph, table, image, page_break) -> always keep
      mergedBlocks.push(existing);
      continue;
    }

    const gen = upstreamBlocksBySourceKey[existing.sourceKey];
    if (!gen) {
      // Upstream section was omitted or station removed:
      // Keep only if user manually edited it? Better: drop omitted auto blocks unless manually edited,
      // or if station itself no longer exists, drop it. Keep if manually edited & station still exists.
      if (existing.isManuallyEdited && !existing.sourceKey.startsWith('station:')) {
        mergedBlocks.push(existing);
      } else if (existing.isManuallyEdited && existing.sourceKey.startsWith('station:')) {
        const stId = existing.sourceKey.split(':')[1];
        if (offer.stations.some((s) => s.id === stId)) {
          mergedBlocks.push(existing);
        }
      }
      continue;
    }

    consumedGeneratedKeys.add(existing.sourceKey);

    if (existing.isManuallyEdited) {
      // Preserve user's manual edits! Record conflict if upstream hash changed.
      if (existing.lastSyncedHash !== gen.lastSyncedHash) {
        conflictedBlockIds.push(existing.id);
      }
      mergedBlocks.push(existing);
    } else {
      // Auto-sync untouched block while preserving its id and manual pageBreakBefore setting
      if (existing.lastSyncedHash !== gen.lastSyncedHash) {
        changedBlockIds.push(existing.id);
      }
      mergedBlocks.push({
        ...gen,
        id: existing.id,
        pageBreakBefore: existing.pageBreakBefore,
      });
    }
  }

  // Insert newly generated blocks (e.g. newly added station, building, SN/NN unit, or section)
  // in their natural generated order relative to adjacent existing sourceKeys.
  for (let gIdx = 0; gIdx < generated.length; gIdx++) {
    const genBlk = generated[gIdx];
    if (!genBlk.sourceKey || consumedGeneratedKeys.has(genBlk.sourceKey)) continue;
    if (!generatedSourceKeys.has(genBlk.sourceKey)) continue;

    let insertAt = -1;
    for (let prevIdx = gIdx - 1; prevIdx >= 0; prevIdx--) {
      const prevKey = generated[prevIdx]?.sourceKey;
      if (!prevKey) continue;
      const foundPos = mergedBlocks.findIndex((b) => b.sourceKey === prevKey);
      if (foundPos >= 0) {
        insertAt = foundPos + 1;
        break;
      }
    }

    if (insertAt < 0) {
      for (let nextIdx = gIdx + 1; nextIdx < generated.length; nextIdx++) {
        const nextKey = generated[nextIdx]?.sourceKey;
        if (!nextKey) continue;
        const foundPos = mergedBlocks.findIndex((b) => b.sourceKey === nextKey);
        if (foundPos >= 0) {
          insertAt = foundPos;
          break;
        }
      }
    }

    if (insertAt < 0) {
      const summaryIdx = mergedBlocks.findIndex(
        (b) => b.sourceKey === 'summary:heading' || b.sourceKey === 'summary:table'
      );
      insertAt = summaryIdx >= 0 ? summaryIdx : mergedBlocks.length;
    }

    mergedBlocks.splice(insertAt, 0, genBlk);
    consumedGeneratedKeys.add(genBlk.sourceKey);
    changedBlockIds.push(genBlk.id);
  }

  return {
    offer: {
      ...offer,
      documentState: { blocks: mergedBlocks },
    },
    changedBlockIds,
    conflictedBlockIds,
    upstreamBlocksBySourceKey,
  };
}

export function refreshBlockFromUpstream(offer: UnifiedOffer, blockId: string): UnifiedOffer {
  const generated = generateDocumentBlocksFromOffer(offer);
  const bySource = new Map<string, DocumentBlock>();
  generated.forEach((g) => {
    if (g.sourceKey) bySource.set(g.sourceKey, g);
  });

  const nextBlocks = (offer.documentState?.blocks || []).map((blk) => {
    if (blk.id !== blockId || !blk.sourceKey) return blk;
    const fresh = bySource.get(blk.sourceKey);
    if (!fresh) return blk;
    return {
      ...fresh,
      id: blk.id,
      pageBreakBefore: blk.pageBreakBefore,
      isManuallyEdited: false,
    };
  });

  return {
    ...offer,
    documentState: { blocks: nextBlocks },
  };
}
