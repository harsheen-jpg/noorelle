import {
  BandStyle,
  CaratWeight,
  DiamondColor,
  DiamondShape,
  MetalType,
  Product,
  RingConfig,
  SettingStyle,
  SiteContent,
} from '../types';

export const GENERATED_IMAGES = {
  hero: '/src/assets/images/hero_noorelle_campaign_1795848437660.jpg',
  atelier: '/src/assets/images/editorial_atelier_craft_1795848437815.jpg',
  solitaire: '/src/assets/images/collection_solitaire_1795848438077.jpg',
  emeraldPave: '/src/assets/images/collection_emerald_pave_1795848438937.jpg',
  bangleEarrings: '/src/assets/images/collection_bangle_earrings_1795848438073.jpg',
  neckpiece: '/src/assets/images/collection_neckpiece_1795848440038.jpg',
} as const;

export const DEFAULT_RING_CONFIG: RingConfig = {
  shape: 'Emerald',
  diamondColor: 'Classic White',
  carat: 1.5,
  metal: 'Yellow Gold',
  band: 'Pavé',
  setting: 'Solitaire',
  ringSize: 14,
  engraving: '',
};

export const DIAMOND_SHAPES: DiamondShape[] = ['Round', 'Oval', 'Princess', 'Emerald', 'Pear'];
export const DIAMOND_COLORS: DiamondColor[] = [
  'Classic White',
  'Blush Pink',
  'Sapphire Blue',
  'Ruby Red',
  'Champagne',
  'Fancy Yellow',
];

export const DIAMOND_COLOR_META: Record<
  DiamondColor,
  {
    subtitle: string;
    swatchGradient: string;
    facetHighlight: string;
    borderTint: string;
    priceAddon: number;
  }
> = {
  'Classic White': {
    subtitle: 'Traditional sparkling diamond',
    swatchGradient:
      'radial-gradient(circle at 35% 30%, #FFFFFF 0%, #EDF3FA 45%, #CFDCEB 80%, #9FB4CC 100%)',
    facetHighlight: '#FFFFFF',
    borderTint: '#B6C6D8',
    priceAddon: 0,
  },
  'Blush Pink': {
    subtitle: 'Soft pink diamond',
    swatchGradient:
      'radial-gradient(circle at 35% 30%, #FFF4F7 0%, #F7C0D1 45%, #E38BA7 82%, #BC5F7E 100%)',
    facetHighlight: '#FFEBF2',
    borderTint: '#D88AA3',
    priceAddon: 8500,
  },
  'Sapphire Blue': {
    subtitle: 'Deep blue diamond',
    swatchGradient:
      'radial-gradient(circle at 35% 30%, #DBEAFE 0%, #3B82F6 38%, #1D4ED8 74%, #0F276D 100%)',
    facetHighlight: '#BFDBFE',
    borderTint: '#1E40AF',
    priceAddon: 7500,
  },
  'Ruby Red': {
    subtitle: 'Rich red diamond',
    swatchGradient:
      'radial-gradient(circle at 35% 30%, #FFE4E6 0%, #E11D48 40%, #9F1239 76%, #5A081E 100%)',
    facetHighlight: '#FECDD3',
    borderTint: '#9F1239',
    priceAddon: 9500,
  },
  Champagne: {
    subtitle: 'Warm champagne-toned diamond',
    swatchGradient:
      'radial-gradient(circle at 35% 30%, #FFF7EA 0%, #E6C392 45%, #BA8B52 80%, #7F5729 100%)',
    facetHighlight: '#FEF3C7',
    borderTint: '#B48349',
    priceAddon: 3500,
  },
  'Fancy Yellow': {
    subtitle: 'Bright yellow diamond',
    swatchGradient:
      'radial-gradient(circle at 35% 30%, #FEFCE8 0%, #FDE047 42%, #EAB308 78%, #A16207 100%)',
    facetHighlight: '#FEF9C3',
    borderTint: '#CA8A04',
    priceAddon: 5500,
  },
};

