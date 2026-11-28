import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Camera, Menu, ShoppingBag, Sparkles, X } from 'lucide-react';
import { AdminStudio } from './components/AdminStudio';
import { ARTryOn } from './components/ARTryOn';
import { BrandBookSection } from './components/BrandBookSection';
import { CollectionsView } from './components/CollectionsView';
import { ProjectBriefModal } from './components/ProjectBriefModal';
import { ResilientImage } from './components/ResilientImage';
import { RingCustomizer } from './components/RingCustomizer';
import { ShoppingBagDrawer } from './components/ShoppingBagDrawer';
import {
  DEFAULT_RING_CONFIG,
  formatInr,
  isProductPublished,
  isUnprovidedSampleImage,
} from './data/catalog';
import { buildRingGroup, exportRingToGLB } from './three/ringBuilder';
import { disposeObject3D } from './three/threeUtils';
import { AppView, BagItem, CustomGlbAsset, MetalType, Product, RingConfig, SiteContent } from './types';
import {
  clearCustomGlb,
  deleteMediaDataUrl,
  getAllMediaMap,
  getCustomGlb,
  loadProductsSync,
  loadSiteContentSync,
  markPublishedOverrideApplied,
  resetAllStoreData,
  saveCustomGlb,
  saveMediaDataUrl,
  saveProductsSync,
  saveSiteContentSync,
  shouldApplyPublishedOverride,
} from './utils/mediaStore';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);

  const [siteContent, setSiteContent] = useState<SiteContent>(() => loadSiteContentSync());
  const [products, setProducts] = useState<Product[]>(() => loadProductsSync());
  const [mediaMap, setMediaMap] = useState<Record<string, string>>({});
  const [uploadedAdminGlb, setUploadedAdminGlb] = useState<CustomGlbAsset | null>(null);

  // Shared 3D Customizer -> AR Try-On Ring State
  const [ringConfig, setRingConfig] = useState<RingConfig>(DEFAULT_RING_CONFIG);
  const [customGlbBuffer, setCustomGlbBuffer] = useState<ArrayBuffer | null>(null);

  const [bagItems, setBagItems] = useState<BagItem[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Hydrate persisted IndexedDB images, optional custom .glb, and published /studio-overrides.json on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [loadedMedia, loadedGlb] = await Promise.all([getAllMediaMap(), getCustomGlb()]);
      if (cancelled) return;
      setMediaMap(loadedMedia);
      setUploadedAdminGlb(loadedGlb);

      try {
        const res = await fetch('/studio-overrides.json', { cache: 'no-store' });
        if (!res.ok) return;
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) return;
        const override = (await res.json()) as {
          exportedAt?: string;
          siteContent?: SiteContent;
          products?: Product[];
          mediaMap?: Record<string, string>;
        };
        if (
          cancelled ||
          !override ||
          !shouldApplyPublishedOverride(override.exportedAt, Object.keys(loadedMedia).length)
        ) {
          return;
        }
        if (override.siteContent) {
          setSiteContent(override.siteContent);
        }
        if (Array.isArray(override.products) && override.products.length > 0) {
          setProducts(override.products);
        }
        if (override.mediaMap && typeof override.mediaMap === 'object') {
          setMediaMap({ ...override.mediaMap, ...loadedMedia });
        }
        markPublishedOverrideApplied(override.exportedAt);
      } catch {
        // Optional published override file not present; keep built-in defaults
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const navigateTo = (view: AppView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const heroImage = mediaMap['hero_banner'] || siteContent.heroImageUrl;
  const atelierImage = mediaMap['atelier_story'] || siteContent.atelierImageUrl;

  const catalogRings = useMemo(
    () =>
      products.filter(
        (p) =>
          p.category === 'Rings' &&
          p.defaultRingConfig &&
          isProductPublished(p, mediaMap)
      ),
    [products, mediaMap]
  );

  const featuredProducts = useMemo(
    () => products.filter((p) => isProductPublished(p, mediaMap)).slice(0, 3),
    [products, mediaMap]
  );

  const totalBagCount = useMemo(
    () => bagItems.reduce((sum, item) => sum + item.quantity, 0),
    [bagItems]
  );

  const handleTryCustomInAR = (glbBuffer: ArrayBuffer) => {
    setCustomGlbBuffer(glbBuffer);
    navigateTo('ar');
  };

  const handleTryProductInAR = async (cfg: RingConfig) => {
    setRingConfig(cfg);
    // Export selected catalog ring to .glb via GLTFExporter so AR always loads via GLTFLoader
    const temp = buildRingGroup(cfg, { forAR: true });
    const buf = await exportRingToGLB(temp);
    disposeObject3D(temp);
    setCustomGlbBuffer(buf);
    navigateTo('ar');
  };

  const handleCustomizeProduct = (cfg: RingConfig) => {
    setRingConfig(cfg);
    setCustomGlbBuffer(null);
    navigateTo('customizer');
  };

  const handleAddCustomRingToBag = (cfg: RingConfig, priceInr: number) => {
    const dColor = cfg.diamondColor ?? 'Classic White';
    const id = `custom-${cfg.shape}-${dColor}-${cfg.carat}-${cfg.metal}-${cfg.band}-${cfg.setting ?? 'Solitaire'}-${cfg.ringSize}-${cfg.engraving || ''}`;
    setBagItems((prev) => {
      const existing = prev.find((i) => i.id === id);
      if (existing) {
        return prev.map((i) => (i.id === id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          id,
          name: `Bespoke ${cfg.carat} ct ${cfg.shape} ${cfg.setting ?? 'Solitaire'}`,
          subtitle: `${dColor} Diamond · ${cfg.metal} · ${cfg.band} Band · Size ${cfg.ringSize}${
            cfg.engraving ? ` · "${cfg.engraving}"` : ''
          }`,
          priceInr,
          quantity: 1,
          ringConfig: cfg,
          isCustom: true,
        },
      ];
    });
    setBagOpen(true);
  };

  const handleAddProductToBag = (product: Product, ringSize?: number, selectedMetal?: MetalType) => {
    if (product.isAvailable === false) {
      showToast(`${product.name} is currently unavailable`);
      return;
    }

    const metalSuffix = selectedMetal ? `-${selectedMetal}` : '';
    const sizeSuffix = ringSize ? `-${ringSize}` : '';
    const id = `${product.id}${metalSuffix}${sizeSuffix}`;
    const imgSrc =
      mediaMap[`product_${product.id}`] ||
      (isUnprovidedSampleImage(product.imageUrl) ? '' : product.imageUrl);

    setBagItems((prev) => {
      const existing = prev.find((i) => i.id === id);
      if (existing) {
        return prev.map((i) => (i.id === id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          id,
          productId: product.id,
          name: product.name,
          subtitle: `${product.collection}${selectedMetal ? ` · ${selectedMetal}` : ''}${
            ringSize ? ` · Size ${ringSize}` : ''
          }`,
          priceInr: product.priceInr,
          quantity: 1,
          imageUrl: imgSrc,
        },
      ];
    });
    showToast(`Added ${product.name} to Bag`);
  };

  const handleUpdateQty = (id: string, delta: number) => {
    setBagItems((prev) =>
      prev
        .map((item) => (item.id === id ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveBagItem = (id: string) => {
    setBagItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateSiteContent = (next: SiteContent) => {
    setSiteContent(next);
    saveSiteContentSync(next);
  };

  const handleUpdateProducts = (next: Product[]) => {
    setProducts(next);
    saveProductsSync(next);
  };

  const handleSaveMediaImage = async (key: string, dataUrl: string) => {
    await saveMediaDataUrl(key, dataUrl);
    setMediaMap((prev) => ({ ...prev, [key]: dataUrl }));
  };

  const handleDeleteMediaImage = async (key: string) => {
    await deleteMediaDataUrl(key);
    setMediaMap((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleUploadAdminGlb = async (asset: CustomGlbAsset) => {
    await saveCustomGlb(asset);
    setUploadedAdminGlb(asset);
  };

  const handleClearAdminGlb = async () => {
    await clearCustomGlb();
    setUploadedAdminGlb(null);
  };

  const handleResetAll = async () => {
    const defaults = await resetAllStoreData();
    setSiteContent(defaults.content);
    setProducts(defaults.products);
    setMediaMap({});
    setUploadedAdminGlb(null);
  };

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'home', label: 'Maison' },
    { id: 'ar', label: 'AR Atelier' },
    { id: 'customizer', label: 'Customise' },
    { id: 'collections', label: 'Collections' },
    { id: 'admin', label: 'Studio' },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F6] text-[#1E1513]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[#3F2622]/12 bg-[#FAF8F6]/95">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-8 lg:px-12">
          {/* Zone 1: Single-Element Brand Wordmark */}
          <button
            onClick={() => navigateTo('home')}
            className="font-serif text-2xl font-medium tracking-[0.22em] text-[#3F2622] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F2622]"
          >
            {siteContent.brandName}
          </button>

          {/* Zone 2: 5 Concise Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary Navigation">
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => navigateTo(item.id)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#3F2622] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[1.5px] after:bg-[#3F2622]'
                      : 'text-[#3F2622]/65 hover:text-[#3F2622]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action (Shopping Bag) + Mobile Toggle */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setBagOpen(true)}
              className="inline-flex items-center gap-2 bg-[#3F2622] px-4 py-2 text-xs font-medium text-[#FAF8F6] transition-colors hover:bg-[#2A1916] whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span className="tabular-nums">Bag ({totalBagCount})</span>
            </button>

            <button
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="flex h-10 w-10 items-center justify-center border border-[#3F2622]/20 text-[#3F2622] md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <nav className="border-t border-[#3F2622]/12 bg-[#FAF8F6] px-4 py-3 md:hidden">
            <div className="flex flex-col space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => navigateTo(item.id)}
                  className={`px-3 py-2.5 text-left text-sm font-medium ${
                    activeView === item.id
                      ? 'bg-[#3F2622] text-[#FAF8F6]'
                      : 'text-[#3F2622] hover:bg-[#EBC9BA]/35'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeView === 'home' && (
          <div>
            {/* Brand Page (1): Art-Directed Brand Book, Logo & Creative Direction Moodboard */}
            <BrandBookSection
              siteContent={siteContent}
              mediaMap={mediaMap}
              onNavigate={navigateTo}
            />

            {/* Section 2: Editorial Campaign Hero */}
            <section className="relative min-h-[540px] w-full overflow-hidden bg-[#15100F] lg:min-h-[680px]">
              <ResilientImage
                src={heroImage}
                alt="NOORELLE Lab-Grown Emerald Diamond Solitaire Campaign"
                fallbackTitle="NOORELLE"
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
              <div
                className="absolute inset-0 bg-gradient-to-r from-[#15100F]/90 via-[#15100F]/55 to-transparent"
                aria-hidden="true"
              />

              <div className="relative mx-auto flex min-h-[540px] max-w-[1440px] flex-col justify-end px-4 py-14 sm:px-8 sm:py-20 lg:min-h-[680px] lg:px-12">
                <div className="max-w-xl">
                  <p className="font-serif text-lg italic tracking-wide text-[#EBC9BA] sm:text-xl">
                    {siteContent.tagline}
                  </p>
                  <h1 className="mt-3 font-serif text-4xl font-medium leading-[1.06] tracking-tight text-white [text-wrap:balance] sm:text-5xl lg:text-6xl">
                    {siteContent.heroHeadline}
                  </h1>
                  <p className="mt-4 max-w-md text-sm leading-relaxed text-white/85 sm:text-base">
                    {siteContent.heroSubheadline}
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <button
                      onClick={() => navigateTo('ar')}
                      className="inline-flex items-center gap-2.5 bg-[#EBC9BA] px-6 py-3.5 text-sm font-medium text-[#3F2622] transition-colors hover:bg-white whitespace-nowrap"
                    >
                      <Camera className="h-4 w-4" />
                      Enter AR Atelier
                    </button>
                    <button
                      onClick={() => navigateTo('customizer')}
                      className="inline-flex items-center gap-2 border border-white/40 bg-black/25 px-5 py-3.5 text-sm font-medium text-white transition-colors hover:border-white hover:bg-black/45 whitespace-nowrap"
                    >
                      <Sparkles className="h-4 w-4 text-[#EBC9BA]" />
                      Design Your Ring
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 2: Featured Signature Collection (3-Column Grid) */}
            <section className="mx-auto max-w-[1440px] px-4 py-16 sm:px-8 lg:px-12 lg:py-24">
              <div className="mb-10 flex flex-col justify-between gap-4 border-b border-[#3F2622]/15 pb-6 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-medium tracking-[0.2em] text-[#3F2622]/70 uppercase">
                    Curated Signatures
                  </p>
                  <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-[#1E1513] sm:text-4xl">
                    Signature Creations
                  </h2>
                </div>
                <button
                  onClick={() => navigateTo('collections')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#3F2622] underline underline-offset-4 hover:text-[#1E1513] whitespace-nowrap"
                >
                  View Full Collection
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
                {featuredProducts.map((product) => {
                  const imgSrc =
                    mediaMap[`product_${product.id}`] ||
                    (isUnprovidedSampleImage(product.imageUrl) ? '' : product.imageUrl);
                  const available = product.isAvailable !== false;

                  return (
                    <article
                      key={product.id}
                      className="group flex flex-col border border-[#3F2622]/12 bg-white transition-transform duration-200 hover:-translate-y-0.5"
                    >
                      <div className="flex aspect-square w-full items-center justify-center overflow-hidden border-b border-[#3F2622]/10 bg-white p-6">
                        <ResilientImage
                          src={imgSrc}
                          alt={product.name}
                          fallbackTitle={product.name}
                          className={`h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.03] ${
                            available ? '' : 'opacity-65'
                          }`}
                        />
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-6">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-[#3F2622]/65">
                            <span className="uppercase tracking-[0.12em]">
                              {product.collection}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{product.certification}</span>
                          </div>
                          <h3 className="mt-2 font-serif text-2xl font-medium text-[#1E1513]">
                            {product.name}
                          </h3>
                          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#3F2622]/75">
                            {product.description}
                          </p>
                        </div>

                        <div className="mt-5 border-t border-[#3F2622]/10 pt-4">
                          <div className="flex items-baseline justify-between">
                            <span className="text-base font-semibold text-[#1E1513] tabular-nums">
                              {formatInr(product.priceInr)}
                            </span>
                            <span
                              className={`text-xs ${
                                available ? 'text-[#3F2622]/65' : 'font-medium text-[#7A1F28]'
                              }`}
                            >
                              {available ? product.availability : 'Unavailable'}
                            </span>
                          </div>
                          <div className="mt-4 flex gap-2">
                            {product.defaultRingConfig && available && (
                              <button
                                onClick={() => handleTryProductInAR(product.defaultRingConfig!)}
                                className="inline-flex flex-1 items-center justify-center gap-1.5 border border-[#3F2622]/30 bg-[#FAF8F6] px-3 py-2 text-xs font-medium text-[#3F2622] hover:border-[#3F2622] hover:bg-[#EBC9BA]/35 whitespace-nowrap"
                              >
                                <Camera className="h-3.5 w-3.5" />
                                Try in AR
                              </button>
                            )}
                            <button
                              disabled={!available}
                              onClick={() =>
                                handleAddProductToBag(
                                  product,
                                  product.defaultRingConfig?.ringSize,
                                  product.availableMetals?.[0]
                                )
                              }
                              className={`inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap ${
                                available
                                  ? 'bg-[#3F2622] text-[#FAF8F6] hover:bg-[#2A1916]'
                                  : 'cursor-not-allowed bg-[#3F2622]/25 text-[#3F2622]/60'
                              }`}
                            >
                              <ShoppingBag className="h-3.5 w-3.5" />
                              {available ? 'Add to Bag' : 'Unavailable'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Section 3: Bespoke Atelier & Craftsmanship Split */}
            <section className="border-t border-[#3F2622]/12 bg-[#3F2622] text-[#FAF8F6]">
              <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-stretch lg:grid-cols-12">
                <div className="min-h-[340px] bg-[#181210] lg:col-span-6">
                  <ResilientImage
                    src={atelierImage}
                    alt="NOORELLE Goldsmith Atelier Craftsmanship"
                    fallbackTitle="Atelier Craft"
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="flex flex-col justify-center px-6 py-14 sm:px-12 lg:col-span-6 lg:px-16 lg:py-20">
                  <p className="text-xs font-medium tracking-[0.2em] text-[#EBC9BA] uppercase">
                    The NOORELLE Standard
                  </p>
                  <h2 className="mt-3 font-serif text-3xl font-medium tracking-tight text-white [text-wrap:balance] sm:text-4xl lg:text-5xl">
                    {siteContent.atelierTitle}
                  </h2>
                  <p className="mt-5 max-w-lg text-sm leading-relaxed text-[#FAF8F6]/80 sm:text-base">
                    {siteContent.atelierBody}
                  </p>

                  <div className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-6">
                    <div>
                      <span className="block font-serif text-2xl text-[#EBC9BA] tabular-nums">
                        Type IIa
                      </span>
                      <span className="mt-1 block text-xs text-white/70">Optical Purity</span>
                    </div>
                    <div>
                      <span className="block font-serif text-2xl text-[#EBC9BA] tabular-nums">
                        18k / 925
                      </span>
                      <span className="mt-1 block text-xs text-white/70">Recycled Alloys</span>
                    </div>
                    <div>
                      <span className="block font-serif text-2xl text-[#EBC9BA] tabular-nums">
                        WebAR
                      </span>
                      <span className="mt-1 block text-xs text-white/70">Live Ring Fitting</span>
                    </div>
                  </div>

                  <div className="mt-8 flex flex-wrap gap-3">
                    <button
                      onClick={() => navigateTo('customizer')}
                      className="inline-flex items-center gap-2 bg-[#EBC9BA] px-5 py-3 text-sm font-medium text-[#3F2622] transition-colors hover:bg-white"
                    >
                      Design Your Own Ring
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {activeView === 'ar' && (
          <ARTryOn
            activeConfig={ringConfig}
            customGlbBuffer={customGlbBuffer}
            uploadedAdminGlb={uploadedAdminGlb}
            catalogRings={catalogRings}
            onSelectRingConfig={(cfg) => {
              setRingConfig(cfg);
              setCustomGlbBuffer(null);
            }}
            onGoToCustomizer={() => navigateTo('customizer')}
            onClearCustomGlb={handleClearAdminGlb}
          />
        )}

        {activeView === 'customizer' && (
          <RingCustomizer
            config={ringConfig}
            onChangeConfig={(next) => {
              setRingConfig(next);
              setCustomGlbBuffer(null);
            }}
            onTryInAR={handleTryCustomInAR}
            onAddToBag={handleAddCustomRingToBag}
          />
        )}

        {activeView === 'collections' && (
          <CollectionsView
            products={products}
            mediaMap={mediaMap}
            onTryProductInAR={handleTryProductInAR}
            onCustomizeProduct={handleCustomizeProduct}
            onAddProductToBag={handleAddProductToBag}
          />
        )}

        {activeView === 'admin' && (
          <AdminStudio
            siteContent={siteContent}
            products={products}
            mediaMap={mediaMap}
            uploadedAdminGlb={uploadedAdminGlb}
            onUpdateSiteContent={handleUpdateSiteContent}
            onUpdateProducts={handleUpdateProducts}
            onSaveMediaImage={handleSaveMediaImage}
            onDeleteMediaImage={handleDeleteMediaImage}
            onUploadAdminGlb={handleUploadAdminGlb}
            onClearAdminGlb={handleClearAdminGlb}
            onResetAll={handleResetAll}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#3F2622]/15 bg-[#FAF8F6]">
        <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-6 px-4 py-10 sm:px-8 md:flex-row md:items-center lg:px-12">
          <div>
            <span className="font-serif text-xl font-medium tracking-[0.2em] text-[#3F2622]">
              {siteContent.brandName}
            </span>
            <span className="ml-3 font-serif italic text-sm text-[#3F2622]/75">
              {siteContent.tagline}
            </span>
            <p className="mt-1.5 text-xs text-[#3F2622]/60">
              Class 12 CBSE Business Studies Marketing Management Project · Illustrative INR
              pricing & demo checkout.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#3F2622]/75">
            <button onClick={() => navigateTo('ar')} className="hover:text-[#3F2622]">
              AR Try-On
            </button>
            <button onClick={() => navigateTo('customizer')} className="hover:text-[#3F2622]">
              3D Customiser
            </button>
            <button onClick={() => navigateTo('collections')} className="hover:text-[#3F2622]">
              Collections
            </button>
            <button onClick={() => navigateTo('admin')} className="hover:text-[#3F2622]">
              Admin Studio
            </button>
            <button
              onClick={() => setBriefOpen(true)}
              className="underline underline-offset-4 hover:text-[#3F2622]"
            >
              Marketing Project Brief
            </button>
          </div>
        </div>
      </footer>

      {/* Bag Feedback Toast */}
      {toastMsg && (
        <div className="fixed right-6 bottom-6 z-40 border border-[#3F2622]/20 bg-[#3F2622] px-4 py-3 text-xs font-medium text-[#FAF8F6] shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* Slide-Over Shopping Bag */}
      <ShoppingBagDrawer
        open={bagOpen}
        items={bagItems}
        onClose={() => setBagOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveBagItem}
        onClearBag={() => setBagItems([])}
      />

      {/* CBSE Marketing Strategy Brief Modal */}
      <ProjectBriefModal open={briefOpen} onClose={() => setBriefOpen(false)} />
    </div>
  );
}
