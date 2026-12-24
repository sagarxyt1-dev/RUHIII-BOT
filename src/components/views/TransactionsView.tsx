import { Download } from 'lucide-react';
import type { Transaction } from '../../lib/types';
import { exportToCsv, formatInr, formatTimestamp } from '../../lib/types';

export function TransactionsView({ transactions }: { transactions: Transaction[] }) {
  const totalVerified = transactions
    .filter((t) => t.type === 'payment_verified')
    .reduce((acc, t) => acc + (Number(t.amountInr) || 0), 0);

  function handleExport() {
    exportToCsv(
      `fenix-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Transaction ID', 'Order Code', 'Type', 'Method', 'Reference', 'Amount (INR)', 'Verified By', 'Date'],
      transactions.map((t) => [
        t.id,
        t.orderCode,
        t.type,
        t.paymentMethod,
        t.referenceId,
        t.amountInr,
        t.verifiedBy,
        formatTimestamp(t.createdAt),
      ]),
    );
  }

  return (
    <div className="space-y-6 animate-fenix-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-white">Transaction History</h2>
          <p className="text-sm text-[#a1a1aa]">
            Append-only ledger of manually verified and rejected payments. Total verified:{' '}
            <span className="font-mono text-white font-semibold tabular-nums">
              {formatInr(totalVerified)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          disabled={transactions.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[#2d2d35] hover:bg-[#17171b] disabled:opacity-40 text-white rounded-lg transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export Ledger CSV
        </button>
      </div>

      <div className="bg-[#111114] border border-[#232329] rounded-xl overflow-hidden">
        {transactions.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#a1a1aa]">
            No verified transactions recorded yet. Verify a pending order payment to create your first ledger entry.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232329] text-xs font-medium text-[#71717a]">
                  <th className="py-3 px-5">Order Code</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Verified By</th>
                  <th className="py-3 px-5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232329] text-sm">
                {transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-[#17171b]/70 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-white whitespace-nowrap">
                      {t.orderCode}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={
                          t.type === 'payment_verified'
                            ? 'text-emerald-400 font-medium'
                            : 'text-rose-400 font-medium'
                        }
                      >
                        {t.type.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#a1a1aa] whitespace-nowrap">
                      {t.referenceId || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-white tabular-nums whitespace-nowrap">
                      {formatInr(t.amountInr)}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#a1a1aa] truncate max-w-[200px]">
                      {t.verifiedBy}
                    </td>
                    <td className="py-3 px-5 text-xs text-[#71717a] whitespace-nowrap">
                      {formatTimestamp(t.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
