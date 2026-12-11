import React, { useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  Menu,
  PackageSearch,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { MacraDashboard } from './components/MacraDashboard';
import { OperatorPortal } from './components/OperatorPortal';
import { FieldAgentApp } from './components/FieldAgentApp';
import { CustomerTrackingPortal } from './components/CustomerTrackingPortal';
import { ApiBridgeConsole } from './components/ApiBridgeConsole';

type LayerId = 'macra' | 'operator' | 'field' | 'customer' | 'bridge';

interface NavLayer {
  id: LayerId;
  layerLabel: string;
  title: string;
  breadcrumb: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_LAYERS: NavLayer[] = [
  {
    id: 'macra',
    layerLabel: 'Layer 5 · Response',
    title: 'MACRA Command Centre',
    breadcrumb: 'Regulatory Oversight & Compliance',
    icon: ShieldCheck,
  },
  {
    id: 'operator',
    layerLabel: 'Layer 2 · Engine',
    title: 'Courier Operator Portal',
    breadcrumb: 'Multi-Tenant Operator Management',
    icon: Building2,
  },
  {
    id: 'field',
    layerLabel: 'Layer 1 · Capture',
    title: 'Field Agent Mobile App',
    breadcrumb: 'Offline-First Parcel Capture & Sync',
    icon: Smartphone,
  },
  {
    id: 'customer',
    layerLabel: 'Layer 4 · Connect',
    title: 'Consumer Tracking & AI',
    breadcrumb: 'Public Tracking & Bilingual AI Support',
    icon: PackageSearch,
  },
  {
    id: 'bridge',
    layerLabel: 'Layer 3 · Bridge',
    title: 'API & CSV Bridge',
    breadcrumb: 'External REST APIs & CSV Ingestion',
    icon: ArrowRightLeft,
  },
];

export default function App() {
  const [activeLayer, setActiveLayer] = useState<LayerId>('macra');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [focusedTrackingNumber, setFocusedTrackingNumber] = useState<string>('PLM-2027-000125');

  const handleDataChanged = () => {
    setRefreshSignal((s) => s + 1);
  };

  const handleTrackParcel = (trackingNumber: string) => {
    setFocusedTrackingNumber(trackingNumber);
    setActiveLayer('customer');
    setMobileNavOpen(false);
  };

  const currentNav = NAV_LAYERS.find((n) => n.id === activeLayer) ?? NAV_LAYERS[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-[3px] logo-accent-bar w-full shrink-0" />
      {/* Brand Header with User-Attached Logo */}
      <div className="px-5 py-5 border-b border-slate-200 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveLayer('macra');
            setMobileNavOpen(false);
          }}
          className="flex items-center gap-3 text-left focus:outline-none group"
        >
          <img
            src="/assets/aistudio/Minimalist_Teal_Isometric_Parcel_Icon_dfd023b7.png"
            alt="ParcelLink Malawi Logo"
            className="w-10 h-10 object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="font-display text-[17px] font-bold tracking-tight text-[#005288] leading-snug whitespace-nowrap">
              ParcelLink Malawi
            </div>
            <div className="text-xs font-medium text-[#0095D9] truncate">
              MACRA DPCRIS Platform
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 5 Integrated Operational Layers Navigation */}
      <nav className="flex-1 px-3.5 py-5 space-y-1.5 overflow-y-auto" aria-label="DPCRIS Operational Layers">
        <div className="px-3 pb-2 text-xs font-semibold text-slate-500">
          Operational Layers
        </div>
        {NAV_LAYERS.map((layer) => {
          const Icon = layer.icon;
          const isActive = activeLayer === layer.id;
          return (
            <button
              key={layer.id}
              type="button"
              onClick={() => {
                setActiveLayer(layer.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-start gap-3 px-3.5 py-3 rounded-lg text-left transition-colors ${
                isActive
                  ? 'bg-[#005288] text-white shadow-sm'
                  : 'text-slate-700 hover:bg-[#EFF6FB] hover:text-[#005288]'
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] mt-0.5 shrink-0 ${
                  isActive ? 'text-[#00A8A8]' : 'text-[#0095D9]'
                }`}
              />
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold leading-snug truncate">{layer.title}</div>
                <div
                  className={`text-xs mt-0.5 truncate ${
                    isActive ? 'text-sky-100' : 'text-slate-500'
                  }`}
                >
                  {layer.layerLabel}
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Quiet Institutional Footer */}
      <div className="px-5 py-4 border-t border-slate-200 bg-[#F8FBFD] text-xs text-slate-600 space-y-1">
        <div className="font-semibold text-[#005288]">MACRA Build Digital Challenge</div>
        <div className="font-mono text-[11px] text-slate-500">MACRA/ICT4D/DPCRIS/2026/12/01</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F9FC] text-[#0F172A] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[276px] bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-[280px] max-w-[84vw] bg-white h-full shadow-xl z-10">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
          <div className="h-[3px] logo-accent-bar w-full lg:hidden" />
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-[#005288] rounded-md"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2.5 text-[13px] text-slate-500 truncate">
                <span className="font-display font-bold text-[#005288] whitespace-nowrap">
                  ParcelLink Malawi
                </span>
                <span aria-hidden="true" className="text-slate-300">/</span>
                <span className="font-medium text-[#0095D9] whitespace-nowrap">
                  {currentNav.layerLabel}
                </span>
                <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
                <span className="hidden sm:inline text-slate-700 font-medium truncate">
                  {currentNav.breadcrumb}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {activeLayer !== 'customer' ? (
                <button
                  type="button"
                  onClick={() => handleTrackParcel('PLM-2027-000125')}
                  className="px-4 py-2 text-[13px] font-semibold text-white bg-[#005288] rounded-lg hover:bg-[#00406B] transition-colors whitespace-nowrap shrink-0"
                >
                  Track Sample Parcel
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveLayer('field')}
                  className="px-4 py-2 text-[13px] font-semibold text-white bg-[#00A8A8] rounded-lg hover:bg-[#008C8C] transition-colors whitespace-nowrap shrink-0"
                >
                  Open Field Agent App
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Active Layer Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-7 max-w-[1440px] w-full mx-auto">
          {activeLayer === 'macra' && (
            <MacraDashboard
              refreshSignal={refreshSignal}
              onDataChanged={handleDataChanged}
              onTrackParcel={handleTrackParcel}
            />
          )}
          {activeLayer === 'operator' && (
            <OperatorPortal
              refreshSignal={refreshSignal}
              onDataChanged={handleDataChanged}
              onTrackParcel={handleTrackParcel}
            />
          )}
          {activeLayer === 'field' && (
            <FieldAgentApp
              refreshSignal={refreshSignal}
              onDataChanged={handleDataChanged}
              onTrackParcel={handleTrackParcel}
            />
          )}
          {activeLayer === 'customer' && (
            <CustomerTrackingPortal
              initialTrackingNumber={focusedTrackingNumber}
              refreshSignal={refreshSignal}
              onDataChanged={handleDataChanged}
            />
          )}
          {activeLayer === 'bridge' && (
            <ApiBridgeConsole
              refreshSignal={refreshSignal}
              onDataChanged={handleDataChanged}
              onTrackParcel={handleTrackParcel}
            />
          )}
        </main>
      </div>
    </div>
  );
}
