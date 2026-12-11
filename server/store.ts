import crypto from 'crypto';
import type {
  Agent,
  AlertReviewStatus,
  AuditLog,
  Complaint,
  ComplianceAlert,
  CorridorMetric,
  CsvImportLog,
  LicenceStatus,
  MacraDashboardPayload,
  NotificationChannel,
  NotificationLog,
  Operator,
  OperatorPerformanceMetric,
  OperatorWorkspacePayload,
  Parcel,
  ParcelStatus,
  ProofOfDelivery,
  PublicParcelView,
  ServiceStandardRule,
  ServiceType,
  SlaStatus,
  TrackingEvent,
} from '../src/types/dpcris.ts';

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

function hoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

export function maskName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts
    .map((part) => (part.length <= 2 ? `${part[0] ?? ''}*` : `${part[0]}${'*'.repeat(Math.min(part.length - 2, 4))}${part[part.length - 1]}`))
    .join(' ');
}

export function maskPhone(phone: string): string {
  const clean = phone.replace(/\s+/g, '');
  if (clean.length <= 4) return '****';
  return `${clean.slice(0, 4)}****${clean.slice(-3)}`;
}

export class DpcrisStore {
  public operators: Operator[] = [];
  public agents: Agent[] = [];
  public parcels: Parcel[] = [];
  public complaints: Complaint[] = [];
  public alerts: ComplianceAlert[] = [];
  public notifications: NotificationLog[] = [];
  public auditLogs: AuditLog[] = [];
  public rules: ServiceStandardRule[] = [];
  public csvImports: CsvImportLog[] = [];
  public processedEventIds = new Set<string>();
  private parcelSequence = 135;

  constructor() {
    this.seed();
    this.recomputeSlaAndAlerts();
  }