export const CARAT_WEIGHTS: CaratWeight[] = [0.5, 1, 1.5, 2];
export const METAL_TYPES: MetalType[] = ['Yellow Gold', 'White Gold', 'Rose Gold', 'Silver'];
export const BAND_STYLES: BandStyle[] = ['Classic', 'Twisted', 'Pavé'];
export const SETTING_STYLES: SettingStyle[] = ['Solitaire', 'Halo', 'Bezel'];

export const RING_SIZES = [
  { inSize: 10, usSize: '5.5', diameterMm: 16.1 },
  { inSize: 12, usSize: '6', diameterMm: 16.5 },
  { inSize: 14, usSize: '7', diameterMm: 17.3 },
  { inSize: 16, usSize: '7.5', diameterMm: 17.7 },
  { inSize: 18, usSize: '8.5', diameterMm: 18.5 },
  { inSize: 20, usSize: '9.5', diameterMm: 19.4 },
];

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function calculateCustomRingPrice(config: RingConfig): {
  stonePrice: number;
  colorPrice: number;
  settingPrice: number;
  totalPrice: number;
} {
  const caratBase: Record<CaratWeight, number> = {
    0.5: 12500,
    1: 24500,
    1.5: 38500,
    2: 54000,
  };

  const shapeMultiplier: Record<DiamondShape, number> = {
    Round: 1.06,
    Oval: 1.02,
    Princess: 0.98,
    Emerald: 1.04,
    Pear: 1.01,
  };

  const metalBase: Record<MetalType, number> = {
    'Yellow Gold': 22500,
    'White Gold': 24500,
    'Rose Gold': 23000,
    Silver: 4500,
  };

  const bandAddon: Record<BandStyle, number> = {
    Classic: 0,
    Twisted: 4500,
    Pavé: 9500,
    Cathedral: 4000,
    'Split Shank': 6000,
    'Knife Edge': 2500,
  };

  const settingAddon: Record<SettingStyle, number> = {
    Solitaire: 0,
    Halo: 11500,
    Bezel: 3500,
  };

  const activeSetting: SettingStyle = config.setting ?? 'Solitaire';
  const activeColor: DiamondColor = config.diamondColor ?? 'Classic White';
  const stonePrice = Math.round((caratBase[config.carat] * shapeMultiplier[config.shape]) / 500) * 500;
  const colorPrice = DIAMOND_COLOR_META[activeColor]?.priceAddon ?? 0;
  const settingPrice =
    metalBase[config.metal] + bandAddon[config.band] + settingAddon[activeSetting];
  return {
    stonePrice,
    colorPrice,
    settingPrice,
    totalPrice: stonePrice + colorPrice + settingPrice,
  };
}

export const DEFAULT_SITE_CONTENT: SiteContent = {
  brandName: 'NOORELLE',
  tagline: 'Grown to be yours.',
  brandLogoUrl: '/assets/aistudio/Noor__8__c03e5a7b.png',
  brandCategory: 'Contemporary Lab-Grown Diamond Fine Jewellery',
  brandOverview:
    'NOORELLE is a modern fine-jewellery house rooted in sculptural minimalism and conscious luxury. Each piece pairs Type IIa chemical-vapour-deposited (CVD) diamonds with recycled 18k gold and 925 sterling silver—crafted for clarity, permanence, and personal expression.',
  brandPositioning:
    'Ethical Transparency · IGI Certified Lab-Grown Solitaires · Real-Time WebAR Fitting',
  brandIdentityTemplates: [
    {
      id: 'brand_identity_1',
      title: '01. Campaign Direction',
      caption: 'Chiaroscuro editorial lighting against deep chocolate travertine and blush silk.',
      imageUrl: GENERATED_IMAGES.hero,
    },
    {
      id: 'brand_identity_2',
      title: '02. Material & Setting Architecture',
      caption: 'Faceted emerald and brilliant cuts framed in 18k yellow, white, and rose gold.',
      imageUrl: GENERATED_IMAGES.emeraldPave,
    },
    {
      id: 'brand_identity_3',
      title: '03. Atelier Lookbook',
      caption: 'Sculptural drop silhouettes and everyday pavé ensembles crafted for movement.',
      imageUrl: GENERATED_IMAGES.bangleEarrings,
    },
  ],
  heroHeadline: 'Light, grown without compromise.',
  heroSubheadline:
    'Sculptural lab-grown diamond fine jewellery crafted in recycled 18k gold and sterling silver. Experience bespoke proportions on your hand in real time.',
  heroImageUrl: GENERATED_IMAGES.hero,
  atelierTitle: 'Cultivated Carbon. Enduring Architecture.',
  atelierBody:
    'Every NOORELLE diamond is grown in solar-assisted CVD chambers, sharing the exact optical fire, hardness, and crystal lattice of mined stones—certified by IGI and set by master goldsmiths.',
  atelierImageUrl: GENERATED_IMAGES.atelier,
};

