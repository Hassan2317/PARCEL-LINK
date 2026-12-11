import type {
  AlertReviewStatus,
  Complaint,
  ComplianceAlert,
  CsvImportLog,
  LicenceStatus,
  MacraDashboardPayload,
  Operator,
  OperatorWorkspacePayload,
  Parcel,
  ParcelStatus,
  ProofOfDelivery,
  PublicParcelView,
  ServiceStandardRule,
  ServiceType,
} from '../types/dpcris';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const dpcrisApi = {
  getMacraDashboard: () => requestJson<MacraDashboardPayload>('/api/v1/dashboard/macra'),

  getOperators: () => requestJson<{ operators: Operator[] }>('/api/v1/operators'),

  syncLicence: (
    operatorId: string,
    body: { licenceStatus: LicenceStatus; expiryDate?: string; officerName?: string }
  ) =>
    requestJson<{ operator: Operator; alerts: ComplianceAlert[] }>(
      `/api/v1/licensing/${encodeURIComponent(operatorId)}/sync`,
      { method: 'POST', body: JSON.stringify(body) }
    ),

  reviewAlert: (
    alertId: string,
    body: { reviewStatus: AlertReviewStatus; officerName: string; officerDecisionNote: string }
  ) =>
    requestJson<{ alert: ComplianceAlert }>(
      `/api/v1/compliance/alerts/${encodeURIComponent(alertId)}/review`,
      { method: 'POST', body: JSON.stringify(body) }
    ),

  updateRules: (rules: ServiceStandardRule[], officerName: string) =>
    requestJson<{ rules: ServiceStandardRule[]; alerts: ComplianceAlert[] }>(
      '/api/v1/compliance/rules',
      { method: 'PUT', body: JSON.stringify({ rules, officerName }) }
    ),

  updateComplaintStatus: (
    complaintId: string,
    body: { status: Complaint['status']; resolutionNote?: string; actor?: string }
  ) =>
    requestJson<{ complaint: Complaint }>(
      `/api/v1/complaints/${encodeURIComponent(complaintId)}/status`,
      { method: 'POST', body: JSON.stringify(body) }
    ),

  getOperatorWorkspace: (operatorId: string) =>
    requestJson<OperatorWorkspacePayload>(
      `/api/v1/operator/${encodeURIComponent(operatorId)}/workspace`,
      {
        headers: { 'x-tenant-operator-id': operatorId },
      }
    ),

  addAgent: (
    operatorId: string,
    body: { fullName: string; phone: string; hubLocation: string }
  ) =>
    requestJson<{ agent: unknown }>(
      `/api/v1/operator/${encodeURIComponent(operatorId)}/agents`,
      {
        method: 'POST',
        headers: { 'x-tenant-operator-id': operatorId },
        body: JSON.stringify(body),
      }
    ),

  remitLevy: (operatorId: string, amountMwk: number) =>
    requestJson<{ operator: Operator }>(
      `/api/v1/operator/${encodeURIComponent(operatorId)}/remit-levy`,
      {
        method: 'POST',
        headers: { 'x-tenant-operator-id': operatorId },
        body: JSON.stringify({ amountMwk }),
      }
    ),

  registerParcel: (body: {
    operatorId: string;
    senderName: string;
    senderPhone: string;
    receiverName: string;
    receiverPhone: string;
    origin: string;
    destination: string;
    serviceType: ServiceType;
    weightKg: number;
    feeMwk: number;
    recordedBy?: string;
    source?: 'field_app' | 'operator_portal' | 'api_bridge' | 'csv_import';
    eventId?: string;
    trackingNumber?: string;
    timestamp?: string;
  }) =>
    requestJson<{ parcel: Parcel; deduplicated: boolean }>('/api/v1/parcels', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  recordTrackingEvent: (body: {
    eventId?: string;
    trackingNumber: string;
    operatorId?: string;
    eventType: ParcelStatus;
    description: string;
    location: string;
    recordedBy?: string;
    source?: 'field_app' | 'operator_portal' | 'api_bridge' | 'csv_import';
    timestamp?: string;
    proofOfDelivery?: ProofOfDelivery | null;
  }) =>
    requestJson<{ parcel: Parcel; deduplicated: boolean }>('/api/v1/tracking-events', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  importCsv: (body: { operatorId: string; fileName: string; csvText: string }) =>
    requestJson<{ importLog: CsvImportLog; createdTrackingNumbers: string[] }>(
      '/api/v1/bridge/csv-import',
      { method: 'POST', body: JSON.stringify(body) }
    ),

  getCsvImports: () => requestJson<{ imports: CsvImportLog[] }>('/api/v1/bridge/csv-imports'),

  listPublicParcels: () =>
    requestJson<{
      parcels: Array<{
        trackingNumber: string;
        operatorName: string;
        origin: string;
        destination: string;
        currentStatus: ParcelStatus;
        slaStatus: string;
        verificationHint: string;
      }>;
    }>('/api/v1/parcels'),

  trackParcel: (trackingNumber: string) =>
    requestJson<PublicParcelView>(
      `/api/v1/parcels/${encodeURIComponent(trackingNumber.trim())}`
    ),

  confirmReceipt: (trackingNumber: string, verificationCode: string) =>
    requestJson<{ parcel: PublicParcelView }>(
      `/api/v1/parcels/${encodeURIComponent(trackingNumber.trim())}/confirm-receipt`,
      { method: 'POST', body: JSON.stringify({ verificationCode }) }
    ),

  submitComplaint: (body: {
    trackingNumber: string;
    customerName: string;
    customerPhone: string;
    category: Complaint['category'];
    description: string;
    evidenceFileName?: string;
    evidenceSummary?: string;
  }) =>
    requestJson<{ complaint: Complaint }>('/api/v1/complaints', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  customerAiChat: (body: {
    message: string;
    language: 'en' | 'ny';
    trackingNumber?: string;
    verificationCode?: string;
  }) =>
    requestJson<{
      reply: string;
      identityVerified: boolean;
      referencedTrackingNumber: string | null;
    }>('/api/v1/ai/customer-chat', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  generateComplianceBrief: (alertId?: string) =>
    requestJson<{ brief: string; generatedAt: string }>('/api/v1/ai/compliance-brief', {
      method: 'POST',
      body: JSON.stringify({ alertId }),
    }),
};

export const MALAWI_DISTRICTS = [
  'Lilongwe',
  'Blantyre',
  'Mzuzu',
  'Zomba',
  'Kasungu',
  'Salima',
  'Mangochi',
  'Karonga',
] as const;

export function formatMwk(value: number): string {
  return `MWK ${Math.round(value).toLocaleString('en-MW')}`;
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

export function formatStatusLabel(status: string): string {
  return status
    .split('_')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(' ');
}