  private seed() {
    this.rules = [
      {
        ruleId: 'SLA-01',
        serviceType: 'express_same_day',
        label: 'Express Same-Day Courier',
        maxDeliveryHours: 12,
        warningThresholdPercent: 75,
        maxUnupdatedHours: 4,
        regulatoryLevyRatePercent: 3.5,
      },
      {
        ruleId: 'SLA-02',
        serviceType: 'standard_domestic',
        label: 'Standard Domestic Parcel',
        maxDeliveryHours: 48,
        warningThresholdPercent: 80,
        maxUnupdatedHours: 18,
        regulatoryLevyRatePercent: 3.0,
      },
      {
        ruleId: 'SLA-03',
        serviceType: 'intercity_freight',
        label: 'Intercity Commercial Freight',
        maxDeliveryHours: 72,
        warningThresholdPercent: 80,
        maxUnupdatedHours: 24,
        regulatoryLevyRatePercent: 2.5,
      },
      {
        ruleId: 'SLA-04',
        serviceType: 'registered_post',
        label: 'Registered National Post',
        maxDeliveryHours: 96,
        warningThresholdPercent: 85,
        maxUnupdatedHours: 36,
        regulatoryLevyRatePercent: 2.0,
      },
    ];

    this.operators = [
      {
        operatorId: 'OP-MW-001',
        name: 'Malawi Posts Corporation',
        shortCode: 'MPC',
        registrationNumber: 'MW-REG-1994-0012',
        licenceNumber: 'MACRA/PC/2024/001',
        licenceStatus: 'valid',
        licenceIssueDate: '2024-07-01',
        licenceExpiryDate: '2028-06-30',
        lastLicenceVerifiedAt: hoursAgo(3),
        contactEmail: 'compliance@malawiposts.mw',
        contactPhone: '+265 1 822 100',
        headquarters: 'Blantyre',
        fleetCount: 46,
        revenueMwk: 48250000,
        levyDueMwk: 1447500,
        levyRemittedMwk: 1447500,
        activeRoutes: ['Lilongwe–Blantyre', 'Lilongwe–Mzuzu', 'Blantyre–Zomba', 'Lilongwe–Kasungu'],
        createdAt: '2024-07-01T08:00:00.000Z',
      },
      {
        operatorId: 'OP-MW-002',
        name: 'SwiftLink Courier Malawi',
        shortCode: 'SLC',
        registrationNumber: 'MW-REG-2019-4481',
        licenceNumber: 'MACRA/PC/2024/014',
        licenceStatus: 'valid',
        licenceIssueDate: '2024-11-16',
        licenceExpiryDate: '2027-11-15',
        lastLicenceVerifiedAt: hoursAgo(2),
        contactEmail: 'ops@swiftlink.mw',
        contactPhone: '+265 999 412 880',
        headquarters: 'Lilongwe',
        fleetCount: 28,
        revenueMwk: 34900000,
        levyDueMwk: 1047000,
        levyRemittedMwk: 1047000,
        activeRoutes: ['Lilongwe–Blantyre', 'Lilongwe–Salima', 'Blantyre–Mangochi'],
        createdAt: '2024-11-16T08:00:00.000Z',
      },
      {
        operatorId: 'OP-MW-003',
        name: 'Shire Express Logistics',
        shortCode: 'SEL',
        registrationNumber: 'MW-REG-2020-7719',
        licenceNumber: 'MACRA/PC/2023/029',
        licenceStatus: 'expiring_soon',
        licenceIssueDate: '2023-01-13',
        licenceExpiryDate: '2027-01-12',
        lastLicenceVerifiedAt: hoursAgo(6),
        contactEmail: 'licensing@shireexpress.mw',
        contactPhone: '+265 888 703 221',
        headquarters: 'Blantyre',
        fleetCount: 19,
        revenueMwk: 21400000,
        levyDueMwk: 642000,
        levyRemittedMwk: 580000,
        activeRoutes: ['Blantyre–Zomba', 'Blantyre–Lilongwe', 'Zomba–Mangochi'],
        createdAt: '2023-01-13T08:00:00.000Z',
      },
      {
        operatorId: 'OP-MW-004',
        name: 'Nyika Freight & Parcels',
        shortCode: 'NFP',
        registrationNumber: 'MW-REG-2021-3190',
        licenceNumber: 'MACRA/PC/2022/041',
        licenceStatus: 'expired',
        licenceIssueDate: '2022-11-01',
        licenceExpiryDate: '2026-10-31',
        lastLicenceVerifiedAt: hoursAgo(1),
        contactEmail: 'dispatch@nyikafreight.mw',
        contactPhone: '+265 991 650 114',
        headquarters: 'Mzuzu',
        fleetCount: 14,
        revenueMwk: 16850000,
        levyDueMwk: 505500,
        levyRemittedMwk: 310000,
        activeRoutes: ['Mzuzu–Lilongwe', 'Mzuzu–Karonga', 'Mzuzu–Kasungu'],
        createdAt: '2022-11-01T08:00:00.000Z',
      },
      {
        operatorId: 'OP-MW-005',
        name: 'Lakeview Dispatch Ltd',
        shortCode: 'LVD',
        registrationNumber: 'MW-REG-2023-9024',
        licenceNumber: 'MACRA/PC/2025/052',
        licenceStatus: 'valid',
        licenceIssueDate: '2025-03-21',
        licenceExpiryDate: '2028-03-20',
        lastLicenceVerifiedAt: hoursAgo(4),
        contactEmail: 'admin@lakeviewdispatch.mw',
        contactPhone: '+265 884 510 902',
        headquarters: 'Salima',
        fleetCount: 11,
        revenueMwk: 12600000,
        levyDueMwk: 378000,
        levyRemittedMwk: 378000,
        activeRoutes: ['Salima–Lilongwe', 'Salima–Mangochi', 'Mangochi–Blantyre'],
        createdAt: '2025-03-21T08:00:00.000Z',
      },
    ];

    this.agents = [
      {
        agentId: 'AGT-101',
        operatorId: 'OP-MW-001',
        fullName: 'Chisomo Banda',
        badgeCode: 'MPC-LL-014',
        phone: '+265 999 201 112',
        hubLocation: 'Lilongwe City Centre Hub',
        status: 'on_route',
        deliveriesCompleted: 312,
      },
      {
        agentId: 'AGT-102',
        operatorId: 'OP-MW-001',
        fullName: 'Kondwani Phiri',
        badgeCode: 'MPC-BT-028',
        phone: '+265 888 411 903',
        hubLocation: 'Blantyre Limbe Depot',
        status: 'active',
        deliveriesCompleted: 274,
      },
      {
        agentId: 'AGT-201',
        operatorId: 'OP-MW-002',
        fullName: 'Thandiwe Mwanza',
        badgeCode: 'SLC-LL-007',
        phone: '+265 995 774 301',
        hubLocation: 'Lilongwe Area 3 Dispatch',
        status: 'on_route',
        deliveriesCompleted: 408,
      },
      {
        agentId: 'AGT-202',
        operatorId: 'OP-MW-002',
        fullName: 'Madalitso Gondwe',
        badgeCode: 'SLC-BT-019',
        phone: '+265 991 330 882',
        hubLocation: 'Blantyre Chichiri Hub',
        status: 'active',
        deliveriesCompleted: 256,
      },
      {
        agentId: 'AGT-301',
        operatorId: 'OP-MW-003',
        fullName: 'Dalitso Nkhoma',
        badgeCode: 'SEL-ZB-005',
        phone: '+265 882 119 440',
        hubLocation: 'Zomba Town Station',
        status: 'on_route',
        deliveriesCompleted: 189,
      },
      {
        agentId: 'AGT-401',
        operatorId: 'OP-MW-004',
        fullName: 'Yamikani Chirwa',
        badgeCode: 'NFP-MZ-009',
        phone: '+265 998 612 775',
        hubLocation: 'Mzuzu Luwinga Terminal',
        status: 'on_route',
        deliveriesCompleted: 147,
      },
      {
        agentId: 'AGT-501',
        operatorId: 'OP-MW-005',
        fullName: 'Memory Kachale',
        badgeCode: 'LVD-SL-003',
        phone: '+265 885 204 511',
        hubLocation: 'Salima Lakeshore Depot',
        status: 'active',
        deliveriesCompleted: 134,
      },
    ];

    const seedParcels: Array<Omit<Parcel, 'slaStatus'>> = [
      {
        parcelId: 'PRC-1001',
        trackingNumber: 'PLM-2027-000125',
        operatorId: 'OP-MW-002',
        senderName: 'Grace Mwale',
        senderPhone: '+265 999 314 520',
        receiverName: 'Hassan Zamin',
        receiverPhone: '+265 999 884 125',
        verificationCode: '4125',
        origin: 'Lilongwe',
        destination: 'Blantyre',
        serviceType: 'standard_domestic',
        weightKg: 2.4,
        feeMwk: 14500,
        regulatoryLevyMwk: 435,
        declaredCommitmentHours: 48,
        currentStatus: 'in_transit',
        proofOfDelivery: null,
        customerConfirmedReceipt: false,
        createdAt: hoursAgo(14),
        updatedAt: hoursAgo(3),
        estimatedDeliveryAt: hoursFromNow(18),
        events: [
          {
            eventId: 'EVT-PLM-125-1',
            parcelId: 'PRC-1001',
            operatorId: 'OP-MW-002',
            eventType: 'registered',
            description: 'Sender registered parcel at Lilongwe Area 3 Dispatch counter',
            timestamp: hoursAgo(14),
            recordedBy: 'Thandiwe Mwanza (SLC-LL-007)',
            location: 'Lilongwe Area 3 Dispatch',
            syncStatus: 'synced',
            source: 'field_app',
          },
          {
            eventId: 'EVT-PLM-125-2',
            parcelId: 'PRC-1001',
            operatorId: 'OP-MW-002',
            eventType: 'collected',
            description: 'Courier agent confirmed collection and verified QR manifest seal',
            timestamp: hoursAgo(11),
            recordedBy: 'Thandiwe Mwanza (SLC-LL-007)',
            location: 'Lilongwe Central Sorting Hub',
            syncStatus: 'synced',
            source: 'field_app',
          },
          {
            eventId: 'EVT-PLM-125-3',
            parcelId: 'PRC-1001',
            operatorId: 'OP-MW-002',
            eventType: 'in_transit',
            description: 'Parcel moving along M1 Southern Corridor towards Blantyre Limbe Depot',
            timestamp: hoursAgo(3),
            recordedBy: 'M1 Linehaul Scanner',
            location: 'Ntcheu Transit Checkpoint',
            syncStatus: 'synced',
            source: 'api_bridge',
          },
        ],
      },
      {
        parcelId: 'PRC-1002',
        trackingNumber: 'PLM-2027-000126',
        operatorId: 'OP-MW-001',
        senderName: 'Ministry of Health Stores',
        senderPhone: '+265 1 789 400',
        receiverName: 'Mzuzu Central Hospital Lab',
        receiverPhone: '+265 1 311 220',
        verificationCode: '1220',
        origin: 'Lilongwe',
        destination: 'Mzuzu',
        serviceType: 'express_same_day',
        weightKg: 4.8,
        feeMwk: 28000,
        regulatoryLevyMwk: 980,
        declaredCommitmentHours: 12,
        currentStatus: 'out_for_delivery',
        proofOfDelivery: null,
        customerConfirmedReceipt: false,
        createdAt: hoursAgo(9),
        updatedAt: hoursAgo(1),
        estimatedDeliveryAt: hoursFromNow(3),
        events: [
          {
            eventId: 'EVT-PLM-126-1',
            parcelId: 'PRC-1002',
            operatorId: 'OP-MW-001',
            eventType: 'registered',
            description: 'Priority medical diagnostic supplies registered',
            timestamp: hoursAgo(9),
            recordedBy: 'Chisomo Banda (MPC-LL-014)',
            location: 'Lilongwe City Centre Hub',
            syncStatus: 'synced',
            source: 'field_app',
          },
          {
            eventId: 'EVT-PLM-126-2',
            parcelId: 'PRC-1002',
            operatorId: 'OP-MW-001',
            eventType: 'in_transit',
            description: 'Dispatched via express M1 Northern Corridor shuttle',
            timestamp: hoursAgo(6),
            recordedBy: 'MPC Automated Bridge',
            location: 'Kasungu Hub',
            syncStatus: 'synced',
            source: 'api_bridge',
          },
          {
            eventId: 'EVT-PLM-126-3',
            parcelId: 'PRC-1002',
            operatorId: 'OP-MW-001',
            eventType: 'out_for_delivery',
            description: 'Assigned to local courier rider for final hospital drop-off',
            timestamp: hoursAgo(1),
            recordedBy: 'Mzuzu Post Office Dispatch',
            location: 'Mzuzu Central Post Hub',
            syncStatus: 'synced',
            source: 'operator_portal',
          },
        ],
      },
      {
        parcelId: 'PRC-1003',
        trackingNumber: 'PLM-2027-000127',
        operatorId: 'OP-MW-004',
        senderName: 'Khumbo Mhango',
        senderPhone: '+265 991 504 210',
        receiverName: 'Peter Kalua',
        receiverPhone: '+265 888 612 908',
        verificationCode: '2908',
        origin: 'Mzuzu',
        destination: 'Karonga',
        serviceType: 'standard_domestic',
        weightKg: 6.2,
        feeMwk: 19500,
        regulatoryLevyMwk: 585,
        declaredCommitmentHours: 48,
        currentStatus: 'in_transit',
        proofOfDelivery: null,
        customerConfirmedReceipt: false,
        createdAt: hoursAgo(74),
        updatedAt: hoursAgo(39),
        estimatedDeliveryAt: hoursAgo(26),
        events: [
          {
            eventId: 'EVT-PLM-127-1',
            parcelId: 'PRC-1003',
            operatorId: 'OP-MW-004',
            eventType: 'registered',
            description: 'Agricultural pump spare parts booked at Mzuzu Luwinga Terminal',
            timestamp: hoursAgo(74),
            recordedBy: 'Yamikani Chirwa (NFP-MZ-009)',
            location: 'Mzuzu Luwinga Terminal',
            syncStatus: 'synced',
            source: 'field_app',
          },
          {
            eventId: 'EVT-PLM-127-2',
            parcelId: 'PRC-1003',
            operatorId: 'OP-MW-004',
            eventType: 'in_transit',
            description: 'Loaded onto Karonga northbound vehicle — awaiting checkpoint scan',
            timestamp: hoursAgo(39),
            recordedBy: 'Yamikani Chirwa (NFP-MZ-009)',
            location: 'Rumphi Junction',
            syncStatus: 'synced',
            source: 'field_app',
          },
        ],
      },
      {
        parcelId: 'PRC-1004',
        trackingNumber: 'PLM-2027-000128',
        operatorId: 'OP-MW-001',
        senderName: 'UNIMA Registrar Office',
        senderPhone: '+265 1 524 222',
        receiverName: 'Esther Kamanga',
        receiverPhone: '+265 993 402 771',
        verificationCode: '2771',
        origin: 'Zomba',
        destination: 'Blantyre',
        serviceType: 'registered_post',
        weightKg: 0.4,
        feeMwk: 6500,
        regulatoryLevyMwk: 130,
        declaredCommitmentHours: 96,
        currentStatus: 'delivered',
        proofOfDelivery: {
          recipientName: 'Esther Kamanga',
          signedAt: hoursAgo(5),
          notes: 'National ID verified at recipient residence in Sunnyside',
          agentName: 'Kondwani Phiri',
          location: 'Blantyre Sunnyside',
        },
        customerConfirmedReceipt: true,
        createdAt: hoursAgo(42),
        updatedAt: hoursAgo(5),
        estimatedDeliveryAt: hoursAgo(2),
        events: [
          {
            eventId: 'EVT-PLM-128-1',
            parcelId: 'PRC-1004',
            operatorId: 'OP-MW-001',
            eventType: 'registered',
            description: 'Official academic transcript registered at Zomba Post Office',
            timestamp: hoursAgo(42),
            recordedBy: 'Zomba Counter Desk',
            location: 'Zomba Post Office',
            syncStatus: 'synced',
            source: 'operator_portal',
          },
          {
            eventId: 'EVT-PLM-128-2',
            parcelId: 'PRC-1004',
            operatorId: 'OP-MW-001',
            eventType: 'collected',
            description: 'Dispatched via Blantyre mail pouch',
            timestamp: hoursAgo(30),
            recordedBy: 'MPC Regional Dispatch',
            location: 'Zomba Hub',
            syncStatus: 'synced',
            source: 'api_bridge',
          },
          {
            eventId: 'EVT-PLM-128-3',
            parcelId: 'PRC-1004',
            operatorId: 'OP-MW-001',
            eventType: 'delivered',
            description: 'Delivered to verified recipient with Proof of Delivery recorded',
            timestamp: hoursAgo(5),
            recordedBy: 'Kondwani Phiri (MPC-BT-028)',
            location: 'Blantyre Sunnyside',
            syncStatus: 'synced',
            source: 'field_app',
          },
        ],
      },
      {
        parcelId: 'PRC-1005',
        trackingNumber: 'PLM-2027-000129',
        operatorId: 'OP-MW-003',
        senderName: 'Blantyre Tech Supplies',
        senderPhone: '+265 888 921 300',
        receiverName: 'Mphatso Tembo',
        receiverPhone: '+265 999 102 645',
        verificationCode: '2645',
        origin: 'Blantyre',
        destination: 'Zomba',
        serviceType: 'express_same_day',
        weightKg: 3.1,
        feeMwk: 16000,
        regulatoryLevyMwk: 560,
        declaredCommitmentHours: 12,
        currentStatus: 'failed_delivery',
        proofOfDelivery: null,
        customerConfirmedReceipt: false,
        createdAt: hoursAgo(22),
        updatedAt: hoursAgo(6),
        estimatedDeliveryAt: hoursAgo(10),
        events: [
          {
            eventId: 'EVT-PLM-129-1',
            parcelId: 'PRC-1005',
            operatorId: 'OP-MW-003',
            eventType: 'registered',
            description: 'Networking routers registered for same-day Zomba courier',
            timestamp: hoursAgo(22),
            recordedBy: 'Shire Express Portal',
            location: 'Blantyre Victoria Ave Hub',
            syncStatus: 'synced',
            source: 'operator_portal',
          },
          {
            eventId: 'EVT-PLM-129-2',
            parcelId: 'PRC-1005',
            operatorId: 'OP-MW-003',
            eventType: 'out_for_delivery',
            description: 'Loaded for afternoon delivery attempt in Zomba',
            timestamp: hoursAgo(9),
            recordedBy: 'Dalitso Nkhoma (SEL-ZB-005)',
            location: 'Zomba Town Station',
            syncStatus: 'synced',
            source: 'field_app',
          },
          {
            eventId: 'EVT-PLM-129-3',
            parcelId: 'PRC-1005',
            operatorId: 'OP-MW-003',
            eventType: 'failed_delivery',
            description: 'Delivery attempt unsuccessful — premises closed after 17:00',
            timestamp: hoursAgo(6),
            recordedBy: 'Dalitso Nkhoma (SEL-ZB-005)',
            location: 'Zomba Matawale',
            syncStatus: 'synced',
            source: 'field_app',
          },
        ],
      },
      {
        parcelId: 'PRC-1006',
        trackingNumber: 'PLM-2027-000130',
        operatorId: 'OP-MW-005',
        senderName: 'Salima Solar Microgrid',
        senderPhone: '+265 884 221 900',
        receiverName: 'Mangochi Resort Hardware',
        receiverPhone: '+265 994 550 318',
        verificationCode: '0318',
        origin: 'Salima',
        destination: 'Mangochi',
        serviceType: 'intercity_freight',
        weightKg: 14.5,
        feeMwk: 32500,
        regulatoryLevyMwk: 813,
        declaredCommitmentHours: 72,
        currentStatus: 'collected',
        proofOfDelivery: null,
        customerConfirmedReceipt: false,
        createdAt: hoursAgo(8),
        updatedAt: hoursAgo(4),
        estimatedDeliveryAt: hoursFromNow(40),
        events: [
          {
            eventId: 'EVT-PLM-130-1',
            parcelId: 'PRC-1006',
            operatorId: 'OP-MW-005',
            eventType: 'registered',
            description: 'Solar charge controller kit logged via CSV batch manifest',
            timestamp: hoursAgo(8),
            recordedBy: 'CSV Batch Bridge',
            location: 'Salima Lakeshore Depot',
            syncStatus: 'synced',
            source: 'csv_import',
          },
          {
            eventId: 'EVT-PLM-130-2',
            parcelId: 'PRC-1006',
            operatorId: 'OP-MW-005',
            eventType: 'collected',
            description: 'Collected by Lakeview Dispatch van for M5 southbound transit',
            timestamp: hoursAgo(4),
            recordedBy: 'Memory Kachale (LVD-SL-003)',
            location: 'Salima Lakeshore Depot',
            syncStatus: 'synced',
            source: 'field_app',
          },
        ],
      },
      {
        parcelId: 'PRC-1007',
        trackingNumber: 'PLM-2027-000131',
        operatorId: 'OP-MW-002',
        senderName: 'Capital Agro Dealers',
        senderPhone: '+265 999 711 040',
        receiverName: 'Benson Banda',
        receiverPhone: '+265 881 440 992',
        verificationCode: '0992',
        origin: 'Lilongwe',
        destination: 'Kasungu',
        serviceType: 'standard_domestic',
        weightKg: 5.0,
        feeMwk: 12000,
        regulatoryLevyMwk: 360,
        declaredCommitmentHours: 48,
        currentStatus: 'delivered',
        proofOfDelivery: {
          recipientName: 'Benson Banda',
          signedAt: hoursAgo(11),
          notes: 'Signed at Kasungu Boma trading centre',
          agentName: 'Thandiwe Mwanza',
          location: 'Kasungu Boma',
        },
        customerConfirmedReceipt: true,
        createdAt: hoursAgo(34),
        updatedAt: hoursAgo(11),
        estimatedDeliveryAt: hoursAgo(4),
        events: [
          {
            eventId: 'EVT-PLM-131-1',
            parcelId: 'PRC-1007',
            operatorId: 'OP-MW-002',
            eventType: 'registered',
            description: 'Registered at Lilongwe Area 3 Dispatch',
            timestamp: hoursAgo(34),
            recordedBy: 'Thandiwe Mwanza (SLC-LL-007)',
            location: 'Lilongwe Area 3 Dispatch',
            syncStatus: 'synced',
            source: 'field_app',
          },
          {
            eventId: 'EVT-PLM-131-2',
            parcelId: 'PRC-1007',
            operatorId: 'OP-MW-002',
            eventType: 'in_transit',
            description: 'Departed Lilongwe towards Kasungu',
            timestamp: hoursAgo(22),
            recordedBy: 'SwiftLink Dispatch API',
            location: 'Mponela Waypoint',
            syncStatus: 'synced',
            source: 'api_bridge',
          },
          {
            eventId: 'EVT-PLM-131-3',
            parcelId: 'PRC-1007',
            operatorId: 'OP-MW-002',
            eventType: 'delivered',
            description: 'Handed over to recipient and receipt confirmed via mobile OTP',
            timestamp: hoursAgo(11),
            recordedBy: 'Thandiwe Mwanza (SLC-LL-007)',
            location: 'Kasungu Boma',
            syncStatus: 'synced',
            source: 'field_app',
          },
        ],
      },
      {
        parcelId: 'PRC-1008',
        trackingNumber: 'PLM-2027-000132',
        operatorId: 'OP-MW-004',
        senderName: 'Northern Books Ltd',
        senderPhone: '+265 992 180 554',
        receiverName: 'St. John Secondary Library',
        receiverPhone: '+265 884 912 340',
        verificationCode: '2340',
        origin: 'Mzuzu',
        destination: 'Lilongwe',
        serviceType: 'intercity_freight',
        weightKg: 18.0,
        feeMwk: 41000,
        regulatoryLevyMwk: 1025,
        declaredCommitmentHours: 72,
        currentStatus: 'sorting',
        proofOfDelivery: null,
        customerConfirmedReceipt: false,
        createdAt: hoursAgo(82),
        updatedAt: hoursAgo(50),
        estimatedDeliveryAt: hoursAgo(10),
        events: [
          {
            eventId: 'EVT-PLM-132-1',
            parcelId: 'PRC-1008',
            operatorId: 'OP-MW-004',
            eventType: 'registered',
            description: 'School textbook cartons registered',
            timestamp: hoursAgo(82),
            recordedBy: 'Yamikani Chirwa (NFP-MZ-009)',
            location: 'Mzuzu Luwinga Terminal',
            syncStatus: 'synced',
            source: 'field_app',
          },
          {
            eventId: 'EVT-PLM-132-2',
            parcelId: 'PRC-1008',
            operatorId: 'OP-MW-004',
            eventType: 'sorting',
            description: 'Held at Mzuzu sorting bay pending vehicle allocation',
            timestamp: hoursAgo(50),
            recordedBy: 'Nyika Ops Desk',
            location: 'Mzuzu Luwinga Terminal',
            syncStatus: 'synced',
            source: 'operator_portal',
          },
        ],
      },
    ];

    this.parcels = seedParcels.map((p) => {
      p.events.forEach((ev) => this.processedEventIds.add(ev.eventId));
      return {
        ...p,
        slaStatus: this.computeParcelSla(p),
      };
    });

    this.complaints = [
      {
        complaintId: 'CMP-2027-018',
        parcelId: 'PRC-1003',
        trackingNumber: 'PLM-2027-000127',
        operatorId: 'OP-MW-004',
        operatorName: 'Nyika Freight & Parcels',
        customerName: 'Peter Kalua',
        customerPhoneMasked: maskPhone('+265 888 612 908'),
        category: 'delay',
        description: 'Parcel has remained without a tracking update for over 36 hours after leaving Mzuzu and missed its 48-hour SLA commitment.',
        evidenceFileName: 'waybill_receipt_000127.pdf',
        evidenceSummary: 'Original counter receipt stamped 74 hours ago showing Standard 48h commitment.',
        status: 'escalated_macra',
        createdAt: hoursAgo(12),
        resolutionNote: null,
      },
      {
        complaintId: 'CMP-2027-019',
        parcelId: 'PRC-1008',
        trackingNumber: 'PLM-2027-000132',
        operatorId: 'OP-MW-004',
        operatorName: 'Nyika Freight & Parcels',
        customerName: 'St. John Secondary Library',
        customerPhoneMasked: maskPhone('+265 884 912 340'),
        category: 'delay',
        description: 'Textbooks stuck in sorting facility for more than 2 days with no dispatch confirmation.',
        evidenceFileName: 'invoice_nfp_132.png',
        evidenceSummary: 'Signed dispatch voucher from Northern Books Ltd.',
        status: 'open',
        createdAt: hoursAgo(7),
        resolutionNote: null,
      },
      {
        complaintId: 'CMP-2027-020',
        parcelId: 'PRC-1005',
        trackingNumber: 'PLM-2027-000129',
        operatorId: 'OP-MW-003',
        operatorName: 'Shire Express Logistics',
        customerName: 'Mphatso Tembo',
        customerPhoneMasked: maskPhone('+265 999 102 645'),
        category: 'service_conduct',
        description: 'Courier arrived after business hours without prior SMS alert and marked failed delivery.',
        evidenceFileName: 'call_log_screenshot.jpg',
        evidenceSummary: 'No inbound call or SMS received prior to 17:00.',
        status: 'investigating',
        createdAt: hoursAgo(4),
        resolutionNote: null,
      },
    ];

    this.notifications = [
      {
        notificationId: 'NTF-9001',
        parcelId: 'PRC-1001',
        trackingNumber: 'PLM-2027-000125',
        recipientMasked: maskPhone('+265 999 884 125'),
        channel: 'WhatsApp',
        notificationType: 'Transit Milestone',
        message: 'ParcelLink Malawi: Your parcel PLM-2027-000125 is in transit via Ntcheu Checkpoint towards Blantyre.',
        deliveryStatus: 'delivered',
        createdAt: hoursAgo(3),
      },
      {
        notificationId: 'NTF-9002',
        parcelId: 'PRC-1001',
        trackingNumber: 'PLM-2027-000125',
        recipientMasked: maskPhone('+265 999 884 125'),
        channel: 'SMS',
        notificationType: 'Collection Confirmed',
        message: 'SwiftLink Courier collected parcel PLM-2027-000125 at Lilongwe Central Sorting Hub.',
        deliveryStatus: 'delivered',
        createdAt: hoursAgo(11),
      },
      {
        notificationId: 'NTF-9003',
        parcelId: 'PRC-1002',
        trackingNumber: 'PLM-2027-000126',
        recipientMasked: maskPhone('+265 1 311 220'),
        channel: 'Email',
        notificationType: 'Out for Delivery',
        message: 'Priority parcel PLM-2027-000126 is out for delivery in Mzuzu. Prepare recipient verification.',
        deliveryStatus: 'delivered',
        createdAt: hoursAgo(1),
      },
      {
        notificationId: 'NTF-9004',
        parcelId: 'PRC-1004',
        trackingNumber: 'PLM-2027-000128',
        recipientMasked: maskPhone('+265 993 402 771'),
        channel: 'SMS',
        notificationType: 'Delivery Confirmation',
        message: 'Parcel PLM-2027-000128 delivered in Blantyre Sunnyside. Proof of Delivery archived.',
        deliveryStatus: 'delivered',
        createdAt: hoursAgo(5),
      },
    ];

    this.csvImports = [
      {
        importId: 'CSV-2027-004',
        operatorId: 'OP-MW-005',
        operatorName: 'Lakeview Dispatch Ltd',
        fileName: 'lakeview_salima_manifest_dec.csv',
        totalRows: 12,
        acceptedRows: 11,
        rejectedRows: 1,
        errors: [{ row: 8, reason: 'Missing mandatory receiver_phone field' }],
        importedAt: hoursAgo(8),
      },
      {
        importId: 'CSV-2027-003',
        operatorId: 'OP-MW-001',
        operatorName: 'Malawi Posts Corporation',
        fileName: 'mpc_zomba_registered_batch.csv',
        totalRows: 24,
        acceptedRows: 24,
        rejectedRows: 0,
        errors: [],
        importedAt: hoursAgo(26),
      },
    ];

    this.auditLogs = [
      {
        auditId: 'AUD-5001',
        actor: 'MACRA Licensing Sync Adapter',
        role: 'Integration Bridge',
        action: 'LICENCE_STATUS_SYNC',
        targetRecord: 'OP-MW-004 (MACRA/PC/2022/041)',
        details: 'Detected expired postal/courier licence (expired 2026-10-31); flagged for regulatory officer review.',
        timestamp: hoursAgo(1),
      },
      {
        auditId: 'AUD-5002',
        actor: 'Thandiwe Mwanza (SLC-LL-007)',
        role: 'Field Agent',
        action: 'OFFLINE_SYNC_COMMIT',
        targetRecord: 'PLM-2027-000125',
        details: 'Synchronised 2 queued parcel lifecycle events from Android field device without duplicates.',
        timestamp: hoursAgo(3),
      },
      {
        auditId: 'AUD-5003',
        actor: 'Kondwani Phiri (MPC-BT-028)',
        role: 'Field Agent',
        action: 'POD_CAPTURED',
        targetRecord: 'PLM-2027-000128',
        details: 'Captured signed proof of delivery and triggered consumer confirmation notification.',
        timestamp: hoursAgo(5),
      },
      {
        auditId: 'AUD-5004',
        actor: 'Lakeview Dispatch Admin',
        role: 'Operator Admin',
        action: 'CSV_BATCH_IMPORT',
        targetRecord: 'CSV-2027-004',
        details: 'Validated 12 rows (11 accepted, 1 rejected) under strict OP-MW-005 tenant isolation.',
        timestamp: hoursAgo(8),
      },
    ];
  }

