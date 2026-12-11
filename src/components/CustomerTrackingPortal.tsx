import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  FileUp,
  Languages,
  Lock,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { dpcrisApi, formatRelativeTime, formatStatusLabel } from '../lib/api';
import type { Complaint, ParcelStatus, PublicParcelView } from '../types/dpcris';

interface CustomerTrackingPortalProps {
  initialTrackingNumber?: string;
  refreshSignal: number;
  onDataChanged: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'customer' | 'assistant';
  text: string;
  timestamp: string;
  verified?: boolean;
}

const FIVE_STAGES: Array<{
  key: string;
  label: string;
  subtitle: string;
  matches: ParcelStatus[];
}> = [
  {
    key: 'registered',
    label: '1. Parcel registered',
    subtitle: 'Sender registered parcel',
    matches: ['registered'],
  },
  {
    key: 'collected',
    label: '2. Collected',
    subtitle: 'Courier agent confirmed collection',
    matches: ['collected', 'sorting', 'dispatched'],
  },
  {
    key: 'in_transit',
    label: '3. In transit',
    subtitle: 'Parcel moving to destination',
    matches: ['in_transit', 'arrived_hub'],
  },
  {
    key: 'out_for_delivery',
    label: '4. Out for delivery',
    subtitle: 'Awaiting delivery',
    matches: ['out_for_delivery', 'failed_delivery'],
  },
  {
    key: 'delivered',
    label: '5. Delivered',
    subtitle: 'Delivery completed',
    matches: ['delivered'],
  },
];

function getStageIndex(status: ParcelStatus): number {
  const idx = FIVE_STAGES.findIndex((s) => s.matches.includes(status));
  return idx === -1 ? 0 : idx;
}

