import { DEFAULT_PRODUCTS, DEFAULT_SITE_CONTENT, isUnprovidedSampleImage } from '../data/catalog';
import { CustomGlbAsset, Product, SiteContent } from '../types';

const SITE_CONTENT_KEY = 'noorelle_site_content_v1';
const PRODUCTS_KEY = 'noorelle_products_v1';
const CURATED_V3_SEEDED_KEY = 'noorelle_curated_v3_seeded';
const LGD_PRICING_V4_KEY = 'noorelle_lgd_pricing_v4';
const LOCAL_EDITED_AT_KEY = 'noorelle_local_edited_at';
const OVERRIDE_APPLIED_AT_KEY = 'noorelle_override_applied_at';
const DB_NAME = 'noorelle_media_db';
const DB_VERSION = 1;
const STORE_MEDIA = 'media_blobs';
const STORE_GLB = 'custom_glb';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA);
      }
      if (!db.objectStoreNames.contains(STORE_GLB)) {
        db.createObjectStore(STORE_GLB);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaDataUrl(key: string, dataUrl: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    tx.objectStore(STORE_MEDIA).put(dataUrl, key);
    tx.oncomplete = () => {
      try {
        localStorage.setItem(LOCAL_EDITED_AT_KEY, String(Date.now()));
      } catch {
        // Ignore storage errors
      }
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMediaDataUrl(key: string): Promise<string | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const req = tx.objectStore(STORE_MEDIA).get(key);
      req.onsuccess = () => resolve((req.result as string) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteMediaDataUrl(key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).delete(key);
      tx.oncomplete = () => {
        try {
          localStorage.setItem(LOCAL_EDITED_AT_KEY, String(Date.now()));
        } catch {
          // Ignore storage errors
        }
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage delete errors
  }
}

export async function getAllMediaMap(): Promise<Record<string, string>> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const store = tx.objectStore(STORE_MEDIA);
      const result: Record<string, string> = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          result[String(cursor.key)] = String(cursor.value);
          cursor.continue();
        } else {
          resolve(result);
        }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
  } catch {
    return {};
  }
}

export async function clearAllMedia(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_MEDIA, STORE_GLB], 'readwrite');
      tx.objectStore(STORE_MEDIA).clear();
      tx.objectStore(STORE_GLB).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage clear errors
  }
}

export async function saveCustomGlb(asset: CustomGlbAsset): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GLB, 'readwrite');
    tx.objectStore(STORE_GLB).put(asset, 'active_custom_glb');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCustomGlb(): Promise<CustomGlbAsset | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_GLB, 'readonly');
      const req = tx.objectStore(STORE_GLB).get('active_custom_glb');
      req.onsuccess = () => resolve((req.result as CustomGlbAsset) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearCustomGlb(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_GLB, 'readwrite');
      tx.objectStore(STORE_GLB).delete('active_custom_glb');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export function loadSiteContentSync(): SiteContent {
  try {
    const raw = localStorage.getItem(SITE_CONTENT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SITE_CONTENT,
        ...parsed,
        brandIdentityTemplates:
          Array.isArray(parsed.brandIdentityTemplates) && parsed.brandIdentityTemplates.length > 0
            ? parsed.brandIdentityTemplates
            : DEFAULT_SITE_CONTENT.brandIdentityTemplates,
      };
    }
  } catch {
    // fallback
  }
  return DEFAULT_SITE_CONTENT;
}

export function saveSiteContentSync(content: SiteContent): void {
  localStorage.setItem(SITE_CONTENT_KEY, JSON.stringify(content));
  localStorage.setItem(LOCAL_EDITED_AT_KEY, String(Date.now()));
}

