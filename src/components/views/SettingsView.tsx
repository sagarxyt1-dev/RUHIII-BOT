import { useEffect, useState, type FormEvent } from 'react';
import { QrCode, Save } from 'lucide-react';
import type { AdminRole, StoreSettings } from '../../lib/types';
import { LIMITS } from '../../lib/types';
import { fetchUpiQr, saveStoreSettings } from '../../lib/storeService';

interface Props {
  settings: StoreSettings;
  actor: { uid: string; email: string; role: AdminRole };
  onToast: (kind: 'success' | 'error', msg: string) => void;
}

export function SettingsView({ settings, actor, onToast }: Props) {
  const [form, setForm] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [testQr, setTestQr] = useState<string | null>(null);

  const isSuper = actor.role === 'super_admin';
  const canEdit = isSuper || actor.role === 'manager';

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await saveStoreSettings(actor, form);
      onToast('success', 'Store settings saved and synced with Telegram bot.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePreviewQr() {
    try {
      const res = await fetchUpiQr({
        upiId: form.upiId,
        payeeName: form.upiPayeeName,
        amountInr: 499,
        orderCode: 'TEST-QR',
      });
      setTestQr(res.qrDataUrl);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Enter a valid UPI ID (example@bank).');
    }
  }

  return (
    <div className="space-y-6 animate-fenix-in">
      <div className="space-y-1">
        <h2 className="font-display text-2xl font-semibold text-white">Store & Payment Settings</h2>
        <p className="text-sm text-[#a1a1aa]">
          Configure Telegram welcome messaging, processing SLA, maintenance mode, and UPI QR payment options.
        </p>
      </div>

      <form onSubmit={handleSave} className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-[#111114] border border-[#232329] rounded-xl p-6 space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#d4d4d8]">Store Name</label>
              <input
                disabled={!isSuper}
                value={form.storeName}
                onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white disabled:opacity-60 focus:outline-none focus:border-[#f97316]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#d4d4d8]">Support Handle</label>
              <input
                disabled={!canEdit}
                value={form.supportHandle}
                onChange={(e) => setForm({ ...form, supportHandle: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white disabled:opacity-60 focus:outline-none focus:border-[#f97316]"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-medium text-[#d4d4d8]">Tagline</label>
              <input
                disabled={!canEdit}
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white disabled:opacity-60 focus:outline-none focus:border-[#f97316]"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-medium text-[#d4d4d8]">Telegram Welcome Message</label>
              <textarea
                rows={3}
                disabled={!canEdit}
                maxLength={LIMITS.welcomeMessage}
                value={form.welcomeMessage}
                onChange={(e) => setForm({ ...form, welcomeMessage: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white disabled:opacity-60 focus:outline-none focus:border-[#f97316]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#d4d4d8]">
                Processing Time (minutes)
              </label>
              <input
                type="number"
                min={1}
                max={180}
                disabled={!canEdit}
                value={form.processingTimeMinutes}
                onChange={(e) =>
                  setForm({ ...form, processingTimeMinutes: Number(e.target.value) || 10 })
                }
                className="w-full px-3 py-2 text-sm font-mono bg-[#09090b] border border-[#232329] rounded-lg text-white disabled:opacity-60 focus:outline-none focus:border-[#f97316]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#d4d4d8]">UPI ID (Merchant / VPA)</label>
              <input
                disabled={!canEdit}
                value={form.upiId}
                onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                placeholder="yourstore@upi"
                className="w-full px-3 py-2 text-sm font-mono bg-[#09090b] border border-[#232329] rounded-lg text-white disabled:opacity-60 focus:outline-none focus:border-[#f97316]"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-medium text-[#d4d4d8]">UPI Payee Display Name</label>
              <input
                disabled={!canEdit}
                value={form.upiPayeeName}
                onChange={(e) => setForm({ ...form, upiPayeeName: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white disabled:opacity-60 focus:outline-none focus:border-[#f97316]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#232329] space-y-3">
            <label className="flex items-center gap-2.5 text-sm text-[#d4d4d8] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={form.upiEnabled}
                onChange={(e) => setForm({ ...form, upiEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#f97316]"
              />
              Enable UPI ID payments
            </label>
            <label className="flex items-center gap-2.5 text-sm text-[#d4d4d8] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={form.qrEnabled}
                onChange={(e) => setForm({ ...form, qrEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#f97316]"
              />
              Enable dynamic UPI QR Code generation
            </label>
            <label className="flex items-center gap-2.5 text-sm text-amber-300 cursor-pointer">
              <input
                type="checkbox"
                disabled={!isSuper}
                checked={form.maintenanceMode}
                onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
                className="w-4 h-4 accent-[#f97316]"
              />
              Store Maintenance Mode (pauses new customer orders)
            </label>
            {form.maintenanceMode && (
              <textarea
                rows={2}
                disabled={!isSuper}
                maxLength={LIMITS.maintenanceMessage}
                value={form.maintenanceMessage}
                onChange={(e) => setForm({ ...form, maintenanceMessage: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
              />
            )}
          </div>

          {canEdit && (
            <div className="pt-4 border-t border-[#232329] flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-[#09090b] rounded-lg transition-colors"
              >
                <Save className="w-4 h-4" />
                {busy ? 'Saving…' : 'Save Settings'}
              </button>
            </div>
          )}
        </div>

        {/* Live UPI QR Tester */}
        <div className="lg:col-span-4 bg-[#111114] border border-[#232329] rounded-xl p-6 space-y-4 h-fit">
          <div>
            <h3 className="font-display text-base font-semibold text-white">UPI QR Test</h3>
            <p className="text-xs text-[#71717a] mt-0.5">
              Preview a live ₹499 scannable NPCI QR generated server-side from your UPI ID.
            </p>
          </div>
          <button
            type="button"
            onClick={handlePreviewQr}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium border border-[#2d2d35] hover:border-[#f97316]/60 text-white rounded-lg transition-colors"
          >
            <QrCode className="w-4 h-4 text-[#f97316]" />
            Generate Sample QR
          </button>
          {testQr && (
            <div className="bg-white rounded-lg p-3 mx-auto w-fit">
              <img src={testQr} alt="Sample UPI QR code" className="w-44 h-44" />
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
