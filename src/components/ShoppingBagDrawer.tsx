import React, { useState } from 'react';
import { CheckCircle2, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatInr } from '../data/catalog';
import { BagItem } from '../types';
import { ResilientImage } from './ResilientImage';

interface ShoppingBagDrawerProps {
  open: boolean;
  items: BagItem[];
  onClose: () => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
  onClearBag: () => void;
}

export const ShoppingBagDrawer: React.FC<ShoppingBagDrawerProps> = ({
  open,
  items,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearBag,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerCity, setCustomerCity] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(null);
  const [confirmedTotal, setConfirmedTotal] = useState<number>(0);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.priceInr * item.quantity, 0);

  const handleDemoCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || items.length === 0) return;
    const orderNum = `NR-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    setConfirmedTotal(subtotal);
    setConfirmedOrderId(orderNum);
    onClearBag();
  };

  const resetAndClose = () => {
    setConfirmedOrderId(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55" role="dialog" aria-modal="true">
      <div className="flex h-full w-full max-w-md flex-col bg-[#FAF8F6] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#3F2622]/15 px-6 py-5">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#3F2622]" />
            <h2 className="font-serif text-2xl font-medium text-[#1E1513]">Shopping Bag</h2>
          </div>
          <button
            onClick={resetAndClose}
            aria-label="Close shopping bag"
            className="flex h-9 w-9 items-center justify-center text-[#3F2622] hover:bg-[#EBC9BA]/35"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {confirmedOrderId ? (
            <div className="border border-[#3F2622]/20 bg-white p-6">
              <div className="flex items-center gap-2 text-[#23533A]">
                <CheckCircle2 className="h-5 w-5" />
                <span className="text-xs font-semibold tracking-wider uppercase">
                  Demonstration Order Confirmed
                </span>
              </div>
              <h3 className="mt-3 font-serif text-2xl font-medium text-[#1E1513]">
                Order #{confirmedOrderId}
              </h3>
              <p className="mt-2 text-sm text-[#3F2622]/80">
                Thank you, <span className="font-medium text-[#1E1513]">{customerName}</span>. Your
                illustrative NOORELLE commission summary for{' '}
                <span className="font-semibold tabular-nums">{formatInr(confirmedTotal)}</span> has
                been recorded locally.
              </p>
              <div className="mt-4 border-t border-[#3F2622]/10 pt-4 text-xs text-[#3F2622]/70">
                Academic Notice: No real payment gateway or commercial shipment was triggered. This
                checkout flow demonstrates customer order capture for the Class 12 Marketing
                Management project.
              </div>
              <button
                onClick={resetAndClose}
                className="mt-5 w-full bg-[#3F2622] py-2.5 text-sm font-medium text-[#FAF8F6] hover:bg-[#2A1916]"
              >
                Continue Exploring
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-serif text-2xl text-[#1E1513]">Your bag is empty.</p>
              <p className="mt-2 text-sm text-[#3F2622]/70">
                Explore the signature collections or design a custom ring in the 3D Atelier.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex gap-4 border border-[#3F2622]/12 bg-white p-4"
                >
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden border border-[#3F2622]/12 bg-white p-1.5">
                    {item.imageUrl ? (
                      <ResilientImage
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[#3F2622] text-xs font-serif text-[#EBC9BA]">
                        Bespoke
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between min-w-0">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate font-serif text-lg font-medium text-[#1E1513]">
                          {item.name}
                        </h3>
                        <button
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="text-[#3F2622]/50 hover:text-[#7A1F28]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-xs text-[#3F2622]/70">{item.subtitle}</p>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#3F2622]/20">
                        <button
                          onClick={() => onUpdateQty(item.id, -1)}
                          aria-label="Decrease quantity"
                          className="px-2 py-1 text-[#3F2622] hover:bg-[#FAF8F6]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-2.5 text-xs font-medium tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => onUpdateQty(item.id, 1)}
                          aria-label="Increase quantity"
                          className="px-2 py-1 text-[#3F2622] hover:bg-[#FAF8F6]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold text-[#1E1513] tabular-nums">
                        {formatInr(item.priceInr * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Checkout Form */}
        {items.length > 0 && !confirmedOrderId && (
          <form
            onSubmit={handleDemoCheckout}
            className="border-t border-[#3F2622]/15 bg-white px-6 py-5"
          >
            <div className="flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-[0.14em] text-[#3F2622]/70">
                Subtotal (Illustrative INR)
              </span>
              <span className="font-serif text-2xl font-medium text-[#1E1513] tabular-nums">
                {formatInr(subtotal)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#3F2622]/65">
              Complimentary IGI certification & insured presentation box included.
            </p>

            <div className="mt-4 space-y-2.5">
              <input
                type="text"
                required
                placeholder="Customer Full Name (Demo)"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513] focus:border-[#3F2622] focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="tel"
                  required
                  placeholder="Phone"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513] focus:border-[#3F2622] focus:outline-none"
                />
                <input
                  type="text"
                  required
                  placeholder="City"
                  value={customerCity}
                  onChange={(e) => setCustomerCity(e.target.value)}
                  className="w-full border border-[#3F2622]/20 bg-[#FAF8F6] px-3 py-2 text-sm text-[#1E1513] focus:border-[#3F2622] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="mt-4 w-full bg-[#3F2622] py-3 text-sm font-medium text-[#FAF8F6] transition-colors hover:bg-[#2A1916]"
            >
              Place Demonstration Order
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
