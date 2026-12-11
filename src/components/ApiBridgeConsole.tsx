import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, CheckCircle2, FileSpreadsheet, Play, Terminal, Upload } from 'lucide-react';
import { dpcrisApi, formatRelativeTime } from '../lib/api';
import type { CsvImportLog, Operator } from '../types/dpcris';

interface ApiBridgeConsoleProps {
  refreshSignal: number;
  onDataChanged: () => void;
  onTrackParcel: (trackingNumber: string) => void;
}

const SAMPLE_CSV = `sender_name,sender_phone,receiver_name,receiver_phone,origin,destination,service_type,weight_kg,fee_mwk
Mzuzu Coffee Co-op,+265991200410,Lilongwe Roastery,+265999410822,Mzuzu,Lilongwe,intercity_freight,12.5,35000
Zomba Bookshop,+265888310112,Chanco Library,+265884509311,Zomba,Blantyre,standard_domestic,3.2,11500
Invalid Row Demo,+265888111000,Missing Phone User,,Blantyre,Salima,standard_domestic,1.5,9500
Blantyre Pharma Ltd,+265995882101,Mangochi Clinic,+265992771450,Blantyre,Mangochi,express_same_day,2.0,22000`;

interface EndpointPreset {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  title: string;
  description: string;
  defaultBody?: string;
}

const ENDPOINT_PRESETS: EndpointPreset[] = [
  {
    id: 'track_sample',
    method: 'GET',
    path: '/api/v1/parcels/PLM-2027-000125',
    title: 'GET /api/v1/parcels/{trackingNumber}',
    description: 'Retrieve privacy-masked parcel status, milestone history, and notification logs.',
  },
  {
    id: 'licensing_verify',
    method: 'GET',
    path: '/api/v1/licensing/OP-MW-004',
    title: 'GET /api/v1/licensing/{operatorId}',
    description: 'Query MACRA licensing registry status and expiry verification for an operator.',
  },
  {
    id: 'register_parcel',
    method: 'POST',
    path: '/api/v1/parcels',
    title: 'POST /api/v1/parcels',
    description: 'Programmatically ingest a parcel from an external courier ERP into DPCRIS.',
    defaultBody: JSON.stringify(
      {
        operatorId: 'OP-MW-001',
        senderName: 'Blantyre Chamber of Commerce',
        senderPhone: '+265 1 871 988',
        receiverName: 'Lilongwe Trade Desk',
        receiverPhone: '+265 999 651 304',
        origin: 'Blantyre',
        destination: 'Lilongwe',
        serviceType: 'express_same_day',
        weightKg: 1.8,
        feeMwk: 18500,
        recordedBy: 'External Courier ERP Bridge',
        source: 'api_bridge',
      },
      null,
      2
    ),
  },
  {
    id: 'compliance_alerts',
    method: 'GET',
    path: '/api/v1/compliance/alerts',
    title: 'GET /api/v1/compliance/alerts',
    description: 'Pull explainable compliance alerts and officer review states.',
  },
];