  public getRuleForService(serviceType: ServiceType): ServiceStandardRule {
    return (
      this.rules.find((r) => r.serviceType === serviceType) ??
      this.rules[1] ?? {
        ruleId: 'SLA-DEFAULT',
        serviceType,
        label: 'Standard Domestic Parcel',
        maxDeliveryHours: 48,
        warningThresholdPercent: 80,
        maxUnupdatedHours: 18,
        regulatoryLevyRatePercent: 3.0,
      }
    );
  }

  public computeParcelSla(parcel: Omit<Parcel, 'slaStatus'>): SlaStatus {
    const rule = this.getRuleForService(parcel.serviceType);
    const createdMs = new Date(parcel.createdAt).getTime();
    const updatedMs = new Date(parcel.updatedAt).getTime();
    const referenceMs = parcel.currentStatus === 'delivered' ? updatedMs : Date.now();
    const elapsedHours = (referenceMs - createdMs) / (3600 * 1000);
    const hoursSinceUpdate = (Date.now() - updatedMs) / (3600 * 1000);

    if (parcel.currentStatus === 'delivered') {
      return elapsedHours > rule.maxDeliveryHours ? 'delayed' : 'on_time';
    }
    if (parcel.currentStatus === 'failed_delivery' || elapsedHours > rule.maxDeliveryHours) {
      return 'breached';
    }
    if (hoursSinceUpdate > rule.maxUnupdatedHours) {
      return 'delayed';
    }
    if (elapsedHours >= rule.maxDeliveryHours * (rule.warningThresholdPercent / 100)) {
      return 'approaching_deadline';
    }
    return 'on_time';
  }