export function loadProductsSync(): Product[] {
  try {
    const raw = localStorage.getItem(PRODUCTS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const seeded = localStorage.getItem(CURATED_V3_SEEDED_KEY);
        const pricedV4 = localStorage.getItem(LGD_PRICING_V4_KEY);

        if (!seeded) {
          const existingById = new Map<string, Product>();
          parsed.forEach((p: Product) => existingById.set(p.id, p));

          const defaultIds = new Set(DEFAULT_PRODUCTS.map((p) => p.id));
          const customProducts = parsed
            .filter((p: Product) => !defaultIds.has(p.id))
            .map((p: Product) => {
              const hasSample = isUnprovidedSampleImage(p.imageUrl);
              return hasSample
                ? { ...p, imageUrl: '', isPublished: false }
                : p;
            });

          const curatedMerged = DEFAULT_PRODUCTS.map((def) => {
            const existing = existingById.get(def.id);
            if (!existing) return def;
            const cleanedImageUrl = isUnprovidedSampleImage(existing.imageUrl)
              ? def.imageUrl
              : existing.imageUrl;
            return {
              ...def,
              ...existing,
              priceInr: def.priceInr,
              imageUrl: cleanedImageUrl,
              imageFraming: def.imageFraming,
              visualWeight: existing.visualWeight ?? def.visualWeight,
              isPublished: cleanedImageUrl ? (existing.isPublished ?? def.isPublished) : false,
            };
          });

          const next = [...customProducts, ...curatedMerged];
          localStorage.setItem(CURATED_V3_SEEDED_KEY, '1');
          localStorage.setItem(LGD_PRICING_V4_KEY, '1');
          localStorage.setItem(PRODUCTS_KEY, JSON.stringify(next));
          return next;
        }

        if (!pricedV4) {
          const defaultPriceById = new Map(DEFAULT_PRODUCTS.map((d) => [d.id, d.priceInr]));
          const updated = parsed.map((p: Product) => {
            const realisticPrice = defaultPriceById.get(p.id);
            return realisticPrice !== undefined ? { ...p, priceInr: realisticPrice } : p;
          });
          localStorage.setItem(LGD_PRICING_V4_KEY, '1');
          localStorage.setItem(PRODUCTS_KEY, JSON.stringify(updated));
          return updated;
        }

        return parsed;
      }
    } else {
      localStorage.setItem(CURATED_V3_SEEDED_KEY, '1');
      localStorage.setItem(LGD_PRICING_V4_KEY, '1');
    }
  } catch {
    // fallback
  }
  return DEFAULT_PRODUCTS;
}

export function saveProductsSync(products: Product[]): void {
  localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products));
  localStorage.setItem(LOCAL_EDITED_AT_KEY, String(Date.now()));
}

export function shouldApplyPublishedOverride(
  overrideExportedAt: string | undefined,
  _existingMediaCount: number
): boolean {
  try {
    const localEditedAt = localStorage.getItem(LOCAL_EDITED_AT_KEY);

    if (localEditedAt && overrideExportedAt) {
      const localMs = Number(localEditedAt);
      const overrideMs = Date.parse(overrideExportedAt);
      if (!Number.isNaN(localMs) && !Number.isNaN(overrideMs) && localMs > overrideMs) {
        return false;
      }
    }

    return true;
  } catch {
    return true;
  }
}

export function markPublishedOverrideApplied(exportedAt?: string): void {
  try {
    localStorage.setItem(OVERRIDE_APPLIED_AT_KEY, exportedAt || String(Date.now()));
  } catch {
    // Ignore storage errors
  }
}

export async function persistPublishedOverride(override: {
  exportedAt?: string;
  siteContent?: SiteContent;
  products?: Product[];
  mediaMap?: Record<string, string>;
}): Promise<void> {
  try {
    if (override.siteContent) {
      localStorage.setItem(SITE_CONTENT_KEY, JSON.stringify(override.siteContent));
    }
    if (Array.isArray(override.products) && override.products.length > 0) {
      localStorage.setItem(CURATED_V3_SEEDED_KEY, '1');
      localStorage.setItem(LGD_PRICING_V4_KEY, '1');
      localStorage.setItem(PRODUCTS_KEY, JSON.stringify(override.products));
    }
    if (override.mediaMap && typeof override.mediaMap === 'object') {
      const entries = Object.entries(override.mediaMap);
      if (entries.length > 0) {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_MEDIA, 'readwrite');
          const store = tx.objectStore(STORE_MEDIA);
          for (const [key, value] of entries) {
            if (typeof value === 'string' && value.length > 0) {
              store.put(value, key);
            }
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
    }
    markPublishedOverrideApplied(override.exportedAt);
  } catch {
    // Ignore storage errors; React state is already hydrated
  }
}

export async function resetAllStoreData(): Promise<{ content: SiteContent; products: Product[] }> {
  localStorage.removeItem(SITE_CONTENT_KEY);
  localStorage.removeItem(PRODUCTS_KEY);
  localStorage.removeItem(LOCAL_EDITED_AT_KEY);
  localStorage.removeItem(OVERRIDE_APPLIED_AT_KEY);
  localStorage.setItem(CURATED_V3_SEEDED_KEY, '1');
  localStorage.setItem(LGD_PRICING_V4_KEY, '1');
  await clearAllMedia();
  return {
    content: DEFAULT_SITE_CONTENT,
    products: DEFAULT_PRODUCTS,
  };
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
