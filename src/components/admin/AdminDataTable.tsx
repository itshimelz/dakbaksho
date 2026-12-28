'use client';

import {
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
  type SortingState,
} from '@tanstack/react-table';
import { useState, type ReactNode } from 'react';

export const adminTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    text: sortFn_text,
    datetime: sortFn_datetime,
  },
});

export type AdminTableFeatures = typeof adminTableFeatures;

export interface AdminColumnMeta {
  align?: 'left' | 'right';
}

export type AdminColumnDef<TData extends RowData> = ColumnDef<
  AdminTableFeatures,
  TData,
  unknown
> & {
  meta?: AdminColumnMeta;
};

function SortGlyph({ direction }: { direction: false | 'asc' | 'desc' }) {
  if (direction === 'asc') {
    return (
      <svg className="admin-sort-ico is-active" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M6 2.5L9.5 6.5H2.5L6 2.5Z" fill="currentColor" />
      </svg>
    );
  }
  if (direction === 'desc') {
    return (
      <svg className="admin-sort-ico is-active" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M6 9.5L2.5 5.5H9.5L6 9.5Z" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg className="admin-sort-ico" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M6 2L8.8 5H3.2L6 2Z" fill="currentColor" />
      <path d="M6 10L3.2 7H8.8L6 10Z" fill="currentColor" />
    </svg>
  );
}

export function AdminDataTable<TData extends RowData>({
  data,
  columns,
  getRowId,
  getRowClassName,
  initialSorting = [],
  emptyMessage = 'No records found.',
  emptyAction,
  isFetching = false,
  ariaLabel,
  dense = false,
}: {
  data: TData[];
  columns: AdminColumnDef<TData>[];
  getRowId: (row: TData) => string;
  getRowClassName?: (row: TData) => string | undefined;
  initialSorting?: SortingState;
  emptyMessage?: string;
  emptyAction?: ReactNode;
  isFetching?: boolean;
  ariaLabel?: string;
  dense?: boolean;
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);

  const table = useTable<AdminTableFeatures, TData, { sorting: SortingState }>(
    {
      features: adminTableFeatures,
      data,
      columns,
      state: { sorting },
      onSortingChange: setSorting,
      getRowId,
    },
    (state) => ({ sorting: state.sorting })
  );

  const rows = table.getRowModel().rows;

  return (
    <div className={`admin-data-table-shell${isFetching ? ' is-fetching' : ''}`}>
      {isFetching && data.length > 0 && (
        <div className="admin-table-sync-bar" aria-hidden="true" />
      )}
      {rows.length === 0 ? (
        <div className="admin-mod-empty-box">
          <p className="admin-mod-empty">{emptyMessage}</p>
          {emptyAction}
        </div>
      ) : (
        <div className="admin-table-wrap">
          <table
            className={`admin-table${dense ? ' is-dense' : ''}`}
            aria-label={ariaLabel}
          >
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    const ariaSort = !canSort
                      ? undefined
                      : sorted === 'asc'
                        ? 'ascending'
                        : sorted === 'desc'
                          ? 'descending'
                          : 'none';
                    const alignRight = (header.column.columnDef.meta as AdminColumnMeta | undefined)?.align === 'right';
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={ariaSort}
                        className={alignRight ? 'is-num' : undefined}
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            className={`admin-sort-btn${sorted ? ' is-sorted' : ''}`}
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            <span>
                              <table.FlexRender header={header} />
                            </span>
                            <SortGlyph direction={sorted} />
                          </button>
                        ) : (
                          <table.FlexRender header={header} />
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={getRowClassName?.(row.original)}>
                  {row.getAllCells().map((cell) => {
                    const alignRight = (cell.column.columnDef.meta as AdminColumnMeta | undefined)?.align === 'right';
                    return (
                      <td key={cell.id} className={alignRight ? 'is-num' : undefined}>
                        <table.FlexRender cell={cell} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
