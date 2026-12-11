import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { dpcrisApi, formatMwk, formatRelativeTime, formatStatusLabel } from '../lib/api';
import type {
  AlertReviewStatus,
  ComplianceAlert,
  LicenceStatus,
  MacraDashboardPayload,
  ServiceStandardRule,
} from '../types/dpcris';
import { MalawiCorridorMap } from './MalawiCorridorMap';

type MacraTab = 'overview' | 'alerts' | 'operators' | 'complaints_sla' | 'audit';

interface MacraDashboardProps {
  refreshSignal: number;
  onDataChanged: () => void;
  onTrackParcel: (trackingNumber: string) => void;
}

export const MacraDashboard: React.FC<MacraDashboardProps> = ({
  refreshSignal,
  onDataChanged,
  onTrackParcel,
}) => {
  const [data, setData] = useState<MacraDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MacraTab>('overview');
  const [alertFilter, setAlertFilter] = useState<'all' | 'pending_review' | 'reviewed'>('all');

  const [reviewingAlert, setReviewingAlert] = useState<ComplianceAlert | null>(null);
  const [officerName, setOfficerName] = useState('Chisomo Phiri — Senior Regulatory Officer');
  const [decisionStatus, setDecisionStatus] = useState<AlertReviewStatus>('under_investigation');
  const [decisionNote, setDecisionNote] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [editableRules, setEditableRules] = useState<ServiceStandardRule[]>([]);
  const [savingRules, setSavingRules] = useState(false);
  const [rulesSavedMsg, setRulesSavedMsg] = useState<string | null>(null);

  const [aiBrief, setAiBrief] = useState<string | null>(null);
  const [aiBriefLoading, setAiBriefLoading] = useState(false);
  const [aiBriefError, setAiBriefError] = useState<string | null>(null);

  const [syncingOperatorId, setSyncingOperatorId] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await dpcrisApi.getMacraDashboard();
      setData(payload);
      setEditableRules(payload.rules);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load regulatory dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [refreshSignal]);

  const handleLicenceUpdate = async (operatorId: string, licenceStatus: LicenceStatus) => {
    setSyncingOperatorId(operatorId);
    try {
      const expiryDate =
        licenceStatus === 'valid'
          ? '2029-12-31'
          : licenceStatus === 'expiring_soon'
            ? '2027-01-12'
            : '2026-10-31';
      await dpcrisApi.syncLicence(operatorId, {
        licenceStatus,
        expiryDate,
        officerName: 'MACRA Licensing Directorate',
      });
      await loadDashboard();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to synchronise licence.');
    } finally {
      setSyncingOperatorId(null);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingAlert) return;
    setSubmittingReview(true);
    try {
      await dpcrisApi.reviewAlert(reviewingAlert.alertId, {
        reviewStatus: decisionStatus,
        officerName,
        officerDecisionNote: decisionNote,
      });
      setReviewingAlert(null);
      setDecisionNote('');
      await loadDashboard();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit officer review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSaveRules = async () => {
    setSavingRules(true);
    setRulesSavedMsg(null);
    try {
      await dpcrisApi.updateRules(editableRules, officerName);
      setRulesSavedMsg('Service standards updated and re-evaluated across all active shipments.');
      await loadDashboard();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save SLA rules.');
    } finally {
      setSavingRules(false);
    }
  };

  const handleGenerateBrief = async (alertId?: string) => {
    setAiBriefLoading(true);
    setAiBriefError(null);
    try {
      const res = await dpcrisApi.generateComplianceBrief(alertId);
      setAiBrief(res.brief);
    } catch (err) {
      setAiBriefError(err instanceof Error ? err.message : 'Unable to generate compliance brief.');
    } finally {
      setAiBriefLoading(false);
    }
  };

  const handleUpdateComplaint = async (
    complaintId: string,
    status: 'investigating' | 'escalated_macra' | 'resolved'
  ) => {
    try {
      await dpcrisApi.updateComplaintStatus(complaintId, {
        status,
        resolutionNote:
          status === 'resolved'
            ? 'Resolved with operator corrective action confirmed.'
            : status === 'escalated_macra'
              ? 'Escalated to MACRA Consumer Affairs Compliance Unit.'
              : 'Assigned to regulatory case officer for investigation.',
        actor: officerName,
      });
      await loadDashboard();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update complaint.');
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-80 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        {error || 'Unable to load regulatory intelligence data.'}
      </div>
    );
  }

  const { summary } = data;
  const levyRate =
    summary.totalLevyDueMwk > 0
      ? Math.round((summary.totalLevyRemittedMwk / summary.totalLevyDueMwk) * 100)
      : 100;

  const filteredAlerts = data.alerts.filter((a) => {
    if (alertFilter === 'pending_review') return a.reviewStatus === 'pending_review';
    if (alertFilter === 'reviewed') return a.reviewStatus !== 'pending_review';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Page Intro + Primary Action */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#005288] text-balance">
            MACRA National Postal &amp; Courier Command Centre
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-600 mt-1.5 max-w-3xl">
            Real-time regulatory oversight, licensing compliance, revenue assurance, and explainable SLA monitoring across Malawi.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handleGenerateBrief()}
            disabled={aiBriefLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4 text-[#00A8A8]" />
            {aiBriefLoading ? 'Synthesising Brief...' : 'Generate AI Compliance Brief'}
          </button>
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-[13px] font-medium text-[#005288] bg-white border border-slate-300 rounded-lg hover:bg-[#EFF6FB] transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-[13px] text-red-800 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-700 font-medium hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* AI Executive Brief output when requested */}
      {(aiBrief || aiBriefError) && (
        <div className="bg-white border border-[#0095D9]/40 rounded-lg overflow-hidden">
          <div className="h-[3px] logo-accent-bar w-full" />
          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <Scale className="w-4 h-4 text-[#005288]" />
                <h3 className="text-sm font-semibold text-[#005288]">
                  Explainable AI Regulatory Compliance Brief
                </h3>
                <span className="text-xs text-slate-500">· Advisory only — human officer override required</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAiBrief(null);
                  setAiBriefError(null);
                }}
                className="text-[13px] text-slate-500 hover:text-slate-900 font-medium"
              >
                Close
              </button>
            </div>
            {aiBriefError ? (
              <p className="text-[13px] text-red-700">{aiBriefError}</p>
            ) : (
              <div className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">{aiBrief}</div>
            )}
          </div>
        </div>
      )}

      {/* 5-Column National Regulatory Metric Strip with Logo Accent Top Rule */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="h-[3px] logo-accent-bar w-full" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-5">
            <div className="text-[13px] font-medium text-slate-600">Tracked Shipments</div>
            <div className="mt-1.5 font-mono text-2xl sm:text-[26px] font-bold text-[#005288] tabular-nums">
              {summary.totalParcels}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {summary.inTransitParcels} in transit · {summary.deliveredParcels} delivered
            </div>
          </div>

          <div className="p-5">
            <div className="text-[13px] font-medium text-slate-600">Licensed Operators</div>
            <div className="mt-1.5 font-mono text-2xl sm:text-[26px] font-bold text-slate-900 tabular-nums">
              {summary.validLicences}/{summary.activeOperators}
            </div>
            <div
              className={`mt-1.5 text-xs font-semibold tabular-nums ${
                summary.expiredOrSuspendedLicences > 0 ? 'text-red-700' : 'text-[#00A8A8]'
              }`}
            >
              {summary.expiredOrSuspendedLicences > 0
                ? `${summary.expiredOrSuspendedLicences} expired licence alert`
                : 'All operators licensed'}
            </div>
          </div>

          <div className="p-5">
            <div className="text-[13px] font-medium text-slate-600">National SLA Compliance</div>
            <div className="mt-1.5 font-mono text-2xl sm:text-[26px] font-bold text-[#00A8A8] tabular-nums">
              {summary.nationalOnTimeRate}%
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {summary.delayedParcels} delayed · {summary.failedDeliveries} failed
            </div>
          </div>

          <div className="p-5">
            <div className="text-[13px] font-medium text-slate-600">Revenue &amp; Levy Assurance</div>
            <div className="mt-1.5 font-mono text-xl sm:text-[22px] font-bold text-[#005288] tabular-nums">
              {formatMwk(summary.totalLevyRemittedMwk)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {levyRate}% of {formatMwk(summary.totalLevyDueMwk)} remitted
            </div>
          </div>

          <div className="p-5">
            <div className="text-[13px] font-medium text-slate-600">Pending Officer Reviews</div>
            <div
              className={`mt-1.5 font-mono text-2xl sm:text-[26px] font-bold tabular-nums ${
                summary.pendingComplianceAlerts > 0 ? 'text-amber-700' : 'text-[#00A8A8]'
              }`}
            >
              {summary.pendingComplianceAlerts}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {summary.openComplaints} open consumer complaints
            </div>
          </div>
        </div>
      </div>

      {/* Segmented Workspace Sub-Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#E9F1F7] rounded-lg overflow-x-auto w-fit max-w-full">
        {(
          [
            { id: 'overview', label: 'National Overview & Corridors' },
            { id: 'alerts', label: `Compliance Alerts (${data.alerts.length})` },
            { id: 'operators', label: 'Operators & Licensing' },
            { id: 'complaints_sla', label: 'Complaints & SLA Engine' },
            { id: 'audit', label: 'Audit Trail' },
          ] as Array<{ id: MacraTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-[#005288] shadow-sm font-semibold'
                : 'text-slate-600 hover:text-[#005288]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW & CORRIDORS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
              <div className="mb-4">
                <h2 className="text-base sm:text-[17px] font-semibold text-slate-900">
                  National Parcel Volume &amp; Delivery Trend
                </h2>
                <p className="text-[13px] text-slate-500 mt-0.5">
                  Six-month sector throughput across all licensed postal and courier operators
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthlyTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#CBD5E1',
                        borderRadius: '8px',
                        fontSize: '13px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '13px' }} />
                    <Area
                      type="monotone"
                      dataKey="registered"
                      name="Registered"
                      stroke="#005288"
                      fill="#005288"
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="delivered"
                      name="Delivered On-Time"
                      stroke="#00A8A8"
                      fill="#00A8A8"
                      fillOpacity={0.18}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="delayed"
                      name="Delayed"
                      stroke="#B91C1C"
                      fill="#B91C1C"
                      fillOpacity={0.08}
                      strokeWidth={1.8}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6">
              <div className="mb-4">
                <h2 className="text-base sm:text-[17px] font-semibold text-slate-900">
                  Operator Performance Benchmarking
                </h2>
                <p className="text-[13px] text-slate-500 mt-0.5">
                  On-time SLA rate (%) vs. regulatory levy remittance (%)
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.operatorMetrics}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="shortCode" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#CBD5E1',
                        borderRadius: '8px',
                        fontSize: '13px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '13px' }} />
                    <Bar dataKey="onTimeRate" name="On-Time SLA %" fill="#00A8A8" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="levyComplianceRate"
                      name="Levy Remittance %"
                      fill="#0095D9"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg p-6">
              <div className="mb-4">
                <h2 className="text-base sm:text-[17px] font-semibold text-slate-900">
                  Malawi Postal Corridor Intelligence
                </h2>
                <p className="text-[13px] text-slate-500 mt-0.5">
                  Geographic distribution of active inter-district parcel movements across Malawi
                </p>
              </div>
              <MalawiCorridorMap corridors={data.corridors} />
            </div>

            <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-base sm:text-[17px] font-semibold text-slate-900">
                    Live National Parcel Ledger
                  </h2>
                  <p className="text-[13px] text-slate-500 mt-0.5">
                    Click any tracking number to open the consumer tracking view
                  </p>
                </div>
                <span className="text-xs font-mono text-[#005288] font-semibold tabular-nums">
                  {data.recentParcels.length} records
                </span>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F6F9FC] border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Tracking No.</th>
                      <th className="py-3 px-3">Operator</th>
                      <th className="py-3 px-3">Corridor</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-4 text-right">SLA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-[13px]">
                    {data.recentParcels.map((p) => (
                      <tr key={p.parcelId} className="hover:bg-[#EFF6FB]/60 transition-colors">
                        <td className="py-3 px-4 font-mono font-semibold text-[#005288]">
                          <button
                            type="button"
                            onClick={() => onTrackParcel(p.trackingNumber)}
                            className="hover:text-[#0095D9] hover:underline text-left"
                          >
                            {p.trackingNumber}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-slate-700 truncate max-w-[150px]">
                          {p.operatorName}
                        </td>
                        <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                          {p.origin} → {p.destination}
                        </td>
                        <td className="py-3 px-3 text-slate-800 whitespace-nowrap">
                          {formatStatusLabel(p.currentStatus)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-semibold whitespace-nowrap ${
                            p.slaStatus === 'breached'
                              ? 'text-red-700'
                              : p.slaStatus === 'delayed' || p.slaStatus === 'approaching_deadline'
                                ? 'text-amber-700'
                                : 'text-[#00A8A8]'
                          }`}
                        >
                          {formatStatusLabel(p.slaStatus)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EXPLAINABLE AI COMPLIANCE ALERTS & HUMAN OVERRIDE */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base sm:text-[17px] font-semibold text-slate-900">
                Explainable Compliance Alerts &amp; Human-Override Governance
              </h2>
              <p className="text-[13px] text-slate-600 mt-1">
                Automated alerts flag potential violations with supporting evidence and thresholds. Authorised MACRA officers retain sole authority over enforcement decisions.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#E9F1F7] rounded-lg shrink-0">
              {(['all', 'pending_review', 'reviewed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setAlertFilter(f)}
                  className={`px-3.5 py-1.5 text-[13px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    alertFilter === f
                      ? 'bg-white text-[#005288] shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-[#005288]'
                  }`}
                >
                  {f === 'all' ? 'All Alerts' : f === 'pending_review' ? 'Pending Review' : 'Officer Reviewed'}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            {filteredAlerts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No compliance alerts match this filter.
              </div>
            ) : (
              filteredAlerts.map((alert) => (
                <div key={alert.alertId} className="p-6 space-y-3.5">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            alert.severity === 'critical'
                              ? 'text-red-700'
                              : alert.severity === 'high'
                                ? 'text-amber-700'
                                : 'text-[#0095D9]'
                          }`}
                        >
                          {alert.severity === 'critical'
                            ? 'Critical Severity'
                            : alert.severity === 'high'
                              ? 'High Severity'
                              : 'Medium Severity'}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-slate-500">{alert.alertId}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-800 font-semibold">{alert.operatorName}</span>
                        {alert.trackingNumber && (
                          <>
                            <span className="text-slate-300">·</span>
                            <button
                              type="button"
                              onClick={() => onTrackParcel(alert.trackingNumber!)}
                              className="font-mono text-[#0095D9] font-medium hover:underline"
                            >
                              {alert.trackingNumber}
                            </button>
                          </>
                        )}
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-500 tabular-nums">
                          Detected {formatRelativeTime(alert.detectedAt)}
                        </span>
                      </div>

                      <h3 className="text-[15px] font-semibold text-slate-900">{alert.issueSummary}</h3>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleGenerateBrief(alert.alertId)}
                        className="px-3.5 py-2 text-[13px] font-medium text-[#005288] bg-white border border-slate-300 rounded-lg hover:bg-[#EFF6FB] transition-colors whitespace-nowrap shrink-0"
                      >
                        AI Explain
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewingAlert(alert);
                          setDecisionStatus(
                            alert.reviewStatus === 'pending_review'
                              ? 'under_investigation'
                              : alert.reviewStatus
                          );
                          setDecisionNote(alert.officerDecisionNote ?? '');
                        }}
                        className="px-4 py-2 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] transition-colors whitespace-nowrap shrink-0"
                      >
                        {alert.reviewStatus === 'pending_review'
                          ? 'Officer Review'
                          : 'Update Decision'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 text-[13px]">
                    <div>
                      <div className="text-xs font-semibold text-[#005288]">Supporting Data</div>
                      <p className="mt-1 text-slate-700 leading-relaxed">{alert.supportingData}</p>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[#005288]">Applicable Rule / Threshold</div>
                      <p className="mt-1 text-slate-700 leading-relaxed">{alert.ruleThreshold}</p>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[#005288]">Recommended Regulatory Action</div>
                      <p className="mt-1 text-slate-700 leading-relaxed">{alert.recommendedAction}</p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <div className="flex items-center gap-2">
                      {alert.reviewStatus === 'pending_review' ? (
                        <ShieldAlert className="w-4 h-4 text-amber-700" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-[#00A8A8]" />
                      )}
                      <span className="font-semibold text-slate-800">
                        Review Status: {formatStatusLabel(alert.reviewStatus)}
                      </span>
                    </div>
                    {alert.reviewedBy && (
                      <div className="text-slate-600">
                        Reviewed by <span className="font-semibold text-slate-900">{alert.reviewedBy}</span>
                        {alert.officerDecisionNote ? ` — "${alert.officerDecisionNote}"` : ''}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: OPERATORS & LICENSING REGISTRY */}
      {activeTab === 'operators' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base sm:text-[17px] font-semibold text-slate-900">
              National Courier Operator Registry &amp; MACRA Licensing Sync
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5">
              Synchronise licence validity directly with MACRA records. Licence changes immediately recalculate compliance alerts.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F6F9FC] border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Operator</th>
                  <th className="py-3 px-4">Licence Status</th>
                  <th className="py-3 px-4">Expiry</th>
                  <th className="py-3 px-4 text-right">Parcels</th>
                  <th className="py-3 px-4 text-right">On-Time SLA</th>
                  <th className="py-3 px-4 text-right">Declared Revenue</th>
                  <th className="py-3 px-4 text-right">Levy Remitted</th>
                  <th className="py-3 px-5 text-right">MACRA Sync Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[13px]">
                {data.operatorMetrics.map((op) => (
                  <tr key={op.operatorId} className="hover:bg-[#EFF6FB]/60">
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-slate-900">{op.operatorName}</div>
                      <div className="font-mono text-xs text-slate-500">{op.operatorId} · {op.shortCode}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          op.licenceStatus === 'valid'
                            ? 'text-[#00A8A8]'
                            : op.licenceStatus === 'expiring_soon'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {formatStatusLabel(op.licenceStatus)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {op.licenceExpiryDate}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {op.totalParcels}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {op.onTimeRate}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatMwk(op.revenueMwk)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="text-slate-900">{formatMwk(op.levyRemittedMwk)}</div>
                      <div
                        className={`text-xs ${
                          op.levyComplianceRate < 85 ? 'text-red-700 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {op.levyComplianceRate}% of due
                      </div>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {op.licenceStatus !== 'valid' ? (
                          <button
                            type="button"
                            disabled={syncingOperatorId === op.operatorId}
                            onClick={() => handleLicenceUpdate(op.operatorId, 'valid')}
                            className="px-3.5 py-2 text-[13px] font-semibold text-white bg-[#00A8A8] rounded-md hover:bg-[#008C8C] disabled:opacity-60 transition-colors"
                          >
                            Verify &amp; Renew
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={syncingOperatorId === op.operatorId}
                            onClick={() => handleLicenceUpdate(op.operatorId, 'suspended')}
                            className="px-3.5 py-2 text-[13px] font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 disabled:opacity-60 transition-colors"
                          >
                            Suspend
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: CONSUMER COMPLAINTS & CONFIGURABLE SERVICE STANDARDS ENGINE */}
      {activeTab === 'complaints_sla' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base sm:text-[17px] font-semibold text-slate-900">
                Consumer Protection &amp; Complaints Desk
              </h2>
              <p className="text-[13px] text-slate-500 mt-0.5">
                Review customer-submitted parcel complaints with supporting evidence
              </p>
            </div>
            <div className="divide-y divide-slate-200">
              {data.complaints.map((c) => (
                <div key={c.complaintId} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900">{c.complaintId}</span>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() => onTrackParcel(c.trackingNumber)}
                        className="font-mono text-[#0095D9] font-medium hover:underline"
                      >
                        {c.trackingNumber}
                      </button>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-800 font-semibold">{c.operatorName}</span>
                    </div>
                    <span
                      className={`font-semibold ${
                        c.status === 'resolved'
                          ? 'text-[#00A8A8]'
                          : c.status === 'escalated_macra'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {formatStatusLabel(c.status)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed">{c.description}</p>
                  <div className="text-[13px] text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>Complainant: {c.customerName} ({c.customerPhoneMasked})</span>
                    <span>Category: {formatStatusLabel(c.category)}</span>
                    {c.evidenceFileName && (
                      <span className="text-[#005288] font-medium">
                        Evidence: {c.evidenceFileName}
                      </span>
                    )}
                  </div>
                  {c.resolutionNote && (
                    <div className="text-[13px] text-[#005288] bg-[#EFF6FB] border border-[#0095D9]/30 rounded-md px-3.5 py-2.5">
                      Resolution note: {c.resolutionNote}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {c.status !== 'investigating' && c.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateComplaint(c.complaintId, 'investigating')}
                        className="px-3.5 py-2 text-[13px] font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
                      >
                        Investigate
                      </button>
                    )}
                    {c.status !== 'escalated_macra' && c.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateComplaint(c.complaintId, 'escalated_macra')}
                        className="px-3.5 py-2 text-[13px] font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50"
                      >
                        Escalate to MACRA
                      </button>
                    )}
                    {c.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateComplaint(c.complaintId, 'resolved')}
                        className="px-3.5 py-2 text-[13px] font-semibold text-white bg-[#005288] rounded-md hover:bg-[#00406B]"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5 h-fit">
            <div>
              <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#0095D9]" />
                Configurable Service Standards Engine
              </h2>
              <p className="text-[13px] text-slate-500 mt-1">
                Adjust regulatory SLA delivery commitments and scan-gap thresholds without code changes.
              </p>
            </div>

            <div className="divide-y divide-slate-200">
              {editableRules.map((rule, idx) => (
                <div key={rule.ruleId} className="py-4 first:pt-0 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">{rule.label}</span>
                    <span className="font-mono text-xs text-[#005288] font-medium">{rule.ruleId}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-[13px]">
                    <label className="block">
                      <span className="text-xs text-slate-600 font-medium">Max Delivery (h)</span>
                      <input
                        type="number"
                        min={4}
                        max={240}
                        value={rule.maxDeliveryHours}
                        onChange={(e) => {
                          const next = [...editableRules];
                          next[idx] = { ...rule, maxDeliveryHours: Number(e.target.value) };
                          setEditableRules(next);
                        }}
                        className="mt-1 w-full px-3 py-2 font-mono text-sm tabular-nums border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs text-slate-600 font-medium">Max Scan Gap (h)</span>
                      <input
                        type="number"
                        min={2}
                        max={72}
                        value={rule.maxUnupdatedHours}
                        onChange={(e) => {
                          const next = [...editableRules];
                          next[idx] = { ...rule, maxUnupdatedHours: Number(e.target.value) };
                          setEditableRules(next);
                        }}
                        className="mt-1 w-full px-3 py-2 font-mono text-sm tabular-nums border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs text-slate-600 font-medium">Levy Rate (%)</span>
                      <input
                        type="number"
                        step="0.5"
                        min={0.5}
                        max={10}
                        value={rule.regulatoryLevyRatePercent}
                        onChange={(e) => {
                          const next = [...editableRules];
                          next[idx] = { ...rule, regulatoryLevyRatePercent: Number(e.target.value) };
                          setEditableRules(next);
                        }}
                        className="mt-1 w-full px-3 py-2 font-mono text-sm tabular-nums border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            {rulesSavedMsg && (
              <div className="text-[13px] text-[#005288] bg-[#EFF6FB] border border-[#0095D9]/30 rounded-md px-3.5 py-2.5">
                {rulesSavedMsg}
              </div>
            )}

            <button
              type="button"
              onClick={handleSaveRules}
              disabled={savingRules}
              className="w-full px-4 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] disabled:opacity-60 transition-colors"
            >
              {savingRules ? 'Recalculating National SLA Engine...' : 'Save Standards & Re-evaluate Shipments'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 5: IMMUTABLE AUDIT TRAIL */}
      {activeTab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-[17px] font-semibold text-slate-900">
                System-Wide Security &amp; Compliance Audit Trail
              </h2>
              <p className="text-[13px] text-slate-500 mt-0.5">
                Immutable chronological ledger of regulatory decisions, field synchronisations, CSV imports, and consumer verifications.
              </p>
            </div>
            <FileCheck2 className="w-5 h-5 text-[#0095D9]" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F6F9FC] border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-4">Actor &amp; Role</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Target Record</th>
                  <th className="py-3 px-5">Audit Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[13px]">
                {data.auditLogs.map((log) => (
                  <tr key={log.auditId} className="hover:bg-[#EFF6FB]/60">
                    <td className="py-3.5 px-5 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{log.actor}</div>
                      <div className="text-xs text-slate-500">{log.role}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#005288] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-800 whitespace-nowrap">
                      {log.targetRecord}
                    </td>
                    <td className="py-3.5 px-5 text-slate-700">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* HUMAN-OVERRIDE OFFICER REVIEW MODAL */}
      {reviewingAlert && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="MACRA Officer Human-Override Review"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden">
            <div className="h-[3px] logo-accent-bar w-full" />
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#005288]" />
                <h3 className="text-base font-semibold text-slate-900">
                  MACRA Officer Compliance Decision
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewingAlert(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitReview} className="p-6 space-y-4">
              <div className="bg-[#F6F9FC] border border-slate-200 rounded-lg p-4 text-[13px] space-y-1">
                <div className="font-mono text-xs text-[#0095D9] font-medium">
                  {reviewingAlert.alertId} · {reviewingAlert.operatorName}
                </div>
                <div className="font-semibold text-slate-900">{reviewingAlert.issueSummary}</div>
                <div className="text-slate-600">{reviewingAlert.supportingData}</div>
              </div>

              <label className="block text-[13px]">
                <span className="font-medium text-slate-700">Authorised MACRA Officer Name</span>
                <input
                  type="text"
                  required
                  value={officerName}
                  onChange={(e) => setOfficerName(e.target.value)}
                  className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                />
              </label>

              <label className="block text-[13px]">
                <span className="font-medium text-slate-700">Regulatory Determination</span>
                <select
                  value={decisionStatus}
                  onChange={(e) => setDecisionStatus(e.target.value as AlertReviewStatus)}
                  className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                >
                  <option value="under_investigation">Open Formal Investigation</option>
                  <option value="sanction_notice_issued">Issue Show-Cause / Sanction Notice</option>
                  <option value="resolved">Mark Resolved (Corrective Action Verified)</option>
                  <option value="dismissed">Dismiss Alert (False Positive / Excused Delay)</option>
                </select>
              </label>

              <label className="block text-[13px]">
                <span className="font-medium text-slate-700">Written Officer Rationale (Logged to Audit Trail)</span>
                <textarea
                  rows={3}
                  required
                  placeholder="Document regulatory verification findings and reasoning..."
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewingAlert(null)}
                  className="px-4 py-2.5 text-[13px] font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="px-4 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] disabled:opacity-60"
                >
                  {submittingReview ? 'Recording Decision...' : 'Record Officer Decision'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
