import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { dpcrisStore, maskPhone } from './server/store.ts';
import type {
  AlertReviewStatus,
  Complaint,
  LicenceStatus,
  ParcelStatus,
  ServiceStandardRule,
  ServiceType,
} from './src/types/dpcris.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '5mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// ============================================================================
// LAYER 5 — MACRA REGULATORY OVERSIGHT & COMPLIANCE API
// ============================================================================

app.get('/api/v1/dashboard/macra', (_req, res) => {
  res.json(dpcrisStore.getMacraDashboard());
});

app.get('/api/v1/operators', (_req, res) => {
  res.json({ operators: dpcrisStore.operators });
});

app.get('/api/v1/licensing/:operatorId', (req, res) => {
  const op = dpcrisStore.operators.find((o) => o.operatorId === req.params.operatorId);
  if (!op) {
    res.status(404).json({ error: 'Operator not found in MACRA licensing registry.' });
    return;
  }
  res.json({
    operatorId: op.operatorId,
    operatorName: op.name,
    licenceNumber: op.licenceNumber,
    licenceStatus: op.licenceStatus,
    issueDate: op.licenceIssueDate,
    expiryDate: op.licenceExpiryDate,
    lastVerifiedAt: op.lastLicenceVerifiedAt,
  });
});

app.post('/api/v1/licensing/:operatorId/sync', (req, res) => {
  try {
    const { licenceStatus, expiryDate, officerName } = req.body as {
      licenceStatus: LicenceStatus;
      expiryDate?: string;
      officerName?: string;
    };
    const allowed: LicenceStatus[] = ['valid', 'expiring_soon', 'expired', 'suspended'];
    if (!allowed.includes(licenceStatus)) {
      res.status(400).json({ error: 'Invalid licenceStatus value.' });
      return;
    }
    const updated = dpcrisStore.syncOperatorLicence(
      req.params.operatorId,
      licenceStatus,
      expiryDate,
      officerName || 'MACRA Licensing Officer'
    );
    res.json({ operator: updated, alerts: dpcrisStore.alerts });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to sync licence.' });
  }
});

app.get('/api/v1/compliance/alerts', (_req, res) => {
  dpcrisStore.recomputeSlaAndAlerts();
  res.json({ alerts: dpcrisStore.alerts });
});

app.post('/api/v1/compliance/alerts/:alertId/review', (req, res) => {
  try {
    const { reviewStatus, officerName, officerDecisionNote } = req.body as {
      reviewStatus: AlertReviewStatus;
      officerName: string;
      officerDecisionNote: string;
    };
    if (!officerName?.trim() || !officerDecisionNote?.trim()) {
      res.status(400).json({
        error: 'Authorized MACRA officer name and written decision rationale are mandatory for human-override review.',
      });
      return;
    }
    const alert = dpcrisStore.reviewComplianceAlert(
      req.params.alertId,
      reviewStatus,
      officerName.trim(),
      officerDecisionNote.trim()
    );
    res.json({ alert });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to record officer decision.' });
  }
});

app.put('/api/v1/compliance/rules', (req, res) => {
  const { rules, officerName } = req.body as {
    rules: ServiceStandardRule[];
    officerName?: string;
  };
  if (!Array.isArray(rules) || rules.length === 0) {
    res.status(400).json({ error: 'Valid rules array is required.' });
    return;
  }
  dpcrisStore.rules = rules.map((r) => ({
    ...r,
    maxDeliveryHours: Math.max(4, Number(r.maxDeliveryHours) || 48),
    warningThresholdPercent: Math.min(95, Math.max(50, Number(r.warningThresholdPercent) || 80)),
    maxUnupdatedHours: Math.max(2, Number(r.maxUnupdatedHours) || 18),
    regulatoryLevyRatePercent: Math.max(0.5, Number(r.regulatoryLevyRatePercent) || 3),
  }));
  dpcrisStore.addAudit(
    officerName || 'MACRA Standards Officer',
    'MACRA Officer',
    'SLA_STANDARDS_UPDATED',
    'Service Standards Engine',
    `Updated ${dpcrisStore.rules.length} configurable national postal & courier SLA commitment rules.`
  );
  dpcrisStore.recomputeSlaAndAlerts();
  res.json({ rules: dpcrisStore.rules, alerts: dpcrisStore.alerts });
});