  public recomputeSlaAndAlerts(): void {
    // Re-evaluate all parcel SLA statuses against live configurable rules
    for (const parcel of this.parcels) {
      const rule = this.getRuleForService(parcel.serviceType);
      parcel.declaredCommitmentHours = rule.maxDeliveryHours;
      parcel.slaStatus = this.computeParcelSla(parcel);
    }

    const existingReviews = new Map<string, ComplianceAlert>();
    for (const alert of this.alerts) {
      existingReviews.set(alert.alertId, alert);
    }

    const nextAlerts: ComplianceAlert[] = [];

    const upsertAlert = (draft: Omit<ComplianceAlert, 'reviewStatus' | 'reviewedBy' | 'officerDecisionNote' | 'reviewedAt'>) => {
      const prev = existingReviews.get(draft.alertId);
      nextAlerts.push({
        ...draft,
        reviewStatus: prev?.reviewStatus ?? 'pending_review',
        reviewedBy: prev?.reviewedBy,
        officerDecisionNote: prev?.officerDecisionNote,
        reviewedAt: prev?.reviewedAt,
      });
    };

    for (const op of this.operators) {
      const opParcels = this.parcels.filter((p) => p.operatorId === op.operatorId);
      const opComplaints = this.complaints.filter((c) => c.operatorId === op.operatorId && c.status !== 'resolved');

      // Rule 1: Expired or suspended licence while active
      if (op.licenceStatus === 'expired' || op.licenceStatus === 'suspended') {
        upsertAlert({
          alertId: `ALT-LIC-${op.operatorId}`,
          operatorId: op.operatorId,
          operatorName: op.name,
          category: 'licence_expired',
          severity: 'critical',
          issueSummary: `Operator operating with ${op.licenceStatus} MACRA postal/courier licence (${op.licenceNumber})`,
          supportingData: `${opParcels.length} active/recorded parcels logged under ${op.shortCode}; licence expired on ${op.licenceExpiryDate}.`,
          ruleThreshold: 'MACRA Communications Act Licensing Rule: Valid non-expired licence required for courier operations (0-day grace).',
          detectedAt: hoursAgo(1),
          recommendedAction: 'Issue formal MACRA show-cause notice and verify licence renewal application before enforcement action.',
        });
      } else if (op.licenceStatus === 'expiring_soon') {
        upsertAlert({
          alertId: `ALT-LIC-EXP-${op.operatorId}`,
          operatorId: op.operatorId,
          operatorName: op.name,
          category: 'licence_expiring',
          severity: 'medium',
          issueSummary: `Operator licence ${op.licenceNumber} approaching renewal deadline (${op.licenceExpiryDate})`,
          supportingData: `Verified via MACRA Licensing Registry; renewal window open with ${opParcels.length} tracked shipments.`,
          ruleThreshold: 'Licensing Renewal Threshold: Automated reminder triggered within 45 days of licence expiry.',
          detectedAt: hoursAgo(5),
          recommendedAction: 'Dispatch automated renewal notice to operator compliance officer and monitor filing status.',
        });
      }

      // Rule 2: Unresolved complaint concentration
      if (opComplaints.length >= 2) {
        upsertAlert({
          alertId: `ALT-CMP-${op.operatorId}`,
          operatorId: op.operatorId,
          operatorName: op.name,
          category: 'complaint_spike',
          severity: 'high',
          issueSummary: `Unusual cluster of ${opComplaints.length} unresolved consumer complaints detected`,
          supportingData: `Complaints ${opComplaints.map((c) => c.complaintId).join(', ')} citing delivery delays and missing scans.`,
          ruleThreshold: 'Consumer Protection Threshold: >= 2 unresolved complaints per operator within active monitoring window.',
          detectedAt: hoursAgo(2),
          recommendedAction: 'Schedule consumer protection audit and request corrective service-recovery plan from operator.',
        });
      }

      // Rule 3: Revenue / Levy remittance variance
      const levyRate = op.levyDueMwk > 0 ? (op.levyRemittedMwk / op.levyDueMwk) * 100 : 100;
      if (levyRate < 85) {
        upsertAlert({
          alertId: `ALT-LEV-${op.operatorId}`,
          operatorId: op.operatorId,
          operatorName: op.name,
          category: 'levy_variance',
          severity: 'high',
          issueSummary: `Regulatory levy remittance shortfall (${levyRate.toFixed(1)}% remitted)`,
          supportingData: `MWK ${op.levyRemittedMwk.toLocaleString()} remitted against MWK ${op.levyDueMwk.toLocaleString()} assessed on MWK ${op.revenueMwk.toLocaleString()} declared revenue.`,
          ruleThreshold: 'Financial Assurance Standard: Minimum 85% quarterly regulatory levy reconciliation required.',
          detectedAt: hoursAgo(4),
          recommendedAction: 'Assign MACRA Finance Assurance Officer to reconcile operator waybill ledger against remitted levies.',
        });
      }
    }

    // Rule 4: Parcel-level SLA breach or silent tracking gap
    for (const parcel of this.parcels) {
      if (parcel.currentStatus === 'delivered') continue;
      const op = this.operators.find((o) => o.operatorId === parcel.operatorId);
      const rule = this.getRuleForService(parcel.serviceType);
      const hoursSinceUpdate = (Date.now() - new Date(parcel.updatedAt).getTime()) / (3600 * 1000);
      const elapsedHours = (Date.now() - new Date(parcel.createdAt).getTime()) / (3600 * 1000);

      if (parcel.slaStatus === 'breached') {
        upsertAlert({
          alertId: `ALT-SLA-${parcel.trackingNumber}`,
          operatorId: parcel.operatorId,
          operatorName: op?.name ?? parcel.operatorId,
          parcelId: parcel.parcelId,
          trackingNumber: parcel.trackingNumber,
          category: 'sla_breach',
          severity: 'high',
          issueSummary: `Parcel ${parcel.trackingNumber} breached ${rule.label} commitment (${Math.round(elapsedHours)}h vs ${rule.maxDeliveryHours}h limit)`,
          supportingData: `Route ${parcel.origin} → ${parcel.destination}; current status "${parcel.currentStatus.replace(/_/g, ' ')}"; last scan ${Math.round(hoursSinceUpdate)}h ago.`,
          ruleThreshold: `Configured Service Standard (${rule.ruleId}): Max ${rule.maxDeliveryHours}h delivery window; max ${rule.maxUnupdatedHours}h scan gap.`,
          detectedAt: hoursAgo(1),
          recommendedAction: 'Notify operator dispatch supervisor to verify parcel custody and update consumer ETA.',
        });
      } else if (hoursSinceUpdate > rule.maxUnupdatedHours) {
        upsertAlert({
          alertId: `ALT-GAP-${parcel.trackingNumber}`,
          operatorId: parcel.operatorId,
          operatorName: op?.name ?? parcel.operatorId,
          parcelId: parcel.parcelId,
          trackingNumber: parcel.trackingNumber,
          category: 'unupdated_status',
          severity: 'medium',
          issueSummary: `Missing tracking scan on ${parcel.trackingNumber} for ${Math.round(hoursSinceUpdate)} hours`,
          supportingData: `Route ${parcel.origin} → ${parcel.destination}; last event recorded at ${parcel.events[parcel.events.length - 1]?.location ?? parcel.origin}.`,
          ruleThreshold: `Tracking Continuity Rule (${rule.ruleId}): Status scan required every ${rule.maxUnupdatedHours} hours.`,
          detectedAt: hoursAgo(1),
          recommendedAction: 'Prompt field agent app sync check and request hub scan confirmation.',
        });
      }
    }

    const severityRank: Record<string, number> = { critical: 0, high: 1, medium: 2 };
    this.alerts = nextAlerts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  }

