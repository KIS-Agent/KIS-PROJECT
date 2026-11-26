import React from 'react';
import { Search, X } from 'lucide-react';

export interface TableToolbarProps {
  search?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  filters?: React.ReactNode;
  actions?: React.ReactNode;
  totalCount?: number;
  filteredCount?: number;
  className?: string;
}

export const TableToolbar: React.FC<TableToolbarProps> = ({
  search,
  onSearchChange,
  searchPlaceholder = 'Search records...',
  filters,
  actions,
  totalCount,
  filteredCount,
  className = '',
}) => {
  const showCounts = typeof totalCount === 'number' && typeof filteredCount === 'number';

  return (
    <div
      className={`flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white border border-slate-200/90 p-3 sm:px-4 sm:py-3 rounded-2xl shadow-xs ${className}`}
    >
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 min-w-0">
        {onSearchChange && (
          <div className="relative min-w-[240px] max-w-md flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search ?? ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full pl-9 pr-8 h-9 text-xs bg-slate-50/70 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] focus:bg-white transition-all"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {filters && <div className="flex items-center gap-2 flex-wrap">{filters}</div>}
      </div>

      <div className="flex items-center gap-3 flex-wrap shrink-0">
        {showCounts && (
          <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg whitespace-nowrap">
            {filteredCount === totalCount
              ? `${totalCount} ${totalCount === 1 ? 'record' : 'records'}`
              : `Showing ${filteredCount} of ${totalCount}`}
          </span>
        )}
        {actions}
      </div>
    </div>
  );
};
