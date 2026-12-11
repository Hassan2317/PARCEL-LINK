export type LicenceStatus = 'valid' | 'expiring_soon' | 'expired' | 'suspended';

export type ParcelStatus =
  | 'registered'
  | 'collected'
  | 'sorting'
  | 'dispatched'
  | 'in_transit'
  | 'arrived_hub'
  | 'out_for_delivery'
  | 'delivered'
  | 'failed_delivery'
  | 'returned';

export type ServiceType =
  | 'express_same_day'
  | 'standard_domestic'
  | 'intercity_freight'
  | 'registered_post';

export type SlaStatus = 'on_time' | 'approaching_deadline' | 'delayed' | 'breached';

export type AlertSeverity = 'critical' | 'high' | 'medium';

export type AlertReviewStatus =
  | 'pending_review'
  | 'under_investigation'
  | 'sanction_notice_issued'
  | 'resolved'
  | 'dismissed';

export type ComplaintStatus = 'open' | 'investigating' | 'escalated_macra' | 'resolved';

export type NotificationChannel = 'SMS' | 'WhatsApp' | 'Email' | 'In-App';

export interface Operator {
  operatorId: string;
  name: string;
  shortCode: string;
  registrationNumber: string;
  licenceNumber: string;
  licenceStatus: LicenceStatus;
  licenceIssueDate: string;
  licenceExpiryDate: string;
  lastLicenceVerifiedAt: string;
  contactEmail: string;
  contactPhone: string;
  headquarters: string;
  fleetCount: number;
  revenueMwk: number;
  levyDueMwk: number;
  levyRemittedMwk: number;
  activeRoutes: string[];
  createdAt: string;
}

export interface Agent {
  agentId: string;
  operatorId: string;
  fullName: string;
  badgeCode: string;
  phone: string;
  hubLocation: string;
  status: 'active' | 'on_route' | 'inactive';
  deliveriesCompleted: number;
}

export interface TrackingEvent {
  eventId: string;
  parcelId: string;
  operatorId: string;
  eventType: ParcelStatus;
  description: string;
  timestamp: string;
  recordedBy: string;
  location: string;
  syncStatus: 'synced' | 'pending' | 'failed';
  source: 'field_app' | 'operator_portal' | 'api_bridge' | 'csv_import';
}

export interface ProofOfDelivery {
  recipientName: string;
  signedAt: string;
  notes: string;
  agentName: string;
  location: string;
}

export interface Parcel {
  parcelId: string;
  trackingNumber: string;
  operatorId: string;
  senderName: string;
  senderPhone: string;
  receiverName: string;
  receiverPhone: string;
  verificationCode: string;
  origin: string;
  destination: string;
  serviceType: ServiceType;
  weightKg: number;
  feeMwk: number;
  regulatoryLevyMwk: number;
  declaredCommitmentHours: number;
  currentStatus: ParcelStatus;
  slaStatus: SlaStatus;
  proofOfDelivery: ProofOfDelivery | null;
  customerConfirmedReceipt: boolean;
  createdAt: string;
  updatedAt: string;
  estimatedDeliveryAt: string;
  events: TrackingEvent[];
}

export interface PublicParcelView {
  parcelId: string;
  trackingNumber: string;
  operatorId: string;
  operatorName: string;
  operatorLicenceStatus: LicenceStatus;
  senderMasked: string;
  receiverMasked: string;
  origin: string;
  destination: string;
  serviceType: ServiceType;
  currentStatus: ParcelStatus;
  slaStatus: SlaStatus;
  declaredCommitmentHours: number;
  estimatedDeliveryAt: string;
  customerConfirmedReceipt: boolean;
  proofOfDelivery: ProofOfDelivery | null;
  createdAt: string;
  updatedAt: string;
  events: TrackingEvent[];
  notifications: NotificationLog[];
}

export interface Complaint {
  complaintId: string;
  parcelId: string;
  trackingNumber: string;
  operatorId: string;
  operatorName: string;
  customerName: string;
  customerPhoneMasked: string;
  category: 'delay' | 'damaged' | 'missing' | 'overcharge' | 'service_conduct';
  description: string;
  evidenceFileName: string | null;
  evidenceSummary: string | null;
  status: ComplaintStatus;
  createdAt: string;
  resolutionNote: string | null;
}