  public addAudit(
    actor: string,
    role: AuditLog['role'],
    action: string,
    targetRecord: string,
    details: string
  ) {
    this.auditLogs.unshift({
      auditId: `AUD-${Math.floor(5100 + Math.random() * 4800)}`,
      actor,
      role,
      action,
      targetRecord,
      details,
      timestamp: new Date().toISOString(),
    });
    if (this.auditLogs.length > 60) {
      this.auditLogs.length = 60;
    }
  }

  public addNotification(
    parcel: Parcel,
    channel: NotificationChannel,
    notificationType: string,
    message: string
  ) {
    this.notifications.unshift({
      notificationId: `NTF-${Math.floor(9100 + Math.random() * 8900)}`,
      parcelId: parcel.parcelId,
      trackingNumber: parcel.trackingNumber,
      recipientMasked: maskPhone(parcel.receiverPhone),
      channel,
      notificationType,
      message,
      deliveryStatus: 'delivered',
      createdAt: new Date().toISOString(),
    });
  }

  public registerParcel(input: {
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
    recordedBy: string;
    source: TrackingEvent['source'];
    eventId?: string;
    trackingNumber?: string;
    timestamp?: string;
  }): { parcel: Parcel; deduplicated: boolean } {
    const evId = input.eventId || `EVT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    if (this.processedEventIds.has(evId)) {
      const existing = this.parcels.find((p) => p.events.some((e) => e.eventId === evId));
      if (existing) {
        return { parcel: existing, deduplicated: true };
      }
    }

    const operator = this.operators.find((o) => o.operatorId === input.operatorId);
    if (!operator) {
      throw new Error(`Unknown courier operator: ${input.operatorId}`);
    }

    const rule = this.getRuleForService(input.serviceType);
    const nowIso = input.timestamp || new Date().toISOString();
    const trackingNumber =
      input.trackingNumber || `PLM-2027-${String(++this.parcelSequence).padStart(6, '0')}`;

    if (this.parcels.some((p) => p.trackingNumber === trackingNumber)) {
      throw new Error(`Duplicate tracking number detected: ${trackingNumber}`);
    }

    const parcelId = `PRC-${Math.floor(2000 + Math.random() * 7999)}`;
    const regulatoryLevyMwk = Math.round(input.feeMwk * (rule.regulatoryLevyRatePercent / 100));
    const cleanPhone = input.receiverPhone.replace(/\D/g, '');
    const verificationCode = cleanPhone.slice(-4).padStart(4, '0');

    const initialEvent: TrackingEvent = {
      eventId: evId,
      parcelId,
      operatorId: operator.operatorId,
      eventType: 'registered',
      description: `Parcel registered by ${input.recordedBy} (${input.origin} → ${input.destination})`,
      timestamp: nowIso,
      recordedBy: input.recordedBy,
      location: `${input.origin} Dispatch Hub`,
      syncStatus: 'synced',
      source: input.source,
    };

    const parcelBase: Omit<Parcel, 'slaStatus'> = {
      parcelId,
      trackingNumber,
      operatorId: operator.operatorId,
      senderName: input.senderName,
      senderPhone: input.senderPhone,
      receiverName: input.receiverName,
      receiverPhone: input.receiverPhone,
      verificationCode,
      origin: input.origin,
      destination: input.destination,
      serviceType: input.serviceType,
      weightKg: Number(input.weightKg) || 1.0,
      feeMwk: Number(input.feeMwk) || 10000,
      regulatoryLevyMwk,
      declaredCommitmentHours: rule.maxDeliveryHours,
      currentStatus: 'registered',
      proofOfDelivery: null,
      customerConfirmedReceipt: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      estimatedDeliveryAt: new Date(
        new Date(nowIso).getTime() + rule.maxDeliveryHours * 3600 * 1000
      ).toISOString(),
      events: [initialEvent],
    };

    const parcel: Parcel = {
      ...parcelBase,
      slaStatus: this.computeParcelSla(parcelBase),
    };

    this.parcels.unshift(parcel);
    this.processedEventIds.add(evId);

    operator.revenueMwk += parcel.feeMwk;
    operator.levyDueMwk += parcel.regulatoryLevyMwk;

    this.addNotification(
      parcel,
      'SMS',
      'Parcel Registered',
      `ParcelLink Malawi: Parcel ${parcel.trackingNumber} registered with ${operator.name}. Track online using code ${parcel.trackingNumber}.`
    );

    this.addAudit(
      input.recordedBy,
      input.source === 'field_app'
        ? 'Field Agent'
        : input.source === 'operator_portal'
          ? 'Operator Admin'
          : 'Integration Bridge',
      'PARCEL_REGISTERED',
      parcel.trackingNumber,
      `Registered ${parcel.origin} → ${parcel.destination} (${rule.label}), Fee MWK ${parcel.feeMwk.toLocaleString()}, Levy MWK ${parcel.regulatoryLevyMwk.toLocaleString()}.`
    );

    this.recomputeSlaAndAlerts();
    return { parcel, deduplicated: false };
  }

  public appendTrackingEvent(input: {
    eventId?: string;
    trackingNumber: string;
    operatorId?: string;
    eventType: ParcelStatus;
    description: string;
    location: string;
    recordedBy: string;
    source: TrackingEvent['source'];
    timestamp?: string;
    proofOfDelivery?: ProofOfDelivery | null;
  }): { parcel: Parcel; deduplicated: boolean } {
    const evId = input.eventId || `EVT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    if (this.processedEventIds.has(evId)) {
      const existing = this.parcels.find((p) => p.trackingNumber === input.trackingNumber);
      if (existing) {
        return { parcel: existing, deduplicated: true };
      }
    }

    const parcel = this.parcels.find(
      (p) => p.trackingNumber.toUpperCase() === input.trackingNumber.trim().toUpperCase()
    );
    if (!parcel) {
      throw new Error(`Parcel not found: ${input.trackingNumber}`);
    }
    if (input.operatorId && parcel.operatorId !== input.operatorId) {
      throw new Error('Tenant isolation violation: cannot modify parcel owned by another operator.');
    }

    const nowIso = input.timestamp || new Date().toISOString();
    const newEvent: TrackingEvent = {
      eventId: evId,
      parcelId: parcel.parcelId,
      operatorId: parcel.operatorId,
      eventType: input.eventType,
      description: input.description,
      timestamp: nowIso,
      recordedBy: input.recordedBy,
      location: input.location,
      syncStatus: 'synced',
      source: input.source,
    };

    parcel.events.push(newEvent);
    parcel.currentStatus = input.eventType;
    parcel.updatedAt = nowIso;
    if (input.proofOfDelivery) {
      parcel.proofOfDelivery = input.proofOfDelivery;
    }

    this.processedEventIds.add(evId);

    const statusLabel = input.eventType.replace(/_/g, ' ');
    this.addNotification(
      parcel,
      input.eventType === 'delivered' ? 'WhatsApp' : 'SMS',
      `Status: ${statusLabel}`,
      `ParcelLink Malawi: Parcel ${parcel.trackingNumber} is now ${statusLabel} at ${input.location}.`
    );

    this.addAudit(
      input.recordedBy,
      input.source === 'field_app'
        ? 'Field Agent'
        : input.source === 'operator_portal'
          ? 'Operator Admin'
          : 'Integration Bridge',
      'TRACKING_EVENT_RECORDED',
      parcel.trackingNumber,
      `Event ${evId}: ${statusLabel} at ${input.location} via ${input.source}.`
    );

    this.recomputeSlaAndAlerts();
    return { parcel, deduplicated: false };
  }

