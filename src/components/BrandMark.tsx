import React from 'react';

interface BrandMarkProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ variant = 'light', compact = false }) => {
  const isDark = variant === 'dark';

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <span
        className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 border ${
          isDark
            ? 'bg-white/[0.06] border-white/15 text-white'
            : 'bg-[#0B1F33] border-[#0B1F33] text-white'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 28 28" className="w-5 h-5" fill="none">
          <path
            d="M14 3.5L23 8.7V19.3L14 24.5L5 19.3V8.7L14 3.5Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M14 9L18.6 11.65V16.95L14 19.6L9.4 16.95V11.65L14 9Z"
            fill={isDark ? '#38BDF8' : '#7DD3FC'}
          />
        </svg>
      </span>
      <div className="leading-tight text-left">
        <div
          className={`font-semibold tracking-tight ${
            compact ? 'text-[15px]' : 'text-[15px]'
          } ${isDark ? 'text-white' : 'text-slate-900'}`}
        >
          Portal CSR &amp; TJSL
        </div>
        <div
          className={`text-[14px] ${
            isDark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          PT Timah Tbk
        </div>
      </div>
    </div>
  );
};