app.post('/api/v1/complaints/:complaintId/status', (req, res) => {
  const { status, resolutionNote, actor } = req.body as {
    status: Complaint['status'];
    resolutionNote?: string;
    actor?: string;
  };
  const complaint = dpcrisStore.complaints.find((c) => c.complaintId === req.params.complaintId);
  if (!complaint) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }
  complaint.status = status;
  if (resolutionNote !== undefined) {
    complaint.resolutionNote = resolutionNote;
  }
  dpcrisStore.addAudit(
    actor || 'MACRA Consumer Officer',
    'MACRA Officer',
    'COMPLAINT_UPDATED',
    complaint.complaintId,
    `Updated complaint status to ${status}${resolutionNote ? ` — ${resolutionNote}` : ''}.`
  );
  dpcrisStore.recomputeSlaAndAlerts();
  res.json({ complaint });
});

// ============================================================================
// LAYER 2 — MULTI-TENANT COURIER OPERATOR PORTAL API
// ============================================================================

app.get('/api/v1/operator/:operatorId/workspace', (req, res) => {
  const tenantHeader = req.header('x-tenant-operator-id');
  if (tenantHeader && tenantHeader !== req.params.operatorId) {
    res.status(403).json({
      error: `Tenant isolation enforced: active session for ${tenantHeader} cannot read ${req.params.operatorId}.`,
    });
    return;
  }
  try {
    const workspace = dpcrisStore.getOperatorWorkspace(req.params.operatorId);
    res.json(workspace);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Tenant not found.' });
  }
});

app.post('/api/v1/operator/:operatorId/agents', (req, res) => {
  const tenantHeader = req.header('x-tenant-operator-id');
  if (tenantHeader && tenantHeader !== req.params.operatorId) {
    res.status(403).json({ error: 'Tenant isolation enforced: unauthorized operator context.' });
    return;
  }
  const { fullName, phone, hubLocation } = req.body as {
    fullName: string;
    phone: string;
    hubLocation: string;
  };
  const op = dpcrisStore.operators.find((o) => o.operatorId === req.params.operatorId);
  if (!op) {
    res.status(404).json({ error: 'Operator not found.' });
    return;
  }
  if (!fullName?.trim() || !phone?.trim() || !hubLocation?.trim()) {
    res.status(400).json({ error: 'Full name, phone number, and hub location are required.' });
    return;
  }
  const count = dpcrisStore.agents.filter((a) => a.operatorId === op.operatorId).length + 1;
  const agent = {
    agentId: `AGT-${Math.floor(600 + Math.random() * 390)}`,
    operatorId: op.operatorId,
    fullName: fullName.trim(),
    badgeCode: `${op.shortCode}-MW-${String(count).padStart(3, '0')}`,
    phone: phone.trim(),
    hubLocation: hubLocation.trim(),
    status: 'active' as const,
    deliveriesCompleted: 0,
  };
  dpcrisStore.agents.push(agent);
  dpcrisStore.addAudit(
    `${op.name} Admin`,
    'Operator Admin',
    'AGENT_REGISTERED',
    agent.badgeCode,
    `Registered courier field agent ${agent.fullName} at ${agent.hubLocation}.`
  );
  res.status(201).json({ agent });
});

app.post('/api/v1/operator/:operatorId/remit-levy', (req, res) => {
  const op = dpcrisStore.operators.find((o) => o.operatorId === req.params.operatorId);
  if (!op) {
    res.status(404).json({ error: 'Operator not found.' });
    return;
  }
  const amount = Number(req.body.amountMwk);
  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'Valid positive MWK amount required.' });
    return;
  }
  op.levyRemittedMwk = Math.min(op.levyDueMwk, op.levyRemittedMwk + amount);
  dpcrisStore.addAudit(
    `${op.name} Finance`,
    'Operator Admin',
    'LEVY_REMITTED',
    op.operatorId,
    `Recorded regulatory levy remittance of MWK ${amount.toLocaleString()}.`
  );
  dpcrisStore.recomputeSlaAndAlerts();
  res.json({ operator: op });
});

// ============================================================================
// LAYER 1 & LAYER 3 — PARCEL REGISTRATION, OFFLINE SYNC & CSV BRIDGE API
// ============================================================================