  public getPublicParcel(trackingNumber: string): PublicParcelView | null {
    const parcel = this.parcels.find(
      (p) => p.trackingNumber.toUpperCase() === trackingNumber.trim().toUpperCase()
    );
    if (!parcel) return null;
    const op = this.operators.find((o) => o.operatorId === parcel.operatorId);
    return {
      parcelId: parcel.parcelId,
      trackingNumber: parcel.trackingNumber,
      operatorId: parcel.operatorId,
      operatorName: op?.name ?? 'Licensed Operator',
      operatorLicenceStatus: op?.licenceStatus ?? 'valid',
      senderMasked: maskName(parcel.senderName),
      receiverMasked: maskName(parcel.receiverName),
      origin: parcel.origin,
      destination: parcel.destination,
      serviceType: parcel.serviceType,
      currentStatus: parcel.currentStatus,
      slaStatus: parcel.slaStatus,
      declaredCommitmentHours: parcel.declaredCommitmentHours,
      estimatedDeliveryAt: parcel.estimatedDeliveryAt,
      customerConfirmedReceipt: parcel.customerConfirmedReceipt,
      proofOfDelivery: parcel.proofOfDelivery,
      createdAt: parcel.createdAt,
      updatedAt: parcel.updatedAt,
      events: parcel.events,
      notifications: this.notifications.filter((n) => n.parcelId === parcel.parcelId),
    };
  }

