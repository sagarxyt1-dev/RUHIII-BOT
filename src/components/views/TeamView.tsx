import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { AdminRole, AdminUser } from '../../lib/types';
import { saveAdminMember, deleteAdminMember } from '../../lib/storeService';
import { RoleText } from '../ui/StatusText';

interface Props {
  admins: AdminUser[];
  actor: { uid: string; email: string; role: AdminRole };
  onToast: (kind: 'success' | 'error', msg: string) => void;
}

export function TeamView({ admins, actor, onToast }: Props) {
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<AdminRole>('manager');
  const [busy, setBusy] = useState(false);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await saveAdminMember(
        actor,
        {
          uid: uid.trim(),
          email: email.trim(),
          displayName: displayName.trim(),
          role,
          active: true,
          addedBy: actor.email,
        },
        false,
      );
      setUid('');
      setEmail('');
      setDisplayName('');
      onToast('success', 'Administrator added.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to add administrator.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(admin: AdminUser) {
    try {
      await saveAdminMember(
        actor,
        { ...admin, active: !admin.active },
        true,
      );
      onToast('success', `${admin.email} ${admin.active ? 'deactivated' : 'activated'}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to update role.');
    }
  }

  return (
    <div className="space-y-6 animate-fenix-in">
      <div className="space-y-1">
        <h2 className="font-display text-2xl font-semibold text-white">Team & Role Permissions</h2>
        <p className="text-sm text-[#a1a1aa]">
          Assign multiple administrators with least-privilege access enforced directly in Firestore rules.
        </p>
      </div>

      {/* Add Admin Form */}
      <form
        onSubmit={handleAdd}
        className="bg-[#111114] border border-[#232329] rounded-xl p-6 space-y-4"
      >
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <input
            required
            value={uid}
            onChange={(e) => setUid(e.target.value)}
            placeholder="Firebase Auth UID"
            className="px-3 py-2 text-sm font-mono bg-[#09090b] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
          />
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Verified email address"
            className="px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
          />
          <input
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Display name"
            className="px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as AdminRole)}
            className="px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
          >
            <option value="super_admin">Super Admin</option>
            <option value="manager">Manager</option>
            <option value="support">Support</option>
          </select>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-[#09090b] rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Add Administrator
          </button>
        </div>
      </form>

      {/* Permission Matrix */}
      <div className="bg-[#111114] border border-[#232329] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#232329] text-xs font-medium text-[#71717a]">
                <th className="py-3 px-5">Admin</th>
                <th className="py-3 px-4">UID</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232329] text-sm">
              {admins.map((a) => (
                <tr key={a.uid} className="hover:bg-[#17171b]/70 transition-colors">
                  <td className="py-3 px-5">
                    <p className="text-white font-medium">{a.displayName}</p>
                    <p className="text-xs text-[#71717a]">{a.email}</p>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#71717a]">{a.uid}</td>
                  <td className="py-3 px-4">
                    <RoleText role={a.role} />
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <span className={a.active ? 'text-emerald-400 font-medium' : 'text-zinc-500 font-medium'}>
                      {a.active ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    {a.uid !== actor.uid && (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggle(a)}
                          className="px-3 py-1.5 text-xs font-medium bg-[#17171b] hover:bg-[#232329] text-white rounded-md"
                        >
                          {a.active ? 'Suspend' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            deleteAdminMember(actor, a)
                              .then(() => onToast('success', 'Administrator removed.'))
                              .catch((e) => onToast('error', e.message))
                          }
                          className="p-1.5 text-[#a1a1aa] hover:text-rose-400 border border-[#232329] rounded-md"
                          aria-label={`Remove ${a.email}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-4 text-xs text-[#a1a1aa]">
        <div className="bg-[#111114] border border-[#232329] rounded-xl p-4 space-y-1.5">
          <p className="font-medium text-[#f97316]">Super Admin</p>
          <p>Full control over RBAC team, maintenance mode, vouchers deletion, settings, and revenue reports.</p>
        </div>
        <div className="bg-[#111114] border border-[#232329] rounded-xl p-4 space-y-1.5">
          <p className="font-medium text-sky-400">Manager</p>
          <p>Manage products, vouchers, verify UPI payments, approve orders, moderate users, and send broadcasts.</p>
        </div>
        <div className="bg-[#111114] border border-[#232329] rounded-xl p-4 space-y-1.5">
          <p className="font-medium text-zinc-200">Support</p>
          <p>View orders/customers, respond to support tickets, send direct messages, and add internal order notes.</p>
        </div>
      </div>
    </div>
  );
}
