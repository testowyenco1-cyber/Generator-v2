/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UnifiedOffer } from './types';
import { parsePrice } from './pricing';
import {
  getStationBuildings,
  getStationLvSwitchgears,
  getStationMvSwitchgears,
} from './multiUnit';

export type ValidationSeverity = 'ok' | 'warning' | 'error';

export interface ValidationCheck {
  id: string;
  label: string;
  severity: ValidationSeverity;
  message: string;
}

export interface ValidationReport {
  overall: ValidationSeverity;
  errorCount: number;
  warningCount: number;
  okCount: number;
  checks: ValidationCheck[];
}

export function validateOfferForExport(offer: UnifiedOffer): ValidationReport {
  const checks: ValidationCheck[] = [];

  // 1. Numer oferty
  if (!offer.numer_oferty || !offer.numer_oferty.trim()) {
    checks.push({
      id: 'offer-number',
      label: 'Numer oferty',
      severity: 'error',
      message: 'Brak numeru oferty (L. Dz.).',
    });
  } else {
    checks.push({
      id: 'offer-number',
      label: 'Numer oferty',
      severity: 'ok',
      message: offer.numer_oferty,
    });
  }

  // 2. Data wystawienia
  if (!offer.data_oferty || !offer.data_oferty.trim()) {
    checks.push({
      id: 'offer-date',
      label: 'Data wystawienia',
      severity: 'error',
      message: 'Brak daty wystawienia oferty.',
    });
  } else {
    checks.push({
      id: 'offer-date',
      label: 'Data wystawienia',
      severity: 'ok',
      message: offer.data_oferty,
    });
  }

  // 3. Dane klienta
  if (!offer.klient_nazwa || !offer.klient_nazwa.trim()) {
    checks.push({
      id: 'client-name',
      label: 'Dane klienta',
      severity: 'error',
      message: 'Brak nazwy firmy zamawiającej.',
    });
  } else if (!offer.klient_adres?.trim() || !offer.klient_miejscowosc_kod?.trim()) {
    checks.push({
      id: 'client-name',
      label: 'Dane klienta',
      severity: 'warning',
      message: 'Brakuje pełnego adresu zamawiającego.',
    });
  } else {
    checks.push({
      id: 'client-name',
      label: 'Dane klienta',
      severity: 'ok',
      message: offer.klient_nazwa,
    });
  }

  // 4. Stacje i parametry techniczne
  if (!offer.stations || offer.stations.length === 0) {
    checks.push({
      id: 'stations',
      label: 'Pozycje oferty',
      severity: 'error',
      message: 'Oferta nie zawiera żadnej pozycji ani stacji.',
    });
  } else {
    let missingPrice = false;
    let missingDims = false;
    let missingSn = false;
    let missingNn = false;

    for (const st of offer.stations) {
      if (parsePrice(st.cena?.cena_netto) <= 0) missingPrice = true;
      const isBuildingActive =
        !st.pomin_budynek_stacji && st.budynek?.typ_budynku !== 'komponenty';
      if (isBuildingActive) {
        const buildings = getStationBuildings(st);
        if (
          buildings.some(
            (b) => !b.wymiary_dlugosc || !b.wymiary_szerokosc || !b.wymiary_wysokosc
          )
        ) {
          missingDims = true;
        }
      }
      if (!st.pomin_rozdzielnice_SN) {
        const snList = getStationMvSwitchgears(st);
        if (snList.length === 0 || snList.some((sn) => !sn.pola || sn.pola.length === 0)) {
          missingSn = true;
        }
      }
      if (!st.pomin_rozdzielnice_NN) {
        const nnList = getStationLvSwitchgears(st);
        if (nnList.length === 0 || nnList.some((nn) => !nn.pola || nn.pola.length === 0)) {
          missingNn = true;
        }
      }
    }

    checks.push({
      id: 'station-params',
      label: 'Parametry obudowy stacji',
      severity: missingDims ? 'warning' : 'ok',
      message: missingDims
        ? 'Niektóre stacje mają niepełne wymiary.'
        : `Zweryfikowano ${offer.stations.length} poz.`,
    });

    checks.push({
      id: 'station-switchgear',
      label: 'Rozdzielnice SN i nN',
      severity: missingSn || missingNn ? 'warning' : 'ok',
      message:
        missingSn || missingNn
          ? 'Brak zdefiniowanych pól w aktywnej rozdzielnicy SN lub nN.'
          : 'Konfiguracja pól kompletna.',
    });

    checks.push({
      id: 'station-pricing',
      label: 'Wycena pozycji (Netto)',
      severity: missingPrice ? 'warning' : 'ok',
      message: missingPrice
        ? 'Co najmniej jedna pozycja ma cenę równą 0 zł.'
        : 'Wszystkie pozycje posiadają cenę netto.',
    });
  }

  // 5. Warunki handlowe
  const hasTerms =
    Boolean(offer.termin_dostawy?.trim()) &&
    Boolean(offer.warunki_platnosci?.trim()) &&
    Boolean(offer.waznosc_oferty?.trim());
  checks.push({
    id: 'commercial-terms',
    label: 'Warunki handlowe',
    severity: hasTerms ? 'ok' : 'warning',
    message: hasTerms
      ? 'Termin, płatność i ważność oferty uzupełnione.'
      : 'Sprawdź termin realizacji, płatność lub ważność oferty.',
  });

  const errorCount = checks.filter((c) => c.severity === 'error').length;
  const warningCount = checks.filter((c) => c.severity === 'warning').length;
  const okCount = checks.filter((c) => c.severity === 'ok').length;
  const overall: ValidationSeverity =
    errorCount > 0 ? 'error' : warningCount > 0 ? 'warning' : 'ok';

  return { overall, errorCount, warningCount, okCount, checks };
}
