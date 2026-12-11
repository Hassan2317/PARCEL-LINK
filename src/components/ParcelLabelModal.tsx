import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Printer, Copy, Check } from 'lucide-react';
import type { Parcel } from '../types/dpcris';
import { formatMwk, formatStatusLabel } from '../lib/api';

interface ParcelLabelModalProps {
  parcel: Parcel | null;
  operatorName: string;
  onClose: () => void;
}

function generateBarcodeBars(code: string): number[] {
  const bars: number[] = [];
  for (let i = 0; i < code.length; i++) {
    const val = code.charCodeAt(i);
    bars.push((val % 3) + 1, ((val >> 2) % 2) + 1, ((val >> 4) % 3) + 1, 1);
  }
  return bars;
}

export const ParcelLabelModal: React.FC<ParcelLabelModalProps> = ({
  parcel,
  operatorName,
  onClose,
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!parcel) return;
    const payload = JSON.stringify({
      system: 'DPCRIS-MW',
      trackingNumber: parcel.trackingNumber,
      operatorId: parcel.operatorId,
      origin: parcel.origin,
      destination: parcel.destination,
    });
    QRCode.toDataURL(payload, { width: 164, margin: 1, color: { dark: '#005288', light: '#FFFFFF' } })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [parcel]);

  if (!parcel) return null;

  const bars = generateBarcodeBars(parcel.trackingNumber);
  let xCursor = 0;

  const handleCopy = () => {
    navigator.clipboard?.writeText(parcel.trackingNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Parcel Waybill Label"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden">
        <div className="h-[3px] logo-accent-bar w-full" />
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Digital Parcel Waybill &amp; QR Manifest</h3>
            <p className="text-[13px] text-slate-500">MACRA DPCRIS standardised scannable tracking label</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Close label preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="border border-slate-300 rounded-lg p-5 bg-white space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/Minimalist_Teal_Isometric_Parcel_Icon_dfd023b7.png"
                  alt="ParcelLink Malawi logo"
                  className="w-9 h-9 object-contain"
                />
                <div>
                  <div className="font-display text-sm font-bold text-[#005288]">ParcelLink Malawi</div>
                  <div className="text-xs text-[#0095D9] font-medium">{operatorName}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {parcel.trackingNumber}
                </div>
                <div className="text-xs text-slate-500">{formatStatusLabel(parcel.serviceType)}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-7 space-y-3 text-[13px]">
                <div>
                  <div className="text-xs text-slate-500">Route Corridor</div>
                  <div className="text-sm font-semibold text-[#005288]">
                    {parcel.origin} → {parcel.destination}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs text-slate-500">Sender</div>
                    <div className="font-medium text-slate-900">{parcel.senderName}</div>
                    <div className="font-mono text-xs text-slate-500">{parcel.senderPhone}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Recipient</div>
                    <div className="font-medium text-slate-900">{parcel.receiverName}</div>
                    <div className="font-mono text-xs text-slate-500">{parcel.receiverPhone}</div>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between font-mono tabular-nums text-xs text-slate-600">
                  <span>{parcel.weightKg} kg</span>
                  <span>{formatMwk(parcel.feeMwk)}</span>
                  <span>SLA {parcel.declaredCommitmentHours}h</span>
                </div>
              </div>

              <div className="sm:col-span-5 flex flex-col items-center justify-center border border-slate-200 rounded-lg p-3 bg-[#F6F9FC]">
                {qrUrl ? (
                  <img src={qrUrl} alt={`QR code for ${parcel.trackingNumber}`} className="w-32 h-32" />
                ) : (
                  <div className="w-32 h-32 flex items-center justify-center text-xs text-slate-400">
                    Generating QR
                  </div>
                )}
                <span className="mt-1.5 font-mono text-xs text-[#005288] font-medium">
                  OTP Suffix: {parcel.verificationCode}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-col items-center">
              <svg
                viewBox="0 0 240 34"
                className="w-full max-w-[260px] h-9"
                role="img"
                aria-label={`Barcode for ${parcel.trackingNumber}`}
              >
                {bars.map((w, idx) => {
                  const x = xCursor;
                  xCursor += w * 2.1;
                  if (idx % 2 === 1) return null;
                  return <rect key={idx} x={x} y={0} width={w * 1.8} height={34} fill="#0F172A" />;
                })}
              </svg>
              <span className="mt-1 font-mono text-xs tracking-widest text-slate-700 tabular-nums">
                {parcel.trackingNumber}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-4 h-4 text-[#00A8A8]" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied Tracking Code' : 'Copy Tracking Code'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              Print Waybill
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