app.post('/api/v1/parcels', (req, res) => {
  try {
    const body = req.body as {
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
    };

    if (
      !body.operatorId ||
      !body.senderName?.trim() ||
      !body.receiverName?.trim() ||
      !body.receiverPhone?.trim() ||
      !body.origin?.trim() ||
      !body.destination?.trim()
    ) {
      res.status(400).json({
        error: 'Mandatory fields missing: operatorId, senderName, receiverName, receiverPhone, origin, and destination are required.',
      });
      return;
    }

    const result = dpcrisStore.registerParcel({
      operatorId: body.operatorId,
      senderName: body.senderName.trim(),
      senderPhone: body.senderPhone?.trim() || '+265 999 000 000',
      receiverName: body.receiverName.trim(),
      receiverPhone: body.receiverPhone.trim(),
      origin: body.origin.trim(),
      destination: body.destination.trim(),
      serviceType: body.serviceType || 'standard_domestic',
      weightKg: Number(body.weightKg) || 1.5,
      feeMwk: Number(body.feeMwk) || 12000,
      recordedBy: body.recordedBy?.trim() || 'API Integration Client',
      source: body.source || 'api_bridge',
      eventId: body.eventId,
      trackingNumber: body.trackingNumber,
      timestamp: body.timestamp,
    });

    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to register parcel.' });
  }
});

app.post('/api/v1/tracking-events', (req, res) => {
  try {
    const body = req.body as {
      eventId?: string;
      trackingNumber: string;
      operatorId?: string;
      eventType: ParcelStatus;
      description: string;
      location: string;
      recordedBy?: string;
      source?: 'field_app' | 'operator_portal' | 'api_bridge' | 'csv_import';
      timestamp?: string;
      proofOfDelivery?: {
        recipientName: string;
        signedAt: string;
        notes: string;
        agentName: string;
        location: string;
      } | null;
    };

    if (!body.trackingNumber || !body.eventType || !body.location) {
      res.status(400).json({ error: 'trackingNumber, eventType, and location are required.' });
      return;
    }

    const result = dpcrisStore.appendTrackingEvent({
      eventId: body.eventId,
      trackingNumber: body.trackingNumber,
      operatorId: body.operatorId,
      eventType: body.eventType,
      description: body.description || `Status updated to ${body.eventType.replace(/_/g, ' ')}`,
      location: body.location,
      recordedBy: body.recordedBy || 'Courier Field Agent',
      source: body.source || 'field_app',
      timestamp: body.timestamp,
      proofOfDelivery: body.proofOfDelivery ?? null,
    });

    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record tracking event.' });
  }
});

