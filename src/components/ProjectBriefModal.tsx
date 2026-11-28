import React from 'react';
import { X } from 'lucide-react';

interface ProjectBriefModalProps {
  open: boolean;
  onClose: () => void;
}

export const ProjectBriefModal: React.FC<ProjectBriefModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="brief-title"
    >
      <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto bg-[#FAF8F6] p-6 shadow-2xl sm:p-10">
        <button
          onClick={onClose}
          aria-label="Close academic project brief"
          className="absolute top-5 right-5 flex h-9 w-9 items-center justify-center text-[#3F2622] hover:bg-[#EBC9BA]/40"
        >
          <X className="h-5 w-5" />
        </button>

        <p className="text-xs font-medium tracking-[0.2em] text-[#3F2622]/70 uppercase">
          Class 12 CBSE Business Studies · Marketing Management
        </p>
        <h2 id="brief-title" className="mt-2 font-serif text-3xl font-medium text-[#1E1513]">
          NOORELLE Brand & Marketing Strategy
        </h2>
        <p className="mt-2 text-sm text-[#3F2622]/80">
          Tagline: <span className="font-serif italic text-base">Grown to be yours.</span>
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[#3F2622]/15 pt-6 sm:grid-cols-2">
          <div className="border border-[#3F2622]/12 bg-white p-4">
            <h3 className="font-serif text-lg font-medium text-[#1E1513]">1. Product</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#3F2622]/80">
              IGI-certified CVD lab-grown diamond fine jewellery in recycled 18k gold and 925
              silver. Differentiated by bespoke 3D customization (5 cuts, 4 carats, 4 metals, 5 band
              architectures).
            </p>
          </div>
          <div className="border border-[#3F2622]/12 bg-white p-4">
            <h3 className="font-serif text-lg font-medium text-[#1E1513]">2. Price</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#3F2622]/80">
              Value-based transparent INR pricing (illustrative range ₹18,000 – ₹1,14,000), offering
              accessible modern luxury at ~65–75% lower cost than equivalent mined solitaires.
            </p>
          </div>
          <div className="border border-[#3F2622]/12 bg-white p-4">
            <h3 className="font-serif text-lg font-medium text-[#1E1513]">3. Place (Distribution)</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#3F2622]/80">
              Direct-to-consumer digital flagship powered by WebAR try-on, reducing physical
              inventory overhead while enabling nationwide insured delivery.
            </p>
          </div>
          <div className="border border-[#3F2622]/12 bg-white p-4">
            <h3 className="font-serif text-lg font-medium text-[#1E1513]">4. Promotion</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#3F2622]/80">
              Interactive experiential marketing via live camera AR snapshots, editorial lookbooks,
              and ethical sustainability storytelling targeting Gen-Z and millennial buyers.
            </p>
          </div>
        </div>

        <div className="mt-6 border border-[#3F2622]/15 bg-[#EBC9BA]/25 p-4 text-xs leading-relaxed text-[#3F2622]">
          <p className="font-semibold text-[#1E1513]">
            Demonstration vs. Production Scope Notice
          </p>
          <p className="mt-1">
            Live Technology Working Now: Real-time MediaPipe Hand Landmarker AR tracking, Three.js
            3D procedural ring builder, GLTFExporter/GLTFLoader pipeline, interactive shopping bag,
            and IndexedDB Admin Studio. Illustrative Academic Features: INR pricing, IGI batch
            claims, and local demonstration order confirmation (no live payment gateway or commercial
            GST billing).
          </p>
        </div>
      </div>
    </div>
  );
};