export const CustomerTrackingPortal: React.FC<CustomerTrackingPortalProps> = ({
  initialTrackingNumber,
  refreshSignal,
  onDataChanged,
}) => {
  const [trackingInput, setTrackingInput] = useState(initialTrackingNumber || 'PLM-2027-000125');
  const [parcel, setParcel] = useState<PublicParcelView | null>(null);
  const [availableParcels, setAvailableParcels] = useState<
    Array<{
      trackingNumber: string;
      operatorName: string;
      origin: string;
      destination: string;
      currentStatus: ParcelStatus;
      verificationHint: string;
    }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);

  const [receiptCode, setReceiptCode] = useState('');
  const [receiptMsg, setReceiptMsg] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const [showComplaintForm, setShowComplaintForm] = useState(false);
  const [complaintName, setComplaintName] = useState('');
  const [complaintPhone, setComplaintPhone] = useState('+265 999 ');
  const [complaintCategory, setComplaintCategory] = useState<Complaint['category']>('delay');
  const [complaintDesc, setComplaintDesc] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<string>('');
  const [complaintSuccess, setComplaintSuccess] = useState<string | null>(null);
  const [submittingComplaint, setSubmittingComplaint] = useState(false);

  const [language, setLanguage] = useState<'en' | 'ny'>('en');
  const [chatVerifyCode, setChatVerifyCode] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      sender: 'assistant',
      text: 'Welcome to ParcelLink Malawi Support. Enter your 4-digit recipient phone suffix above to verify your identity, then ask about your parcel status, delivery milestones, or how to lodge a complaint (English or Chichewa).',
      timestamp: new Date().toISOString(),
    },
  ]);

  const loadDirectory = async () => {
    try {
      const res = await dpcrisApi.listPublicParcels();
      setAvailableParcels(res.parcels);
    } catch {
      // ignore
    }
  };

  const fetchParcel = async (code: string) => {
    if (!code.trim()) return;
    setLoading(true);
    setTrackError(null);
    setReceiptMsg(null);
    setComplaintSuccess(null);
    try {
      const view = await dpcrisApi.trackParcel(code.trim());
      setParcel(view);
      setTrackingInput(view.trackingNumber);
    } catch (err) {
      setParcel(null);
      setTrackError(err instanceof Error ? err.message : 'Unable to locate parcel.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDirectory();
  }, [refreshSignal]);

  useEffect(() => {
    const code = initialTrackingNumber || trackingInput || 'PLM-2027-000125';
    fetchParcel(code);
  }, [initialTrackingNumber, refreshSignal]);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchParcel(trackingInput);
  };

  const handleConfirmReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parcel) return;
    setConfirming(true);
    setReceiptMsg(null);
    try {
      const res = await dpcrisApi.confirmReceipt(parcel.trackingNumber, receiptCode);
      setParcel(res.parcel);
      setReceiptCode('');
      setReceiptMsg('Receipt verified and confirmed in DPCRIS.');
      onDataChanged();
    } catch (err) {
      setReceiptMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setConfirming(false);
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parcel) return;
    setSubmittingComplaint(true);
    setComplaintSuccess(null);
    try {
      const { complaint } = await dpcrisApi.submitComplaint({
        trackingNumber: parcel.trackingNumber,
        customerName: complaintName,
        customerPhone: complaintPhone,
        category: complaintCategory,
        description: complaintDesc,
        evidenceFileName: evidenceFile || undefined,
        evidenceSummary: evidenceFile
          ? `Customer uploaded supporting evidence document: ${evidenceFile}`
          : undefined,
      });
      setComplaintSuccess(
        `Complaint ${complaint.complaintId} logged and routed to ${parcel.operatorName} & MACRA Consumer Affairs.`
      );
      setComplaintDesc('');
      setEvidenceFile('');
      setShowComplaintForm(false);
      onDataChanged();
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Unable to lodge complaint.');
    } finally {
      setSubmittingComplaint(false);
    }
  };

  const sendChatMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? chatInput).trim();
    if (!prompt) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'customer',
      text: prompt,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setChatInput('');
    setChatBusy(true);
    setChatError(null);

    try {
      const res = await dpcrisApi.customerAiChat({
        message: prompt,
        language,
        trackingNumber: parcel?.trackingNumber || trackingInput,
        verificationCode: chatVerifyCode,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: res.reply,
          timestamp: new Date().toISOString(),
          verified: res.identityVerified,
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Support assistant unavailable.');
    } finally {
      setChatBusy(false);
    }
  };

  const currentHint = availableParcels.find(
    (p) => p.trackingNumber === parcel?.trackingNumber
  )?.verificationHint;

  const activeStage = parcel ? getStageIndex(parcel.currentStatus) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#005288]">
          Consumer Parcel Tracking &amp; AI Support
        </h1>
        <p className="text-sm sm:text-[15px] text-slate-600 mt-1.5">
          Verify courier licensing, track delivery progress, confirm receipt, submit evidence-backed complaints, or consult the bilingual AI assistant.
        </p>
      </div>

      {/* Tracking Search Bar + Quick Sample Selector */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="h-[3px] logo-accent-bar w-full" />
        <div className="p-5 space-y-3">
          <form onSubmit={handleTrackSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#0095D9] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={trackingInput}
                onChange={(e) => setTrackingInput(e.target.value)}
                placeholder="Enter tracking number (e.g. PLM-2027-000125)"
                className="w-full pl-10 pr-4 py-2.5 text-[15px] font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {loading ? 'Searching...' : 'Track Parcel'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] text-slate-600">
            <span>Quick-select active tracking numbers:</span>
            {availableParcels.slice(0, 5).map((item) => (
              <button
                key={item.trackingNumber}
                type="button"
                onClick={() => fetchParcel(item.trackingNumber)}
                className={`font-mono transition-colors ${
                  parcel?.trackingNumber === item.trackingNumber
                    ? 'text-[#005288] font-semibold underline'
                    : 'text-[#0095D9] hover:text-[#005288] hover:underline'
                }`}
              >
                {item.trackingNumber}
              </button>
            ))}
          </div>
        </div>
      </div>

      {trackError && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-[13px] text-red-800">
          {trackError}
        </div>
      )}

      {complaintSuccess && (
        <div className="bg-[#EFF6FB] border border-[#00A8A8]/40 rounded-lg px-4 py-3 text-[13px] text-[#005288] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#00A8A8] shrink-0" />
          <span>{complaintSuccess}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT 7 COLS: PARCEL TRACKING CARD, TIMELINE, NOTIFICATIONS & COMPLAINTS */}
        <div className="xl:col-span-7 space-y-6">
          {parcel && (
            <>
              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Tracking Number</div>
                    <div className="font-mono text-2xl font-bold text-[#005288] tabular-nums mt-0.5">
                      {parcel.trackingNumber}
                    </div>
                    <div className="text-[13px] text-slate-600 mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-800">{parcel.operatorName}</span>
                      <span className="text-slate-300">·</span>
                      <span
                        className={`font-semibold ${
                          parcel.operatorLicenceStatus === 'valid'
                            ? 'text-[#00A8A8]'
                            : parcel.operatorLicenceStatus === 'expiring_soon'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        MACRA Licence: {formatStatusLabel(parcel.operatorLicenceStatus)}
                      </span>
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <div className="text-xs font-medium text-slate-500">Current Status</div>
                    <div className="text-lg font-bold text-slate-900 mt-0.5">
                      {formatStatusLabel(parcel.currentStatus)}
                    </div>
                    <div
                      className={`text-[13px] font-semibold mt-0.5 ${
                        parcel.slaStatus === 'breached'
                          ? 'text-red-700'
                          : parcel.slaStatus === 'delayed' || parcel.slaStatus === 'approaching_deadline'
                            ? 'text-amber-700'
                            : 'text-[#00A8A8]'
                      }`}
                    >
                      SLA: {formatStatusLabel(parcel.slaStatus)} ({parcel.declaredCommitmentHours}h standard)
                    </div>
                  </div>
                </div>

                {/* Privacy-Minimized Shipment Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-[13px]">
                  <div>
                    <div className="text-xs text-slate-500">Origin</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{parcel.origin}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Destination</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{parcel.destination}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Sender (Masked)</div>
                    <div className="font-medium text-slate-800 mt-0.5">{parcel.senderMasked}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Recipient (Masked)</div>
                    <div className="font-medium text-slate-800 mt-0.5">{parcel.receiverMasked}</div>
                  </div>
                </div>

                {/* 5-Stage Milestone Progress List */}
                <div className="space-y-3 pt-1">
                  <h2 className="text-base font-semibold text-slate-900">Delivery Progress</h2>
                  <ol className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                    {FIVE_STAGES.map((stage, idx) => {
                      const isDone = idx < activeStage || (idx === 4 && parcel.currentStatus === 'delivered');
                      const isCurrent = idx === activeStage && parcel.currentStatus !== 'delivered';
                      return (
                        <li
                          key={stage.key}
                          className={`px-4 py-3.5 flex items-center justify-between gap-4 text-[13px] ${
                            isCurrent ? 'bg-[#EFF6FB]' : ''
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <span
                              className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 ${
                                isDone
                                  ? 'bg-[#00A8A8] text-white'
                                  : isCurrent
                                    ? 'bg-[#005288] text-white'
                                    : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              {isDone ? '✓' : idx + 1}
                            </span>
                            <div>
                              <div
                                className={`font-semibold ${
                                  isDone || isCurrent ? 'text-slate-900' : 'text-slate-400'
                                }`}
                              >
                                {stage.label}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {idx === 4 && parcel.customerConfirmedReceipt
                                  ? 'Recipient confirmed physical receipt'
                                  : stage.subtitle}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`font-mono text-xs whitespace-nowrap font-medium ${
                              isDone
                                ? 'text-[#00A8A8]'
                                : isCurrent
                                  ? 'text-[#005288]'
                                  : 'text-slate-400'
                            }`}
                          >
                            {isDone ? 'Completed' : isCurrent ? 'Active Stage' : 'Pending'}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>

                {/* Chronological Scan History */}
                <div className="space-y-3">
                  <h3 className="text-base font-semibold text-slate-900">Verified Tracking Events</h3>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {[...parcel.events].reverse().map((ev) => (
                      <div key={ev.eventId} className="px-4 py-3.5 text-[13px] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                        <div>
                          <div className="font-semibold text-[#005288]">
                            {formatStatusLabel(ev.eventType)} — {ev.location}
                          </div>
                          <div className="text-slate-600 mt-0.5">{ev.description}</div>
                        </div>
                        <div className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                          {new Date(ev.timestamp).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Consumer Actions */}
                <div className="pt-4 border-t border-slate-200 flex flex-col md:flex-row md:items-end justify-between gap-4">
                  {!parcel.customerConfirmedReceipt ? (
                    <form onSubmit={handleConfirmReceipt} className="flex flex-wrap items-end gap-2.5">
                      <label className="text-[13px]">
                        <span className="font-medium text-slate-700 block">
                          Confirm Receipt (Last 4 digits of recipient phone{currentHint ? ` · demo: ${currentHint}` : ''})
                        </span>
                        <input
                          type="text"
                          maxLength={4}
                          value={receiptCode}
                          onChange={(e) => setReceiptCode(e.target.value)}
                          placeholder="e.g. 4125"
                          className="mt-1.5 w-44 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={confirming || receiptCode.length < 4}
                        className="px-4 py-2.5 text-[13px] font-semibold text-white bg-[#00A8A8] rounded-lg hover:bg-[#008C8C] disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {confirming ? 'Verifying...' : 'Confirm Receipt'}
                      </button>
                    </form>
                  ) : (
                    <div className="text-[13px] text-[#00A8A8] font-semibold flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4" />
                      Customer receipt verified and archived
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowComplaintForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap shrink-0"
                  >
                    <AlertCircle className="w-4 h-4" />
                    {showComplaintForm ? 'Close Complaint Form' : 'Lodge Complaint / Upload Evidence'}
                  </button>
                </div>

                {receiptMsg && (
                  <div className="text-[13px] text-[#005288] bg-[#EFF6FB] border border-[#0095D9]/30 rounded-md px-3.5 py-2.5">
                    {receiptMsg}
                  </div>
                )}

                {showComplaintForm && (
                  <form
                    onSubmit={handleSubmitComplaint}
                    className="bg-[#F6F9FC] border border-slate-200 rounded-lg p-5 space-y-4 text-[13px]"
                  >
                    <h3 className="text-base font-semibold text-[#005288]">
                      Submit Consumer Complaint for {parcel.trackingNumber}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="block">
                        <span className="font-medium text-slate-700">Your Name</span>
                        <input
                          type="text"
                          required
                          value={complaintName}
                          onChange={(e) => setComplaintName(e.target.value)}
                          placeholder="Full name"
                          className="mt-1.5 w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                        />
                      </label>
                      <label className="block">
                        <span className="font-medium text-slate-700">Phone Number</span>
                        <input
                          type="text"
                          required
                          value={complaintPhone}
                          onChange={(e) => setComplaintPhone(e.target.value)}
                          className="mt-1.5 w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono"
                        />
                      </label>
                      <label className="block">
                        <span className="font-medium text-slate-700">Issue Category</span>
                        <select
                          value={complaintCategory}
                          onChange={(e) =>
                            setComplaintCategory(e.target.value as Complaint['category'])
                          }
                          className="mt-1.5 w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                        >
                          <option value="delay">Delivery Delay / SLA Breach</option>
                          <option value="damaged">Damaged Parcel</option>
                          <option value="missing">Missing / Unaccounted</option>
                          <option value="overcharge">Fee Overcharge</option>
                          <option value="service_conduct">Agent Conduct</option>
                        </select>
                      </label>
                    </div>

                    <label className="block">
                      <span className="font-medium text-slate-700">Complaint Description</span>
                      <textarea
                        rows={3}
                        required
                        value={complaintDesc}
                        onChange={(e) => setComplaintDesc(e.target.value)}
                        placeholder="Describe what happened so the operator and MACRA Consumer Affairs can investigate..."
                        className="mt-1.5 w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm"
                      />
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                        <FileUp className="w-4 h-4 text-[#0095D9]" />
                        <span>{evidenceFile || 'Attach Supporting Evidence (Receipt / Photo)'}</span>
                        <input
                          type="file"
                          className="hidden"
                          onChange={(e) => setEvidenceFile(e.target.files?.[0]?.name ?? '')}
                        />
                      </label>

                      <button
                        type="submit"
                        disabled={submittingComplaint}
                        className="px-4 py-2.5 text-[13px] font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60"
                      >
                        {submittingComplaint ? 'Submitting...' : 'Submit Complaint to DPCRIS'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Multi-Channel Notifications History */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#0095D9]" />
                    <h3 className="text-base font-semibold text-slate-900">
                      Automated Notifications Log (SMS · WhatsApp · Email)
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-[#005288] font-semibold tabular-nums">
                    {parcel.notifications.length} sent
                  </span>
                </div>
                <div className="divide-y divide-slate-200">
                  {parcel.notifications.length === 0 ? (
                    <div className="p-5 text-[13px] text-slate-500">
                      No automated notifications recorded for this parcel yet.
                    </div>
                  ) : (
                    parcel.notifications.map((n) => (
                      <div key={n.notificationId} className="px-5 py-3.5 text-[13px] space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#005288]">
                            {n.channel} · {n.notificationType}
                          </span>
                          <span className="font-mono text-xs text-slate-500 tabular-nums">
                            {formatRelativeTime(n.createdAt)} · {n.deliveryStatus}
                          </span>
                        </div>
                        <p className="text-slate-700">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* RIGHT 5 COLS: IDENTITY-VERIFIED BILINGUAL AI CUSTOMER SUPPORT ASSISTANT */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col xl:sticky xl:top-20">
          <div className="h-[3px] logo-accent-bar w-full" />
          <div className="px-5 py-4 border-b border-slate-200 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#0095D9]" />
                <h2 className="text-[15px] font-semibold text-[#005288]">
                  Identity-Verified AI Support Assistant
                </h2>
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-[#E9F1F7] rounded-md text-xs">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-2.5 py-1 rounded font-medium transition-colors ${
                    language === 'en' ? 'bg-white text-[#005288] shadow-sm font-semibold' : 'text-slate-600'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('ny')}
                  className={`px-2.5 py-1 rounded font-medium transition-colors ${
                    language === 'ny' ? 'bg-white text-[#005288] shadow-sm font-semibold' : 'text-slate-600'
                  }`}
                >
                  Chichewa
                </button>
              </div>
            </div>

            <div className="bg-[#F6F9FC] border border-slate-200 rounded-lg p-3.5 space-y-2 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                  {chatVerifyCode.length === 4 && chatVerifyCode === currentHint ? (
                    <Unlock className="w-4 h-4 text-[#00A8A8]" />
                  ) : (
                    <Lock className="w-4 h-4 text-amber-700" />
                  )}
                  Identity Verification Gate
                </span>
                <span className="font-mono text-xs text-[#005288] font-medium">
                  {parcel?.trackingNumber ?? 'No parcel'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={4}
                  value={chatVerifyCode}
                  onChange={(e) => setChatVerifyCode(e.target.value)}
                  placeholder={`Last 4 digits${currentHint ? ` (demo: ${currentHint})` : ''}`}
                  className="flex-1 px-3 py-2 text-[13px] font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                />
                {currentHint && chatVerifyCode !== currentHint && (
                  <button
                    type="button"
                    onClick={() => setChatVerifyCode(currentHint)}
                    className="px-3 py-2 text-xs font-semibold text-[#005288] border border-[#0095D9]/40 bg-white rounded-md hover:bg-[#EFF6FB] whitespace-nowrap shrink-0"
                  >
                    Auto-fill {currentHint}
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Grounded strictly in verified DPCRIS records. Parcel location is withheld until identity is verified.
              </p>
            </div>
          </div>

          <div className="p-4 space-y-3 h-[350px] overflow-y-auto bg-[#F6F9FC]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'customer' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-lg px-4 py-3 text-[13.5px] leading-relaxed ${
                    m.sender === 'customer'
                      ? 'bg-[#005288] text-white'
                      : 'bg-white border border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="whitespace-pre-line">{m.text}</div>
                  {m.sender === 'assistant' && m.verified !== undefined && (
                    <div className="mt-2 pt-1.5 border-t border-slate-100 text-[11px] font-mono text-[#0095D9]">
                      {m.verified
                        ? 'Verified DPCRIS record retrieved'
                        : 'Privacy gate active · verification required'}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {chatBusy && (
              <div className="text-[13px] text-slate-500 italic">
                Querying verified DPCRIS parcel records...
              </div>
            )}
            {chatError && (
              <div className="text-[13px] text-red-700 bg-red-50 border border-red-200 rounded-md p-3">
                {chatError}
              </div>
            )}
          </div>

          <div className="p-4 border-t border-slate-200 space-y-3 bg-white">
            <div className="flex flex-wrap gap-1.5">
              {(language === 'en'
                ? [
                    `Where is my parcel ${parcel?.trackingNumber || 'PLM-2027-000125'}?`,
                    'Explain my delivery status',
                    'How do I escalate a delayed parcel to MACRA?',
                  ]
                : [
                    `Katundu wanga ${parcel?.trackingNumber || 'PLM-2027-000125'} ali kuti?`,
                    'Fotokozani mmene katundu akuyendera',
                    'Ndingapereke bwanji madandaulo ku MACRA?',
                  ]
              ).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendChatMessage(q)}
                  disabled={chatBusy}
                  className="text-xs text-[#005288] bg-[#EFF6FB] hover:bg-[#E0F0FA] border border-[#0095D9]/25 rounded-md px-3 py-1.5 text-left transition-colors font-medium"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChatMessage();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  language === 'ny'
                    ? 'Funsani za katundu wanu mu Chichewa...'
                    : 'Ask about your parcel or complaint process...'
                }
                className="flex-1 px-3.5 py-2.5 text-[13.5px] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
              />
              <button
                type="submit"
                disabled={chatBusy || !chatInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Languages className="w-3.5 h-3.5 text-[#0095D9]" />
              <span>Bilingual English &amp; Chichewa assistant · Unresolved issues escalate to human officers.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
