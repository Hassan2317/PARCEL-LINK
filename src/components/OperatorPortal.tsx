import React, { useEffect, useState } from 'react';
import {
  Building2,
  Lock,
  Plus,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import {
  dpcrisApi,
  formatMwk,
  formatRelativeTime,
  formatStatusLabel,
  MALAWI_DISTRICTS,
} from '../lib/api';
import type {
  Operator,
  OperatorWorkspacePayload,
  Parcel,
  ParcelStatus,
  ServiceType,
} from '../types/dpcris';
import { ParcelLabelModal } from './ParcelLabelModal';

interface OperatorPortalProps {
  refreshSignal: number;
  onDataChanged: () => void;
  onTrackParcel: (trackingNumber: string) => void;
}

type PortalTab = 'parcels' | 'agents' | 'register' | 'finance';

export const OperatorPortal: React.FC<OperatorPortalProps> = ({
  refreshSignal,
  onDataChanged,
  onTrackParcel,
}) => {
  const [operators, setOperators] = useState<Operator[]>([]);
  const [selectedOperatorId, setSelectedOperatorId] = useState<string>('OP-MW-002');
  const [workspace, setWorkspace] = useState<OperatorWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PortalTab>('parcels');
  const [searchTerm, setSearchTerm] = useState('');
  const [labelParcel, setLabelParcel] = useState<Parcel | null>(null);

  const [isolationProof, setIsolationProof] = useState<string | null>(null);

  const [senderName, setSenderName] = useState('');
  const [senderPhone, setSenderPhone] = useState('+265 999 ');
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('+265 888 ');
  const [origin, setOrigin] = useState<string>('Lilongwe');
  const [destination, setDestination] = useState<string>('Blantyre');
  const [serviceType, setServiceType] = useState<ServiceType>('standard_domestic');
  const [weightKg, setWeightKg] = useState('2.5');
  const [feeMwk, setFeeMwk] = useState('15000');
  const [submittingParcel, setSubmittingParcel] = useState(false);

  const [agentName, setAgentName] = useState('');
  const [agentPhone, setAgentPhone] = useState('+265 991 ');
  const [agentHub, setAgentHub] = useState('Lilongwe Central Hub');
  const [addingAgent, setAddingAgent] = useState(false);

  const [remitting, setRemitting] = useState(false);

  const loadOperators = async () => {
    const res = await dpcrisApi.getOperators();
    setOperators(res.operators);
  };

  const loadWorkspace = async (opId: string) => {
    setLoading(true);
    setError(null);
    try {
      const ws = await dpcrisApi.getOperatorWorkspace(opId);
      setWorkspace(ws);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load operator workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOperators().catch(() => {});
  }, [refreshSignal]);

  useEffect(() => {
    loadWorkspace(selectedOperatorId);
    setIsolationProof(null);
  }, [selectedOperatorId, refreshSignal]);

  const handleTestTenantIsolation = async () => {
    const otherOp = operators.find((o) => o.operatorId !== selectedOperatorId);
    if (!otherOp) return;
    try {
      const res = await fetch(`/api/v1/operator/${otherOp.operatorId}/workspace`, {
        headers: { 'x-tenant-operator-id': selectedOperatorId },
      });
      const body = await res.json();
      setIsolationProof(`HTTP ${res.status} — ${body.error ?? 'Access blocked'}`);
    } catch {
      setIsolationProof('Cross-tenant request blocked.');
    }
  };

  const handleRegisterParcel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setSubmittingParcel(true);
    setError(null);
    try {
      const { parcel } = await dpcrisApi.registerParcel({
        operatorId: workspace.operator.operatorId,
        senderName,
        senderPhone,
        receiverName,
        receiverPhone,
        origin,
        destination,
        serviceType,
        weightKg: Number(weightKg),
        feeMwk: Number(feeMwk),
        recordedBy: `${workspace.operator.name} Portal Admin`,
        source: 'operator_portal',
      });
      setSenderName('');
      setReceiverName('');
      setLabelParcel(parcel);
      setActiveTab('parcels');
      await loadWorkspace(selectedOperatorId);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register parcel.');
    } finally {
      setSubmittingParcel(false);
    }
  };

  const handleAdvanceStatus = async (parcel: Parcel, nextStatus: ParcelStatus) => {
    if (!workspace) return;
    try {
      await dpcrisApi.recordTrackingEvent({
        trackingNumber: parcel.trackingNumber,
        operatorId: workspace.operator.operatorId,
        eventType: nextStatus,
        description: `Status updated to ${formatStatusLabel(nextStatus)} via Operator Portal`,
        location: nextStatus === 'delivered' ? parcel.destination : `${parcel.origin} Operations Hub`,
        recordedBy: `${workspace.operator.shortCode} Operations Desk`,
        source: 'operator_portal',
      });
      await loadWorkspace(selectedOperatorId);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update parcel status.');
    }
  };

  const handleAddAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setAddingAgent(true);
    try {
      await dpcrisApi.addAgent(workspace.operator.operatorId, {
        fullName: agentName,
        phone: agentPhone,
        hubLocation: agentHub,
      });
      setAgentName('');
      await loadWorkspace(selectedOperatorId);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add delivery agent.');
    } finally {
      setAddingAgent(false);
    }
  };

  const handleRemitOutstandingLevy = async () => {
    if (!workspace) return;
    const balance = workspace.metrics.levyDueMwk - workspace.metrics.levyRemittedMwk;
    if (balance <= 0) return;
    setRemitting(true);
    try {
      await dpcrisApi.remitLevy(workspace.operator.operatorId, balance);
      await loadWorkspace(selectedOperatorId);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record remittance.');
    } finally {
      setRemitting(false);
    }
  };

  const filteredParcels = (workspace?.parcels ?? []).filter((p) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      p.trackingNumber.toLowerCase().includes(q) ||
      p.senderName.toLowerCase().includes(q) ||
      p.receiverName.toLowerCase().includes(q) ||
      p.destination.toLowerCase().includes(q)
    );
  });

  const nextStatusMap: Partial<Record<ParcelStatus, ParcelStatus>> = {
    registered: 'collected',
    collected: 'in_transit',
    sorting: 'in_transit',
    dispatched: 'in_transit',
    in_transit: 'out_for_delivery',
    arrived_hub: 'out_for_delivery',
    out_for_delivery: 'delivered',
    failed_delivery: 'out_for_delivery',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#005288]">
            Courier Operator Management Portal
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-600 mt-1.5">
            Multi-tenant isolated workspace for managing shipments, field agents, routes, and MACRA regulatory fees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 text-[13px] text-slate-600 bg-white border border-slate-300 rounded-lg px-3.5 py-2">
            <Building2 className="w-4 h-4 text-[#0095D9]" />
            <span className="font-medium whitespace-nowrap">Active Tenant:</span>
            <select
              value={selectedOperatorId}
              onChange={(e) => setSelectedOperatorId(e.target.value)}
              className="text-[13px] font-semibold text-[#005288] bg-transparent focus:outline-none"
            >
              {operators.map((op) => (
                <option key={op.operatorId} value={op.operatorId}>
                  {op.name} ({op.shortCode})
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={handleTestTenantIsolation}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-[13px] font-medium text-[#005288] bg-white border border-slate-300 rounded-lg hover:bg-[#EFF6FB] transition-colors whitespace-nowrap shrink-0"
          >
            <Lock className="w-4 h-4 text-[#0095D9]" />
            Verify Tenant Isolation
          </button>
        </div>
      </div>

      {isolationProof && (
        <div className="bg-[#005288] text-white rounded-lg px-4 py-3 text-[13px] font-mono flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#00A8A8] shrink-0" />
            <span>{isolationProof}</span>
          </div>
          <button
            type="button"
            onClick={() => setIsolationProof(null)}
            className="text-sky-200 hover:text-white shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-[13px] text-red-800">
          {error}
        </div>
      )}

      {loading && !workspace ? (
        <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : (
        workspace && (
          <>
            {/* Operator Licence & Metric Strip */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="h-[3px] logo-accent-bar w-full" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                <div className="p-5">
                  <div className="text-[13px] font-medium text-slate-600">MACRA Licence</div>
                  <div className="mt-1.5 font-mono text-[15px] font-semibold text-[#005288]">
                    {workspace.operator.licenceNumber}
                  </div>
                  <div
                    className={`mt-1.5 text-xs font-semibold ${
                      workspace.operator.licenceStatus === 'valid'
                        ? 'text-[#00A8A8]'
                        : workspace.operator.licenceStatus === 'expiring_soon'
                          ? 'text-amber-700'
                          : 'text-red-700'
                    }`}
                  >
                    {formatStatusLabel(workspace.operator.licenceStatus)} · Exp {workspace.operator.licenceExpiryDate}
                  </div>
                </div>

                <div className="p-5">
                  <div className="text-[13px] font-medium text-slate-600">Tenant Shipments</div>
                  <div className="mt-1.5 font-mono text-2xl font-bold text-[#005288] tabular-nums">
                    {workspace.metrics.totalParcels}
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
                    {workspace.metrics.inTransit} in transit · {workspace.metrics.delivered} delivered
                  </div>
                </div>

                <div className="p-5">
                  <div className="text-[13px] font-medium text-slate-600">Delivery SLA Rate</div>
                  <div className="mt-1.5 font-mono text-2xl font-bold text-[#00A8A8] tabular-nums">
                    {workspace.metrics.onTimeRate}%
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
                    {workspace.metrics.delayed} delayed shipments
                  </div>
                </div>

                <div className="p-5">
                  <div className="text-[13px] font-medium text-slate-600">Declared Revenue</div>
                  <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {formatMwk(workspace.metrics.revenueMwk)}
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600">
                    {workspace.agents.length} registered field agents
                  </div>
                </div>

                <div className="p-5">
                  <div className="text-[13px] font-medium text-slate-600">Regulatory Levy Balance</div>
                  <div className="mt-1.5 font-mono text-xl font-bold text-[#005288] tabular-nums">
                    {formatMwk(Math.max(0, workspace.metrics.levyDueMwk - workspace.metrics.levyRemittedMwk))}
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600">
                    {workspace.metrics.levyRemittedMwk >= workspace.metrics.levyDueMwk
                      ? 'Fully remitted to MACRA'
                      : 'Pending reconciliation'}
                  </div>
                </div>
              </div>
            </div>

            {/* Sub-navigation */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#E9F1F7] rounded-lg overflow-x-auto">
                {(
                  [
                    { id: 'parcels', label: `Parcels (${workspace.parcels.length})` },
                    { id: 'register', label: 'Register Parcel' },
                    { id: 'agents', label: `Agents & Routes (${workspace.agents.length})` },
                    { id: 'finance', label: 'Revenue & MACRA Levy' },
                  ] as Array<{ id: PortalTab; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-4 py-2 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      activeTab === t.id
                        ? 'bg-white text-[#005288] shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-[#005288]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {activeTab === 'parcels' && (
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter tracking code, sender, destination..."
                    className="w-full pl-9 pr-3 py-2 text-[13px] bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                  />
                </div>
              )}
            </div>

            {/* TAB: PARCELS TABLE */}
            {activeTab === 'parcels' && (
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F6F9FC] border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-5">Tracking No.</th>
                        <th className="py-3 px-4">Sender / Receiver</th>
                        <th className="py-3 px-4">Corridor</th>
                        <th className="py-3 px-4">Status &amp; SLA</th>
                        <th className="py-3 px-4 text-right">Fee / Levy</th>
                        <th className="py-3 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-[13px]">
                      {filteredParcels.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                            No parcels found for {workspace.operator.name}. Register a new parcel to begin tracking.
                          </td>
                        </tr>
                      ) : (
                        filteredParcels.map((p) => {
                          const nextStatus = nextStatusMap[p.currentStatus];
                          return (
                            <tr key={p.parcelId} className="hover:bg-[#EFF6FB]/60">
                              <td className="py-3.5 px-5">
                                <button
                                  type="button"
                                  onClick={() => onTrackParcel(p.trackingNumber)}
                                  className="font-mono font-semibold text-[#005288] hover:text-[#0095D9] hover:underline"
                                >
                                  {p.trackingNumber}
                                </button>
                                <div className="text-xs text-slate-500 mt-0.5">
                                  Updated {formatRelativeTime(p.updatedAt)}
                                </div>
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="text-slate-900 font-medium">{p.senderName}</div>
                                <div className="text-xs text-slate-500 mt-0.5">→ {p.receiverName}</div>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="text-slate-900 font-medium">
                                  {p.origin} → {p.destination}
                                </div>
                                <div className="text-xs text-slate-500 mt-0.5">
                                  {formatStatusLabel(p.serviceType)} · {p.weightKg} kg
                                </div>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="text-slate-900 font-medium">
                                  {formatStatusLabel(p.currentStatus)}
                                </div>
                                <div
                                  className={`text-xs font-semibold mt-0.5 ${
                                    p.slaStatus === 'breached'
                                      ? 'text-red-700'
                                      : p.slaStatus === 'delayed' || p.slaStatus === 'approaching_deadline'
                                        ? 'text-amber-700'
                                        : 'text-[#00A8A8]'
                                  }`}
                                >
                                  SLA: {formatStatusLabel(p.slaStatus)}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                                <div className="text-slate-900">{formatMwk(p.feeMwk)}</div>
                                <div className="text-xs text-slate-500 mt-0.5">
                                  Levy {formatMwk(p.regulatoryLevyMwk)}
                                </div>
                              </td>
                              <td className="py-3.5 px-5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setLabelParcel(p)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium text-[#005288] bg-white border border-slate-300 rounded-md hover:bg-[#EFF6FB]"
                                  >
                                    <QrCode className="w-3.5 h-3.5" />
                                    QR Label
                                  </button>
                                  {nextStatus && (
                                    <button
                                      type="button"
                                      onClick={() => handleAdvanceStatus(p, nextStatus)}
                                      className="px-3 py-1.5 text-[13px] font-semibold text-white bg-[#00A8A8] rounded-md hover:bg-[#008C8C]"
                                    >
                                      Mark {formatStatusLabel(nextStatus)}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: REGISTER NEW PARCEL */}
            {activeTab === 'register' && (
              <form
                onSubmit={handleRegisterParcel}
                className="bg-white border border-slate-200 rounded-lg p-6 max-w-3xl space-y-5"
              >
                <div>
                  <h2 className="text-base sm:text-[17px] font-semibold text-[#005288]">
                    Register Shipment — {workspace.operator.name}
                  </h2>
                  <p className="text-[13px] text-slate-500 mt-0.5">
                    Automatically generates a DPCRIS tracking code, QR/barcode waybill, MACRA levy record, and consumer SMS alert.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                  <label className="block">
                    <span className="font-medium text-slate-700">Sender Full Name</span>
                    <input
                      type="text"
                      required
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="e.g. Chikumbutso Banda"
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-slate-700">Sender Phone</span>
                    <input
                      type="text"
                      required
                      value={senderPhone}
                      onChange={(e) => setSenderPhone(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-slate-700">Receiver Full Name</span>
                    <input
                      type="text"
                      required
                      value={receiverName}
                      onChange={(e) => setReceiverName(e.target.value)}
                      placeholder="e.g. Alinafe Chirwa"
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-slate-700">Receiver Phone (Last 4 digits used for OTP)</span>
                    <input
                      type="text"
                      required
                      value={receiverPhone}
                      onChange={(e) => setReceiverPhone(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
                  <label className="block">
                    <span className="font-medium text-slate-700">Origin District</span>
                    <select
                      value={origin}
                      onChange={(e) => setOrigin(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                    >
                      {MALAWI_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-medium text-slate-700">Destination District</span>
                    <select
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                    >
                      {MALAWI_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-medium text-slate-700">Service Tier</span>
                    <select
                      value={serviceType}
                      onChange={(e) => setServiceType(e.target.value as ServiceType)}
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                    >
                      <option value="express_same_day">Express Same-Day (12h)</option>
                      <option value="standard_domestic">Standard Domestic (48h)</option>
                      <option value="intercity_freight">Intercity Freight (72h)</option>
                      <option value="registered_post">Registered Post (96h)</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                  <label className="block">
                    <span className="font-medium text-slate-700">Parcel Weight (kg)</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      required
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-slate-700">Courier Fee (MWK)</span>
                    <input
                      type="number"
                      step="500"
                      min="1000"
                      required
                      value={feeMwk}
                      onChange={(e) => setFeeMwk(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={submittingParcel}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    {submittingParcel ? 'Generating Waybill...' : 'Register Parcel & Generate QR Label'}
                  </button>
                </div>
              </form>
            )}

            {/* TAB: AGENTS & ROUTES */}
            {activeTab === 'agents' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200">
                    <h2 className="text-base sm:text-[17px] font-semibold text-slate-900">
                      Authorised Field Agents — {workspace.operator.shortCode}
                    </h2>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                      Active routes: {workspace.operator.activeRoutes.join(' · ')}
                    </p>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {workspace.agents.map((a) => (
                      <div key={a.agentId} className="px-6 py-4 flex items-center justify-between gap-4 text-[13px]">
                        <div>
                          <div className="font-semibold text-slate-900">{a.fullName}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            <span className="font-mono text-[#005288] font-medium">{a.badgeCode}</span> · {a.hubLocation} · {a.phone}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {a.deliveriesCompleted} deliveries
                          </div>
                          <div className="text-xs text-[#00A8A8] font-semibold mt-0.5">
                            {formatStatusLabel(a.status)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <form
                  onSubmit={handleAddAgent}
                  className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4 h-fit"
                >
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-[#0095D9]" />
                    <h3 className="text-base font-semibold text-slate-900">Onboard Field Courier Agent</h3>
                  </div>
                  <label className="block text-[13px]">
                    <span className="font-medium text-slate-700">Agent Full Name</span>
                    <input
                      type="text"
                      required
                      value={agentName}
                      onChange={(e) => setAgentName(e.target.value)}
                      placeholder="e.g. Precious Nyirenda"
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                    />
                  </label>
                  <label className="block text-[13px]">
                    <span className="font-medium text-slate-700">Mobile Number</span>
                    <input
                      type="text"
                      required
                      value={agentPhone}
                      onChange={(e) => setAgentPhone(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm font-mono"
                    />
                  </label>
                  <label className="block text-[13px]">
                    <span className="font-medium text-slate-700">Assigned Dispatch Hub</span>
                    <input
                      type="text"
                      required
                      value={agentHub}
                      onChange={(e) => setAgentHub(e.target.value)}
                      className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={addingAgent}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B]"
                  >
                    <Plus className="w-4 h-4" />
                    {addingAgent ? 'Provisioning Agent...' : 'Issue Agent Credentials'}
                  </button>
                </form>
              </div>
            )}

            {/* TAB: REVENUE & MACRA LEVY */}
            {activeTab === 'finance' && (
              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 max-w-3xl">
                <div>
                  <h2 className="text-base sm:text-[17px] font-semibold text-[#005288] flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-[#0095D9]" />
                    Revenue Assurance &amp; MACRA Regulatory Levy Ledger
                  </h2>
                  <p className="text-[13px] text-slate-500 mt-0.5">
                    Automated levy assessment based on verified parcel transactions for {workspace.operator.name}.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-slate-200 py-4">
                  <div>
                    <div className="text-[13px] text-slate-500">Gross Declared Revenue</div>
                    <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                      {formatMwk(workspace.metrics.revenueMwk)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500">Assessed MACRA Levy</div>
                    <div className="mt-1 font-mono text-xl font-bold text-[#005288] tabular-nums">
                      {formatMwk(workspace.metrics.levyDueMwk)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[13px] text-slate-500">Remitted to Date</div>
                    <div className="mt-1 font-mono text-xl font-bold text-[#00A8A8] tabular-nums">
                      {formatMwk(workspace.metrics.levyRemittedMwk)}
                    </div>
                  </div>
                </div>

                {workspace.metrics.levyDueMwk > workspace.metrics.levyRemittedMwk ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-amber-50 border border-amber-200 rounded-lg p-4">
                    <div className="text-[13px] text-amber-900">
                      Outstanding regulatory levy balance of{' '}
                      <span className="font-mono font-semibold">
                        {formatMwk(workspace.metrics.levyDueMwk - workspace.metrics.levyRemittedMwk)}
                      </span>{' '}
                      requires settlement to maintain full financial assurance compliance.
                    </div>
                    <button
                      type="button"
                      disabled={remitting}
                      onClick={handleRemitOutstandingLevy}
                      className="px-4 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] whitespace-nowrap shrink-0"
                    >
                      {remitting ? 'Recording Payment...' : 'Record Levy Remittance'}
                    </button>
                  </div>
                ) : (
                  <div className="text-[13px] text-[#005288] bg-[#EFF6FB] border border-[#0095D9]/30 rounded-lg p-4">
                    All assessed MACRA regulatory levies for {workspace.operator.name} are fully reconciled.
                  </div>
                )}
              </div>
            )}
          </>
        )
      )}

      <ParcelLabelModal
        parcel={labelParcel}
        operatorName={workspace?.operator.name ?? 'Licensed Operator'}
        onClose={() => setLabelParcel(null)}
      />
    </div>
  );
};
