import { useState } from 'react';
import { Flame, ShieldCheck, ArrowRight, LogOut } from 'lucide-react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';

const BANNER_URL = '/src/assets/images/fenix_brand_banner_1798122705381.jpg';

interface Props {
  unauthorizedEmail?: string | null;
}

export function AuthGate({ unauthorizedEmail }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSignIn() {
    setError('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        setError('Unable to complete Google sign-in. Please allow popups and try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] grid lg:grid-cols-12 items-stretch">
      {/* Visual Hero Showcase */}
      <div className="relative lg:col-span-7 min-h-[300px] lg:min-h-screen overflow-hidden bg-[#0c0c0f]">
        <img
          src={BANNER_URL}
          alt="FENIX sculpted obsidian phoenix emblem"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-[#09090b]/45 to-transparent" />
        <div className="relative z-10 h-full flex flex-col justify-between p-8 lg:p-12">
          <div className="flex items-center gap-2.5">
            <Flame className="w-6 h-6 text-[#f97316]" />
            <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap">
              FENIX PREMIUM STORE
            </span>
          </div>
          <div className="max-w-lg space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight leading-[1.08] text-white">
              Real-time control for your Telegram subscription store.
            </h1>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-md">
              Manage authorized vouchers, verify UPI payments manually, inspect live orders, and synchronize announcements directly with your Python Telegram bot.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-400 pt-2">
              <span>Firebase Auth & Firestore</span>
              <span aria-hidden="true">·</span>
              <span>Role-Based Access Control</span>
              <span aria-hidden="true">·</span>
              <span>UPI & QR Verification</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sign-In Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-8 lg:p-12 bg-[#09090b] border-t lg:border-t-0 lg:border-l border-[#232329]">
        <div className="w-full max-w-sm space-y-7 animate-fenix-in">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#f97316]">Administrator Access</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
              {unauthorizedEmail ? 'Access Restricted' : 'Sign in to continue'}
            </h2>
            <p className="text-sm text-[#a1a1aa] leading-relaxed">
              {unauthorizedEmail
                ? `The account ${unauthorizedEmail} is not registered as an administrator. Ask a Super Admin to assign your UID under Team & RBAC.`
                : 'Authenticate with your verified Google administrator account to open the dashboard and real-time bot preview.'}
            </p>
          </div>

          {error && (
            <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg px-4 py-3 text-sm text-rose-300">
              {error}
            </div>
          )}

          {unauthorizedEmail ? (
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium rounded-lg border border-[#2d2d35] hover:bg-[#17171b] text-[#f4f4f5] transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Switch Account
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold rounded-lg bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-[#09090b] transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              {busy ? 'Opening Google Sign-In…' : 'Continue with Google'}
              {!busy && <ArrowRight className="w-4 h-4" />}
            </button>
          )}

          <div className="pt-4 border-t border-[#232329] space-y-2 text-xs text-[#71717a] leading-relaxed">
            <p>
              Protected by Firestore Security Rules. Payments are never marked paid automatically without manual verification.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
