export type DiamondShape = 'Round' | 'Oval' | 'Princess' | 'Emerald' | 'Pear';

export type DiamondColor =
  | 'Classic White'
  | 'Blush Pink'
  | 'Sapphire Blue'
  | 'Ruby Red'
  | 'Champagne'
  | 'Fancy Yellow';

export type CaratWeight = 0.5 | 1 | 1.5 | 2;

export type MetalType = 'Yellow Gold' | 'White Gold' | 'Rose Gold' | 'Silver';

export type BandStyle =
  | 'Classic'
  | 'Twisted'
  | 'Pavé'
  | 'Cathedral'
  | 'Split Shank'
  | 'Knife Edge';

export type SettingStyle = 'Solitaire' | 'Halo' | 'Bezel';

export interface RingConfig {
  shape: DiamondShape;
  diamondColor?: DiamondColor;
  carat: CaratWeight;
  metal: MetalType;
  band: BandStyle;
  setting?: SettingStyle;
  ringSize: number;
  engraving?: string;
}

export type ProductCategory = 'Rings' | 'Earrings' | 'Necklaces' | 'Bracelets';

export interface Product {
  id: string;
  name: string;
  collection: string;
  category: ProductCategory;
  priceInr: number;
  description: string;
  craftDetails: string;
  certification: string;
  imageUrl: string;
  imageFraming?: 'editorial' | 'studio';
  visualWeight?: 'statement' | 'balanced' | 'delicate';
  additionalImageKeys?: string[];
  availableMetals?: MetalType[];
  diamondDetails?: string;
  defaultRingConfig?: RingConfig;
  availability: string;
  isAvailable?: boolean;
  isPublished?: boolean;
}

export interface BrandIdentityTemplate {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
}

export interface SiteContent {
  brandName: string;
  tagline: string;
  brandLogoUrl: string;
  brandCategory: string;
  brandOverview: string;
  brandPositioning: string;
  brandIdentityTemplates: BrandIdentityTemplate[];
  heroHeadline: string;
  heroSubheadline: string;
  heroImageUrl: string;
  atelierTitle: string;
  atelierBody: string;
  atelierImageUrl: string;
}

export interface BagItem {
  id: string;
  productId?: string;
  name: string;
  subtitle: string;
  priceInr: number;
  quantity: number;
  imageUrl?: string;
  ringConfig?: RingConfig;
  isCustom?: boolean;
}

export type AppView = 'home' | 'collections' | 'customizer' | 'ar' | 'admin';

export interface CustomGlbAsset {
  name: string;
  buffer: ArrayBuffer;
  uploadedAt: number;
}