app.post('/api/v1/bridge/csv-import', (req, res) => {
  const { operatorId, fileName, csvText } = req.body as {
    operatorId: string;
    fileName?: string;
    csvText: string;
  };
  const op = dpcrisStore.operators.find((o) => o.operatorId === operatorId);
  if (!op) {
    res.status(404).json({ error: 'Invalid operatorId for CSV import.' });
    return;
  }
  if (!csvText?.trim()) {
    res.status(400).json({ error: 'CSV content is empty.' });
    return;
  }

  const lines = csvText
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    res.status(400).json({ error: 'CSV must contain a header row and at least one data row.' });
    return;
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const requiredCols = [
    'sender_name',
    'receiver_name',
    'receiver_phone',
    'origin',
    'destination',
    'service_type',
    'weight_kg',
    'fee_mwk',
  ];
  const missingCols = requiredCols.filter((c) => !headers.includes(c));
  if (missingCols.length > 0) {
    res.status(400).json({
      error: `CSV header validation failed. Missing required columns: ${missingCols.join(', ')}`,
    });
    return;
  }

  const errors: Array<{ row: number; reason: string }> = [];
  const createdTrackingNumbers: string[] = [];
  const allowedServices: ServiceType[] = [
    'express_same_day',
    'standard_domestic',
    'intercity_freight',
    'registered_post',
  ];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map((v) => v.trim());
    const rowObj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowObj[h] = values[idx] ?? '';
    });

    const rowNum = i + 1;
    if (!rowObj.sender_name || !rowObj.receiver_name || !rowObj.receiver_phone) {
      errors.push({ row: rowNum, reason: 'Missing mandatory sender/receiver identity or phone field' });
      continue;
    }
    if (!rowObj.origin || !rowObj.destination) {
      errors.push({ row: rowNum, reason: 'Missing origin or destination district' });
      continue;
    }
    if (!allowedServices.includes(rowObj.service_type as ServiceType)) {
      errors.push({
        row: rowNum,
        reason: `Unsupported service_type "${rowObj.service_type}" (expected ${allowedServices.join(' | ')})`,
      });
      continue;
    }
    const weight = Number(rowObj.weight_kg);
    const fee = Number(rowObj.fee_mwk);
    if (!Number.isFinite(weight) || weight <= 0 || !Number.isFinite(fee) || fee <= 0) {
      errors.push({ row: rowNum, reason: 'Invalid numeric weight_kg or fee_mwk value' });
      continue;
    }

    try {
      const { parcel } = dpcrisStore.registerParcel({
        operatorId: op.operatorId,
        senderName: rowObj.sender_name,
        senderPhone: rowObj.sender_phone || '+265 999 000 000',
        receiverName: rowObj.receiver_name,
        receiverPhone: rowObj.receiver_phone,
        origin: rowObj.origin,
        destination: rowObj.destination,
        serviceType: rowObj.service_type as ServiceType,
        weightKg: weight,
        feeMwk: fee,
        trackingNumber: rowObj.tracking_number || undefined,
        recordedBy: `CSV Bridge (${op.shortCode})`,
        source: 'csv_import',
      });
      createdTrackingNumbers.push(parcel.trackingNumber);
    } catch (err) {
      errors.push({ row: rowNum, reason: err instanceof Error ? err.message : 'Row ingestion error' });
    }
  }

  const importLog = {
    importId: `CSV-2027-${String(dpcrisStore.csvImports.length + 5).padStart(3, '0')}`,
    operatorId: op.operatorId,
    operatorName: op.name,
    fileName: fileName || 'operator_manifest_upload.csv',
    totalRows: lines.length - 1,
    acceptedRows: createdTrackingNumbers.length,
    rejectedRows: errors.length,
    errors,
    importedAt: new Date().toISOString(),
  };

  dpcrisStore.csvImports.unshift(importLog);
  dpcrisStore.addAudit(
    `${op.name} CSV Bridge`,
    'Integration Bridge',
    'CSV_BATCH_IMPORT',
    importLog.importId,
    `Processed ${importLog.totalRows} rows (${importLog.acceptedRows} accepted, ${importLog.rejectedRows} rejected).`
  );

  res.status(201).json({ importLog, createdTrackingNumbers });
});

app.get('/api/v1/bridge/csv-imports', (_req, res) => {
  res.json({ imports: dpcrisStore.csvImports });
});

// ============================================================================
// LAYER 4 — CONSUMER TRACKING, RECEIPT CONFIRMATION & COMPLAINTS API
// ============================================================================

app.get('/api/v1/parcels', (_req, res) => {
  res.json({
    parcels: dpcrisStore.parcels.map((p) => ({
      trackingNumber: p.trackingNumber,
      operatorName: dpcrisStore.operators.find((o) => o.operatorId === p.operatorId)?.name ?? p.operatorId,
      origin: p.origin,
      destination: p.destination,
      currentStatus: p.currentStatus,
      slaStatus: p.slaStatus,
      verificationHint: p.verificationCode,
    })),
  });
});

app.get('/api/v1/parcels/:trackingNumber', (req, res) => {
  const view = dpcrisStore.getPublicParcel(req.params.trackingNumber);
  if (!view) {
    res.status(404).json({ error: `No parcel record found for tracking number "${req.params.trackingNumber}".` });
    return;
  }
  res.json(view);
});

