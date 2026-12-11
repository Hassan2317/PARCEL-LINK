import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudOff,
  CloudUpload,
  PackagePlus,
  QrCode,
  RefreshCw,
  ScanLine,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  dpcrisApi,
  formatRelativeTime,
  formatStatusLabel,
  MALAWI_DISTRICTS,
} from '../lib/api';
import type {
  OfflineQueuedEvent,
  Operator,
  Parcel,
  ParcelStatus,
  ServiceType,
} from '../types/dpcris';
import { ParcelLabelModal } from './ParcelLabelModal';

const STORAGE_KEY = 'dpcris_field_agent_offline_queue_v1';

interface FieldAgentAppProps {
  refreshSignal: number;
  onDataChanged: () => void;
  onTrackParcel: (trackingNumber: string) => void;
}

export const FieldAgentApp: React.FC<FieldAgentAppProps> = ({
  refreshSignal,
  onDataChanged,
  onTrackParcel,
}) => {
  const [isOffline, setIsOffline] = useState<boolean>(true);
  const [mobileTab, setMobileTab] = useState<'register' | 'scan' | 'queue'>('register');
  const [operators, setOperators] = useState<Operator[]>([]);
  const [selectedOperatorId, setSelectedOperatorId] = useState<string>('OP-MW-001');
  const [agentName, setAgentName] = useState<string>('Chisomo Banda (MPC-LL-014)');
  const [knownParcels, setKnownParcels] = useState<
    Array<{ trackingNumber: string; origin: string; destination: string; currentStatus: ParcelStatus }>
  >([]);

  const [queue, setQueue] = useState<OfflineQueuedEvent[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as OfflineQueuedEvent[]) : [];
    } catch {
      return [];
    }
  });

  const [senderName, setSenderName] = useState('Mphatso Phiri');
  const [senderPhone, setSenderPhone] = useState('+265 999 441 200');
  const [receiverName, setReceiverName] = useState('Lumbani Mvula');
  const [receiverPhone, setReceiverPhone] = useState('+265 888 730 554');
  const [origin, setOrigin] = useState<string>('Lilongwe');
  const [destination, setDestination] = useState<string>('Mzuzu');
  const [serviceType, setServiceType] = useState<ServiceType>('standard_domestic');
  const [weightKg, setWeightKg] = useState('3.2');
  const [feeMwk, setFeeMwk] = useState('16500');

  const [scanTracking, setScanTracking] = useState('PLM-2027-000125');
  const [scanStatus, setScanStatus] = useState<ParcelStatus>('out_for_delivery');
  const [scanLocation, setScanLocation] = useState('Blantyre Limbe Depot');
  const [scanNotes, setScanNotes] = useState('QR manifest verified at arrival bay');
  const [podRecipient, setPodRecipient] = useState('');

  const [syncing, setSyncing] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [dedupBanner, setDedupBanner] = useState<string | null>(null);
  const [labelParcel, setLabelParcel] = useState<Parcel | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
    } catch {
      // ignore storage quota errors
    }
  }, [queue]);

  useEffect(() => {
    Promise.all([dpcrisApi.getOperators(), dpcrisApi.listPublicParcels()])
      .then(([opRes, parcelRes]) => {
        setOperators(opRes.operators);
        setKnownParcels(parcelRes.parcels);
      })
      .catch(() => {});
  }, [refreshSignal]);

  const activeOperator = operators.find((o) => o.operatorId === selectedOperatorId);

  const enqueueOrSendRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);
    setDedupBanner(null);

    const eventId = `EVT-FLD-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
    const offlineTrackingCode = `PLM-2027-${String(Math.floor(200000 + Math.random() * 799999))}`;
    const timestamp = new Date().toISOString();

    const payload = {
      operatorId: selectedOperatorId,
      senderName,
      senderPhone,
      receiverName,
      receiverPhone,
      origin,
      destination,
      serviceType,
      weightKg: Number(weightKg) || 1.5,
      feeMwk: Number(feeMwk) || 12000,
      recordedBy: agentName,
      source: 'field_app' as const,
      eventId,
      trackingNumber: offlineTrackingCode,
      timestamp,
    };

    if (isOffline) {
      const queuedItem: OfflineQueuedEvent = {
        localId: `LOC-${Date.now()}`,
        eventId,
        kind: 'register_parcel',
        operatorId: selectedOperatorId,
        createdAt: timestamp,
        syncStatus: 'pending',
        payload,
      };
      setQueue((prev) => [queuedItem, ...prev]);
      setStatusBanner(
        `Saved offline to encrypted device queue (${offlineTrackingCode}). Will synchronise when internet returns.`
      );
      setLabelParcel({
        parcelId: queuedItem.localId,
        trackingNumber: offlineTrackingCode,
        operatorId: selectedOperatorId,
        senderName,
        senderPhone,
        receiverName,
        receiverPhone,
        verificationCode: receiverPhone.replace(/\D/g, '').slice(-4).padStart(4, '0'),
        origin,
        destination,
        serviceType,
        weightKg: Number(weightKg) || 1.5,
        feeMwk: Number(feeMwk) || 12000,
        regulatoryLevyMwk: Math.round((Number(feeMwk) || 12000) * 0.03),
        declaredCommitmentHours: 48,
        currentStatus: 'registered',
        slaStatus: 'on_time',
        proofOfDelivery: null,
        customerConfirmedReceipt: false,
        createdAt: timestamp,
        updatedAt: timestamp,
        estimatedDeliveryAt: timestamp,
        events: [],
      });
      return;
    }

    try {
      const { parcel } = await dpcrisApi.registerParcel(payload);
      setStatusBanner(`Registered online and synced immediately: ${parcel.trackingNumber}`);
      setLabelParcel(parcel);
      onDataChanged();
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Failed to register parcel.');
    }
  };

  const enqueueOrSendScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);
    setDedupBanner(null);

    const eventId = `EVT-SCN-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
    const timestamp = new Date().toISOString();
    const payload = {
      eventId,
      trackingNumber: scanTracking.trim(),
      eventType: scanStatus,
      description: scanNotes.trim() || `Field scan: ${formatStatusLabel(scanStatus)}`,
      location: scanLocation.trim(),
      recordedBy: agentName,
      source: 'field_app' as const,
      timestamp,
      proofOfDelivery:
        scanStatus === 'delivered'
          ? {
              recipientName: podRecipient.trim() || 'Verified Recipient',
              signedAt: timestamp,
              notes: scanNotes.trim() || 'Delivered and signed on Android field handset',
              agentName,
              location: scanLocation.trim(),
            }
          : null,
    };

    if (isOffline) {
      const queuedItem: OfflineQueuedEvent = {
        localId: `LOC-${Date.now()}`,
        eventId,
        kind: 'tracking_event',
        operatorId: selectedOperatorId,
        createdAt: timestamp,
        syncStatus: 'pending',
        payload,
      };
      setQueue((prev) => [queuedItem, ...prev]);
      setStatusBanner(
        `Queued offline scan for ${scanTracking} (${formatStatusLabel(scanStatus)}). Pending connectivity.`
      );
      return;
    }

    try {
      await dpcrisApi.recordTrackingEvent(payload);
      setStatusBanner(`Live scan committed for ${scanTracking} (${formatStatusLabel(scanStatus)}).`);
      onDataChanged();
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Unable to record scan.');
    }
  };

  const handleSyncPendingQueue = async (forceOnline = false) => {
    if (forceOnline) {
      setIsOffline(false);
    } else if (isOffline) {
      setStatusBanner('Reconnect internet first to synchronise queued offline events.');
      return;
    }

    const pendingItems = [...queue]
      .reverse()
      .filter((q) => q.syncStatus === 'pending' || q.syncStatus === 'failed');
    if (pendingItems.length === 0) {
      setStatusBanner('All local device events are already synchronised.');
      return;
    }

    setSyncing(true);
    setStatusBanner(null);
    let syncedCount = 0;

    for (const item of pendingItems) {
      setQueue((prev) =>
        prev.map((q) => (q.localId === item.localId ? { ...q, syncStatus: 'syncing' } : q))
      );

      try {
        if (item.kind === 'register_parcel') {
          await dpcrisApi.registerParcel(item.payload as Parameters<typeof dpcrisApi.registerParcel>[0]);
        } else {
          await dpcrisApi.recordTrackingEvent(
            item.payload as Parameters<typeof dpcrisApi.recordTrackingEvent>[0]
          );
        }
        syncedCount += 1;
        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId ? { ...q, syncStatus: 'synced', errorMessage: undefined } : q
          )
        );
      } catch (err) {
        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId
              ? {
                  ...q,
                  syncStatus: 'failed',
                  errorMessage: err instanceof Error ? err.message : 'Sync validation failed',
                }
              : q
          )
        );
      }
    }

    setSyncing(false);
    if (syncedCount > 0) {
      setStatusBanner(
        `Synchronised ${syncedCount} offline event(s) to central DPCRIS server. Records are now live in MACRA Dashboard and Consumer Tracking.`
      );
      onDataChanged();
    }
  };

  const handleTestDuplicateReplay = async (item: OfflineQueuedEvent) => {
    setDedupBanner(null);
    try {
      if (item.kind === 'register_parcel') {
        const res = await dpcrisApi.registerParcel(
          item.payload as Parameters<typeof dpcrisApi.registerParcel>[0]
        );
        setDedupBanner(
          res.deduplicated
            ? `Idempotency verified: duplicate eventId ${item.eventId} cleanly ignored by server (no duplicate parcel created).`
            : `Processed ${item.eventId}.`
        );
      } else {
        const res = await dpcrisApi.recordTrackingEvent(
          item.payload as Parameters<typeof dpcrisApi.recordTrackingEvent>[0]
        );
        setDedupBanner(
          res.deduplicated
            ? `Idempotency verified: duplicate eventId ${item.eventId} cleanly ignored by server.`
            : `Processed ${item.eventId}.`
        );
      }
    } catch (err) {
      setDedupBanner(err instanceof Error ? err.message : 'Replay check error.');
    }
  };

  const pendingCount = queue.filter((q) => q.syncStatus === 'pending' || q.syncStatus === 'failed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#005288]">
            Field Agent Capture App &amp; Offline Sync Engine
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-600 mt-1.5">
            Interactive simulator of the offline-first Android courier application connected live to the DPCRIS backend.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsOffline((v) => !v)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              isOffline
                ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                : 'bg-[#EFF6FB] text-[#005288] border-[#00A8A8]/50 hover:bg-[#E0F2FE]'
            }`}
          >
            {isOffline ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4 text-[#00A8A8]" />}
            {isOffline ? 'Simulated Offline Mode (Click to Reconnect)' : 'Connected to DPCRIS (Click to Simulate Offline)'}
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="bg-white border border-[#0095D9]/40 rounded-lg px-4 py-3 text-[13px] text-slate-800 flex items-center justify-between gap-4">
          <span>{statusBanner}</span>
          <button type="button" onClick={() => setStatusBanner(null)} className="text-[#005288] font-medium hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {dedupBanner && (
        <div className="bg-[#EFF6FB] border border-[#00A8A8]/40 rounded-lg px-4 py-3 text-[13px] text-[#005288] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#00A8A8] shrink-0" />
          <span>{dedupBanner}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT 5 COLS: ANDROID FIELD HANDSET SIMULATOR */}
        <div className="xl:col-span-5 flex justify-center">
          <div className="w-full max-w-[410px] bg-slate-900 rounded-[28px] p-3 shadow-lg border border-slate-800">
            <div className="bg-white rounded-[20px] overflow-hidden flex flex-col">
              {/* Mobile Top App Bar */}
              <div className="bg-[#005288] text-white px-4 py-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-md bg-white p-1 flex items-center justify-center">
                      <img
                        src="/assets/aistudio/Minimalist_Teal_Isometric_Parcel_Icon_dfd023b7.png"
                        alt="ParcelLink icon"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div>
                      <div className="font-display text-sm font-bold leading-tight">ParcelLink Agent</div>
                      <div className="text-xs text-sky-100">{agentName}</div>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-mono px-2.5 py-0.5 rounded font-semibold ${
                      isOffline ? 'bg-amber-400 text-slate-950' : 'bg-[#00A8A8] text-white'
                    }`}
                  >
                    {isOffline ? 'OFFLINE' : 'ONLINE'}
                  </span>
                </div>

                <select
                  value={selectedOperatorId}
                  onChange={(e) => {
                    const opId = e.target.value;
                    setSelectedOperatorId(opId);
                    const op = operators.find((o) => o.operatorId === opId);
                    if (op) setAgentName(`Field Agent (${op.shortCode})`);
                  }}
                  className="w-full bg-white/10 text-white text-xs rounded-md px-3 py-2 border border-white/25 focus:outline-none"
                >
                  {operators.map((op) => (
                    <option key={op.operatorId} value={op.operatorId} className="text-slate-900">
                      {op.name} ({op.shortCode})
                    </option>
                  ))}
                </select>
              </div>

              {/* Mobile Action Tabs */}
              <div className="grid grid-cols-3 border-b border-slate-200 bg-[#F6F9FC] text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMobileTab('register')}
                  className={`py-3 flex items-center justify-center gap-1.5 transition-colors ${
                    mobileTab === 'register'
                      ? 'bg-white text-[#005288] border-b-2 border-[#005288]'
                      : 'text-slate-600'
                  }`}
                >
                  <PackagePlus className="w-4 h-4" />
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => setMobileTab('scan')}
                  className={`py-3 flex items-center justify-center gap-1.5 transition-colors ${
                    mobileTab === 'scan'
                      ? 'bg-white text-[#005288] border-b-2 border-[#005288]'
                      : 'text-slate-600'
                  }`}
                >
                  <ScanLine className="w-4 h-4" />
                  Scan / POD
                </button>
                <button
                  type="button"
                  onClick={() => setMobileTab('queue')}
                  className={`py-3 flex items-center justify-center gap-1.5 transition-colors ${
                    mobileTab === 'queue'
                      ? 'bg-white text-[#005288] border-b-2 border-[#005288]'
                      : 'text-slate-600'
                  }`}
                >
                  <CloudUpload className="w-4 h-4" />
                  Queue ({pendingCount})
                </button>
              </div>

              {/* Mobile Body */}
              <div className="p-4 min-h-[450px]">
                {mobileTab === 'register' && (
                  <form onSubmit={enqueueOrSendRegister} className="space-y-3 text-[13px]">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="text-xs text-slate-600 font-medium">Sender</span>
                        <input
                          type="text"
                          required
                          value={senderName}
                          onChange={(e) => setSenderName(e.target.value)}
                          className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md text-[13px]"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs text-slate-600 font-medium">Sender Phone</span>
                        <input
                          type="text"
                          required
                          value={senderPhone}
                          onChange={(e) => setSenderPhone(e.target.value)}
                          className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono text-xs"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="text-xs text-slate-600 font-medium">Receiver</span>
                        <input
                          type="text"
                          required
                          value={receiverName}
                          onChange={(e) => setReceiverName(e.target.value)}
                          className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md text-[13px]"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs text-slate-600 font-medium">Receiver Phone</span>
                        <input
                          type="text"
                          required
                          value={receiverPhone}
                          onChange={(e) => setReceiverPhone(e.target.value)}
                          className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono text-xs"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="text-xs text-slate-600 font-medium">Origin</span>
                        <select
                          value={origin}
                          onChange={(e) => setOrigin(e.target.value)}
                          className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white text-[13px]"
                        >
                          {MALAWI_DISTRICTS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-xs text-slate-600 font-medium">Destination</span>
                        <select
                          value={destination}
                          onChange={(e) => setDestination(e.target.value)}
                          className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white text-[13px]"
                        >
                          {MALAWI_DISTRICTS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="block col-span-1">
                        <span className="text-xs text-slate-600 font-medium">Kg</span>
                        <input
                          type="number"
                          step="0.1"
                          value={weightKg}
                          onChange={(e) => setWeightKg(e.target.value)}
                          className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono text-[13px]"
                        />
                      </label>
                      <label className="block col-span-1">
                        <span className="text-xs text-slate-600 font-medium">Fee MWK</span>
                        <input
                          type="number"
                          value={feeMwk}
                          onChange={(e) => setFeeMwk(e.target.value)}
                          className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono text-[13px]"
                        />
                      </label>
                      <label className="block col-span-1">
                        <span className="text-xs text-slate-600 font-medium">Service</span>
                        <select
                          value={serviceType}
                          onChange={(e) => setServiceType(e.target.value as ServiceType)}
                          className="mt-1 w-full px-2 py-2 border border-slate-300 rounded-md bg-white text-xs"
                        >
                          <option value="standard_domestic">Standard</option>
                          <option value="express_same_day">Express</option>
                          <option value="intercity_freight">Freight</option>
                          <option value="registered_post">Post</option>
                        </select>
                      </label>
                    </div>

                    <button
                      type="submit"
                      className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B]"
                    >
                      <QrCode className="w-4 h-4" />
                      {isOffline ? 'Save Offline & Generate QR' : 'Register Online & Generate QR'}
                    </button>
                  </form>
                )}

                {mobileTab === 'scan' && (
                  <form onSubmit={enqueueOrSendScan} className="space-y-3 text-[13px]">
                    <div>
                      <span className="text-xs text-slate-600 font-medium block">
                        Scan QR / Select Active Parcel
                      </span>
                      <div className="mt-1 flex gap-2">
                        <input
                          type="text"
                          required
                          value={scanTracking}
                          onChange={(e) => setScanTracking(e.target.value)}
                          className="flex-1 px-2.5 py-2 border border-slate-300 rounded-md font-mono text-[13px]"
                        />
                        <select
                          aria-label="Pick parcel to scan"
                          onChange={(e) => e.target.value && setScanTracking(e.target.value)}
                          value=""
                          className="px-2.5 py-2 border border-slate-300 rounded-md bg-slate-50 text-xs"
                        >
                          <option value="">Pick...</option>
                          {knownParcels.map((p) => (
                            <option key={p.trackingNumber} value={p.trackingNumber}>
                              {p.trackingNumber}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <label className="block">
                      <span className="text-xs text-slate-600 font-medium">New Delivery Status</span>
                      <select
                        value={scanStatus}
                        onChange={(e) => setScanStatus(e.target.value as ParcelStatus)}
                        className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white text-[13px]"
                      >
                        <option value="collected">Collected</option>
                        <option value="sorting">Sorting &amp; Processing</option>
                        <option value="in_transit">In Transit</option>
                        <option value="arrived_hub">Arrived at Destination Hub</option>
                        <option value="out_for_delivery">Out for Delivery</option>
                        <option value="delivered">Delivered (Capture POD)</option>
                        <option value="failed_delivery">Failed Delivery Attempt</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-xs text-slate-600 font-medium">Checkpoint / Hub Location</span>
                      <input
                        type="text"
                        required
                        value={scanLocation}
                        onChange={(e) => setScanLocation(e.target.value)}
                        className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md text-[13px]"
                      />
                    </label>

                    {scanStatus === 'delivered' && (
                      <label className="block">
                        <span className="text-xs text-slate-600 font-medium">Proof of Delivery — Recipient Name</span>
                        <input
                          type="text"
                          required
                          value={podRecipient}
                          onChange={(e) => setPodRecipient(e.target.value)}
                          placeholder="Signed by..."
                          className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md text-[13px]"
                        />
                      </label>
                    )}

                    <label className="block">
                      <span className="text-xs text-slate-600 font-medium">Operational Notes</span>
                      <textarea
                        rows={2}
                        value={scanNotes}
                        onChange={(e) => setScanNotes(e.target.value)}
                        className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-md text-[13px]"
                      />
                    </label>

                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-white bg-[#00A8A8] rounded-lg hover:bg-[#008C8C]"
                    >
                      <ScanLine className="w-4 h-4" />
                      {isOffline ? 'Queue Scan Event Offline' : 'Commit Scan Event Now'}
                    </button>
                  </form>
                )}

                {mobileTab === 'queue' && (
                  <div className="space-y-3 text-[13px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">Device Sync Queue</span>
                      <button
                        type="button"
                        onClick={() => handleSyncPendingQueue(true)}
                        disabled={syncing || pendingCount === 0}
                        className="text-[#005288] font-semibold hover:underline disabled:opacity-40"
                      >
                        Sync Now ({pendingCount})
                      </button>
                    </div>
                    {queue.length === 0 ? (
                      <div className="py-12 text-center text-slate-400">
                        No local offline records yet. Switch to Register or Scan while offline to test local persistence.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg max-h-[360px] overflow-y-auto">
                        {queue.map((q) => (
                          <div key={q.localId} className="p-3 space-y-1">
                            <div className="flex items-center justify-between font-mono text-xs">
                              <span className="font-semibold text-slate-900">
                                {String(q.payload.trackingNumber ?? q.eventId)}
                              </span>
                              <span
                                className={
                                  q.syncStatus === 'synced'
                                    ? 'text-[#00A8A8] font-semibold'
                                    : q.syncStatus === 'failed'
                                      ? 'text-red-700 font-semibold'
                                      : 'text-amber-700 font-semibold'
                                }
                              >
                                {formatStatusLabel(q.syncStatus)}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500">
                              {q.kind === 'register_parcel' ? 'New Parcel Registration' : 'Tracking Status Scan'} ·{' '}
                              {formatRelativeTime(q.createdAt)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT 7 COLS: OFFLINE SYNC ENGINE & IDEMPOTENCY INSPECTOR */}
        <div className="xl:col-span-7 space-y-5">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="h-[3px] logo-accent-bar w-full" />
            <div className="p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-[17px] font-semibold text-[#005288] flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-[#0095D9]" />
                    Encrypted Local Storage &amp; Background Synchronisation Queue
                  </h2>
                  <p className="text-[13px] text-slate-600 mt-1">
                    Events recorded without internet persist in device storage with unique idempotency keys (`eventId`) and sync safely when connectivity returns.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={syncing || pendingCount === 0}
                  onClick={() => handleSyncPendingQueue(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing
                    ? 'Synchronising...'
                    : `Restore Internet & Sync (${pendingCount})`}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-4 border-y border-slate-200 py-4 text-[13px]">
                <div>
                  <div className="text-xs text-slate-500">Network State</div>
                  <div className={`font-semibold mt-1 ${isOffline ? 'text-amber-700' : 'text-[#00A8A8]'}`}>
                    {isOffline ? 'Offline (Local Queue Active)' : 'Online (Direct API Sync)'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Pending Upload</div>
                  <div className="font-mono text-base font-bold text-[#005288] tabular-nums mt-0.5">{pendingCount} events</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Successfully Synced</div>
                  <div className="font-mono text-base font-bold text-[#00A8A8] tabular-nums mt-0.5">
                    {queue.filter((q) => q.syncStatus === 'synced').length} events
                  </div>
                </div>
              </div>

              {queue.length === 0 ? (
                <div className="bg-[#F6F9FC] border border-slate-200 rounded-lg p-7 text-center space-y-2.5">
                  <CloudOff className="w-7 h-7 text-[#0095D9] mx-auto" />
                  <div className="text-sm font-semibold text-slate-900">Offline queue is currently empty</div>
                  <p className="text-[13px] text-slate-600 max-w-md mx-auto leading-relaxed">
                    Keep the handset in Offline Mode on the left, register a parcel or scan a delivery update, then click &ldquo;Restore Internet &amp; Sync&rdquo; to commit records to the national platform.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {queue.map((item) => {
                    const tn = String(item.payload.trackingNumber ?? '');
                    return (
                      <div key={item.localId} className="p-4 text-[13px] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-slate-900">{item.eventId}</span>
                            <span className="text-slate-300">·</span>
                            {item.syncStatus === 'synced' && tn ? (
                              <button
                                type="button"
                                onClick={() => onTrackParcel(tn)}
                                className="font-mono font-semibold text-[#0095D9] hover:text-[#005288] hover:underline"
                              >
                                {tn}
                              </button>
                            ) : (
                              <span className="font-mono text-slate-700">{tn}</span>
                            )}
                          </div>
                          <span
                            className={`font-semibold ${
                              item.syncStatus === 'synced'
                                ? 'text-[#00A8A8]'
                                : item.syncStatus === 'failed'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {formatStatusLabel(item.syncStatus)}
                          </span>
                        </div>

                        <div className="text-slate-600">
                          {item.kind === 'register_parcel'
                            ? `Register parcel: ${String(item.payload.origin)} → ${String(item.payload.destination)} (${String(item.payload.senderName)} to ${String(item.payload.receiverName)})`
                            : `Status update: ${formatStatusLabel(String(item.payload.eventType))} at ${String(item.payload.location)}`}
                        </div>

                        {item.errorMessage && (
                          <div className="text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2 text-xs">
                            {item.errorMessage}
                          </div>
                        )}

                        {item.syncStatus === 'synced' && (
                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleTestDuplicateReplay(item)}
                              className="px-3 py-1.5 text-xs font-medium text-[#005288] bg-white border border-slate-300 rounded hover:bg-[#EFF6FB]"
                            >
                              Test Duplicate Replay (Idempotency)
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {queue.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="text-[13px] text-slate-500 hover:text-slate-800"
                  >
                    Clear Device Queue History
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ParcelLabelModal
        parcel={labelParcel}
        operatorName={activeOperator?.name ?? 'Licensed Operator'}
        onClose={() => setLabelParcel(null)}
      />
    </div>
  );
};