  public getMacraDashboard(): MacraDashboardPayload {
    this.recomputeSlaAndAlerts();
    const operatorMetrics: OperatorPerformanceMetric[] = this.operators.map((op) => {
      const opParcels = this.parcels.filter((p) => p.operatorId === op.operatorId);
      const delivered = opParcels.filter((p) => p.currentStatus === 'delivered').length;
      const delayed = opParcels.filter(
        (p) => p.slaStatus === 'delayed' || p.slaStatus === 'breached'
      ).length;
      const onTimeCount = opParcels.filter((p) => p.slaStatus === 'on_time' || p.slaStatus === 'approaching_deadline').length;
      const onTimeRate = opParcels.length > 0 ? Math.round((onTimeCount / opParcels.length) * 100) : 100;
      const openComplaints = this.complaints.filter(
        (c) => c.operatorId === op.operatorId && c.status !== 'resolved'
      ).length;
      const activeAlerts = this.alerts.filter(
        (a) => a.operatorId === op.operatorId && a.reviewStatus !== 'resolved' && a.reviewStatus !== 'dismissed'
      ).length;
      const levyComplianceRate =
        op.levyDueMwk > 0 ? Math.min(100, Math.round((op.levyRemittedMwk / op.levyDueMwk) * 100)) : 100;

      return {
        operatorId: op.operatorId,
        operatorName: op.name,
        shortCode: op.shortCode,
        licenceStatus: op.licenceStatus,
        licenceExpiryDate: op.licenceExpiryDate,
        totalParcels: opParcels.length,
        deliveredParcels: delivered,
        delayedParcels: delayed,
        onTimeRate,
        openComplaints,
        activeAlerts,
        revenueMwk: op.revenueMwk,
        levyDueMwk: op.levyDueMwk,
        levyRemittedMwk: op.levyRemittedMwk,
        levyComplianceRate,
      };
    });

    const corridorMap = new Map<string, CorridorMetric>();
    for (const p of this.parcels) {
      const key = `${p.origin} → ${p.destination}`;
      const prev = corridorMap.get(key) ?? {
        corridor: key,
        origin: p.origin,
        destination: p.destination,
        parcelCount: 0,
        delayedCount: 0,
      };
      prev.parcelCount += 1;
      if (p.slaStatus === 'delayed' || p.slaStatus === 'breached') {
        prev.delayedCount += 1;
      }
      corridorMap.set(key, prev);
    }

    const totalParcels = this.parcels.length;
    const deliveredParcels = this.parcels.filter((p) => p.currentStatus === 'delivered').length;
    const delayedParcels = this.parcels.filter(
      (p) => p.slaStatus === 'delayed' || p.slaStatus === 'breached'
    ).length;
    const inTransitParcels = this.parcels.filter((p) =>
      ['collected', 'sorting', 'dispatched', 'in_transit', 'arrived_hub', 'out_for_delivery'].includes(
        p.currentStatus
      )
    ).length;
    const failedDeliveries = this.parcels.filter((p) => p.currentStatus === 'failed_delivery').length;
    const onTimeParcels = totalParcels - delayedParcels;

    return {
      summary: {
        totalParcels,
        activeOperators: this.operators.length,
        validLicences: this.operators.filter(
          (o) => o.licenceStatus === 'valid' || o.licenceStatus === 'expiring_soon'
        ).length,
        expiredOrSuspendedLicences: this.operators.filter(
          (o) => o.licenceStatus === 'expired' || o.licenceStatus === 'suspended'
        ).length,
        inTransitParcels,
        deliveredParcels,
        delayedParcels,
        failedDeliveries,
        openComplaints: this.complaints.filter((c) => c.status !== 'resolved').length,
        pendingComplianceAlerts: this.alerts.filter((a) => a.reviewStatus === 'pending_review').length,
        totalSectorRevenueMwk: this.operators.reduce((sum, o) => sum + o.revenueMwk, 0),
        totalLevyRemittedMwk: this.operators.reduce((sum, o) => sum + o.levyRemittedMwk, 0),
        totalLevyDueMwk: this.operators.reduce((sum, o) => sum + o.levyDueMwk, 0),
        nationalOnTimeRate: totalParcels > 0 ? Math.round((onTimeParcels / totalParcels) * 100) : 100,
      },
      operatorMetrics,
      corridors: Array.from(corridorMap.values()).sort((a, b) => b.parcelCount - a.parcelCount),
      monthlyTrend: [
        { month: 'Jul', registered: 4120, delivered: 3890, delayed: 230 },
        { month: 'Aug', registered: 4480, delivered: 4215, delayed: 265 },
        { month: 'Sep', registered: 4810, delivered: 4580, delayed: 230 },
        { month: 'Oct', registered: 5190, delivered: 4840, delayed: 350 },
        { month: 'Nov', registered: 5640, delivered: 5320, delayed: 320 },
        { month: 'Dec', registered: 5920 + totalParcels, delivered: 5610 + deliveredParcels, delayed: 295 + delayedParcels },
      ],
      alerts: this.alerts,
      complaints: this.complaints,
      rules: this.rules,
      auditLogs: this.auditLogs,
      recentParcels: this.parcels.map((p) => ({
        ...p,
        operatorName: this.operators.find((o) => o.operatorId === p.operatorId)?.name ?? p.operatorId,
      })),
    };
  }

