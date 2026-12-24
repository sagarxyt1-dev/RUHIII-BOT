import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { AdminRole } from './types';
import { writeAuditLog } from './storeService';

// Exact generated studio render paths for our initial starter catalog
const STARTER_PRODUCTS = [
  {
    id: 'prod_telegram_premium_12m',
    name: 'Telegram Premium — Annual Pass',
    category: 'Messaging',
    description:
      'Officially authorized 12-month Telegram Premium subscription voucher with faster downloads, 4GB uploads, voice-to-text, custom emoji packs, and ad-free channels.',
    priceInr: 2299,
    durationLabel: '12 Months',
    imageUrl: '/src/assets/images/product_telegram_premium_1798122707054.jpg',
    available: true,
    stockCount: 2,
    features: [
      '4GB file uploads & priority download speed',
      'Voice-to-text transcription & real-time translation',
      'Exclusive profile badge & animated reactions',
      'Zero sponsored channel advertisements',
    ],
    sortOrder: 1,
  },
  {
    id: 'prod_stream_ultra_1m',
    name: 'Cinema 4K Streaming Pass',
    category: 'Entertainment',
    description:
      'Authorized single-month Ultra HD streaming gift voucher supporting HDR10, Dolby Atmos spatial audio, and multi-device offline downloads.',
    priceInr: 499,
    durationLabel: '1 Month',
    imageUrl: '/src/assets/images/product_streaming_pass_1798122707328.jpg',
    available: true,
    stockCount: 1,
    features: [
      'Ultra HD 4K & HDR10 playback',
      'Ad-free streaming across TV, web & mobile',
      'Offline downloads for travel viewing',
    ],
    sortOrder: 2,
  },
  {
    id: 'prod_music_hifi_3m',
    name: 'Lossless Audio Membership',
    category: 'Music',
    description:
      'Three-month studio-grade lossless music subscription voucher with curated playlists, gapless playback, and background listening.',
    priceInr: 399,
    durationLabel: '3 Months',
    imageUrl: '/src/assets/images/product_music_pass_1798122707497.jpg',
    available: true,
    stockCount: 1,
    features: [
      'Lossless hi-fi audio bitrate',
      'Unlimited skips & offline albums',
      'Cross-device instant queue sync',
    ],
    sortOrder: 3,
  },
  {
    id: 'prod_cloud_vault_1y',
    name: 'Encrypted Cloud Vault — 2 TB',
    category: 'Storage',
    description:
      'Annual 2 TB cloud storage voucher featuring automatic mobile backups, version history, and end-to-end encrypted file sharing.',
    priceInr: 1299,
    durationLabel: '12 Months',
    imageUrl: '/src/assets/images/product_cloud_vault_1798122707968.jpg',
    available: true,
    stockCount: 1,
    features: [
      '2 TB high-speed private cloud capacity',
      '30-day deleted file recovery history',
      'Encrypted share links with expiration',
    ],
    sortOrder: 4,
  },
  {
    id: 'prod_creator_ai_suite',
    name: 'Creator Productivity Suite',
    category: 'Productivity',
    description:
      'Quarterly productivity workspace bundle with smart drafting, document conversion, and cloud collaboration across desktop and mobile.',
    priceInr: 1499,
    durationLabel: '3 Months',
    imageUrl: '/src/assets/images/product_ai_suite_1798122708840.jpg',
    available: true,
    stockCount: 0,
    features: [
      'Priority workspace processing speed',
      'Unlimited exports & project templates',
      'Direct email support coverage',
    ],
    sortOrder: 5,
  },
];

const STARTER_VOUCHERS = [
  {
    id: 'vch_demo_tg_01',
    productId: 'prod_telegram_premium_12m',
    productName: 'Telegram Premium — Annual Pass',
    code: 'FNX-DEMO-TG12-ALPHA',
    notes: 'Sample authorized voucher placeholder — replace with live distributor code.',
  },
  {
    id: 'vch_demo_tg_02',
    productId: 'prod_telegram_premium_12m',
    productName: 'Telegram Premium — Annual Pass',
    code: 'FNX-DEMO-TG12-BRAVO',
    notes: 'Sample authorized voucher placeholder — replace with live distributor code.',
  },
  {
    id: 'vch_demo_st_01',
    productId: 'prod_stream_ultra_1m',
    productName: 'Cinema 4K Streaming Pass',
    code: 'FNX-DEMO-4K01-CHARLIE',
    notes: 'Sample authorized voucher placeholder.',
  },
  {
    id: 'vch_demo_mu_01',
    productId: 'prod_music_hifi_3m',
    productName: 'Lossless Audio Membership',
    code: 'FNX-DEMO-HIFI-DELTA',
    notes: 'Sample authorized voucher placeholder.',
  },
  {
    id: 'vch_demo_cv_01',
    productId: 'prod_cloud_vault_1y',
    productName: 'Encrypted Cloud Vault — 2 TB',
    code: 'FNX-DEMO-CLD2-ECHO',
    notes: 'Sample authorized voucher placeholder.',
  },
];

export async function seedStarterCatalog(actor: {
  uid: string;
  email: string;
  role: AdminRole;
}): Promise<void> {
  try {
    for (const p of STARTER_PRODUCTS) {
      await setDoc(doc(db, 'products', p.id), {
        ...p,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const v of STARTER_VOUCHERS) {
      await setDoc(doc(db, 'vouchers', v.id), {
        ...v,
        status: 'available',
        assignedOrderId: '',
        assignedCustomerId: '',
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog(
      actor,
      'STARTER_CATALOG_LOADED',
      'catalog',
      'starter',
      'Loaded 5 starter products and 5 sample voucher records',
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'products');
  }
}
