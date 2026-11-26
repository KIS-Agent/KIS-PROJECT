import React from 'react';

export interface SegmentedOption<T extends string = string> {
  id: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T extends string = string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  className = '',
  fullWidth = false,
}: SegmentedControlProps<T>): React.ReactElement {
  return (
    <div
      role="tablist"
      className={`bg-slate-100 rounded-xl p-1.5 ${
        fullWidth ? 'flex w-full' : 'inline-flex'
      } flex-wrap items-center gap-1 min-h-[44px] ${className}`}
    >
      {options.map((opt) => {
        const isActive = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.id)}
            className={`${
              fullWidth ? 'flex-1 justify-center' : ''
            } inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-[13px] whitespace-nowrap transition-all duration-200 ${
              isActive
                ? 'bg-white font-bold text-slate-900 shadow-sm'
                : 'bg-transparent font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/40'
            }`}
          >
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
