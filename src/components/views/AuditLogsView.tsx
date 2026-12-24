import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { AuditLog } from '../../lib/types';
import { formatTimestamp } from '../../lib/types';
import { RoleText } from '../ui/StatusText';

export function AuditLogsView({ logs }: { logs: AuditLog[] }) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter(
      (l) =>
        !q ||
        l.action.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q),
    );
  }, [logs, search]);

  return (
    <div className="space-y-6 animate-fenix-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-white">Admin Activity Logs</h2>
          <p className="text-sm text-[#a1a1aa]">
            Immutable append-only security trail recording every administrative change.
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#71717a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, admin, summary…"
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#111114] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
          />
        </div>
      </div>

      <div className="bg-[#111114] border border-[#232329] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#a1a1aa]">No audit entries yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232329] text-xs font-medium text-[#71717a]">
                  <th className="py-3 px-5">Action</th>
                  <th className="py-3 px-4">Summary</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232329] text-sm">
                {filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-[#17171b]/70 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-[#f97316] whitespace-nowrap">
                      {l.action}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#e4e4e7] max-w-md">{l.summary}</td>
                    <td className="py-3 px-4 text-xs text-[#a1a1aa] truncate max-w-[190px]">
                      {l.actorEmail}
                    </td>
                    <td className="py-3 px-4">
                      <RoleText role={l.actorRole} />
                    </td>
                    <td className="py-3 px-5 text-xs text-[#71717a] whitespace-nowrap">
                      {formatTimestamp(l.createdAt)}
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
