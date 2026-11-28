import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  GripVertical,
  ImagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BAND_STYLES,
  CARAT_WEIGHTS,
  DIAMOND_SHAPES,
  METAL_TYPES,
  curateEditorialOrder,
  formatInr,
  hasUserSuppliedImage,
  isProductPublished,
  isUnprovidedSampleImage,
} from '../data/catalog';
import {
  BandStyle,
  CaratWeight,
  CustomGlbAsset,
  DiamondShape,
  MetalType,
  Product,
  ProductCategory,
  RingConfig,
  SiteContent,
} from '../types';
import { fileToDataUrl, getAllMediaMap } from '../utils/mediaStore';
import { ResilientImage } from './ResilientImage';

interface AdminStudioProps {
  siteContent: SiteContent;
  products: Product[];
  mediaMap: Record<string, string>;
  uploadedAdminGlb: CustomGlbAsset | null;
  onUpdateSiteContent: (next: SiteContent) => void;
  onUpdateProducts: (next: Product[]) => void;
  onSaveMediaImage: (key: string, dataUrl: string) => Promise<void>;
  onDeleteMediaImage: (key: string) => Promise<void>;
  onUploadAdminGlb: (asset: CustomGlbAsset) => Promise<void>;
  onClearAdminGlb: () => Promise<void>;
  onResetAll: () => Promise<void>;
}

const PRODUCT_CATEGORIES: ProductCategory[] = ['Rings', 'Earrings', 'Necklaces', 'Bracelets'];
const CUSTOM_COLLECTION_SENTINEL = '__custom_collection__';

interface AdditionalImageDraft {
  key: string;
  dataUrl: string;
  isNew?: boolean;
}

interface ProductFormState {
  mode: 'add' | 'edit';
  editingId: string | null;
  name: string;
  category: ProductCategory;
  collectionChoice: string;
  customCollection: string;
  priceInr: string;
  description: string;
  craftDetails: string;
  certification: string;
  diamondDetails: string;
  availableMetals: MetalType[];
  isAvailable: boolean;
  isPublished: boolean;
  availability: string;
  imageFraming: 'editorial' | 'studio';
  visualWeight: 'statement' | 'balanced' | 'delicate';
  // Main image: empty on add so nothing is auto-selected or auto-generated
  mainImageDataUrl: string | null;
  mainImageFallbackUrl: string;
  removeMainImage: boolean;
  additionalImages: AdditionalImageDraft[];
  removedExistingKeys: string[];
  enableRingPreset: boolean;
  ringPreset: RingConfig;
}

function createEmptyProductForm(defaultCollection: string): ProductFormState {
  return {
    mode: 'add',
    editingId: null,
    name: '',
    category: 'Rings',
    collectionChoice: defaultCollection,
    customCollection: '',
    priceInr: '',
    description: '',
    craftDetails: '',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '',
    availableMetals: ['Yellow Gold', 'White Gold', 'Rose Gold'],
    isAvailable: true,
    isPublished: false,
    availability: 'In Atelier · Ready to Ship',
    imageFraming: 'studio',
    visualWeight: 'balanced',
    mainImageDataUrl: null,
    mainImageFallbackUrl: '',
    removeMainImage: false,
    additionalImages: [],
    removedExistingKeys: [],
    enableRingPreset: false,
    ringPreset: {
      shape: 'Round',
      carat: 1,
      metal: 'Yellow Gold',
      band: 'Classic',
      ringSize: 14,
    },
  };
}

function createEditProductForm(
  product: Product,
  mediaMap: Record<string, string>
): ProductFormState {
  const existingMainData = mediaMap[`product_${product.id}`] || null;
  const cleanFallbackUrl = isUnprovidedSampleImage(product.imageUrl) ? '' : product.imageUrl || '';
  const hasPhoto = Boolean(existingMainData || cleanFallbackUrl);
  const additionalImages: AdditionalImageDraft[] = (product.additionalImageKeys || [])
    .map((key) => ({
      key,
      dataUrl: mediaMap[key] || '',
      isNew: false,
    }))
    .filter((item) => Boolean(item.dataUrl));

  return {
    mode: 'edit',
    editingId: product.id,
    name: product.name,
    category: product.category,
    collectionChoice: product.collection || CUSTOM_COLLECTION_SENTINEL,
    customCollection: product.collection || '',
    priceInr: String(product.priceInr),
    description: product.description,
    craftDetails: product.craftDetails,
    certification: product.certification,
    diamondDetails: product.diamondDetails || '',
    availableMetals:
      product.availableMetals && product.availableMetals.length > 0
        ? product.availableMetals
        : ['Yellow Gold'],
    isAvailable: product.isAvailable !== false,
    isPublished: hasPhoto ? product.isPublished !== false : false,
    availability: product.availability || 'In Atelier · Ready to Ship',
    imageFraming: 'studio',
    visualWeight: product.visualWeight ?? 'balanced',
    mainImageDataUrl: existingMainData,
    mainImageFallbackUrl: cleanFallbackUrl,
    removeMainImage: false,
    additionalImages,
    removedExistingKeys: [],
    enableRingPreset: Boolean(product.defaultRingConfig),
    ringPreset: product.defaultRingConfig || {
      shape: 'Round',
      carat: 1,
      metal: 'Yellow Gold',
      band: 'Classic',
      ringSize: 14,
    },
  };
}

