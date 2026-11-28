import React from 'react';
import { Camera, Sparkles } from 'lucide-react';
import { AppView, SiteContent } from '../types';
import { ResilientImage } from './ResilientImage';

interface BrandBookSectionProps {
  siteContent: SiteContent;
  mediaMap: Record<string, string>;
  onNavigate: (view: AppView) => void;
}

export const BrandBookSection: React.FC<BrandBookSectionProps> = ({
  siteContent,
  mediaMap,
  onNavigate,
}) => {
  const logoSrc = mediaMap['brand_logo'] || siteContent.brandLogoUrl;
  const bannerSrc = mediaMap['hero_banner'] || siteContent.heroImageUrl;
  const templates = siteContent.brandIdentityTemplates;
  const firstTemplate = templates[0];
  const secondTemplate = templates[1];
  const thirdTemplate = templates[2];
  const extraTemplates = templates.slice(3);

  return (
    <section
      aria-label="NOORELLE Brand Introduction"
      className="border-b border-[#3F2622]/15 bg-[#DECAC0] py-6 sm:py-10 lg:py-12"
    >
      <div className="mx-auto max-w-[1200px] space-y-5 px-4 sm:space-y-6 sm:px-8">
        {/* Band 1: Atmospheric Top Title Banner with Matching Gallery Frame */}
        <div className="border border-[#3F2622]/12 bg-[#FAF8F6] p-2.5 shadow-sm">
          <div className="relative flex min-h-[260px] items-center justify-center overflow-hidden bg-[#1D1210] px-6 py-16 text-center sm:min-h-[320px] lg:min-h-[360px]">
            <ResilientImage
              src={bannerSrc}
              alt={siteContent.brandName}
              fallbackTitle={siteContent.brandName}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
            <div
              className="absolute inset-0 bg-gradient-to-b from-[#1A100E]/50 via-[#1A100E]/60 to-[#1A100E]/75"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-4 border border-[#EBC9BA]/25 sm:inset-5"
              aria-hidden="true"
            />
            <div className="relative z-10 max-w-2xl">
              <h1 className="font-serif text-5xl font-normal tracking-[0.22em] text-white [text-wrap:balance] sm:text-6xl lg:text-7xl">
                {siteContent.brandName}
              </h1>
              <p className="mt-3 font-serif text-lg italic tracking-wide text-[#EBC9BA] sm:text-2xl">
                {siteContent.tagline}
              </p>
            </div>
          </div>
        </div>

        {/* Band 2: Brand Logo Seal & Brand Introduction (Warm Ivory Editorial Contrast) */}
        <div className="grid grid-cols-1 items-center border border-[#3F2622]/12 bg-[#FAF8F6] text-[#1E1513] lg:grid-cols-12">
          <div className="flex items-center justify-center p-6 sm:p-10 lg:col-span-5 lg:border-r lg:border-[#3F2622]/10">
            <div className="w-full max-w-[290px] border border-[#3F2622]/12 bg-[#FAF8F6] p-2.5 shadow-sm">
              <div className="aspect-square w-full overflow-hidden border border-[#EBC9BA]/25 bg-[#3A2420]">
                <ResilientImage
                  src={logoSrc}
                  alt={`${siteContent.brandName} — ${siteContent.tagline}`}
                  fallbackTitle={siteContent.brandName}
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-center px-6 pt-2 pb-10 sm:px-12 sm:pb-12 lg:col-span-7 lg:py-12 lg:pr-14 lg:pl-12">
            <p className="text-[11px] font-medium tracking-[0.22em] text-[#3F2622]/65 uppercase">
              {siteContent.brandCategory}
            </p>
            <h2 className="mt-2.5 font-serif text-3xl font-medium leading-tight tracking-tight text-[#1E1513] [text-wrap:balance] sm:text-4xl">
              The House of {siteContent.brandName}
            </h2>
            <div className="mt-3 h-[1px] w-12 bg-[#3F2622]/25" aria-hidden="true" />
            <p className="mt-5 max-w-xl text-sm leading-[1.85] text-[#3F2622]/85 sm:text-base">
              {siteContent.brandOverview}
            </p>
            {siteContent.brandPositioning && (
              <p className="mt-4 text-xs tracking-[0.08em] text-[#3F2622]/60">
                {siteContent.brandPositioning}
              </p>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                onClick={() => onNavigate('ar')}
                className="inline-flex min-h-[44px] items-center gap-2 bg-[#3F2622] px-5 py-2.5 text-xs font-medium tracking-[0.12em] text-[#FAF8F6] uppercase transition-colors hover:bg-[#2A1916] whitespace-nowrap shrink-0"
              >
                <Camera className="h-4 w-4 text-[#EBC9BA]" />
                Try On in AR
              </button>
              <button
                onClick={() => onNavigate('customizer')}
                className="inline-flex min-h-[44px] items-center gap-2 border border-[#3F2622]/30 bg-white px-5 py-2.5 text-xs font-medium tracking-[0.12em] text-[#3F2622] uppercase transition-colors hover:border-[#3F2622] hover:bg-[#F6E4DB]/40 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4 text-[#3F2622]" />
                Design Your Ring
              </button>
            </div>
          </div>
        </div>

        {/* Band 3: Light Blush Editorial Split (Space/Text Left · Framed Image Right) */}
        {firstTemplate && (
          <div className="grid grid-cols-1 items-center border border-[#3F2622]/12 bg-[#F6E4DB] text-[#3F2622] md:grid-cols-12">
            <div className="hidden flex-col justify-center px-6 py-8 sm:px-10 md:col-span-5 md:flex lg:px-12">
              {firstTemplate.title && (
                <h3 className="font-serif text-3xl font-medium leading-tight text-[#3F2622] [text-wrap:balance] sm:text-4xl">
                  {firstTemplate.title}
                </h3>
              )}
              {firstTemplate.caption && (
                <p className="mt-4 max-w-md text-sm leading-relaxed text-[#3F2622]/85">
                  {firstTemplate.caption}
                </p>
              )}
            </div>
            <div className="flex justify-center p-5 sm:p-8 md:col-span-7 md:justify-end">
              <div className="w-fit max-w-full border border-[#3F2622]/12 bg-[#FAF8F6] p-2.5 shadow-sm">
                <ResilientImage
                  src={mediaMap[firstTemplate.id] || firstTemplate.imageUrl}
                  alt={firstTemplate.title || siteContent.brandName}
                  fallbackTitle={firstTemplate.title || siteContent.brandName}
                  className="block max-h-[500px] w-auto max-w-full object-contain"
                />
              </div>
            </div>
          </div>
        )}

        {/* Band 4: Deep Chocolate Editorial Split (Framed Image Left · Space/Text Right) */}
        {secondTemplate && (
          <div className="grid grid-cols-1 items-center border border-[#3F2622]/12 bg-[#3F2622] text-[#FAF8F6] md:grid-cols-12">
            <div className="flex justify-center p-5 sm:p-8 md:col-span-7 md:justify-start">
              <div className="w-fit max-w-full border border-[#EBC9BA]/25 bg-[#FAF8F6] p-2.5 shadow-sm">
                <ResilientImage
                  src={mediaMap[secondTemplate.id] || secondTemplate.imageUrl}
                  alt={secondTemplate.title || siteContent.brandName}
                  fallbackTitle={secondTemplate.title || siteContent.brandName}
                  className="block max-h-[480px] w-auto max-w-full object-contain"
                />
              </div>
            </div>
            <div className="hidden flex-col justify-center px-6 py-10 sm:px-10 md:col-span-5 md:flex lg:px-12">
              {secondTemplate.title && (
                <h3 className="font-serif text-3xl font-medium leading-tight text-white [text-wrap:balance] sm:text-4xl">
                  {secondTemplate.title}
                </h3>
              )}
              {secondTemplate.caption && (
                <p className="mt-4 max-w-md text-sm leading-relaxed text-[#EBC9BA]/90">
                  {secondTemplate.caption}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Band 5: Light Blush Editorial Split (Space/Text Left · Framed Image Right) */}
        {thirdTemplate && (
          <div className="grid grid-cols-1 items-center border border-[#3F2622]/12 bg-[#F6E4DB] text-[#3F2622] md:grid-cols-12">
            <div className="hidden flex-col justify-center px-6 py-8 sm:px-10 md:col-span-5 md:flex lg:px-12">
              {thirdTemplate.title && (
                <h3 className="font-serif text-3xl font-medium leading-tight text-[#3F2622] [text-wrap:balance] sm:text-4xl">
                  {thirdTemplate.title}
                </h3>
              )}
              {thirdTemplate.caption && (
                <p className="mt-4 max-w-md text-sm leading-relaxed text-[#3F2622]/85">
                  {thirdTemplate.caption}
                </p>
              )}
            </div>
            <div className="flex justify-center p-5 sm:p-8 md:col-span-7 md:justify-end">
              <div className="w-fit max-w-full border border-[#3F2622]/12 bg-[#FAF8F6] p-2.5 shadow-sm">
                <ResilientImage
                  src={mediaMap[thirdTemplate.id] || thirdTemplate.imageUrl}
                  alt={thirdTemplate.title || siteContent.brandName}
                  fallbackTitle={thirdTemplate.title || siteContent.brandName}
                  className="block max-h-[500px] w-auto max-w-full object-contain"
                />
              </div>
            </div>
          </div>
        )}

        {/* Any Additional Custom Brand Templates Added in Store */}
        {extraTemplates.map((tpl, index) => {
          const dark = index % 2 === 0;
          return (
            <div
              key={tpl.id}
              className={`grid grid-cols-1 items-center border border-[#3F2622]/12 md:grid-cols-12 ${
                dark ? 'bg-[#3F2622] text-[#FAF8F6]' : 'bg-[#F6E4DB] text-[#3F2622]'
              }`}
            >
              <div className="hidden flex-col justify-center px-6 py-10 sm:px-10 md:col-span-5 md:flex lg:px-12">
                {tpl.title && (
                  <h3
                    className={`font-serif text-3xl font-medium leading-tight [text-wrap:balance] sm:text-4xl ${
                      dark ? 'text-white' : 'text-[#3F2622]'
                    }`}
                  >
                    {tpl.title}
                  </h3>
                )}
                {tpl.caption && (
                  <p
                    className={`mt-4 max-w-md text-sm leading-relaxed ${
                      dark ? 'text-[#EBC9BA]/90' : 'text-[#3F2622]/85'
                    }`}
                  >
                    {tpl.caption}
                  </p>
                )}
              </div>
              <div className="flex justify-center p-5 sm:p-8 md:col-span-7 md:justify-end">
                <div
                  className={`w-fit max-w-full border bg-[#FAF8F6] p-2.5 shadow-sm ${
                    dark ? 'border-[#EBC9BA]/25' : 'border-[#3F2622]/12'
                  }`}
                >
                  <ResilientImage
                    src={mediaMap[tpl.id] || tpl.imageUrl}
                    alt={tpl.title || siteContent.brandName}
                    fallbackTitle={tpl.title || siteContent.brandName}
                    className="block max-h-[480px] w-auto max-w-full object-contain"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