app.post('/api/v1/parcels/:trackingNumber/confirm-receipt', (req, res) => {
  const { verificationCode } = req.body as { verificationCode?: string };
  const parcel = dpcrisStore.parcels.find(
    (p) => p.trackingNumber.toUpperCase() === req.params.trackingNumber.trim().toUpperCase()
  );
  if (!parcel) {
    res.status(404).json({ error: 'Parcel not found.' });
    return;
  }
  if (!verificationCode || verificationCode.trim() !== parcel.verificationCode) {
    res.status(403).json({
      error: 'Identity verification failed. Enter the last 4 digits of the recipient phone number.',
    });
    return;
  }
  parcel.customerConfirmedReceipt = true;
  if (parcel.currentStatus !== 'delivered') {
    parcel.currentStatus = 'delivered';
    parcel.updatedAt = new Date().toISOString();
    parcel.events.push({
      eventId: `EVT-CNF-${Date.now().toString(36).toUpperCase()}`,
      parcelId: parcel.parcelId,
      operatorId: parcel.operatorId,
      eventType: 'delivered',
      description: 'Consumer verified identity and confirmed physical receipt of parcel',
      timestamp: parcel.updatedAt,
      recordedBy: 'Consumer Self-Service Portal',
      location: parcel.destination,
      syncStatus: 'synced',
      source: 'operator_portal',
    });
  }
  dpcrisStore.addAudit(
    'Verified Consumer',
    'Consumer',
    'RECEIPT_CONFIRMED',
    parcel.trackingNumber,
    'Recipient confirmed receipt via 4-digit phone verification.'
  );
  dpcrisStore.recomputeSlaAndAlerts();
  res.json({ parcel: dpcrisStore.getPublicParcel(parcel.trackingNumber) });
});

app.post('/api/v1/complaints', (req, res) => {
  const {
    trackingNumber,
    customerName,
    customerPhone,
    category,
    description,
    evidenceFileName,
    evidenceSummary,
  } = req.body as {
    trackingNumber: string;
    customerName: string;
    customerPhone: string;
    category: Complaint['category'];
    description: string;
    evidenceFileName?: string;
    evidenceSummary?: string;
  };

  const parcel = dpcrisStore.parcels.find(
    (p) => p.trackingNumber.toUpperCase() === (trackingNumber || '').trim().toUpperCase()
  );
  if (!parcel) {
    res.status(404).json({ error: 'Valid parcel tracking number is required to lodge a complaint.' });
    return;
  }
  if (!customerName?.trim() || !description?.trim()) {
    res.status(400).json({ error: 'Customer name and complaint details are required.' });
    return;
  }

  const op = dpcrisStore.operators.find((o) => o.operatorId === parcel.operatorId);
  const complaint: Complaint = {
    complaintId: `CMP-2027-${String(dpcrisStore.complaints.length + 21).padStart(3, '0')}`,
    parcelId: parcel.parcelId,
    trackingNumber: parcel.trackingNumber,
    operatorId: parcel.operatorId,
    operatorName: op?.name ?? parcel.operatorId,
    customerName: customerName.trim(),
    customerPhoneMasked: maskPhone(customerPhone || '+265 999 000 000'),
    category: category || 'delay',
    description: description.trim(),
    evidenceFileName: evidenceFileName?.trim() || null,
    evidenceSummary: evidenceSummary?.trim() || null,
    status: 'open',
    createdAt: new Date().toISOString(),
    resolutionNote: null,
  };

  dpcrisStore.complaints.unshift(complaint);
  dpcrisStore.addAudit(
    customerName.trim(),
    'Consumer',
    'COMPLAINT_SUBMITTED',
    complaint.complaintId,
    `Lodged ${complaint.category} complaint on ${parcel.trackingNumber} (${op?.shortCode ?? parcel.operatorId}).`
  );
  dpcrisStore.recomputeSlaAndAlerts();
  res.status(201).json({ complaint });
});

// ============================================================================
// COMPONENT 4 & 6 — SERVER-SIDE GEMINI AI ENDPOINTS (VERIFIED GROUNDED DATA)
// ============================================================================

