import { useEffect, useState } from 'react';
import { Copy, Download, FileCode2, Check } from 'lucide-react';
import { fetchBotFileContent, fetchBotFilesList } from '../../lib/storeService';
import { FIREBASE_CONFIG_META } from '../../lib/firebase';

export function BotDocsView({
  onToast,
}: {
  onToast: (kind: 'success' | 'error', msg: string) => void;
}) {
  const [files, setFiles] = useState<{ path: string; size: number; available: boolean }[]>([]);
  const [selectedPath, setSelectedPath] = useState('bot/bot.py');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetchBotFilesList()
      .then((list) => {
        if (!active) return;
        setFiles(list.filter((f) => f.available));
      })
      .catch(() => {
        if (active) onToast('error', 'Unable to load Python bot package listing.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onToast]);

  useEffect(() => {
    let active = true;
    fetchBotFileContent(selectedPath)
      .then((text) => {
        if (active) setContent(text);
      })
      .catch(() => {
        if (active) setContent('Unable to load selected file.');
      });
    return () => {
      active = false;
    };
  }, [selectedPath]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast('error', 'Clipboard copy failed.');
    }
  }

  function handleDownload() {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedPath.split('/').pop() || 'file.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6 animate-fenix-in">
      <div className="space-y-1">
        <h2 className="font-display text-2xl font-semibold text-white">
          Python Telegram Bot &amp; Deployment Docs
        </h2>
        <p className="text-sm text-[#a1a1aa]">
          Production-ready <span className="font-mono text-white">python-telegram-bot</span> source files, Firestore rules, and setup guide synchronized to database{' '}
          <span className="font-mono text-[#f97316]">{FIREBASE_CONFIG_META.firestoreDatabaseId}</span>.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        {/* File Browser */}
        <div className="lg:col-span-4 bg-[#111114] border border-[#232329] rounded-xl p-3 space-y-1">
          {loading ? (
            <p className="p-3 text-xs text-[#71717a]">Loading source bundle…</p>
          ) : (
            files.map((f) => (
              <button
                key={f.path}
                type="button"
                onClick={() => setSelectedPath(f.path)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs rounded-lg transition-colors ${
                  selectedPath === f.path
                    ? 'bg-[#f97316]/15 text-[#f97316] font-medium'
                    : 'text-[#a1a1aa] hover:bg-[#17171b] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0 truncate">
                  <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono truncate">{f.path}</span>
                </span>
                <span className="font-mono text-[11px] text-[#71717a] shrink-0">
                  {(f.size / 1024).toFixed(1)} KB
                </span>
              </button>
            ))
          )}
        </div>

        {/* File Viewer */}
        <div className="lg:col-span-8 bg-[#111114] border border-[#232329] rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-[#232329] flex items-center justify-between gap-3">
            <span className="font-mono text-xs text-white truncate">{selectedPath}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#2d2d35] hover:bg-[#17171b] text-white rounded-md"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#f97316] hover:bg-[#ea580c] text-[#09090b] rounded-md"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>
          <pre className="p-4 text-xs font-mono text-[#e4e4e7] overflow-auto max-h-[560px] leading-relaxed whitespace-pre">
            {content}
          </pre>
        </div>
      </div>
    </div>
  );
}