export function isUnprovidedSampleImage(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('/src/assets/images/');
}

export function hasUserSuppliedImage(
  product: Product,
  mediaMap: Record<string, string>
): boolean {
  if (mediaMap[`product_${product.id}`]) return true;
  return Boolean(product.imageUrl && !isUnprovidedSampleImage(product.imageUrl));
}

export function isProductPublished(
  product: Product,
  mediaMap: Record<string, string>
): boolean {
  return product.isPublished !== false && hasUserSuppliedImage(product, mediaMap);
}

export const DEFAULT_PRODUCTS: Product[] = [
  // Published pieces — exclusively using user-uploaded photographs in curated visual rhythm
  {
    id: 'nr-fancy-green-07',
    name: 'Verdant Mint Pear Trilogy Ring',
    collection: 'Maison Solitaire',
    category: 'Rings',
    priceInr: 79500,
    description:
      'A rare fancy mint-green pear-cut lab-grown centre diamond framed by matched tapered pear white diamond shoulders on a crisp 18k white gold band.',
    craftDetails: '18k White Gold · Three-Stone Claw Gallery · Knife-Profile Shoulders',
    certification: 'IGI Certified Fancy Lab-Grown',
    diamondDetails: '1.65 ct Fancy Mint Green Pear · +0.55 ctw White Pear Side Stones · VVS1',
    availableMetals: ['White Gold', 'Yellow Gold'],
    imageUrl:
      '/assets/aistudio/Fancy_Green_Diamond_and_Diamond_Ring______________Magnificent_Jewels_34fb32b8.jpg',
    imageFraming: 'studio',
    visualWeight: 'statement',
    availability: 'Bespoke Commission · 14 Days',
    isAvailable: true,
    isPublished: true,
    defaultRingConfig: {
      shape: 'Pear',
      carat: 1.5,
      metal: 'White Gold',
      band: 'Classic',
      ringSize: 14,
    },
  },
  {
    id: 'nr-dix-sept-08',
    name: 'Lumières Seventeen-Drop Collar',
    collection: 'Everyday Solitaire',
    category: 'Necklaces',
    priceInr: 42500,
    description:
      'Seventeen graduated lab-grown diamond stations float along an airy 18k rose gold trace chain, creating delicate rhythmic shimmer across the collarbone.',
    craftDetails: '18k Rose Gold · 16–18 inch Adjustable Fine Chain · Lobster Clasp',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '0.95 ctw Seventeen Graduated Round Brilliants · VVS2 · E–F Colour',
    availableMetals: ['Rose Gold', 'Yellow Gold', 'White Gold'],
    imageUrl: '/assets/aistudio/Dix-sept_diamants_fins___porter_au_cou_tout_l__t__ab1e2b4b.jpg',
    imageFraming: 'studio',
    visualWeight: 'delicate',
    availability: 'In Atelier · Ready to Ship',
    isAvailable: true,
    isPublished: true,
  },
  {
    id: 'nr-aurelia-pear-bracelet-13',
    name: 'Solis Inverted-Pear Tennis Bracelet',
    collection: 'Architectural Cuts',
    category: 'Bracelets',
    priceInr: 108000,
    description:
      'Alternating inverted pear-cut lab-grown diamonds set in warm 18k yellow gold articulated links with a concealed box clasp for fluid wrist drape.',
    craftDetails: '18k Yellow Gold · Articulated Basket Links · Concealed Safety Box Clasp',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '4.60 ctw Alternating Pear-Cut Lab-Grown Diamonds · VVS2 · E–F Colour',
    availableMetals: ['Yellow Gold', 'White Gold', 'Rose Gold'],
    imageUrl: '/assets/aistudio/download__54__159c0f55.jpg',
    imageFraming: 'studio',
    visualWeight: 'statement',
    availability: 'In Atelier · Ready to Ship',
    isAvailable: true,
    isPublished: true,
  },
  {
    id: 'nr-floral-baguette-09',
    name: 'Camellia Baguette Cluster Studs',
    collection: 'Evening Atelier',
    category: 'Earrings',
    priceInr: 68500,
    description:
      'Architectural five-petal floral studs crafted from tapered baguette-cut diamonds framed in micro-pavé halos over 18k white gold.',
    craftDetails: '18k White Gold · Tapered Baguette Channels · Omega Clip Posts',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '2.85 ctw Tapered Baguette & Round Pavé Brilliants · D–E / VVS1',
    availableMetals: ['White Gold', 'Yellow Gold'],
    imageUrl: '/assets/aistudio/download__37__fe1fe8e8.jpg',
    imageFraming: 'studio',
    visualWeight: 'statement',
    availability: 'In Atelier · Limited Edition',
    isAvailable: true,
    isPublished: true,
  },
  {
    id: 'nr-blush-collar-10',
    name: 'Aurore Rose Pear Graduated Necklace',
    collection: 'Noorelle Rose',
    category: 'Necklaces',
    priceInr: 114000,
    description:
      'A cascading evening collar composed of luminous blush-pink pear and marquise lab-grown diamonds articulated along an 18k white gold rivière chain.',
    craftDetails: '18k White Gold · Articulated Rivière Links · Concealed Box Clasp',
    certification: 'IGI Certified Fancy Lab-Grown',
    diamondDetails: '4.10 ctw Fancy Blush-Pink Pear & Marquise Cuts · VVS1 Clarity',
    availableMetals: ['White Gold', 'Rose Gold'],
    imageUrl: '/assets/aistudio/download__53__52b92c48.jpg',
    imageFraming: 'studio',
    visualWeight: 'statement',
    availability: 'Evening Couture · Made to Order',
    isAvailable: true,
    isPublished: true,
  },
  {
    id: 'nr-celeste-drops-11',
    name: 'Glacier Trio Oval Drop Studs',
    collection: 'Everyday Solitaire',
    category: 'Earrings',
    priceInr: 36500,
    description:
      'Graduated cool ice-blue oval stones crowned with crisp white brilliant accents in minimalist four-prong 18k white gold settings.',
    craftDetails: '18k White Gold · Four-Prong Articulated Basket · Secure Post Back',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '1.40 ctw Ice-Blue & Colourless Lab-Grown Trio · VVS2 Clarity',
    availableMetals: ['White Gold', 'Silver'],
    imageUrl: '/assets/aistudio/__62285888.jpg',
    imageFraming: 'studio',
    visualWeight: 'delicate',
    availability: 'In Atelier · Ready to Ship',
    isAvailable: true,
    isPublished: true,
  },
  {
    id: 'nr-papillon-bracelet-12',
    name: 'Papillon Marquise Vine Bracelet',
    collection: 'Evening Atelier',
    category: 'Bracelets',
    priceInr: 92000,
    description:
      'Sculptural butterfly motifs of marquise and pear lab-grown diamonds flutter along an asymmetric 18k white gold diamond tennis line.',
    craftDetails: '18k White Gold · Custom Butterfly Clasp · Sculpted Marquise Settings',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '3.25 ctw Marquise, Pear & Round Lab-Grown Diamonds · VVS1 · D–E Colour',
    availableMetals: ['White Gold', 'Yellow Gold'],
    imageUrl: '/assets/aistudio/Extraordinary_Fine_Diamond_Jewellery_and_Swiss_Watches_6017bad7.jpg',
    imageFraming: 'studio',
    visualWeight: 'delicate',
    availability: 'In Atelier · Limited Edition',
    isAvailable: true,
    isPublished: true,
  },

  // Unpublished Drafts — kept in Admin Studio until a user photograph is uploaded
  {
    id: 'nr-emerald-02',
    name: 'Vespera Emerald Pavé',
    collection: 'Architectural Cuts',
    category: 'Rings',
    priceInr: 72000,
    description:
      'Hall-of-mirrors step facets define this 1.50 ct emerald-cut centre stone, flanked by micro-pavé lab-grown accent diamonds set along warm 18k yellow gold.',
    craftDetails: '18k Recycled Gold · Micro-Pavé Gallery · Hand-Finished Interior',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '1.50 ct Emerald Step-Cut · VVS1 Clarity · D Colour · +0.28 ctw Pavé Melee',
    availableMetals: ['Yellow Gold', 'White Gold', 'Rose Gold'],
    imageUrl: '',
    imageFraming: 'studio',
    visualWeight: 'statement',
    availability: 'In Atelier · Ready to Ship',
    isAvailable: true,
    isPublished: false,
    defaultRingConfig: {
      shape: 'Emerald',
      carat: 1.5,
      metal: 'Yellow Gold',
      band: 'Pavé',
      ringSize: 14,
    },
  },
  {
    id: 'nr-cathedral-03',
    name: 'Sienna Cathedral Oval',
    collection: 'Noorelle Rose',
    category: 'Rings',
    priceInr: 52000,
    description:
      'An elongated 1.00 ct oval diamond lifted by sweeping cathedral arches in signature 18k rose gold, balancing warmth with contemporary poise.',
    craftDetails: '18k Rose Gold · Sweeping Cathedral Gallery · Comfort-Fit Shank',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '1.00 ct Oval Brilliant · VS1 Clarity · E Colour · Excellent Polish',
    availableMetals: ['Rose Gold', 'Yellow Gold', 'White Gold'],
    imageUrl: '',
    imageFraming: 'studio',
    visualWeight: 'balanced',
    availability: 'Made to Order · 12 Days',
    isAvailable: true,
    isPublished: false,
    defaultRingConfig: {
      shape: 'Oval',
      carat: 1,
      metal: 'Rose Gold',
      band: 'Cathedral',
      ringSize: 14,
    },
  },
  {
    id: 'nr-solitaire-01',
    name: 'Aurelia Knife-Edge Solitaire',
    collection: 'Maison Solitaire',
    category: 'Rings',
    priceInr: 53000,
    description:
      'A 1.00 ct round brilliant Type IIa lab-grown diamond suspended in a sculpted six-prong platinum-toned basket over a crisp knife-edge band.',
    craftDetails: '18k White Gold · Sculpted Six-Prong Basket · Knife-Edge Shank',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '1.00 ct Round Brilliant · Type IIa CVD · VVS2 Clarity · E Colour · Ideal Cut',
    availableMetals: ['White Gold', 'Yellow Gold', 'Rose Gold'],
    imageUrl: '',
    imageFraming: 'studio',
    visualWeight: 'delicate',
    availability: 'Made to Order · 10 Days',
    isAvailable: true,
    isPublished: false,
    defaultRingConfig: {
      shape: 'Round',
      carat: 1,
      metal: 'White Gold',
      band: 'Knife Edge',
      ringSize: 14,
    },
  },
  {
    id: 'nr-split-04',
    name: 'Celeste Split-Shank Pear',
    collection: 'Architectural Cuts',
    category: 'Rings',
    priceInr: 85000,
    description:
      'A luminous 2.00 ct pear silhouette framed by twin split shoulders that draw the eye toward the tapered tip.',
    craftDetails: '18k White Gold · Twin Split-Shank Shoulders · Low-Profile Basket',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '2.00 ct Pear Brilliant · VVS2 Clarity · D Colour · Asymmetric Cut',
    availableMetals: ['White Gold', 'Yellow Gold', 'Rose Gold'],
    imageUrl: '',
    imageFraming: 'studio',
    visualWeight: 'statement',
    availability: 'Bespoke Commission',
    isAvailable: true,
    isPublished: false,
    defaultRingConfig: {
      shape: 'Pear',
      carat: 2,
      metal: 'White Gold',
      band: 'Split Shank',
      ringSize: 14,
    },
  },
  {
    id: 'nr-earrings-05',
    name: 'Seraphina Pear Drops & Tennis Suite',
    collection: 'Evening Atelier',
    category: 'Earrings',
    priceInr: 64500,
    description:
      'Intertwined 18k rose gold ribbons paved with calibrated round melee diamonds suspending matched 0.80 ct pear-cut lab-grown drops.',
    craftDetails: '18k Rose Gold · Hinged Leverback Clasps · Hand-Set Melee Ribbons',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '2.40 ctw Total Weight · Matched 0.80 ct Pear Drops · E–F / VVS2',
    availableMetals: ['Rose Gold', 'Yellow Gold', 'White Gold'],
    imageUrl: '',
    imageFraming: 'studio',
    visualWeight: 'statement',
    availability: 'In Atelier · Limited Edition',
    isAvailable: true,
    isPublished: false,
  },
  {
    id: 'nr-pendant-06',
    name: 'Noor Bezel Pear Pendant',
    collection: 'Everyday Solitaire',
    category: 'Necklaces',
    priceInr: 38500,
    description:
      'A sleek half-bezel 1.00 ct pear lab-grown diamond suspended on a diamond-cut 18k white gold cable chain for effortless daily wear.',
    craftDetails: '18k White Gold · 18-inch Adjustable Cable Chain · Lobster Clasp',
    certification: 'IGI Certified Lab-Grown',
    diamondDetails: '1.00 ct Pear Cut · Half-Bezel Setting · VVS2 Clarity · E Colour',
    availableMetals: ['White Gold', 'Yellow Gold', 'Rose Gold', 'Silver'],
    imageUrl: '',
    imageFraming: 'studio',
    visualWeight: 'delicate',
    availability: 'In Atelier · Ready to Ship',
    isAvailable: true,
    isPublished: false,
  },
];

