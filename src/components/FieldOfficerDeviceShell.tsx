import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BatteryMedium,
  Laptop,
  Smartphone,
  Tablet,
  Wifi,
  WifiOff
} from 'lucide-react';
import { BrandMark } from './BrandMark';

export type PetugasPreviewMode = 'android-phone' | 'android-tablet' | 'laptop';
export type PetugasViewportLayout = 'phone' | 'tablet' | 'full';

const PREVIEW_MODE_STORAGE_KEY = 'timah_petugas_preview_mode_v1';

function readStoredPreviewMode(): PetugasPreviewMode {
  try {
    const val = window.localStorage.getItem(PREVIEW_MODE_STORAGE_KEY);
    if (val === 'android-phone' || val === 'android-tablet' || val === 'laptop') {
      return val;
    }
  } catch {
    // ignore storage failures
  }
  return 'android-phone';
}

function formatClock(): string {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

interface DeviceProfile {
  isLaptopEnvironment: boolean;
  naturalLayout: 'phone' | 'tablet';
}

function detectDeviceProfile(): DeviceProfile {
  if (typeof window === 'undefined') {
    return { isLaptopEnvironment: true, naturalLayout: 'phone' };
  }
  const w = window.innerWidth;
  const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const isCompactViewport = w < 1024;
  const isPhysicalTablet = isCoarsePointer && w <= 1366;

  if (isCompactViewport || isPhysicalTablet) {
    return {
      isLaptopEnvironment: false,
      naturalLayout: w >= 640 ? 'tablet' : 'phone'
    };
  }
  return { isLaptopEnvironment: true, naturalLayout: 'phone' };
}

interface FieldOfficerDeviceShellProps {
  onNavigateHome: () => void;
  children: (layout: PetugasViewportLayout, isOnline: boolean) => React.ReactNode;
}

export const FieldOfficerDeviceShell: React.FC<FieldOfficerDeviceShellProps> = ({
  onNavigateHome,
  children
}) => {
  const [device, setDevice] = useState<DeviceProfile>(() => detectDeviceProfile());
  const [previewMode, setPreviewMode] = useState<PetugasPreviewMode>(() => readStoredPreviewMode());
  const [clock, setClock] = useState<string>(() => formatClock());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const updateDevice = () => setDevice(detectDeviceProfile());
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);

    window.addEventListener('resize', updateDevice);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    const timer = window.setInterval(() => setClock(formatClock()), 30000);

    return () => {
      window.removeEventListener('resize', updateDevice);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.clearInterval(timer);
    };
  }, []);

  const handleChangePreviewMode = (next: PetugasPreviewMode) => {
    setPreviewMode(next);
    try {
      window.localStorage.setItem(PREVIEW_MODE_STORAGE_KEY, next);
    } catch {
      // ignore storage failures
    }
  };

  // On actual Handphone or Tablet: render full screen as-is without artificial frame
  if (!device.isLaptopEnvironment) {
    return <>{children(device.naturalLayout, isOnline)}</>;
  }

  // On Laptop / Desktop: provide switcher between Android HP, Android Tablet, and Full Laptop view
  const effectiveLayout: PetugasViewportLayout =
    previewMode === 'android-phone'
      ? 'phone'
      : previewMode === 'android-tablet'
      ? 'tablet'
      : 'full';

  const switcherControls = (
    <div
      role="group"
      aria-label="Pilih mode tampilan petugas lapangan"
      className="inline-flex items-center rounded-xl bg-white border border-slate-300/90 p-1 gap-1 shadow-xs"
    >
      {(
        [
          { id: 'android-phone', label: 'Android HP', icon: Smartphone },
          { id: 'android-tablet', label: 'Tablet', icon: Tablet },
          { id: 'laptop', label: 'Laptop', icon: Laptop }
        ] as const
      ).map(({ id, label, icon: Icon }) => {
        const active = previewMode === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => handleChangePreviewMode(id)}
            className={`px-3 py-1.5 rounded-lg text-[14px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              active
                ? 'bg-[#072924] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );

  // Full Laptop Mode: light top control bar contrasted cleanly above app content
  if (effectiveLayout === 'full') {
    return (
      <div className="min-h-screen flex flex-col">
        <div className="bg-[#EEF2F5] border-b border-slate-300/80 px-6 lg:px-12 py-2.5 flex items-center justify-between gap-4 text-slate-900">
          <div className="flex items-center gap-2.5 text-[14px] font-medium text-slate-700">
            <span className="w-2 h-2 rounded-full bg-emerald-600" aria-hidden="true" />
            <span>Tampilan Petugas Lapangan (PWA)</span>
          </div>
          <div className="flex items-center gap-4">
            {switcherControls}
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 text-[14px] text-slate-700 hover:text-slate-950 font-medium cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Beranda</span>
            </button>
          </div>
        </div>
        <div className="flex-1 flex flex-col">{children('full', isOnline)}</div>
      </div>
    );
  }

  const isTabletFrame = effectiveLayout === 'tablet';

  return (
    <div className="min-h-screen flex flex-col bg-[#E8ECEF] text-slate-900 panel-grid-light">
      {/* Studio Backdrop Controls outside the Android Frame */}
      <header className="w-full max-w-[1800px] mx-auto px-6 lg:px-14 xl:px-20 py-4 flex items-center justify-between gap-4">
        <button type="button" onClick={onNavigateHome} className="cursor-pointer">
          <BrandMark variant="light" compact />
        </button>

        {switcherControls}

        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-2 text-slate-700 hover:text-slate-950 font-medium transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Beranda</span>
        </button>
      </header>

      {/* Centered Android Smartphone or Tablet Device Frame */}
      <div className="flex-1 flex items-center justify-center px-6 pb-8 pt-2">
        <div className="relative">
          {/* Hardware Side Buttons (Power & Volume) */}
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -right-[5px] top-28 w-[4px] h-14 rounded-r bg-slate-500"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -right-[5px] top-46 w-[4px] h-20 rounded-r bg-slate-500"
          />

          {/* Outer Android Bezel */}
          <div
            className={`relative bg-[#161C22] border border-slate-700/80 shadow-[0_28px_70px_-15px_rgba(15,23,42,0.45)] ring-1 ring-black/15 transition-all duration-200 ${
              isTabletFrame
                ? 'w-[780px] max-w-[calc(100vw-4rem)] h-[680px] max-h-[calc(100vh-8.5rem)] rounded-[30px] p-3.5'
                : 'w-[402px] h-[780px] max-h-[calc(100vh-8.5rem)] rounded-[44px] p-3'
            }`}
          >
            {/* Inner Android Screen Viewport */}
            <div
              className={`w-full h-full flex flex-col overflow-hidden bg-[#071618] ${
                isTabletFrame ? 'rounded-[20px]' : 'rounded-[34px]'
              }`}
            >
              {/* Authentic Android System Status Bar */}
              <div className="relative h-9 px-5 bg-[#061214] text-white flex items-center justify-between flex-shrink-0 border-b border-white/5 select-none">
                <span className="font-mono text-[14px] font-semibold tracking-tight text-slate-100">
                  {clock}
                </span>

                {/* Punch-hole front camera */}
                <span
                  aria-hidden="true"
                  className="w-3 h-3 rounded-full bg-[#020608] border border-white/15 shadow-inner"
                />

                <div className="flex items-center gap-2.5 text-[14px] text-slate-200">
                  {isOnline ? (
                    <Wifi className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-amber-300" />
                  )}
                  <BatteryMedium className="w-4 h-4 text-slate-200" />
                </div>
              </div>

              {/* Scrollable Inside-App Area */}
              <div className="flex-1 overflow-y-auto overflow-x-hidden flex flex-col">
                {children(effectiveLayout, isOnline)}
              </div>

              {/* Bottom Android Gesture Pill Bar */}
              <div className="h-6 bg-[#061214] flex items-center justify-center flex-shrink-0 border-t border-white/5 select-none">
                <span aria-hidden="true" className="w-28 h-1 rounded-full bg-white/30" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
