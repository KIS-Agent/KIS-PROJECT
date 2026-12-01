import React from 'react';

export interface ColumnDef<T> {
  id: string;
  header: React.ReactNode;
  accessorKey?: keyof T;
  cell?: (row: T, index: number) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  minWidth?: string;
  maxWidth?: string;
  className?: string;
  headerClassName?: string;
  isNumeric?: boolean;
  stickyRight?: boolean;
  wrap?: boolean;
}

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  getRowId: (row: T, index: number) => string | number;
  loading?: boolean;
  emptyMessage?: string;
  emptySubMessage?: string;
  emptyIcon?: React.ReactNode;
  emptyAction?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  containerClassName?: string;
  onRowClick?: (row: T) => void;
  variant?: 'default' | 'navyGrid';
}

export function DataTable<T>({
  data,
  columns,
  getRowId,
  loading = false,
  emptyMessage = 'No records found',
  emptySubMessage,
  emptyIcon,
  emptyAction,
  footer,
  className = '',
  containerClassName = '',
  onRowClick,
  variant = 'navyGrid',
}: DataTableProps<T>): React.ReactElement {
  const isNavy = variant === 'navyGrid';

  return (
    <div
      className={`w-full bg-white ${
        isNavy
          ? 'border border-slate-200 rounded-xl shadow-xs overflow-hidden'
          : 'border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden'
      } ${containerClassName}`}
    >
      <div
        tabIndex={0}
        role="region"
        aria-label="Data Table scroll region"
        className="w-full overflow-x-auto focus:outline-none focus:ring-1 focus:ring-emerald-500/40"
      >
        <table className={`w-full min-w-full text-left text-xs border-collapse ${className}`}>
          <thead>
            <tr
              className={
                isNavy
                  ? 'border-b border-slate-800 bg-slate-900 text-white font-bold uppercase tracking-wider text-[11px] select-none'
                  : 'border-b border-slate-200/90 bg-[#F8FAF8] text-slate-600 font-bold uppercase tracking-wider text-[11px] select-none'
              }
            >
              {columns.map((col) => {
                const alignClass =
                  col.align === 'right' || col.isNumeric
                    ? 'text-right'
                    : col.align === 'center'
                    ? 'text-center'
                    : 'text-left';

                return (
                  <th
                    key={col.id}
                    scope="col"
                    style={{ minWidth: col.minWidth, maxWidth: col.maxWidth }}
                    className={`py-3.5 px-4 font-bold whitespace-nowrap ${
                      isNavy ? 'border-r border-slate-700/70 last:border-r-0' : ''
                    } ${alignClass} ${
                      col.stickyRight
                        ? `sticky right-0 ${
                            isNavy ? 'bg-slate-900 border-l border-slate-700/70' : 'bg-[#F8FAF8]'
                          } shadow-[-3px_0_6px_rgba(0,0,0,0.02)] z-10`
                        : ''
                    } ${col.headerClassName || ''}`}
                  >
                    {col.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className={isNavy ? 'divide-y divide-slate-200 bg-white' : 'divide-y divide-slate-100/90'}>
            {loading ? (
              Array.from({ length: 4 }).map((_, rIdx) => (
                <tr key={`skeleton-${rIdx}`} className="animate-pulse">
                  {columns.map((col) => (
                    <td
                      key={`sk-${rIdx}-${col.id}`}
                      className={`py-3 px-4 ${
                        isNavy ? 'border-r border-slate-200 last:border-r-0' : ''
                      }`}
                    >
                      <div className="h-4 bg-slate-100 rounded-md w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-12 px-4 text-center">
                  <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto text-slate-500">
                    {emptyIcon}
                    <div className="text-sm font-semibold text-slate-800">{emptyMessage}</div>
                    {emptySubMessage && (
                      <p className="text-xs text-slate-500 leading-relaxed">{emptySubMessage}</p>
                    )}
                    {emptyAction && <div className="mt-2">{emptyAction}</div>}
                  </div>
                </td>
              </tr>
            ) : (
              data.map((row, index) => {
                const rowId = getRowId(row, index);

                return (
                  <tr
                    key={rowId}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`group transition-colors ${
                      onRowClick ? 'cursor-pointer' : ''
                    } ${
                      isNavy
                        ? 'bg-white hover:bg-slate-50/90 focus-within:bg-slate-50'
                        : 'hover:bg-emerald-50/40 focus-within:bg-emerald-50/50'
                    }`}
                  >
                    {columns.map((col) => {
                      const alignClass =
                        col.align === 'right' || col.isNumeric
                          ? 'text-right'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-left';

                      const cellContent = col.cell
                        ? col.cell(row, index)
                        : col.accessorKey
                        ? (row[col.accessorKey] as unknown as React.ReactNode)
                        : null;

                      return (
                        <td
                          key={`${rowId}-${col.id}`}
                          style={{ minWidth: col.minWidth, maxWidth: col.maxWidth }}
                          className={`py-3 px-4 text-slate-700 leading-normal ${
                            col.wrap ? '' : 'whitespace-nowrap'
                          } ${isNavy ? 'border-r border-slate-200 last:border-r-0' : ''} ${alignClass} ${
                            col.isNumeric ? 'font-mono tabular-nums' : ''
                          } ${
                            col.stickyRight
                              ? `sticky right-0 bg-white ${
                                  isNavy
                                    ? 'group-hover:bg-slate-50 group-focus-within:bg-slate-50 border-l border-slate-200'
                                    : 'group-hover:bg-[#F3FAF2] group-focus-within:bg-[#EEF8ED]'
                                } shadow-[-3px_0_6px_rgba(0,0,0,0.02)] z-10`
                              : ''
                          } ${col.className || ''}`}
                        >
                          {cellContent}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
          {footer && (
            <tfoot
              className={`border-t-2 border-slate-200 font-bold text-slate-900 text-xs whitespace-nowrap ${
                isNavy ? 'bg-slate-50' : 'bg-[#F8FAF8]'
              }`}
            >
              {footer}
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