export const AdminStudio: React.FC<AdminStudioProps> = ({
  siteContent,
  products,
  mediaMap,
  uploadedAdminGlb,
  onUpdateSiteContent,
  onUpdateProducts,
  onSaveMediaImage,
  onDeleteMediaImage,
  onUploadAdminGlb,
  onClearAdminGlb,
  onResetAll,
}) => {
  const [contentDraft, setContentDraft] = useState<SiteContent>(siteContent);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Catalog filter & search inside Admin Studio
  const [searchQuery, setSearchQuery] = useState('');
  const [adminCategoryFilter, setAdminCategoryFilter] = useState<'All' | ProductCategory>('All');
  const [adminCollectionFilter, setAdminCollectionFilter] = useState<string>('All');
  const [adminStatusFilter, setAdminStatusFilter] = useState<'all' | 'published' | 'draft'>('all');

  // Product Add / Edit modal state
  const [productForm, setProductForm] = useState<ProductFormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [draggedProductId, setDraggedProductId] = useState<string | null>(null);

  const glbInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setContentDraft(siteContent);
  }, [siteContent]);

  const existingCollections = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.collection?.trim()) set.add(p.collection.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const publishedCount = useMemo(
    () => products.filter((p) => isProductPublished(p, mediaMap)).length,
    [products, mediaMap]
  );

  const draftCount = products.length - publishedCount;

  const filteredAdminProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const published = isProductPublished(p, mediaMap);
      if (adminStatusFilter === 'published' && !published) return false;
      if (adminStatusFilter === 'draft' && published) return false;
      if (adminCategoryFilter !== 'All' && p.category !== adminCategoryFilter) return false;
      if (adminCollectionFilter !== 'All' && p.collection !== adminCollectionFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.collection.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [
    products,
    mediaMap,
    searchQuery,
    adminStatusFilter,
    adminCategoryFilter,
    adminCollectionFilter,
  ]);

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2800);
  };

  const handleSaveSiteCopy = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSiteContent(contentDraft);
    flashNotice('Brand copy updated across storefront.');
  };

  const handleImageUpload = async (key: string, file?: File) => {
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    await onSaveMediaImage(key, dataUrl);
    flashNotice('Image uploaded and persisted locally.');
  };

  const handleGlbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    await onUploadAdminGlb({
      name: file.name,
      buffer,
      uploadedAt: Date.now(),
    });
    flashNotice(`3D model "${file.name}" ready for AR Atelier.`);
  };

  const openAddProductModal = () => {
    setFormError(null);
    const defaultCol = existingCollections[0] || CUSTOM_COLLECTION_SENTINEL;
    setProductForm(createEmptyProductForm(defaultCol));
  };

  const openEditProductModal = (product: Product) => {
    setFormError(null);
    setProductForm(createEditProductForm(product, mediaMap));
  };

  const handleMainImageSelectInForm = async (file?: File) => {
    if (!file || !productForm) return;
    const dataUrl = await fileToDataUrl(file);
    setProductForm((prev) =>
      prev
        ? {
            ...prev,
            mainImageDataUrl: dataUrl,
            removeMainImage: false,
            isPublished: true,
          }
        : null
    );
  };

  const handleAdditionalImagesSelectInForm = async (files: FileList | null) => {
    if (!files || files.length === 0 || !productForm) return;
    const fileArray = Array.from(files);
    const converted = await Promise.all(
      fileArray.map(async (f, idx) => ({
        key: `temp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        dataUrl: await fileToDataUrl(f),
        isNew: true,
      }))
    );
    setProductForm((prev) =>
      prev
        ? {
            ...prev,
            additionalImages: [...prev.additionalImages, ...converted],
          }
        : null
    );
  };

  const handleRemoveAdditionalImageInForm = (targetKey: string) => {
    setProductForm((prev) => {
      if (!prev) return null;
      const target = prev.additionalImages.find((img) => img.key === targetKey);
      const nextRemoved =
        target && !target.isNew
          ? [...prev.removedExistingKeys, target.key]
          : prev.removedExistingKeys;
      return {
        ...prev,
        additionalImages: prev.additionalImages.filter((img) => img.key !== targetKey),
        removedExistingKeys: nextRemoved,
      };
    });
  };

  const handleToggleMetalInForm = (metal: MetalType) => {
    setProductForm((prev) => {
      if (!prev) return null;
      const exists = prev.availableMetals.includes(metal);
      const nextMetals = exists
        ? prev.availableMetals.filter((m) => m !== metal)
        : [...prev.availableMetals, metal];
      return { ...prev, availableMetals: nextMetals };
    });
  };

  const handleSaveProductForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm) return;

    const trimmedName = productForm.name.trim();
    if (!trimmedName) {
      setFormError('Please enter a product name.');
      return;
    }

    const parsedPrice = Number(productForm.priceInr);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('Please enter a valid price in INR.');
      return;
    }

    const resolvedCollection =
      productForm.collectionChoice === CUSTOM_COLLECTION_SENTINEL
        ? productForm.customCollection.trim()
        : productForm.collectionChoice.trim();
    if (!resolvedCollection) {
      setFormError('Please select or enter a collection name.');
      return;
    }

    setIsSavingProduct(true);
    setFormError(null);

    try {
      const productId =
        productForm.mode === 'edit' && productForm.editingId
          ? productForm.editingId
          : `nr-custom-${Date.now()}`;

      // Handle main product image
      const mainKey = `product_${productId}`;
      if (productForm.removeMainImage) {
        await onDeleteMediaImage(mainKey);
      } else if (productForm.mainImageDataUrl) {
        await onSaveMediaImage(mainKey, productForm.mainImageDataUrl);
      }

      // Clean up any removed existing additional images
      for (const oldKey of productForm.removedExistingKeys) {
        await onDeleteMediaImage(oldKey);
      }

      // Save newly uploaded additional images with stable IndexedDB keys
      const finalAdditionalKeys: string[] = [];
      for (let i = 0; i < productForm.additionalImages.length; i++) {
        const img = productForm.additionalImages[i];
        if (img.isNew) {
          const persistedKey = `product_${productId}_extra_${Date.now()}_${i}`;
          await onSaveMediaImage(persistedKey, img.dataUrl);
          finalAdditionalKeys.push(persistedKey);
        } else {
          finalAdditionalKeys.push(img.key);
        }
      }

      const cleanFallback =
        productForm.removeMainImage || isUnprovidedSampleImage(productForm.mainImageFallbackUrl)
          ? ''
          : productForm.mainImageFallbackUrl;
      const hasAnySuppliedImage = Boolean(
        (!productForm.removeMainImage && productForm.mainImageDataUrl) || cleanFallback
      );
      const finalPublished = hasAnySuppliedImage && productForm.isPublished;

      const nextProduct: Product = {
        id: productId,
        name: trimmedName,
        collection: resolvedCollection,
        category: productForm.category,
        priceInr: Math.round(parsedPrice),
        description: productForm.description.trim(),
        craftDetails: productForm.craftDetails.trim() || 'Handcrafted Fine Jewellery',
        certification: productForm.certification.trim(),
        diamondDetails: productForm.diamondDetails.trim() || undefined,
        availableMetals: productForm.availableMetals,
        imageUrl: cleanFallback,
        imageFraming: 'studio',
        visualWeight: productForm.visualWeight,
        additionalImageKeys: finalAdditionalKeys,
        isAvailable: productForm.isAvailable,
        isPublished: finalPublished,
        availability:
          productForm.availability.trim() ||
          (productForm.isAvailable ? 'In Atelier · Ready to Ship' : 'Currently Unavailable'),
        defaultRingConfig:
          productForm.category === 'Rings' && productForm.enableRingPreset
            ? productForm.ringPreset
            : undefined,
      };

      if (productForm.mode === 'edit') {
        onUpdateProducts(products.map((p) => (p.id === productId ? nextProduct : p)));
        flashNotice(
          finalPublished
            ? `Updated and published "${nextProduct.name}".`
            : `Saved "${nextProduct.name}" as Draft (upload a photograph to publish).`
        );
      } else {
        onUpdateProducts([nextProduct, ...products]);
        flashNotice(
          finalPublished
            ? `Added "${nextProduct.name}" to ${nextProduct.collection}.`
            : `Saved "${nextProduct.name}" as Draft until you upload a photograph.`
        );
      }

      setProductForm(null);
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    onUpdateProducts(products.filter((p) => p.id !== target.id));
    await onDeleteMediaImage(`product_${target.id}`);
    if (target.additionalImageKeys && target.additionalImageKeys.length > 0) {
      await Promise.all(target.additionalImageKeys.map((k) => onDeleteMediaImage(k)));
    }
    flashNotice(`Deleted "${target.name}" from catalog.`);
  };

  const handleQuickToggleAvailability = (product: Product) => {
    const nextAvailable = product.isAvailable === false;
    const updated = products.map((p) =>
      p.id === product.id
        ? {
            ...p,
            isAvailable: nextAvailable,
            availability: nextAvailable
              ? p.availability === 'Currently Unavailable'
                ? 'In Atelier · Ready to Ship'
                : p.availability
              : p.availability,
          }
        : p
    );
    onUpdateProducts(updated);
    flashNotice(
      nextAvailable
        ? `"${product.name}" marked as available.`
        : `"${product.name}" marked as unavailable.`
    );
  };

  const handleQuickTogglePublish = (product: Product) => {
    const hasPhoto = hasUserSuppliedImage(product, mediaMap);
    if (!hasPhoto) {
      setFormError('Upload a photograph from your device to publish this piece.');
      setProductForm(createEditProductForm(product, mediaMap));
      return;
    }
    const nextPublished = product.isPublished === false;
    const updated = products.map((p) =>
      p.id === product.id ? { ...p, isPublished: nextPublished } : p
    );
    onUpdateProducts(updated);
    flashNotice(
      nextPublished
        ? `Published "${product.name}" to storefront.`
        : `Moved "${product.name}" to Drafts.`
    );
  };

  const handleMoveProduct = (productId: string, direction: -1 | 1) => {
    const idx = products.findIndex((p) => p.id === productId);
    if (idx < 0) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= products.length) return;
    const next = [...products];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    onUpdateProducts(next);
  };

  const handleDropOnProduct = (targetId: string) => {
    if (!draggedProductId || draggedProductId === targetId) {
      setDraggedProductId(null);
      return;
    }
    const fromIdx = products.findIndex((p) => p.id === draggedProductId);
    const toIdx = products.findIndex((p) => p.id === targetId);
    setDraggedProductId(null);
    if (fromIdx < 0 || toIdx < 0) return;

    const next = [...products];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onUpdateProducts(next);
    flashNotice(`Reordered "${moved.name}" to position #${toIdx + 1}.`);
  };

  const handleCurateVisualRhythm = () => {
    const curated = curateEditorialOrder(products);
    onUpdateProducts(curated);
    flashNotice('Curated editorial visual rhythm across homepage & collections.');
  };

  const handleExportJson = () => {
    const payload = {
      siteContent,
      products,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'noorelle-atelier-config.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportLiveSite = async () => {
    const latestMedia = await getAllMediaMap();
    const mergedMedia = { ...mediaMap, ...latestMedia };
    const payload = {
      exportedAt: new Date().toISOString(),
      siteContent,
      products,
      mediaMap: mergedMedia,
    };
    const json = JSON.stringify(payload);
    const blob = new Blob([json], { type: 'application/json' });
    const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'studio-overrides.json';
    a.click();
    URL.revokeObjectURL(url);
    flashNotice(`Downloaded studio-overrides.json (${sizeMb} MB) — upload to public/ on GitHub.`);
  };

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-8 lg:px-12">
      {/* Header */}
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[#3F2622]/15 pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#3F2622]/70 uppercase">
            Local Media & Catalog CMS · Zero-Cost Persistence
          </p>
          <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-[#1E1513] sm:text-4xl lg:text-5xl">
            Atelier Admin Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 bg-[#23533A] px-3 py-2 text-xs font-medium text-white">
              <Check className="h-3.5 w-3.5" />
              {savedNotice}
            </span>
          )}
          <button
            onClick={handleExportLiveSite}
            className="inline-flex items-center gap-1.5 bg-[#3F2622] px-3.5 py-2 text-xs font-medium text-[#FAF8F6] transition-colors hover:bg-[#2A1916]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Live Site File
          </button>
          <button
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 border border-[#3F2622]/30 bg-white px-3.5 py-2 text-xs font-medium text-[#3F2622] hover:border-[#3F2622]"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            onClick={async () => {
              await onResetAll();
              flashNotice('Restored default NOORELLE campaign & catalog.');
            }}
            className="inline-flex items-center gap-1.5 border border-[#7A1F28]/35 bg-white px-3.5 py-2 text-xs font-medium text-[#7A1F28] transition-colors hover:bg-[#7A1F28] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
        </div>
      </div>

      {/* Brand Identity Page (1): Logo, Brand Details & Visual Identity Templates */}
      <div className="mb-10 border border-[#3F2622]/15 bg-white p-6 sm:p-8">
        <div className="border-b border-[#3F2622]/10 pb-4">
          <h2 className="font-serif text-2xl font-medium text-[#1E1513]">
            Brand Page (1) · Logo & Visual Identity Templates
          </h2>
          <p className="mt-1 text-xs text-[#3F2622]/70">
            Replace the opening brand logo or any of the 3 visual identity image templates. All
            uploads persist locally in IndexedDB.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand Logo Slot */}
          <div className="flex flex-col justify-between border border-[#3F2622]/15 bg-[#FAF8F6] p-3">
            <div>
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#3A2420] p-3">
                <ResilientImage
                  src={mediaMap['brand_logo'] || siteContent.brandLogoUrl}
                  alt="NOORELLE Brand Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <p className="mt-3 text-xs font-semibold text-[#1E1513]">Brand Logo</p>
              <p className="mt-0.5 text-[11px] text-[#3F2622]/70">
                Displayed beside brand details on Page 1.
              </p>
            </div>
            <label className="mt-3 inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#3F2622]/30 bg-white px-3 py-2 text-xs font-medium text-[#3F2622] hover:bg-[#EBC9BA]/35">
              <ImagePlus className="h-3.5 w-3.5" />
              Replace Logo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImageUpload('brand_logo', e.target.files?.[0])}
              />
            </label>
          </div>

          {/* 3 Visual Identity Image Templates */}
          {siteContent.brandIdentityTemplates.map((tpl, idx) => {
            const imgSrc = mediaMap[tpl.id] || tpl.imageUrl;
            return (
              <div
                key={tpl.id}
                className="flex flex-col justify-between border border-[#3F2622]/15 bg-[#FAF8F6] p-3"
              >
                <div>
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#181210]">
                    <ResilientImage
                      src={imgSrc}
                      alt={tpl.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <input
                    type="text"
                    value={tpl.title}
                    onChange={(e) => {
                      const nextTemplates = siteContent.brandIdentityTemplates.map((item, i) =>
                        i === idx ? { ...item, title: e.target.value } : item
                      );
                      const updated = { ...siteContent, brandIdentityTemplates: nextTemplates };
                      setContentDraft(updated);
                      onUpdateSiteContent(updated);
                    }}
                    className="mt-3 w-full border border-[#3F2622]/15 bg-white px-2.5 py-1 text-xs font-semibold text-[#1E1513]"
                  />
                  <input
                    type="text"
                    value={tpl.caption}
                    onChange={(e) => {
                      const nextTemplates = siteContent.brandIdentityTemplates.map((item, i) =>
                        i === idx ? { ...item, caption: e.target.value } : item
                      );
                      const updated = { ...siteContent, brandIdentityTemplates: nextTemplates };
                      setContentDraft(updated);
                      onUpdateSiteContent(updated);
                    }}
                    className="mt-1.5 w-full border border-[#3F2622]/15 bg-white px-2.5 py-1 text-[11px] text-[#3F2622]/85"
                  />
                </div>
                <label className="mt-3 inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#3F2622]/30 bg-white px-3 py-2 text-xs font-medium text-[#3F2622] hover:bg-[#EBC9BA]/35">
                  <ImagePlus className="h-3.5 w-3.5" />
                  Replace Template {idx + 1}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageUpload(tpl.id, e.target.files?.[0])}
                  />
                </label>
              </div>
            );
          })}
        </div>
      </div>

      {/* Campaign Copy & Editorial Photography */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSaveSiteCopy}
          className="space-y-5 border border-[#3F2622]/15 bg-white p-6 lg:col-span-6"
        >
          <h2 className="font-serif text-2xl font-medium text-[#1E1513]">
            Brand Details & Editorial Copy
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/70">
                Brand Tagline
              </label>
              <input
                type="text"
                value={contentDraft.tagline}
                onChange={(e) => setContentDraft({ ...contentDraft, tagline: e.target.value })}
                className="mt-1.5 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513]"
              />
            </div>
            <div>
              <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/70">
                Brand Category
              </label>
              <input
                type="text"
                value={contentDraft.brandCategory}
                onChange={(e) =>
                  setContentDraft({ ...contentDraft, brandCategory: e.target.value })
                }
                className="mt-1.5 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/70">
              Brand Overview (Page 1)
            </label>
            <textarea
              rows={3}
              value={contentDraft.brandOverview}
              onChange={(e) => setContentDraft({ ...contentDraft, brandOverview: e.target.value })}
              className="mt-1.5 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513]"
            />
          </div>

          <div>
            <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/70">
              Brand Positioning Line
            </label>
            <input
              type="text"
              value={contentDraft.brandPositioning}
              onChange={(e) =>
                setContentDraft({ ...contentDraft, brandPositioning: e.target.value })
              }
              className="mt-1.5 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513]"
            />
          </div>

          <div>
            <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/70">
              Hero Headline
            </label>
            <input
              type="text"
              value={contentDraft.heroHeadline}
              onChange={(e) => setContentDraft({ ...contentDraft, heroHeadline: e.target.value })}
              className="mt-1.5 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513]"
            />
          </div>

          <div>
            <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/70">
              Hero Subheadline
            </label>
            <textarea
              rows={2}
              value={contentDraft.heroSubheadline}
              onChange={(e) =>
                setContentDraft({ ...contentDraft, heroSubheadline: e.target.value })
              }
              className="mt-1.5 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513]"
            />
          </div>

          <div>
            <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/70">
              Craftsmanship Story Title
            </label>
            <input
              type="text"
              value={contentDraft.atelierTitle}
              onChange={(e) => setContentDraft({ ...contentDraft, atelierTitle: e.target.value })}
              className="mt-1.5 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513]"
            />
          </div>

          <div>
            <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/70">
              Craftsmanship Story Body
            </label>
            <textarea
              rows={2}
              value={contentDraft.atelierBody}
              onChange={(e) => setContentDraft({ ...contentDraft, atelierBody: e.target.value })}
              className="mt-1.5 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513]"
            />
          </div>

          <button
            type="submit"
            className="bg-[#3F2622] px-5 py-2.5 text-sm font-medium text-[#FAF8F6] hover:bg-[#2A1916]"
          >
            Save Brand & Editorial Copy
          </button>
        </form>

        {/* Campaign Image Slots + AR .GLB Asset */}
        <div className="space-y-6 lg:col-span-6">
          <div className="border border-[#3F2622]/15 bg-white p-6">
            <h2 className="font-serif text-2xl font-medium text-[#1E1513]">
              Campaign Photography Slots
            </h2>
            <p className="mt-1 text-xs text-[#3F2622]/70">
              Uploaded images are stored locally in browser IndexedDB so changes persist across
              reloads during demonstrations.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                { key: 'hero_banner', label: 'Hero Campaign Banner', fallback: siteContent.heroImageUrl },
                { key: 'atelier_story', label: 'Atelier Craft Feature', fallback: siteContent.atelierImageUrl },
              ].map((slot) => {
                const src = mediaMap[slot.key] || slot.fallback;
                return (
                  <div key={slot.key} className="border border-[#3F2622]/15 bg-[#FAF8F6] p-3">
                    <div className="aspect-[16/10] w-full overflow-hidden bg-[#181210]">
                      <ResilientImage
                        src={src}
                        alt={slot.label}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium text-[#1E1513]">
                        {slot.label}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1 border border-[#3F2622]/30 bg-white px-2.5 py-1.5 text-xs font-medium text-[#3F2622] whitespace-nowrap hover:bg-[#EBC9BA]/35">
                        <ImagePlus className="h-3.5 w-3.5" />
                        Replace
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleImageUpload(slot.key, e.target.files?.[0])}
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3D GLTF Model Override for AR */}
          <div className="border border-[#3F2622]/15 bg-white p-6">
            <h2 className="font-serif text-2xl font-medium text-[#1E1513]">
              AR 3D Ring Asset (.GLB)
            </h2>
            <p className="mt-1 text-xs text-[#3F2622]/70">
              By default, NOORELLE exports your Design Your Own Ring model via GLTFExporter. You
              can also upload a custom .glb ring file for GLTFLoader testing.
            </p>
            <input
              ref={glbInputRef}
              type="file"
              accept=".glb,.gltf"
              onChange={handleGlbUpload}
              className="hidden"
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-[#3F2622]/15 bg-[#FAF8F6] p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#1E1513]">
                  {uploadedAdminGlb
                    ? `Active Override: ${uploadedAdminGlb.name}`
                    : 'Active Source: Live 3D Customizer GLB'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => glbInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 bg-[#3F2622] px-3.5 py-2 text-xs font-medium text-[#FAF8F6] hover:bg-[#2A1916]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload .GLB
                </button>
                {uploadedAdminGlb && (
                  <button
                    onClick={onClearAdminGlb}
                    className="border border-[#7A1F28]/40 px-3 py-2 text-xs font-medium text-[#7A1F28] hover:bg-[#7A1F28] hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Complete Product Catalogue Management */}
      <div className="mt-10 border border-[#3F2622]/15 bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#3F2622]/10 pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-medium tracking-[0.18em] text-[#3F2622]/65 uppercase">
              {publishedCount} Published · {draftCount} {draftCount === 1 ? 'Draft' : 'Drafts'} ·{' '}
              {existingCollections.length}{' '}
              {existingCollections.length === 1 ? 'Collection' : 'Collections'}
            </p>
            <h2 className="mt-1 font-serif text-2xl font-medium text-[#1E1513]">
              Product Catalogue & Collection Management
            </h2>
            <p className="mt-1 text-xs text-[#3F2622]/70">
              Only products with your uploaded photographs are published to Collections and the
              homepage. Pieces without a supplied photograph remain saved here as Drafts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCurateVisualRhythm}
              disabled={products.length < 3}
              className="inline-flex items-center gap-1.5 border border-[#3F2622]/30 bg-white px-4 py-2.5 text-xs font-medium text-[#3F2622] transition-colors hover:border-[#3F2622] hover:bg-[#EBC9BA]/30 disabled:opacity-45 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Curate Visual Rhythm
            </button>

            <button
              type="button"
              onClick={openAddProductModal}
              className="inline-flex items-center gap-2 bg-[#3F2622] px-5 py-2.5 text-xs font-medium tracking-wide text-[#FAF8F6] transition-colors hover:bg-[#2A1916] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add New Product
            </button>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="mt-5 flex flex-col gap-3 border-b border-[#3F2622]/10 pb-5 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#3F2622]/50" />
            <input
              type="text"
              placeholder="Search by product name, collection, or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full border border-[#3F2622]/20 bg-[#FAF8F6] py-2 pr-3 pl-8 text-xs text-[#1E1513] placeholder:text-[#3F2622]/45"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by publish status"
              value={adminStatusFilter}
              onChange={(e) =>
                setAdminStatusFilter(e.target.value as 'all' | 'published' | 'draft')
              }
              className="border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-xs text-[#1E1513]"
            >
              <option value="all">All Statuses ({products.length})</option>
              <option value="published">Published ({publishedCount})</option>
              <option value="draft">Drafts ({draftCount})</option>
            </select>

            <select
              aria-label="Filter by category"
              value={adminCategoryFilter}
              onChange={(e) =>
                setAdminCategoryFilter(e.target.value as 'All' | ProductCategory)
              }
              className="border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-xs text-[#1E1513]"
            >
              <option value="All">All Categories</option>
              {PRODUCT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by collection"
              value={adminCollectionFilter}
              onChange={(e) => setAdminCollectionFilter(e.target.value)}
              className="border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-xs text-[#1E1513]"
            >
              <option value="All">All Collections</option>
              {existingCollections.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="mt-3 text-[11px] text-[#3F2622]/65">
          Drag rows or use the arrows to manually curate display order. The top 3 published pieces
          appear as Signature Creations on the homepage.
        </p>

        {/* Product List */}
        {filteredAdminProducts.length === 0 ? (
          <div className="mt-4 border border-dashed border-[#3F2622]/20 bg-[#FAF8F6] p-10 text-center">
            <p className="font-serif text-xl text-[#1E1513]">
              {products.length === 0
                ? 'Your catalog is currently empty.'
                : 'No products match the active filter.'}
            </p>
            <p className="mt-1.5 text-xs text-[#3F2622]/70">
              {products.length === 0
                ? 'Click "Add New Product" to create your first custom jewellery piece.'
                : 'Clear the search or collection filters, or add a new product.'}
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {filteredAdminProducts.map((product) => {
              const hasPhoto = hasUserSuppliedImage(product, mediaMap);
              const published = isProductPublished(product, mediaMap);
              const mainSrc =
                mediaMap[`product_${product.id}`] ||
                (isUnprovidedSampleImage(product.imageUrl) ? '' : product.imageUrl);
              const extraCount = (product.additionalImageKeys || []).filter((k) =>
                Boolean(mediaMap[k])
              ).length;
              const available = product.isAvailable !== false;
              const globalIndex = products.findIndex((p) => p.id === product.id);
              const publishedRank = published
                ? products
                    .filter((p) => isProductPublished(p, mediaMap))
                    .findIndex((p) => p.id === product.id)
                : -1;
              const isFirst = globalIndex === 0;
              const isLast = globalIndex === products.length - 1;

              return (
                <div
                  key={product.id}
                  draggable
                  onDragStart={() => setDraggedProductId(product.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnProduct(product.id)}
                  onDragEnd={() => setDraggedProductId(null)}
                  className={`flex flex-col justify-between gap-4 border p-4 transition-colors md:flex-row md:items-center ${
                    draggedProductId === product.id
                      ? 'border-[#3F2622] bg-[#EBC9BA]/20 opacity-75'
                      : published
                        ? 'border-[#3F2622]/15 bg-[#FAF8F6]'
                        : 'border-dashed border-[#3F2622]/25 bg-[#FAF8F6]/70'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {/* Reorder Controls */}
                    <div className="flex shrink-0 flex-col items-center justify-center gap-0.5 pt-0.5 text-[#3F2622]/55">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => handleMoveProduct(product.id, -1)}
                        aria-label={`Move ${product.name} up`}
                        className="p-0.5 hover:text-[#1E1513] disabled:opacity-25"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <span
                        title="Drag to reorder"
                        className="cursor-grab text-[#3F2622]/45 active:cursor-grabbing"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </span>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => handleMoveProduct(product.id, 1)}
                        aria-label={`Move ${product.name} down`}
                        className="p-0.5 hover:text-[#1E1513] disabled:opacity-25"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="relative flex aspect-square h-20 w-20 shrink-0 items-center justify-center overflow-hidden border border-[#3F2622]/15 bg-white p-1.5">
                      {hasPhoto ? (
                        <ResilientImage
                          src={mainSrc}
                          alt={product.name}
                          fallbackTitle={product.name}
                          className={`h-full w-full object-contain ${
                            available && published ? '' : 'opacity-60'
                          }`}
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-center text-[#3F2622]/45">
                          <ImagePlus className="h-5 w-5" />
                          <span className="mt-1 text-[9px] font-medium uppercase tracking-wider">
                            Draft
                          </span>
                        </div>
                      )}
                      {extraCount > 0 && (
                        <span className="absolute right-1 bottom-1 bg-[#3F2622]/85 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
                          +{extraCount}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#3F2622]/70">
                        <span className="font-semibold text-[#1E1513] tabular-nums">
                          #{globalIndex + 1}
                          {publishedRank >= 0 && publishedRank < 3 ? ' · Homepage Featured' : ''}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            published
                              ? 'font-semibold text-[#23533A]'
                              : 'font-semibold text-[#7A1F28]'
                          }
                        >
                          {published
                            ? 'Published'
                            : hasPhoto
                              ? 'Draft (Hidden)'
                              : 'Draft · Upload Photo to Publish'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium uppercase tracking-[0.12em] text-[#3F2622]">
                          {product.collection}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{product.category}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            available
                              ? 'font-medium text-[#3F2622]/80'
                              : 'font-semibold text-[#7A1F28]'
                          }
                        >
                          {available ? product.availability : 'Unavailable'}
                        </span>
                      </div>

                      <h3 className="mt-1 font-serif text-xl font-medium text-[#1E1513]">
                        {product.name}
                      </h3>

                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#3F2622]/80">
                        {product.description || 'No description added.'}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#3F2622]/70">
                        <span className="font-semibold text-[#1E1513] tabular-nums">
                          {formatInr(product.priceInr)}
                        </span>
                        {product.availableMetals && product.availableMetals.length > 0 && (
                          <span>Metals: {product.availableMetals.join(', ')}</span>
                        )}
                        {product.diamondDetails && (
                          <span className="truncate max-w-md">
                            Diamond: {product.diamondDetails}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickTogglePublish(product)}
                      className={`border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        published
                          ? 'border-[#3F2622]/25 bg-white text-[#3F2622] hover:border-[#3F2622]'
                          : hasPhoto
                            ? 'border-[#23533A]/45 bg-white text-[#23533A] hover:bg-[#23533A] hover:text-white'
                            : 'border-[#7A1F28]/35 bg-white text-[#7A1F28] hover:bg-[#7A1F28] hover:text-white'
                      }`}
                    >
                      {published
                        ? 'Move to Draft'
                        : hasPhoto
                          ? 'Publish'
                          : 'Upload Photo'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQuickToggleAvailability(product)}
                      className={`border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        available
                          ? 'border-[#3F2622]/25 bg-white text-[#3F2622] hover:border-[#7A1F28] hover:text-[#7A1F28]'
                          : 'border-[#23533A]/40 bg-white text-[#23533A] hover:bg-[#23533A] hover:text-white'
                      }`}
                    >
                      {available ? 'Mark Unavailable' : 'Mark Available'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditProductModal(product)}
                      className="inline-flex items-center gap-1.5 border border-[#3F2622] bg-white px-3.5 py-2 text-xs font-medium text-[#3F2622] transition-colors hover:bg-[#3F2622] hover:text-[#FAF8F6] whitespace-nowrap"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(product)}
                      aria-label={`Delete ${product.name}`}
                      className="inline-flex items-center gap-1.5 border border-[#7A1F28]/30 bg-white px-3 py-2 text-xs font-medium text-[#7A1F28] transition-colors hover:bg-[#7A1F28] hover:text-white whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add New Product / Edit Product Modal */}
      {productForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-editor-title"
        >
          <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto bg-[#FAF8F6] shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#3F2622]/15 bg-[#FAF8F6] px-6 py-4 sm:px-8">
              <div>
                <p className="text-[11px] font-medium tracking-[0.16em] text-[#3F2622]/65 uppercase">
                  {productForm.mode === 'add' ? 'Create Catalogue Piece' : 'Complete Product Editor'}
                </p>
                <h2
                  id="product-editor-title"
                  className="mt-0.5 font-serif text-2xl font-medium text-[#1E1513]"
                >
                  {productForm.mode === 'add' ? 'Add New Product' : `Edit · ${productForm.name}`}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setProductForm(null)}
                aria-label="Close product editor"
                className="flex h-9 w-9 items-center justify-center border border-[#3F2622]/20 bg-white text-[#1E1513] hover:bg-[#3F2622] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProductForm} className="space-y-6 p-6 sm:p-8">
              {formError && (
                <div className="border border-[#7A1F28]/40 bg-[#7A1F28]/10 px-4 py-3 text-xs font-medium text-[#7A1F28]">
                  {formError}
                </div>
              )}

              {/* Section 1: Basic Info & Collection */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Noor Pavé Halo Ring"
                    value={productForm.name}
                    onChange={(e) =>
                      setProductForm({ ...productForm, name: e.target.value })
                    }
                    className="mt-1.5 w-full border border-[#3F2622]/25 bg-white px-3 py-2.5 text-sm text-[#1E1513]"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Category *
                  </label>
                  <select
                    value={productForm.category}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        category: e.target.value as ProductCategory,
                      })
                    }
                    className="mt-1.5 w-full border border-[#3F2622]/25 bg-white px-3 py-2.5 text-sm text-[#1E1513]"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Price in INR (₹) *
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      type="number"
                      min={1}
                      required
                      placeholder="e.g. 125000"
                      value={productForm.priceInr}
                      onChange={(e) =>
                        setProductForm({ ...productForm, priceInr: e.target.value })
                      }
                      className="w-full border border-[#3F2622]/25 bg-white px-3 py-2.5 pr-28 text-sm text-[#1E1513] tabular-nums"
                    />
                    {Number(productForm.priceInr) > 0 && (
                      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-[#3F2622]/65 tabular-nums">
                        {formatInr(Number(productForm.priceInr))}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Collection Assignment *
                  </label>
                  <select
                    value={productForm.collectionChoice}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        collectionChoice: e.target.value,
                      })
                    }
                    className="mt-1.5 w-full border border-[#3F2622]/25 bg-white px-3 py-2.5 text-sm text-[#1E1513]"
                  >
                    {existingCollections.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                    <option value={CUSTOM_COLLECTION_SENTINEL}>
                      + Create New Collection...
                    </option>
                  </select>
                </div>

                {productForm.collectionChoice === CUSTOM_COLLECTION_SENTINEL && (
                  <div>
                    <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                      New Collection Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Monsoon Lumina"
                      value={productForm.customCollection}
                      onChange={(e) =>
                        setProductForm({
                          ...productForm,
                          customCollection: e.target.value,
                        })
                      }
                      className="mt-1.5 w-full border border-[#3F2622]/25 bg-white px-3 py-2.5 text-sm text-[#1E1513]"
                    />
                  </div>
                )}
              </div>

              {/* Section 2: Description */}
              <div>
                <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                  Product Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Describe the silhouette, craftsmanship, inspiration, and wearing experience..."
                  value={productForm.description}
                  onChange={(e) =>
                    setProductForm({ ...productForm, description: e.target.value })
                  }
                  className="mt-1.5 w-full border border-[#3F2622]/25 bg-white px-3 py-2.5 text-sm text-[#1E1513]"
                />
              </div>

              {/* Section 3: Main Product Image + Additional Product Images (User Device Uploads Only) */}
              <div className="grid grid-cols-1 gap-6 border-t border-b border-[#3F2622]/12 py-6 md:grid-cols-12">
                {/* Main Photo */}
                <div className="md:col-span-5">
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Main Product Photograph
                  </label>
                  <p className="mt-0.5 text-[11px] text-[#3F2622]/65">
                    Upload your own photograph directly from your device.
                  </p>

                  <div className="mt-3 border border-[#3F2622]/20 bg-white p-3">
                    {!productForm.removeMainImage &&
                    (productForm.mainImageDataUrl || productForm.mainImageFallbackUrl) ? (
                      <div className="flex aspect-square w-full items-center justify-center overflow-hidden border border-[#3F2622]/10 bg-white p-4">
                        <ResilientImage
                          src={
                            productForm.mainImageDataUrl || productForm.mainImageFallbackUrl
                          }
                          alt={productForm.name || 'Product preview'}
                          className="h-full w-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="flex aspect-square w-full flex-col items-center justify-center border border-dashed border-[#3F2622]/25 bg-[#FAF8F6] p-4 text-center">
                        <ImagePlus className="h-7 w-7 text-[#3F2622]/45" />
                        <p className="mt-2 text-xs font-medium text-[#3F2622]/75">
                          No main photograph uploaded
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#3F2622]/55">
                          Saved as Draft until you upload an image
                        </p>
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap gap-2">
                      <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 bg-[#3F2622] px-3 py-2 text-xs font-medium text-[#FAF8F6] hover:bg-[#2A1916]">
                        <Upload className="h-3.5 w-3.5" />
                        {!productForm.removeMainImage &&
                        (productForm.mainImageDataUrl || productForm.mainImageFallbackUrl)
                          ? 'Replace Photo'
                          : 'Upload Main Photo'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            handleMainImageSelectInForm(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {!productForm.removeMainImage &&
                        (productForm.mainImageDataUrl || productForm.mainImageFallbackUrl) && (
                          <button
                            type="button"
                            onClick={() =>
                              setProductForm({
                                ...productForm,
                                mainImageDataUrl: null,
                                mainImageFallbackUrl: '',
                                removeMainImage: true,
                                isPublished: false,
                              })
                            }
                            className="border border-[#7A1F28]/30 bg-white px-3 py-2 text-xs font-medium text-[#7A1F28] hover:bg-[#7A1F28] hover:text-white"
                          >
                            Remove
                          </button>
                        )}
                    </div>
                  </div>
                </div>

                {/* Additional Product Photos */}
                <div className="md:col-span-7">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                        Additional Product Images ({productForm.additionalImages.length})
                      </label>
                      <p className="mt-0.5 text-[11px] text-[#3F2622]/65">
                        Upload extra angles, close-ups, or on-hand shots from your device.
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#3F2622]/30 bg-white px-3 py-2 text-xs font-medium text-[#3F2622] hover:bg-[#EBC9BA]/35 whitespace-nowrap">
                      <Plus className="h-3.5 w-3.5" />
                      Add Images
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          handleAdditionalImagesSelectInForm(e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  {productForm.additionalImages.length === 0 ? (
                    <div className="mt-3 flex min-h-[168px] flex-col items-center justify-center border border-dashed border-[#3F2622]/25 bg-white p-6 text-center">
                      <p className="text-xs text-[#3F2622]/65">
                        No additional gallery images added yet.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
                      {productForm.additionalImages.map((img, idx) => (
                        <div
                          key={img.key}
                          className="group relative flex aspect-square items-center justify-center overflow-hidden border border-[#3F2622]/15 bg-white p-1.5"
                        >
                          <img
                            src={img.dataUrl}
                            alt={`Additional view ${idx + 1}`}
                            className="h-full w-full object-contain"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveAdditionalImageInForm(img.key)}
                            aria-label={`Remove additional image ${idx + 1}`}
                            className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center bg-black/75 text-white transition-colors hover:bg-[#7A1F28]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Section 4: Specifications, Certification & Diamond Details */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Product Specifications
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 18k Recycled Gold · 18-inch Chain · Comfort-Fit"
                    value={productForm.craftDetails}
                    onChange={(e) =>
                      setProductForm({ ...productForm, craftDetails: e.target.value })
                    }
                    className="mt-1.5 w-full border border-[#3F2622]/25 bg-white px-3 py-2.5 text-sm text-[#1E1513]"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Certification
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. IGI Certified Lab-Grown"
                    value={productForm.certification}
                    onChange={(e) =>
                      setProductForm({ ...productForm, certification: e.target.value })
                    }
                    className="mt-1.5 w-full border border-[#3F2622]/25 bg-white px-3 py-2.5 text-sm text-[#1E1513]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Diamond Details (if applicable)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 1.25 ct Oval Brilliant · Type IIa CVD · VVS2 Clarity · E Colour (leave blank if none)"
                    value={productForm.diamondDetails}
                    onChange={(e) =>
                      setProductForm({ ...productForm, diamondDetails: e.target.value })
                    }
                    className="mt-1.5 w-full border border-[#3F2622]/25 bg-white px-3 py-2.5 text-sm text-[#1E1513]"
                  />
                </div>
              </div>

              {/* Section 5: Available Metal Options & Availability */}
              <div className="grid grid-cols-1 gap-6 border-t border-[#3F2622]/12 pt-5 md:grid-cols-2">
                <div>
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Available Metal Options
                  </label>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {METAL_TYPES.map((metal) => {
                      const active = productForm.availableMetals.includes(metal);
                      return (
                        <button
                          key={metal}
                          type="button"
                          onClick={() => handleToggleMetalInForm(metal)}
                          className={`flex items-center justify-between border px-3 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                              : 'border-[#3F2622]/20 bg-white text-[#3F2622] hover:border-[#3F2622]'
                          }`}
                        >
                          <span>{metal}</span>
                          {active && <Check className="h-3.5 w-3.5" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Product Availability
                  </label>
                  <div className="mt-2.5 space-y-3">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setProductForm({
                            ...productForm,
                            isAvailable: true,
                            availability:
                              productForm.availability === 'Currently Unavailable'
                                ? 'In Atelier · Ready to Ship'
                                : productForm.availability,
                          })
                        }
                        className={`flex-1 border px-3 py-2 text-xs font-medium transition-colors ${
                          productForm.isAvailable
                            ? 'border-[#23533A] bg-[#23533A] text-white'
                            : 'border-[#3F2622]/20 bg-white text-[#3F2622]'
                        }`}
                      >
                        Available
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setProductForm({
                            ...productForm,
                            isAvailable: false,
                          })
                        }
                        className={`flex-1 border px-3 py-2 text-xs font-medium transition-colors ${
                          !productForm.isAvailable
                            ? 'border-[#7A1F28] bg-[#7A1F28] text-white'
                            : 'border-[#3F2622]/20 bg-white text-[#3F2622]'
                        }`}
                      >
                        Mark as Unavailable
                      </button>
                    </div>

                    <input
                      type="text"
                      placeholder="Availability note (e.g. Made to Order · 10 Days)"
                      value={productForm.availability}
                      onChange={(e) =>
                        setProductForm({ ...productForm, availability: e.target.value })
                      }
                      className="w-full border border-[#3F2622]/25 bg-white px-3 py-2 text-xs text-[#1E1513]"
                    />
                  </div>
                </div>
              </div>

              {/* Section 6: Storefront Publication & Visual Weight */}
              <div className="grid grid-cols-1 gap-6 border-t border-[#3F2622]/12 pt-5 md:grid-cols-2">
                <div>
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Storefront Publication Status
                  </label>
                  {(() => {
                    const hasFormPhoto =
                      !productForm.removeMainImage &&
                      Boolean(productForm.mainImageDataUrl || productForm.mainImageFallbackUrl);
                    return (
                      <div className="mt-2 space-y-1.5">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={!hasFormPhoto}
                            onClick={() =>
                              setProductForm({ ...productForm, isPublished: true })
                            }
                            className={`flex-1 border px-3 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                              productForm.isPublished && hasFormPhoto
                                ? 'border-[#23533A] bg-[#23533A] text-white'
                                : 'border-[#3F2622]/20 bg-white text-[#3F2622]'
                            }`}
                          >
                            Published to Storefront
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setProductForm({ ...productForm, isPublished: false })
                            }
                            className={`flex-1 border px-3 py-2 text-xs font-medium transition-colors ${
                              !productForm.isPublished || !hasFormPhoto
                                ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                                : 'border-[#3F2622]/20 bg-white text-[#3F2622]'
                            }`}
                          >
                            Save as Draft
                          </button>
                        </div>
                        {!hasFormPhoto && (
                          <p className="text-[11px] text-[#7A1F28]">
                            Upload a main photograph above before publishing this piece.
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label className="text-xs font-medium uppercase tracking-wider text-[#3F2622]/75">
                    Visual Silhouette Weight
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(['delicate', 'balanced', 'statement'] as const).map((weight) => (
                      <button
                        key={weight}
                        type="button"
                        onClick={() =>
                          setProductForm({ ...productForm, visualWeight: weight })
                        }
                        className={`border px-3 py-2 text-xs font-medium capitalize transition-colors ${
                          productForm.visualWeight === weight
                            ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                            : 'border-[#3F2622]/20 bg-white text-[#3F2622]'
                        }`}
                      >
                        {weight}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Optional 3D/AR Ring Preset when Category is Rings */}
              {productForm.category === 'Rings' && (
                <div className="border border-[#3F2622]/15 bg-white p-4">
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#1E1513]">
                    <input
                      type="checkbox"
                      checked={productForm.enableRingPreset}
                      onChange={(e) =>
                        setProductForm({
                          ...productForm,
                          enableRingPreset: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#3F2622]"
                    />
                    Enable "Try in AR" & "Customise in 3D" ring geometry preset for this piece
                  </label>

                  {productForm.enableRingPreset && (
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <label className="text-[11px] text-[#3F2622]/70">Diamond Shape</label>
                        <select
                          value={productForm.ringPreset.shape}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              ringPreset: {
                                ...productForm.ringPreset,
                                shape: e.target.value as DiamondShape,
                              },
                            })
                          }
                          className="mt-1 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-2 py-1.5 text-xs text-[#1E1513]"
                        >
                          {DIAMOND_SHAPES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] text-[#3F2622]/70">Carat</label>
                        <select
                          value={productForm.ringPreset.carat}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              ringPreset: {
                                ...productForm.ringPreset,
                                carat: Number(e.target.value) as CaratWeight,
                              },
                            })
                          }
                          className="mt-1 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-2 py-1.5 text-xs text-[#1E1513]"
                        >
                          {CARAT_WEIGHTS.map((c) => (
                            <option key={c} value={c}>
                              {c} ct
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] text-[#3F2622]/70">Default Metal</label>
                        <select
                          value={productForm.ringPreset.metal}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              ringPreset: {
                                ...productForm.ringPreset,
                                metal: e.target.value as MetalType,
                              },
                            })
                          }
                          className="mt-1 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-2 py-1.5 text-xs text-[#1E1513]"
                        >
                          {METAL_TYPES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] text-[#3F2622]/70">Band Style</label>
                        <select
                          value={productForm.ringPreset.band}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              ringPreset: {
                                ...productForm.ringPreset,
                                band: e.target.value as BandStyle,
                              },
                            })
                          }
                          className="mt-1 w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-2 py-1.5 text-xs text-[#1E1513]"
                        >
                          {BAND_STYLES.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Form Footer Actions */}
              <div className="flex items-center justify-end gap-3 border-t border-[#3F2622]/15 pt-5">
                <button
                  type="button"
                  onClick={() => setProductForm(null)}
                  className="border border-[#3F2622]/30 bg-white px-5 py-2.5 text-xs font-medium text-[#3F2622] hover:border-[#3F2622]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProduct}
                  className="inline-flex items-center gap-1.5 bg-[#3F2622] px-6 py-2.5 text-xs font-medium text-[#FAF8F6] hover:bg-[#2A1916] disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" />
                  {isSavingProduct
                    ? 'Saving...'
                    : productForm.mode === 'add'
                      ? 'Add Product to Catalog'
                      : 'Save Product Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-UI Delete Product Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div className="w-full max-w-md border border-[#3F2622]/20 bg-[#FAF8F6] p-6 shadow-2xl">
            <p className="text-[11px] font-medium tracking-[0.16em] text-[#7A1F28] uppercase">
              Confirm Deletion
            </p>
            <h3
              id="delete-confirm-title"
              className="mt-1 font-serif text-2xl font-medium text-[#1E1513]"
            >
              Delete "{deleteTarget.name}"?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#3F2622]/80">
              This will permanently remove the piece from your product catalog and collections,
              along with any custom photographs uploaded for it.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="border border-[#3F2622]/30 bg-white px-4 py-2 text-xs font-medium text-[#3F2622] hover:border-[#3F2622]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteProduct}
                className="inline-flex items-center gap-1.5 bg-[#7A1F28] px-4 py-2 text-xs font-medium text-white hover:bg-[#5E161D]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Product
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