/**
 * Curates an art-directed visual rhythm across products by alternating
 * lighting/background framing, visual weight (statement vs delicate), category,
 * and primary metal tone so consecutive tiles always complement rather than repeat.
 */
export function curateEditorialOrder(items: Product[]): Product[] {
  if (items.length <= 2) return [...items];

  const remaining = [...items];
  const result: Product[] = [];

  const firstIdx = remaining.findIndex(
    (p) => p.isPublished !== false && p.visualWeight !== 'delicate'
  );
  result.push(remaining.splice(firstIdx >= 0 ? firstIdx : 0, 1)[0]);

  while (remaining.length > 0) {
    const prev = result[result.length - 1];
    const prev2 = result.length >= 2 ? result[result.length - 2] : null;

    let bestIdx = 0;
    let bestScore = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      let score = 0;

      // Keep published pieces ahead of unpublished drafts
      if ((cand.isPublished !== false) !== (prev.isPublished !== false)) {
        if (cand.isPublished !== false) score += 20;
      }

      const candWeight = cand.visualWeight ?? 'balanced';
      const prevWeight = prev.visualWeight ?? 'balanced';
      if (candWeight !== prevWeight) score += 4;
      if (
        (candWeight === 'statement' && prevWeight === 'delicate') ||
        (candWeight === 'delicate' && prevWeight === 'statement')
      ) {
        score += 3;
      }

      if (cand.category !== prev.category) score += 3.5;
      if (prev2 && cand.category !== prev2.category) score += 1.5;

      const candMetal = cand.availableMetals?.[0] ?? cand.defaultRingConfig?.metal;
      const prevMetal = prev.availableMetals?.[0] ?? prev.defaultRingConfig?.metal;
      if (candMetal && prevMetal && candMetal !== prevMetal) score += 2.5;

      if (cand.collection !== prev.collection) score += 1.5;

      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    result.push(remaining.splice(bestIdx, 1)[0]);
  }

  return result;
}
