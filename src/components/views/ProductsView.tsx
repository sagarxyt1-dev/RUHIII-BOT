import { useState, type FormEvent } from 'react';
import { Plus, Pencil, Trash2, Upload, X } from 'lucide-react';
import type { AdminRole, Product } from '../../lib/types';
import { formatInr, LIMITS } from '../../lib/types';
import {
  deleteProduct,
  saveProduct,
  uploadProductImage,
} from '../../lib/storeService';
import { ResilientImage } from '../ui/ResilientImage';

interface Props {
  products: Product[];
  actor: { uid: string; email: string; role: AdminRole };
  onToast: (kind: 'success' | 'error', msg: string) => void;
}

const EMPTY_FORM = {
  name: '',
  category: 'Messaging',
  description: '',
  priceInr: '499',
  durationLabel: '1 Month',
  imageUrl: '',
  available: true,
  stockCount: '0',
  featuresText: '',
  sortOrder: '1',
};

export function ProductsView({ products, actor, onToast }: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const canManage = actor.role === 'super_admin' || actor.role === 'manager';

  function openCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, sortOrder: String(products.length + 1) });
    setModalOpen(true);
  }

  function openEdit(p: Product) {
    setEditingId(p.id);
    setForm({
      name: p.name,
      category: p.category,
      description: p.description,
      priceInr: String(p.priceInr),
      durationLabel: p.durationLabel,
      imageUrl: p.imageUrl,
      available: p.available,
      stockCount: String(p.stockCount),
      featuresText: (p.features || []).join('\n'),
      sortOrder: String(p.sortOrder),
    });
    setModalOpen(true);
  }

  async function handleFileUpload(file?: File | null) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast('error', 'Please upload an image file (PNG, JPG, WebP).');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      onToast('error', 'Image size must be under 4 MB.');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadProductImage(file);
      setForm((prev) => ({ ...prev, imageUrl: url }));
      onToast('success', 'Image uploaded to Firebase Storage.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Image upload failed. You can also paste an HTTPS image URL.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.description.trim()) {
      onToast('error', 'Product name and description are required.');
      return;
    }
    const price = Number(form.priceInr);
    if (!Number.isFinite(price) || price < 1) {
      onToast('error', 'Enter a valid INR price greater than 0.');
      return;
    }

    setSaving(true);
    try {
      await saveProduct(
        actor,
        {
          name: form.name,
          category: form.category,
          description: form.description,
          priceInr: price,
          durationLabel: form.durationLabel,
          imageUrl: form.imageUrl,
          available: form.available,
          stockCount: Number(form.stockCount) || 0,
          features: form.featuresText
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .slice(0, LIMITS.productFeaturesMax),
          sortOrder: Number(form.sortOrder) || 1,
        },
        editingId || undefined,
      );
      onToast('success', editingId ? 'Product updated.' : 'Product created.');
      setModalOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(p: Product) {
    setSaving(true);
    try {
      await deleteProduct(actor, p);
      onToast('success', `Removed "${p.name}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to delete product.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 animate-fenix-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-white">Products Catalog</h2>
          <p className="text-sm text-[#a1a1aa]">
            Manage subscription plans, INR pricing, durations, images, and availability.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] text-[#09090b] rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        )}
      </div>

      {products.length === 0 ? (
        <div className="bg-[#111114] border border-[#232329] rounded-xl p-12 text-center space-y-3">
          <p className="text-sm text-[#a1a1aa]">No products added yet.</p>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] text-[#09090b] rounded-lg"
            >
              Create First Product
            </button>
          )}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {products.map((p) => (
            <article
              key={p.id}
              className="bg-[#111114] border border-[#232329] rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] w-full bg-[#17171b] overflow-hidden">
                <ResilientImage
                  src={p.imageUrl}
                  alt={p.name}
                  className="w-full h-full"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#71717a]">
                    <span>
                      {p.category} · {p.durationLabel}
                    </span>
                    <span className={p.available ? 'text-emerald-400 font-medium' : 'text-rose-400 font-medium'}>
                      {p.available ? 'Available' : 'Paused'}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-white leading-snug">
                    {p.name}
                  </h3>
                  <p className="text-xs text-[#a1a1aa] line-clamp-2 leading-relaxed">
                    {p.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#232329] flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-base font-semibold text-white tabular-nums">
                      {formatInr(p.priceInr)}
                    </p>
                    <p className="text-[11px] text-[#71717a] tabular-nums">
                      {p.stockCount} voucher stock
                    </p>
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="p-2 text-[#a1a1aa] hover:text-white border border-[#232329] hover:bg-[#17171b] rounded-lg transition-colors"
                        aria-label={`Edit ${p.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleDelete(p)}
                        className="p-2 text-[#a1a1aa] hover:text-rose-400 border border-[#232329] hover:bg-rose-500/10 rounded-lg transition-colors"
                        aria-label={`Delete ${p.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Product Editor Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#111114] border border-[#232329] rounded-xl p-6 space-y-4 animate-fenix-in"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#232329]">
              <h3 className="font-display text-lg font-semibold text-white">
                {editingId ? 'Edit Product' : 'Add Product'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#71717a] hover:text-white"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-medium text-[#d4d4d8]">Product Name</label>
                <input
                  required
                  maxLength={LIMITS.productName}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#d4d4d8]">Price (INR)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.priceInr}
                  onChange={(e) => setForm({ ...form, priceInr: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#d4d4d8]">Duration</label>
                <input
                  required
                  maxLength={LIMITS.productDuration}
                  value={form.durationLabel}
                  onChange={(e) => setForm({ ...form, durationLabel: e.target.value })}
                  placeholder="1 Month, 12 Months"
                  className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#d4d4d8]">Category</label>
                <input
                  required
                  maxLength={LIMITS.productCategory}
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#d4d4d8]">Sort Order</label>
                <input
                  type="number"
                  min={0}
                  value={form.sortOrder}
                  onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-medium text-[#d4d4d8]">Description</label>
                <textarea
                  rows={3}
                  required
                  maxLength={LIMITS.productDescription}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-medium text-[#d4d4d8]">
                  Features (one per line, max 8)
                </label>
                <textarea
                  rows={3}
                  value={form.featuresText}
                  onChange={(e) => setForm({ ...form, featuresText: e.target.value })}
                  placeholder="4GB uploads & faster downloads&#10;Ad-free experience"
                  className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-medium text-[#d4d4d8]">
                  Product Image (Firebase Storage or HTTPS URL)
                </label>
                <div className="flex gap-2">
                  <input
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    placeholder="https://... or upload image"
                    className="flex-1 px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#2d2d35] hover:bg-[#17171b] text-white rounded-lg cursor-pointer whitespace-nowrap shrink-0">
                    <Upload className="w-3.5 h-3.5 text-[#f97316]" />
                    {uploading ? 'Uploading…' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-[#d4d4d8] sm:col-span-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.available}
                  onChange={(e) => setForm({ ...form, available: e.target.checked })}
                  className="w-4 h-4 accent-[#f97316]"
                />
                Available for ordering in Telegram bot and store preview
              </label>
            </div>

            <div className="pt-4 border-t border-[#232329] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[#a1a1aa] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="px-5 py-2 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-[#09090b] rounded-lg transition-colors"
              >
                {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Product'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
