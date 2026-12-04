import React from 'react';

export function formatRupiahInputValue(raw: string): string {
  if (!raw) return '';
  const cleaned = raw.replace(/[^0-9,]/g, '');
  if (!cleaned) return '';

  const commaIdx = cleaned.indexOf(',');
  const intPartRaw = commaIdx >= 0 ? cleaned.slice(0, commaIdx) : cleaned;
  const decPartRaw =
    commaIdx >= 0 ? cleaned.slice(commaIdx + 1).replace(/,/g, '').slice(0, 2) : '';

  const intTrimmed = intPartRaw.replace(/^0+(?=\d)/, '');
  const formattedInt = intTrimmed.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  if (commaIdx >= 0) {
    return `${formattedInt || '0'},${decPartRaw}`;
  }
  return formattedInt;
}

export function parseRupiahInput(raw: string): number {
  if (!raw) return 0;
  const normalized = raw.replace(/\./g, '').replace(',', '.').replace(/[^0-9.]/g, '');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

interface RupiahInputProps {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  showPrefix?: boolean;
}

export function formatIntegerInputValue(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseIntegerInput(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

export const IntegerInput: React.FC<{
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}> = ({
  value,
  onValueChange,
  placeholder = '0',
  className = 'w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base text-slate-900 focus:border-slate-900 focus:outline-none'
}) => (
  <input
    type="text"
    inputMode="numeric"
    value={formatIntegerInputValue(value)}
    onChange={(e) => onValueChange(formatIntegerInputValue(e.target.value))}
    placeholder={placeholder}
    className={`tabular-nums ${className}`}
  />
);

export const RupiahInput: React.FC<RupiahInputProps> = ({
  value,
  onValueChange,
  placeholder = '0',
  className = 'w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base text-slate-900 focus:border-slate-900 focus:outline-none',
  showPrefix = true
}) => {
  const displayValue = formatRupiahInputValue(value);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextFormatted = formatRupiahInputValue(e.target.value);
    onValueChange(nextFormatted);
  };

  if (!showPrefix) {
    return (
      <input
        type="text"
        inputMode="decimal"
        value={displayValue}
        onChange={handleChange}
        placeholder={placeholder}
        className={`tabular-nums ${className}`}
      />
    );
  }

  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-semibold text-slate-500">
        Rp
      </span>
      <input
        type="text"
        inputMode="decimal"
        value={displayValue}
        onChange={handleChange}
        placeholder={placeholder}
        className={`tabular-nums ${className} pl-10`}
      />
    </div>
  );
};
