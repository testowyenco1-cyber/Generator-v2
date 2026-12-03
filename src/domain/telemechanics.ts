/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TelemechanicsSpec } from './types';

export const TELEMECHANICS_VARIANTS = [
  'Szafa ze sterownikiem',
  'RTU',
  'BTC',
] as const;

export type TelemechanicsVariant = (typeof TELEMECHANICS_VARIANTS)[number];

export const DEFAULT_TELEMECHANICS_VARIANT: TelemechanicsVariant = 'Szafa ze sterownikiem';

export const TELEMECHANICS_VARIANT_DESCRIPTIONS: Record<TelemechanicsVariant, string> = {
  'Szafa ze sterownikiem':
    'Domyślny wariant – konkretny rodzaj rozwiązania do późniejszego ustalenia',
  RTU: 'Dedykowane rozwiązanie oparte na RTU',
  BTC: 'Rozwiązanie oparte na BTC',
};

export function resolveTelemechanicsVariant(
  tele: Partial<TelemechanicsSpec> | undefined | null
): TelemechanicsVariant {
  const explicit = String(tele?.wariant || '').trim().toLowerCase();
  if (explicit === 'rtu') return 'RTU';
  if (explicit === 'btc') return 'BTC';
  if (explicit === 'szafa ze sterownikiem') return 'Szafa ze sterownikiem';

  const ctrl = String(tele?.sterownik || '').trim().toLowerCase();
  if (ctrl.includes('btc')) return 'BTC';
  if (ctrl.includes('rtu')) return 'RTU';
  return DEFAULT_TELEMECHANICS_VARIANT;
}

export function applyTelemechanicsVariant(
  tele: TelemechanicsSpec,
  variant: TelemechanicsVariant
): TelemechanicsSpec {
  const currentCtrl = (tele.sterownik || '').trim();
  const isGenericOrOtherVariant =
    !currentCtrl ||
    currentCtrl === 'Szafa ze sterownikiem' ||
    currentCtrl.toUpperCase() === 'RTU' ||
    currentCtrl.toUpperCase() === 'RTU7M' ||
    currentCtrl.toUpperCase() === 'RTU-X' ||
    currentCtrl.toUpperCase() === 'BTC';

  let nextSterownik = currentCtrl;
  if (variant === 'Szafa ze sterownikiem') {
    nextSterownik = isGenericOrOtherVariant ? 'Szafa ze sterownikiem' : currentCtrl;
  } else if (variant === 'RTU') {
    nextSterownik =
      currentCtrl.toUpperCase().includes('RTU') ? currentCtrl : 'RTU';
  } else if (variant === 'BTC') {
    nextSterownik =
      currentCtrl.toUpperCase().includes('BTC') ? currentCtrl : 'BTC';
  }

  return {
    ...tele,
    wlaczone: true,
    wariant: variant,
    sterownik: nextSterownik,
  };
}

export function formatTelemechanicsDocumentText(tele: TelemechanicsSpec): string {
  const variant = resolveTelemechanicsVariant(tele);
  const sensory = (tele.sensory || '').trim() || 'sensory prądowe i napięciowe';
  const ctrl = (tele.sterownik || '').trim();

  if (variant === 'RTU') {
    const hasSpecificModel = ctrl && ctrl.toUpperCase() !== 'RTU';
    const solutionPart = hasSpecificModel
      ? `Rozwiązanie oparte na RTU (sterownik ${ctrl})`
      : 'Rozwiązanie oparte na RTU';
    return `${solutionPart} oraz system telemetryczny: ${sensory}.`;
  }

  if (variant === 'BTC') {
    const hasSpecificModel = ctrl && ctrl.toUpperCase() !== 'BTC';
    const solutionPart = hasSpecificModel
      ? `Rozwiązanie oparte na BTC (${ctrl})`
      : 'Rozwiązanie oparte na BTC';
    return `${solutionPart} oraz system telemetryczny: ${sensory}.`;
  }

  const hasCustomSpec =
    ctrl &&
    ctrl !== 'Szafa ze sterownikiem' &&
    !ctrl.toUpperCase().includes('RTU') &&
    !ctrl.toUpperCase().includes('BTC');

  const cabinetDesc = hasCustomSpec
    ? `Szafa telemechaniki ze sterownikiem (${ctrl})`
    : 'Szafa telemechaniki ze sterownikiem (konkretny typ sterownika do uzgodnienia na etapie realizacji)';

  return `${cabinetDesc} oraz system telemetryczny: ${sensory}.`;
}