  public getOperatorWorkspace(operatorId: string): OperatorWorkspacePayload {
    const operator = this.operators.find((o) => o.operatorId === operatorId);
    if (!operator) {
      throw new Error(`Operator tenant not found: ${operatorId}`);
    }
    const parcels = this.parcels.filter((p) => p.operatorId === operatorId);
    const agents = this.agents.filter((a) => a.operatorId === operatorId);
    const complaints = this.complaints.filter((c) => c.operatorId === operatorId);
    const alerts = this.alerts.filter((a) => a.operatorId === operatorId);
    const csvImports = this.csvImports.filter((c) => c.operatorId === operatorId);

    const delivered = parcels.filter((p) => p.currentStatus === 'delivered').length;
    const delayed = parcels.filter((p) => p.slaStatus === 'delayed' || p.slaStatus === 'breached').length;
    const inTransit = parcels.filter((p) =>
      ['collected', 'sorting', 'dispatched', 'in_transit', 'arrived_hub', 'out_for_delivery'].includes(
        p.currentStatus
      )
    ).length;

    return {
      operator,
      agents,
      parcels,
      complaints,
      alerts,
      csvImports,
      metrics: {
        totalParcels: parcels.length,
        inTransit,
        delivered,
        delayed,
        onTimeRate: parcels.length > 0 ? Math.round(((parcels.length - delayed) / parcels.length) * 100) : 100,
        revenueMwk: operator.revenueMwk,
        levyDueMwk: operator.levyDueMwk,
        levyRemittedMwk: operator.levyRemittedMwk,
      },
    };
  }

  public reviewComplianceAlert(
    alertId: string,
    reviewStatus: AlertReviewStatus,
    officerName: string,
    note: string
  ): ComplianceAlert {
    const alert = this.alerts.find((a) => a.alertId === alertId);
    if (!alert) {
      throw new Error(`Compliance alert not found: ${alertId}`);
    }
    alert.reviewStatus = reviewStatus;
    alert.reviewedBy = officerName;
    alert.officerDecisionNote = note;
    alert.reviewedAt = new Date().toISOString();

    this.addAudit(
      officerName,
      'MACRA Officer',
      'COMPLIANCE_ALERT_REVIEWED',
      alert.alertId,
      `Officer override decision: ${reviewStatus.replace(/_/g, ' ')}. Note: ${note}`
    );

    return alert;
  }

  public syncOperatorLicence(
    operatorId: string,
    newStatus: LicenceStatus,
    newExpiryDate?: string,
    officerName = 'MACRA Licensing Sync'
  ): Operator {
    const operator = this.operators.find((o) => o.operatorId === operatorId);
    if (!operator) {
      throw new Error(`Operator not found: ${operatorId}`);
    }
    operator.licenceStatus = newStatus;
    if (newExpiryDate) {
      operator.licenceExpiryDate = newExpiryDate;
    }
    operator.lastLicenceVerifiedAt = new Date().toISOString();

    this.addAudit(
      officerName,
      'MACRA Officer',
      'LICENCE_REGISTRY_UPDATED',
      `${operator.operatorId} (${operator.licenceNumber})`,
      `Updated licence status to ${newStatus} (expiry ${operator.licenceExpiryDate}).`
    );

    this.recomputeSlaAndAlerts();
    return operator;
  }
}

export const dpcrisStore = new DpcrisStore();