app.post('/api/v1/ai/customer-chat', async (req, res) => {
  const { message, language, trackingNumber, verificationCode } = req.body as {
    message: string;
    language: 'en' | 'ny';
    trackingNumber?: string;
    verificationCode?: string;
  };

  if (!message?.trim()) {
    res.status(400).json({ error: 'Message is required.' });
    return;
  }

  // Extract tracking number either from explicit field or from the message
  const detectedCode =
    trackingNumber?.trim() ||
    message.match(/PLM-\d{4}-\d{6}/i)?.[0]?.toUpperCase() ||
    '';

  const parcel = detectedCode
    ? dpcrisStore.parcels.find((p) => p.trackingNumber.toUpperCase() === detectedCode.toUpperCase())
    : undefined;

  const isVerified = Boolean(
    parcel && verificationCode && verificationCode.trim() === parcel.verificationCode
  );

  let verifiedRecordContext = 'No specific parcel record attached to this query.';
  if (parcel) {
    const op = dpcrisStore.operators.find((o) => o.operatorId === parcel.operatorId);
    if (isVerified) {
      verifiedRecordContext = JSON.stringify(
        {
          identityVerified: true,
          trackingNumber: parcel.trackingNumber,
          operatorName: op?.name,
          operatorLicenceStatus: op?.licenceStatus,
          origin: parcel.origin,
          destination: parcel.destination,
          currentStatus: parcel.currentStatus,
          slaStatus: parcel.slaStatus,
          declaredCommitmentHours: parcel.declaredCommitmentHours,
          estimatedDeliveryAt: parcel.estimatedDeliveryAt,
          customerConfirmedReceipt: parcel.customerConfirmedReceipt,
          proofOfDelivery: parcel.proofOfDelivery,
          latestEvents: parcel.events.map((e) => ({
            status: e.eventType,
            location: e.location,
            description: e.description,
            timestamp: e.timestamp,
          })),
        },
        null,
        2
      );
    } else {
      verifiedRecordContext = JSON.stringify(
        {
          identityVerified: false,
          trackingNumber: parcel.trackingNumber,
          note: 'Parcel exists in DPCRIS, but customer has NOT yet completed 4-digit recipient phone verification. Do NOT reveal parcel location, recipient name, or detailed delivery status until verified. Politely ask the user to enter the last 4 digits of the recipient phone number in the verification box.',
        },
        null,
        2
      );
    }
  }

  try {
    const ai = getGeminiClient();
    const langInstruction =
      language === 'ny'
        ? 'Respond fluently, politely, and accurately in Chichewa (Malawi), keeping tracking numbers and MACRA terminology clear.'
        : 'Respond clearly, concisely, and professionally in English.';

    const systemInstruction = `You are the ParcelLink Malawi Identity-Verified Customer Support Assistant operated under MACRA's DPCRIS platform.
Strict Rules:
1. ${langInstruction}
2. NEVER invent parcel locations, statuses, ETAs, or handler names. Rely strictly on the VERIFIED DPCRIS RECORD provided below.
3. If identityVerified is false for a requested parcel, do NOT disclose parcel location or status; ask the customer to verify with the last 4 digits of the recipient's phone number.
4. Explain delivery statuses clearly, guide customers on lodging a complaint with evidence if delayed/breached, and offer escalation to a human MACRA Consumer Protection Officer for unresolved disputes.
5. Keep responses concise (under 110 words), factual, and helpful.

VERIFIED DPCRIS RECORD:
${verifiedRecordContext}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: message.trim(),
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    res.json({
      reply: response.text ?? 'Unable to generate a response at this time.',
      identityVerified: isVerified,
      referencedTrackingNumber: parcel?.trackingNumber ?? null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI service unavailable';
    res.status(502).json({
      error: `AI Customer Support service error: ${msg}`,
    });
  }
});

app.post('/api/v1/ai/compliance-brief', async (req, res) => {
  const { alertId } = req.body as { alertId?: string };
  const dashboard = dpcrisStore.getMacraDashboard();
  const focusedAlert = alertId
    ? dashboard.alerts.find((a) => a.alertId === alertId)
    : undefined;

  try {
    const ai = getGeminiClient();
    const payload = focusedAlert
      ? { focus: 'single_alert', alert: focusedAlert }
      : {
          focus: 'national_sector_overview',
          summary: dashboard.summary,
          alerts: dashboard.alerts.slice(0, 6),
          operatorMetrics: dashboard.operatorMetrics,
        };

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze the following verified MACRA DPCRIS regulatory dataset and produce a crisp executive compliance brief (3–4 short bullet points: Key Risk Finding, Supporting Evidence, Recommended Human Officer Verification Step). Explicitly conclude with one line stating that final regulatory action rests exclusively with authorized MACRA officers.\n\nDATASET:\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction:
          'You are an explainable regulatory intelligence analyst assisting MACRA Postal & Courier Oversight Officers in Malawi. Never invent metrics not present in the dataset. Never claim to impose penalties autonomously.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    res.json({
      brief: response.text ?? 'No regulatory brief generated.',
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI compliance engine unavailable';
    res.status(502).json({
      error: `Compliance intelligence briefing error: ${msg}`,
    });
  }
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC HOSTING
// ============================================================================

async function startServer() {
  const PORT = 3000;
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ParcelLink Malawi DPCRIS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
