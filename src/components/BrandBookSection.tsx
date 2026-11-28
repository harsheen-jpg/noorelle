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
        {/* Band 1: Atmospheric Top Title Banner */}
        <div className="relative flex min-h-[240px] items-center justify-center overflow-hidden bg-[#1D1210] px-6 py-14 text-center sm:min-h-[300px] lg:min-h-[340px]">
          <ResilientImage
            src={bannerSrc}
            alt={siteContent.brandName}
            fallbackTitle={siteContent.brandName}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-b from-[#1A100E]/55 via-[#1A100E]/65 to-[#1A100E]/75"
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

        {/* Band 2: Brand Logo & Brand Intro (Deep Chocolate) */}
        <div className="grid grid-cols-1 items-center bg-[#3A2420] text-[#FAF8F6] lg:grid-cols-12">
          <div className="flex items-center justify-center p-8 sm:p-12 lg:col-span-5">
            <ResilientImage
              src={logoSrc}
              alt={`${siteContent.brandName} — ${siteContent.tagline}`}
              fallbackTitle={siteContent.brandName}
              className="max-h-[260px] w-full object-contain sm:max-h-[300px]"
            />
          </div>

          <div className="flex flex-col justify-center px-6 pt-2 pb-10 sm:px-12 sm:pb-12 lg:col-span-7 lg:py-12 lg:pr-14 lg:pl-4">
            <h2 className="font-serif text-3xl font-medium tracking-[0.14em] text-white sm:text-4xl">
              {siteContent.brandName}
            </h2>
            <p className="mt-1.5 font-serif text-xl italic text-[#EBC9BA]">
              {siteContent.tagline}
            </p>
            <p className="mt-5 max-w-xl text-sm leading-[1.8] text-[#FAF8F6]/85 sm:text-base">
              {siteContent.brandOverview}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                onClick={() => onNavigate('ar')}
                className="inline-flex min-h-[44px] items-center gap-2 bg-[#EBC9BA] px-5 py-2.5 text-xs font-medium tracking-[0.12em] text-[#3F2622] uppercase transition-colors hover:bg-white whitespace-nowrap shrink-0"
              >
                <Camera className="h-4 w-4" />
                Try On in AR
              </button>
              <button
                onClick={() => onNavigate('customizer')}
                className="inline-flex min-h-[44px] items-center gap-2 border border-[#EBC9BA]/45 px-5 py-2.5 text-xs font-medium tracking-[0.12em] text-[#FAF8F6] uppercase transition-colors hover:border-[#EBC9BA] hover:bg-[#EBC9BA]/15 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4 text-[#EBC9BA]" />
                Design Your Ring
              </button>
            </div>
          </div>
        </div>

        {/* Band 3: Light Blush Editorial Split (Text Left / Image Right) */}
        {firstTemplate && (
          <div className="grid grid-cols-1 items-stretch bg-[#F6E4DB] text-[#3F2622] md:grid-cols-12">
            <div className="flex flex-col justify-center px-6 py-10 sm:px-10 md:col-span-5 lg:px-12">
              <h3 className="font-serif text-3xl font-medium leading-tight text-[#3F2622] [text-wrap:balance] sm:text-4xl">
                {firstTemplate.title}
              </h3>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-[#3F2622]/85">
                {firstTemplate.caption}
              </p>
            </div>
            <div className="min-h-[260px] overflow-hidden bg-[#181210] md:col-span-7 md:min-h-[340px]">
              <ResilientImage
                src={mediaMap[firstTemplate.id] || firstTemplate.imageUrl}
                alt={firstTemplate.title}
                fallbackTitle={firstTemplate.title}
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        )}

        {/* Band 4: Deep Chocolate Editorial Split (Image Left / Text Right) */}
        {secondTemplate && (
          <div className="grid grid-cols-1 items-stretch bg-[#3F2622] text-[#FAF8F6] md:grid-cols-12">
            <div className="min-h-[260px] overflow-hidden bg-[#181210] md:col-span-7 md:min-h-[340px]">
              <ResilientImage
                src={mediaMap[secondTemplate.id] || secondTemplate.imageUrl}
                alt={secondTemplate.title}
                fallbackTitle={secondTemplate.title}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex flex-col justify-center px-6 py-10 sm:px-10 md:col-span-5 lg:px-12">
              <h3 className="font-serif text-3xl font-medium leading-tight text-white [text-wrap:balance] sm:text-4xl">
                {secondTemplate.title}
              </h3>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-[#EBC9BA]/90">
                {secondTemplate.caption}
              </p>
            </div>
          </div>
        )}

        {/* Band 5: Light Blush Centered Showcase */}
        {thirdTemplate && (
          <div className="bg-[#F6E4DB] px-6 py-10 text-center text-[#3F2622] sm:px-12 sm:py-12">
            <div className="mx-auto max-w-3xl overflow-hidden bg-[#181210]">
              <div className="aspect-[16/9] w-full">
                <ResilientImage
                  src={mediaMap[thirdTemplate.id] || thirdTemplate.imageUrl}
                  alt={thirdTemplate.title}
                  fallbackTitle={thirdTemplate.title}
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
            <h3 className="mt-7 font-serif text-3xl font-medium text-[#3F2622] [text-wrap:balance] sm:text-4xl">
              {thirdTemplate.title}
            </h3>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#3F2622]/85">
              {thirdTemplate.caption}
            </p>
          </div>
        )}

        {/* Any Additional Custom Brand Templates Added in Store */}
        {extraTemplates.map((tpl, index) => {
          const dark = index % 2 === 0;
          return (
            <div
              key={tpl.id}
              className={`grid grid-cols-1 items-stretch md:grid-cols-12 ${
                dark ? 'bg-[#3F2622] text-[#FAF8F6]' : 'bg-[#F6E4DB] text-[#3F2622]'
              }`}
            >
              <div className="flex flex-col justify-center px-6 py-10 sm:px-10 md:col-span-5 lg:px-12">
                <h3
                  className={`font-serif text-3xl font-medium leading-tight [text-wrap:balance] sm:text-4xl ${
                    dark ? 'text-white' : 'text-[#3F2622]'
                  }`}
                >
                  {tpl.title}
                </h3>
                <p
                  className={`mt-4 max-w-md text-sm leading-relaxed ${
                    dark ? 'text-[#EBC9BA]/90' : 'text-[#3F2622]/85'
                  }`}
                >
                  {tpl.caption}
                </p>
              </div>
              <div className="min-h-[260px] overflow-hidden bg-[#181210] md:col-span-7 md:min-h-[340px]">
                <ResilientImage
                  src={mediaMap[tpl.id] || tpl.imageUrl}
                  alt={tpl.title}
                  fallbackTitle={tpl.title}
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