export const ApiBridgeConsole: React.FC<ApiBridgeConsoleProps> = ({
  refreshSignal,
  onDataChanged,
  onTrackParcel,
}) => {
  const [activeTab, setActiveTab] = useState<'csv' | 'rest'>('csv');
  const [operators, setOperators] = useState<Operator[]>([]);
  const [csvOperatorId, setCsvOperatorId] = useState<string>('OP-MW-005');
  const [csvFileName, setCsvFileName] = useState<string>('operator_manifest_dec_2026.csv');
  const [csvText, setCsvText] = useState<string>(SAMPLE_CSV);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    importLog: CsvImportLog;
    createdTrackingNumbers: string[];
  } | null>(null);
  const [importHistory, setImportHistory] = useState<CsvImportLog[]>([]);
  const [csvError, setCsvError] = useState<string | null>(null);

  const [selectedPreset, setSelectedPreset] = useState<EndpointPreset>(ENDPOINT_PRESETS[0]);
  const [requestPath, setRequestPath] = useState<string>(ENDPOINT_PRESETS[0].path);
  const [requestBody, setRequestBody] = useState<string>('');
  const [responseOutput, setResponseOutput] = useState<{
    status: number;
    durationMs: number;
    body: string;
  } | null>(null);
  const [runningRequest, setRunningRequest] = useState(false);

  const loadMeta = async () => {
    try {
      const [opRes, csvRes] = await Promise.all([
        dpcrisApi.getOperators(),
        dpcrisApi.getCsvImports(),
      ]);
      setOperators(opRes.operators);
      setImportHistory(csvRes.imports);
    } catch {
      // ignore initial failure
    }
  };

  useEffect(() => {
    loadMeta();
  }, [refreshSignal]);

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    setImporting(true);
    setCsvError(null);
    setImportResult(null);
    try {
      const res = await dpcrisApi.importCsv({
        operatorId: csvOperatorId,
        fileName: csvFileName,
        csvText,
      });
      setImportResult(res);
      await loadMeta();
      onDataChanged();
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'CSV validation failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleSelectPreset = (preset: EndpointPreset) => {
    setSelectedPreset(preset);
    setRequestPath(preset.path);
    setRequestBody(preset.defaultBody ?? '');
    setResponseOutput(null);
  };

  const handleExecuteApi = async () => {
    setRunningRequest(true);
    const start = performance.now();
    try {
      const init: RequestInit = {
        method: selectedPreset.method,
        headers: { 'Content-Type': 'application/json' },
      };
      if (selectedPreset.method === 'POST' && requestBody.trim()) {
        init.body = requestBody;
      }
      const res = await fetch(requestPath, init);
      const text = await res.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // leave plain text
      }
      setResponseOutput({
        status: res.status,
        durationMs: Math.round(performance.now() - start),
        body: formatted,
      });
      if (selectedPreset.method === 'POST' && res.ok) {
        onDataChanged();
      }
    } catch (err) {
      setResponseOutput({
        status: 0,
        durationMs: Math.round(performance.now() - start),
        body: err instanceof Error ? err.message : 'Network error',
      });
    } finally {
      setRunningRequest(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#005288]">
            API &amp; CSV Integration Bridge
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-600 mt-1.5">
            Connect existing courier ERPs via versioned REST APIs or validated CSV manifests, and synchronise with MACRA licensing systems.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#E9F1F7] rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('csv')}
            className={`px-4 py-2 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'csv'
                ? 'bg-white text-[#005288] shadow-sm font-semibold'
                : 'text-slate-600 hover:text-[#005288]'
            }`}
          >
            Validated CSV Importer
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rest')}
            className={`px-4 py-2 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'rest'
                ? 'bg-white text-[#005288] shadow-sm font-semibold'
                : 'text-slate-600 hover:text-[#005288]'
            }`}
          >
            Live REST API v1 Playground
          </button>
        </div>
      </div>

      {activeTab === 'csv' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="h-[3px] logo-accent-bar w-full" />
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#0095D9]" />
                  <h2 className="text-base sm:text-[17px] font-semibold text-[#005288]">
                    Structured CSV Batch Validator
                  </h2>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-[#005288] bg-white border border-slate-300 rounded-lg hover:bg-[#EFF6FB] cursor-pointer">
                  <Upload className="w-4 h-4" />
                  Upload .csv File
                  <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} className="hidden" />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                <label className="block">
                  <span className="font-medium text-slate-700">Target Courier Operator</span>
                  <select
                    value={csvOperatorId}
                    onChange={(e) => setCsvOperatorId(e.target.value)}
                    className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {operators.map((op) => (
                      <option key={op.operatorId} value={op.operatorId}>
                        {op.name} ({op.shortCode})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700">Manifest Filename</span>
                  <input
                    type="text"
                    value={csvFileName}
                    onChange={(e) => setCsvFileName(e.target.value)}
                    className="mt-1.5 w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </label>
              </div>

              <label className="block text-[13px]">
                <span className="font-medium text-slate-700">
                  CSV Payload (preloaded with 3 valid rows and 1 missing-phone validation test row)
                </span>
                <textarea
                  rows={7}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="mt-1.5 w-full px-3.5 py-3 border border-slate-300 rounded-lg text-xs font-mono text-slate-800 bg-[#F6F9FC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0095D9]/30 focus:border-[#0095D9]"
                />
              </label>

              {csvError && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-[13px] text-red-800">
                  {csvError}
                </div>
              )}

              {importResult && (
                <div className="bg-[#EFF6FB] border border-[#0095D9]/30 rounded-lg p-4 space-y-2.5 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#005288] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#00A8A8]" />
                      Import {importResult.importLog.importId} Complete
                    </span>
                    <span className="font-mono tabular-nums text-slate-700">
                      {importResult.importLog.acceptedRows} accepted · {importResult.importLog.rejectedRows} rejected
                    </span>
                  </div>
                  {importResult.createdTrackingNumbers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-slate-600">Created parcels:</span>
                      {importResult.createdTrackingNumbers.map((tn) => (
                        <button
                          key={tn}
                          type="button"
                          onClick={() => onTrackParcel(tn)}
                          className="font-mono font-semibold text-[#0095D9] hover:text-[#005288] hover:underline"
                        >
                          {tn}
                        </button>
                      ))}
                    </div>
                  )}
                  {importResult.importLog.errors.length > 0 && (
                    <div className="space-y-1 text-red-700 pt-2 border-t border-slate-200">
                      {importResult.importLog.errors.map((err, i) => (
                        <div key={i}>
                          Row {err.row}: {err.reason}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_CSV)}
                  className="text-[13px] font-medium text-[#0095D9] hover:text-[#005288] hover:underline"
                >
                  Reset Sample CSV
                </button>
                <button
                  type="button"
                  onClick={handleImportCsv}
                  disabled={importing}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] disabled:opacity-60"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  {importing ? 'Validating & Importing...' : 'Validate & Import CSV Batch'}
                </button>
              </div>
            </div>
          </div>

          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden h-fit">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base sm:text-[17px] font-semibold text-slate-900">
                Recent CSV Import Audit Log
              </h2>
              <p className="text-[13px] text-slate-500 mt-0.5">
                Schema validation, duplicate rejection, and row acceptance history
              </p>
            </div>
            <div className="divide-y divide-slate-200">
              {importHistory.map((item) => (
                <div key={item.importId} className="p-4 text-[13px] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-[#005288]">{item.importId}</span>
                    <span className="text-xs text-slate-500 tabular-nums">{formatRelativeTime(item.importedAt)}</span>
                  </div>
                  <div className="text-slate-800 font-medium">
                    {item.operatorName} · <span className="font-mono text-xs text-slate-600">{item.fileName}</span>
                  </div>
                  <div className="font-mono tabular-nums text-xs text-slate-600">
                    Total: {item.totalRows} ·{' '}
                    <span className="text-[#00A8A8] font-semibold">Accepted: {item.acceptedRows}</span> ·{' '}
                    <span className={item.rejectedRows > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'}>
                      Rejected: {item.rejectedRows}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'rest' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden h-fit">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-[#005288]">Versioned DPCRIS API v1 Endpoints</h2>
            </div>
            <div className="divide-y divide-slate-200">
              {ENDPOINT_PRESETS.map((preset) => {
                const isSelected = selectedPreset.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`w-full text-left p-4 transition-colors ${
                      isSelected ? 'bg-[#EFF6FB]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-mono text-[13px] font-semibold text-[#005288]">
                      {preset.title}
                    </div>
                    <p className="text-[13px] text-slate-600 mt-1">{preset.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="xl:col-span-8 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#0095D9]" />
              <h2 className="text-base sm:text-[17px] font-semibold text-slate-900">Live Endpoint Executor</h2>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <span className="px-3.5 py-2.5 text-xs font-mono font-bold text-[#005288] bg-[#EFF6FB] border border-[#0095D9]/30 rounded-lg shrink-0 flex items-center justify-center">
                {selectedPreset.method}
              </span>
              <input
                type="text"
                value={requestPath}
                onChange={(e) => setRequestPath(e.target.value)}
                className="flex-1 px-3.5 py-2.5 text-[13px] font-mono border border-slate-300 rounded-lg text-slate-900"
              />
              <button
                type="button"
                onClick={handleExecuteApi}
                disabled={runningRequest}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4" />
                {runningRequest ? 'Sending...' : 'Execute Request'}
              </button>
            </div>

            {selectedPreset.method === 'POST' && (
              <label className="block text-[13px]">
                <span className="font-medium text-slate-700">JSON Request Body</span>
                <textarea
                  rows={10}
                  value={requestBody}
                  onChange={(e) => setRequestBody(e.target.value)}
                  className="mt-1.5 w-full p-3.5 font-mono text-xs border border-slate-300 rounded-lg bg-[#F6F9FC] text-slate-900"
                />
              </label>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-medium text-slate-700">Server Response</span>
                {responseOutput && (
                  <span className="font-mono tabular-nums text-[#005288] font-medium">
                    HTTP {responseOutput.status} · {responseOutput.durationMs} ms
                  </span>
                )}
              </div>
              <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 font-mono text-xs overflow-x-auto max-h-80 leading-relaxed">
                {responseOutput
                  ? responseOutput.body
                  : '// Click "Execute Request" to call the live DPCRIS Express API server.'}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
