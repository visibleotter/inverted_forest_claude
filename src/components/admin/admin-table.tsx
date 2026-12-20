import { getTranslations } from 'next-intl/server';
import { cn } from '@/lib/utils';

interface AdminTableProps {
  headers: string[];
  rows: React.ReactNode[][];
}

/**
 * A table on a computer, a stack of cards on a phone.
 *
 * Rendered once either way: below `md` the same <table> elements become
 * blocks, each row a card, and every cell but the first carries its column
 * name in front of it (from `data-label`). The first cell is the card's
 * title. Rendering once matters — several cells hold forms and buttons
 * with state, which must not exist twice.
 */
export async function AdminTable({ headers, rows }: AdminTableProps) {
  const t = await getTranslations('admin.table');

  return (
    <div className="md:overflow-x-auto md:rounded-card md:border md:border-border md:bg-card">
      <table className="block w-full text-sm md:table md:min-w-[720px]">
        <thead className="hidden md:table-header-group">
          <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
            {headers.map((header) => (
              <th key={header} scope="col" className="px-4 py-3 font-medium">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="block space-y-3 md:table-row-group md:space-y-0">
          {rows.length === 0 ? (
            <tr className="block rounded-card border border-border bg-card md:table-row md:rounded-none md:border-0 md:bg-transparent">
              <td
                colSpan={headers.length}
                className="block px-4 py-10 text-center text-muted-foreground md:table-cell"
              >
                {t('empty')}
              </td>
            </tr>
          ) : (
            rows.map((cells, i) => (
              <tr
                key={i}
                className="block rounded-card border border-border bg-card py-2 md:table-row md:rounded-none md:border-0 md:border-b md:bg-transparent md:py-0 md:last:border-b-0"
              >
                {cells.map((cell, j) => (
                  <td
                    key={j}
                    data-label={headers[j] ?? ''}
                    className={cn(
                      'md:table-cell md:px-4 md:py-3.5 md:align-middle md:before:content-none',
                      j === 0
                        ? 'block px-4 pb-2 pt-2 text-base md:text-sm'
                        : 'grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-3 px-4 py-1.5 before:pt-0.5 before:text-xs before:text-muted-foreground before:[overflow-wrap:anywhere] before:content-[attr(data-label)]'
                    )}
                  >
                    {j === 0 ? cell : <div className="min-w-0 break-words">{cell}</div>}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
