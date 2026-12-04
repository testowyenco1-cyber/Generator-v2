/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useId } from 'react';
import { Plus } from 'lucide-react';
import { ConstantLists } from '../../domain/constants';
import { useDialog } from '../ui/DialogProvider';

interface EditableSelectProps {
  label?: string;
  ariaLabel?: string;
  labelHint?: string;
  value: string;
  onChange: (val: string) => void;
  listKey: keyof ConstantLists;
  constants: ConstantLists;
  onAddConstant: (listKey: keyof ConstantLists, newValue: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export default function EditableSelect({
  label,
  ariaLabel,
  labelHint,
  value,
  onChange,
  listKey,
  constants,
  onAddConstant,
  placeholder = 'Wybierz opcję...',
  className = '',
  disabled = false,
}: EditableSelectProps) {
  const selectId = useId();
  const { prompt } = useDialog();
  const options = constants[listKey] || [];
  const hasCurrent = Boolean(value && options.includes(value));

  const handleAddCustom = async () => {
    const custom = await prompt({
      title: 'Dodaj własną pozycję do słownika',
      message: label
        ? `Słownik dla pola: ${label}${labelHint ? ` (${labelHint})` : ''}`
        : 'Nowa wartość zostanie zapisana na serwerze.',
      defaultValue: value || '',
      placeholder: 'Wpisz nową wartość...',
      confirmLabel: 'Dodaj i wybierz',
    });
    if (custom && custom.trim()) {
      const clean = custom.trim();
      onAddConstant(listKey, clean);
      onChange(clean);
    }
  };

  return (
    <div className={className}>
      {label && (
        <div className="mb-1 flex items-center justify-between gap-2">
          <label
            htmlFor={selectId}
            className="block text-xs font-semibold text-slate-700"
          >
            {label}
          </label>
          {labelHint && (
            <span className="text-[11px] font-medium text-slate-500">
              {labelHint}
            </span>
          )}
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <select
          id={selectId}
          aria-label={ariaLabel || label || 'Wybierz wartość'}
          disabled={disabled}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-[#004a99] focus:outline-none focus:ring-2 focus:ring-[#004a99]/20 disabled:bg-slate-100 disabled:text-slate-400"
        >
          <option value="">{placeholder}</option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
          {value && !hasCurrent && <option value={value}>{value}</option>}
        </select>
        <button
          type="button"
          disabled={disabled}
          onClick={handleAddCustom}
          title="Dodaj własną opcję do słownika"
          aria-label={`Dodaj własną wartość dla ${label || listKey}`}
          className="shrink-0 rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:border-[#004a99] hover:text-[#004a99] transition-colors disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
