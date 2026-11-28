import React, { useMemo, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, ShoppingBag, Sparkles, X } from 'lucide-react';
import {
  RING_SIZES,
  formatInr,
  isProductPublished,
  isUnprovidedSampleImage,
} from '../data/catalog';
import { MetalType, Product, ProductCategory, RingConfig } from '../types';
import { ResilientImage } from './ResilientImage';

interface CollectionsViewProps {
  products: Product[];
  mediaMap: Record<string, string>;
  onTryProductInAR: (config: RingConfig) => void;
  onCustomizeProduct: (config: RingConfig) => void;
  onAddProductToBag: (product: Product, ringSize?: number, selectedMetal?: MetalType) => void;
}

const CATEGORIES: Array<'All' | ProductCategory> = [
  'All',
  'Rings',
  'Earrings',
  'Necklaces',
  'Bracelets',
];

export const CollectionsView: React.FC<CollectionsViewProps> = ({
  products,
  mediaMap,
  onTryProductInAR,
  onCustomizeProduct,
  onAddProductToBag,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProductCategory>('All');
  const [selectedCollection, setSelectedCollection] = useState<string>('All');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedRingSize, setSelectedRingSize] = useState<number>(14);
  const [selectedMetal, setSelectedMetal] = useState<MetalType | undefined>(undefined);
  const [activeImageIdx, setActiveImageIdx] = useState<number>(0);

  const publishedProducts = useMemo(() => {
    return products.filter((p) => isProductPublished(p, mediaMap));
  }, [products, mediaMap]);

  const availableCollections = useMemo(() => {
    const set = new Set<string>();
    publishedProducts.forEach((p) => {
      if (p.collection?.trim()) set.add(p.collection.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [publishedProducts]);

  const filteredProducts = useMemo(() => {
    return publishedProducts.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (selectedCollection !== 'All' && p.collection !== selectedCollection) return false;
      return true;
    });
  }, [publishedProducts, selectedCategory, selectedCollection]);

  const resolveMainImage = (product: Product) => {
    const uploaded = mediaMap[`product_${product.id}`];
    if (uploaded) return uploaded;
    return isUnprovidedSampleImage(product.imageUrl) ? '' : product.imageUrl;
  };

  const resolveGalleryImages = (product: Product): string[] => {
    const main = resolveMainImage(product);
    const extras = (product.additionalImageKeys || [])
      .map((k) => mediaMap[k])
      .filter((src): src is string => Boolean(src));
    const combined = [main, ...extras].filter(Boolean);
    return combined;
  };

  const openProductDetail = (product: Product) => {
    setSelectedProduct(product);
    setSelectedRingSize(product.defaultRingConfig?.ringSize ?? 14);
    const defaultMetal =
      product.defaultRingConfig?.metal ||
      (product.availableMetals && product.availableMetals.length > 0
        ? product.availableMetals[0]
        : undefined);
    setSelectedMetal(defaultMetal);
    setActiveImageIdx(0);
  };

  const activeGallery = selectedProduct ? resolveGalleryImages(selectedProduct) : [];
  const activeHeroSrc = activeGallery[activeImageIdx] || activeGallery[0] || '';

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-8 lg:px-12">
      {/* Header & Interactive Category + Collection Filters */}
      <div className="mb-10 flex flex-col justify-between gap-6 border-b border-[#3F2622]/15 pb-8 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#3F2622]/70 uppercase">
            Fine Lab-Grown Jewellery
          </p>
          <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-[#1E1513] sm:text-4xl lg:text-5xl">
            The Collections
          </h1>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {/* Collection Selector */}
          {availableCollections.length > 0 && (
            <select
              aria-label="Filter by collection"
              value={selectedCollection}
              onChange={(e) => setSelectedCollection(e.target.value)}
              className="border border-[#3F2622]/15 bg-white px-3.5 py-2.5 text-xs font-medium text-[#3F2622]"
            >
              <option value="All">All Collections</option>
              {availableCollections.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          )}

          {/* Category Tabs */}
          <div
            className="flex flex-wrap items-center gap-1 border border-[#3F2622]/15 bg-white p-1"
            role="tablist"
            aria-label="Filter collections by category"
          >
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#3F2622] text-[#FAF8F6]'
                      : 'text-[#3F2622]/80 hover:bg-[#FAF8F6] hover:text-[#1E1513]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3-Column Editorial Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="border border-[#3F2622]/15 bg-white p-12 text-center">
          <p className="font-serif text-2xl text-[#1E1513]">No pieces match this filter.</p>
          <p className="mt-2 text-sm text-[#3F2622]/70">
            Reset your filters or add new pieces from the Atelier Admin Studio.
          </p>
          {(selectedCategory !== 'All' || selectedCollection !== 'All') && (
            <button
              onClick={() => {
                setSelectedCategory('All');
                setSelectedCollection('All');
              }}
              className="mt-5 border border-[#3F2622] px-4 py-2 text-xs font-medium text-[#3F2622] hover:bg-[#3F2622] hover:text-[#FAF8F6]"
            >
              Show All Pieces
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product) => {
            const gallery = resolveGalleryImages(product);
            const imgSrc = gallery[0] || '';
            const available = product.isAvailable !== false;

            return (
              <article
                key={product.id}
                className="group flex flex-col border border-[#3F2622]/12 bg-white transition-transform duration-200 hover:-translate-y-0.5"
              >
                <button
                  onClick={() => openProductDetail(product)}
                  className="relative flex aspect-square w-full items-center justify-center overflow-hidden border-b border-[#3F2622]/10 bg-white p-6 text-left"
                >
                  <ResilientImage
                    src={imgSrc}
                    alt={product.name}
                    fallbackTitle={product.name}
                    className={`h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.03] ${
                      available ? '' : 'opacity-65'
                    }`}
                  />
                  {!available && (
                    <span className="absolute top-3 left-3 bg-[#1E1513]/90 px-2.5 py-1 text-[11px] font-medium tracking-wider text-[#EBC9BA] uppercase">
                      Unavailable
                    </span>
                  )}
                  {gallery.length > 1 && (
                    <span className="absolute right-3 bottom-3 bg-[#3F2622]/85 px-2 py-0.5 text-[11px] font-medium text-white tabular-nums">
                      {gallery.length} photos
                    </span>
                  )}
                </button>

                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#3F2622]/65">
                      <span className="uppercase tracking-[0.12em]">{product.collection}</span>
                      <span aria-hidden="true">·</span>
                      <span>{product.category}</span>
                    </div>

                    <button
                      onClick={() => openProductDetail(product)}
                      className="mt-2 block text-left"
                    >
                      <h2 className="font-serif text-2xl font-medium text-[#1E1513] group-hover:text-[#3F2622]">
                        {product.name}
                      </h2>
                    </button>

                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#3F2622]/75">
                      {product.description}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-[#3F2622]/10 pt-4">
                    <div className="flex items-baseline justify-between gap-2">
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

                    <div className="mt-4 flex items-center gap-2">
                      {product.defaultRingConfig && available && (
                        <button
                          onClick={() => onTryProductInAR(product.defaultRingConfig!)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 border border-[#3F2622]/30 bg-[#FAF8F6] px-3 py-2 text-xs font-medium text-[#3F2622] transition-colors hover:border-[#3F2622] hover:bg-[#EBC9BA]/35 whitespace-nowrap"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          Try in AR
                        </button>
                      )}
                      <button
                        disabled={!available}
                        onClick={() =>
                          onAddProductToBag(
                            product,
                            product.defaultRingConfig?.ringSize,
                            product.availableMetals?.[0]
                          )
                        }
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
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
      )}

      {/* Product Detail Modal (PDP) */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdp-title"
        >
          <div className="relative grid max-h-[90vh] w-full max-w-4xl grid-cols-1 overflow-y-auto bg-[#FAF8F6] shadow-2xl md:grid-cols-12">
            <button
              onClick={() => setSelectedProduct(null)}
              aria-label="Close product details"
              className="absolute top-4 right-4 z-10 flex h-10 w-10 items-center justify-center bg-white/90 text-[#1E1513] transition-colors hover:bg-[#3F2622] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Left Column: Uniform Studio Multi-Image Gallery */}
            <div className="flex flex-col border-b border-[#3F2622]/10 bg-white md:col-span-6 md:border-r md:border-b-0">
              <div className="relative flex aspect-square w-full items-center justify-center p-6 sm:p-8">
                <ResilientImage
                  src={activeHeroSrc}
                  alt={selectedProduct.name}
                  fallbackTitle={selectedProduct.name}
                  className="h-full w-full object-contain"
                />
                {activeGallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous product photo"
                      onClick={() =>
                        setActiveImageIdx(
                          (prev) => (prev - 1 + activeGallery.length) % activeGallery.length
                        )
                      }
                      className="absolute top-1/2 left-3 flex h-8 w-8 -translate-y-1/2 items-center justify-center bg-[#3F2622]/75 text-white hover:bg-[#3F2622]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next product photo"
                      onClick={() =>
                        setActiveImageIdx((prev) => (prev + 1) % activeGallery.length)
                      }
                      className="absolute top-1/2 right-3 flex h-8 w-8 -translate-y-1/2 items-center justify-center bg-[#3F2622]/75 text-white hover:bg-[#3F2622]"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>

              {activeGallery.length > 1 && (
                <div className="flex gap-2 overflow-x-auto border-t border-[#3F2622]/10 bg-[#FAF8F6] p-3">
                  {activeGallery.map((src, idx) => (
                    <button
                      key={`${selectedProduct.id}-thumb-${idx}`}
                      type="button"
                      onClick={() => setActiveImageIdx(idx)}
                      className={`h-16 w-16 shrink-0 overflow-hidden border bg-white p-1 transition-opacity ${
                        activeImageIdx === idx
                          ? 'border-[#3F2622] opacity-100'
                          : 'border-[#3F2622]/20 opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={src}
                        alt={`${selectedProduct.name} view ${idx + 1}`}
                        className="h-full w-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Column: Complete Specifications & Actions */}
            <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-6">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#3F2622]/70">
                  <span className="uppercase tracking-[0.14em]">{selectedProduct.collection}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedProduct.category}</span>
                  {selectedProduct.certification && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{selectedProduct.certification}</span>
                    </>
                  )}
                </div>

                <h2 id="pdp-title" className="mt-2 font-serif text-3xl font-medium text-[#1E1513]">
                  {selectedProduct.name}
                </h2>

                <p className="mt-3 font-serif text-2xl font-medium text-[#3F2622] tabular-nums">
                  {formatInr(selectedProduct.priceInr)}
                </p>
                <p className="mt-1 text-xs text-[#3F2622]/65">
                  Illustrative INR pricing · Complimentary insured courier
                </p>

                <p className="mt-5 text-sm leading-relaxed text-[#3F2622]/85">
                  {selectedProduct.description}
                </p>

                <div className="mt-5 space-y-2 border-t border-b border-[#3F2622]/15 py-4 text-xs text-[#3F2622]/80">
                  <div className="flex justify-between gap-4 py-0.5">
                    <span className="shrink-0 text-[#3F2622]/60">Specifications</span>
                    <span className="text-right font-medium">{selectedProduct.craftDetails}</span>
                  </div>

                  {selectedProduct.diamondDetails && (
                    <div className="flex justify-between gap-4 py-0.5">
                      <span className="shrink-0 text-[#3F2622]/60">Diamond Details</span>
                      <span className="text-right font-medium">
                        {selectedProduct.diamondDetails}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between gap-4 py-0.5">
                    <span className="shrink-0 text-[#3F2622]/60">Availability</span>
                    <span
                      className={`text-right font-medium ${
                        selectedProduct.isAvailable === false ? 'text-[#7A1F28]' : ''
                      }`}
                    >
                      {selectedProduct.isAvailable === false
                        ? 'Currently Unavailable'
                        : selectedProduct.availability}
                    </span>
                  </div>
                </div>

                {/* Available Metal Options Selector */}
                {selectedProduct.availableMetals &&
                  selectedProduct.availableMetals.length > 0 && (
                    <div className="mt-5">
                      <label className="text-xs font-medium tracking-[0.12em] text-[#3F2622]/70 uppercase">
                        Available Metal Options
                      </label>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {selectedProduct.availableMetals.map((metal) => {
                          const active = selectedMetal === metal;
                          return (
                            <button
                              key={metal}
                              type="button"
                              onClick={() => setSelectedMetal(metal)}
                              className={`border px-3 py-1.5 text-xs font-medium transition-colors ${
                                active
                                  ? 'border-[#3F2622] bg-[#3F2622] text-[#FAF8F6]'
                                  : 'border-[#3F2622]/25 bg-white text-[#3F2622] hover:border-[#3F2622]'
                              }`}
                            >
                              {metal}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {selectedProduct.defaultRingConfig && (
                  <div className="mt-5">
                    <label className="text-xs font-medium tracking-[0.12em] text-[#3F2622]/70 uppercase">
                      Select Ring Size
                    </label>
                    <select
                      value={selectedRingSize}
                      onChange={(e) => setSelectedRingSize(Number(e.target.value))}
                      className="mt-1.5 w-full border border-[#3F2622]/20 bg-white px-3 py-2.5 text-sm text-[#1E1513]"
                    >
                      {RING_SIZES.map((s) => (
                        <option key={s.inSize} value={s.inSize}>
                          IN {s.inSize} (US {s.usSize} · {s.diameterMm} mm)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="mt-6 space-y-2.5">
                {selectedProduct.defaultRingConfig && selectedProduct.isAvailable !== false && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      onClick={() => {
                        const cfg = {
                          ...selectedProduct.defaultRingConfig!,
                          metal: selectedMetal || selectedProduct.defaultRingConfig!.metal,
                          ringSize: selectedRingSize,
                        };
                        setSelectedProduct(null);
                        onTryProductInAR(cfg);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 border border-[#3F2622] bg-[#EBC9BA]/35 px-3 py-2.5 text-xs font-medium text-[#3F2622] transition-colors hover:bg-[#EBC9BA]"
                    >
                      <Camera className="h-4 w-4" />
                      Try in AR
                    </button>
                    <button
                      onClick={() => {
                        const cfg = {
                          ...selectedProduct.defaultRingConfig!,
                          metal: selectedMetal || selectedProduct.defaultRingConfig!.metal,
                          ringSize: selectedRingSize,
                        };
                        setSelectedProduct(null);
                        onCustomizeProduct(cfg);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 border border-[#3F2622]/30 bg-white px-3 py-2.5 text-xs font-medium text-[#3F2622] transition-colors hover:border-[#3F2622]"
                    >
                      <Sparkles className="h-4 w-4" />
                      Customise in 3D
                    </button>
                  </div>
                )}

                <button
                  disabled={selectedProduct.isAvailable === false}
                  onClick={() => {
                    onAddProductToBag(
                      selectedProduct,
                      selectedProduct.defaultRingConfig ? selectedRingSize : undefined,
                      selectedMetal
                    );
                    setSelectedProduct(null);
                  }}
                  className={`inline-flex w-full items-center justify-center gap-2 px-5 py-3 text-sm font-medium transition-colors ${
                    selectedProduct.isAvailable === false
                      ? 'cursor-not-allowed bg-[#3F2622]/25 text-[#3F2622]/60'
                      : 'bg-[#3F2622] text-[#FAF8F6] hover:bg-[#2A1916]'
                  }`}
                >
                  <ShoppingBag className="h-4 w-4" />
                  {selectedProduct.isAvailable === false
                    ? 'Currently Unavailable'
                    : 'Add to Shopping Bag'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