export interface ComplianceAlert {
  alertId: string;
  operatorId: string;
  operatorName: string;
  parcelId?: string;
  trackingNumber?: string;
  category:
    | 'licence_expired'
    | 'licence_expiring'
    | 'sla_breach'
    | 'unupdated_status'
    | 'complaint_spike'
    | 'levy_variance';
  severity: AlertSeverity;
  issueSummary: string;
  supportingData: string;
  ruleThreshold: string;
  detectedAt: string;
  recommendedAction: string;
  reviewStatus: AlertReviewStatus;
  reviewedBy?: string;
  officerDecisionNote?: string;
  reviewedAt?: string;
}

export interface NotificationLog {
  notificationId: string;
  parcelId: string;
  trackingNumber: string;
  recipientMasked: string;
  channel: NotificationChannel;
  notificationType: string;
  message: string;
  deliveryStatus: 'delivered' | 'queued' | 'sent';
  createdAt: string;
}

export interface AuditLog {
  auditId: string;
  actor: string;
  role: 'MACRA Officer' | 'Operator Admin' | 'Field Agent' | 'Consumer' | 'Integration Bridge' | 'Compliance Engine';
  action: string;
  targetRecord: string;
  details: string;
  timestamp: string;
}

export interface ServiceStandardRule {
  ruleId: string;
  serviceType: ServiceType;
  label: string;
  maxDeliveryHours: number;
  warningThresholdPercent: number;
  maxUnupdatedHours: number;
  regulatoryLevyRatePercent: number;
}

export interface CsvImportLog {
  importId: string;
  operatorId: string;
  operatorName: string;
  fileName: string;
  totalRows: number;
  acceptedRows: number;
  rejectedRows: number;
  errors: Array<{ row: number; reason: string }>;
  importedAt: string;
}

export interface OperatorPerformanceMetric {
  operatorId: string;
  operatorName: string;
  shortCode: string;
  licenceStatus: LicenceStatus;
  licenceExpiryDate: string;
  totalParcels: number;
  deliveredParcels: number;
  delayedParcels: number;
  onTimeRate: number;
  openComplaints: number;
  activeAlerts: number;
  revenueMwk: number;
  levyDueMwk: number;
  levyRemittedMwk: number;
  levyComplianceRate: number;
}

export interface CorridorMetric {
  corridor: string;
  origin: string;
  destination: string;
  parcelCount: number;
  delayedCount: number;
}

export interface MacraDashboardPayload {
  summary: {
    totalParcels: number;
    activeOperators: number;
    validLicences: number;
    expiredOrSuspendedLicences: number;
    inTransitParcels: number;
    deliveredParcels: number;
    delayedParcels: number;
    failedDeliveries: number;
    openComplaints: number;
    pendingComplianceAlerts: number;
    totalSectorRevenueMwk: number;
    totalLevyRemittedMwk: number;
    totalLevyDueMwk: number;
    nationalOnTimeRate: number;
  };
  operatorMetrics: OperatorPerformanceMetric[];
  corridors: CorridorMetric[];
  monthlyTrend: Array<{
    month: string;
    registered: number;
    delivered: number;
    delayed: number;
  }>;
  alerts: ComplianceAlert[];
  complaints: Complaint[];
  rules: ServiceStandardRule[];
  auditLogs: AuditLog[];
  recentParcels: Array<Parcel & { operatorName: string }>;
}

export interface OperatorWorkspacePayload {
  operator: Operator;
  agents: Agent[];
  parcels: Parcel[];
  complaints: Complaint[];
  alerts: ComplianceAlert[];
  csvImports: CsvImportLog[];
  metrics: {
    totalParcels: number;
    inTransit: number;
    delivered: number;
    delayed: number;
    onTimeRate: number;
    revenueMwk: number;
    levyDueMwk: number;
    levyRemittedMwk: number;
  };
}

export interface OfflineQueuedEvent {
  localId: string;
  eventId: string;
  kind: 'register_parcel' | 'tracking_event';
  operatorId: string;
  createdAt: string;
  syncStatus: 'pending' | 'syncing' | 'synced' | 'failed';
  errorMessage?: string;
  payload: Record<string, unknown>;
}
