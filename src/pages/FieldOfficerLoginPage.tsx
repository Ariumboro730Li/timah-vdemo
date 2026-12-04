import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Compass,
  Download,
  Eye,
  EyeOff,
  UserCheck,
  Wifi,
  WifiOff
} from 'lucide-react';
import { ActiveSession, loginFieldOfficerAccount } from '../lib/auth';
import { BrandMark } from '../components/BrandMark';
import { FieldOfficerDeviceShell, PetugasViewportLayout } from '../components/FieldOfficerDeviceShell';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface FieldOfficerLoginPageProps {
  onNavigate: (path: string) => void;
  onAuthenticated: (session: ActiveSession) => void;
}

export const FieldOfficerLoginPage: React.FC<FieldOfficerLoginPageProps> = ({
  onNavigate,
  onAuthenticated
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [accounts, setAccounts] = useState<{ username: string; fullName: string }[]>([
    { username: 'petugas', fullName: 'Rizal Pratama' }
  ]);

  useEffect(() => {
    fetch('/api/snapshots/user', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.petugasLapangan) && data.petugasLapangan.length > 0) {
          setAccounts(
            data.petugasLapangan.map((u: { username: string; fullName: string }) => ({
              username: u.username,
              fullName: u.fullName
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Masukkan username petugas dan kata sandi.');
      return;
    }
    if (username.includes('@')) {
      setError('Gunakan username petugas lapangan untuk masuk, bukan alamat email.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const res = await loginFieldOfficerAccount(username, password);
      if ('error' in res) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.session);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderFormFields = (compact: boolean) => (
    <form onSubmit={handleSubmit} className={compact ? 'space-y-4' : 'space-y-5'} noValidate>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <UserCheck className="w-4 h-4 text-emerald-700" />
          <span>Pilih User Cepat</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {accounts.map((acc) => {
            const selected = username === acc.username;
            return (
              <button
                key={acc.username}
                type="button"
                onClick={() => {
                  setUsername(acc.username);
                  setPassword('12345678');
                  setError('');
                }}
                className={`px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#072924] text-white border-[#072924]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {acc.fullName} ({acc.username})
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="petugas-username" className="block font-semibold text-slate-800">
          Username Petugas
        </label>
        <input
          id="petugas-username"
          type="text"
          autoComplete="username"
          value={username}
          onChange={(e) => {
            setUsername(e.target.value.replace(/\s+/g, ''));
            if (error) setError('');
          }}
          placeholder="Masukkan username (contoh: petugas)"
          className="w-full px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 transition"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="petugas-password" className="block font-semibold text-slate-800">
          Kata Sandi
        </label>
        <div className="relative">
          <input
            id="petugas-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError('');
            }}
            placeholder="Masukkan kata sandi petugas"
            className="w-full pl-4 pr-12 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 transition"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-1.5 cursor-pointer"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2.5 font-medium">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-3 rounded-xl bg-[#072924] hover:bg-[#0B3B34] disabled:bg-slate-400 text-white font-semibold transition-colors cursor-pointer"
      >
        {isSubmitting ? 'Memverifikasi Akun...' : 'Masuk Aplikasi Lapangan'}
      </button>

      {installPrompt && (
        <button
          type="button"
          onClick={handleInstallPwa}
          className="w-full py-2.5 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Pasang Aplikasi ke Perangkat (PWA)</span>
        </button>
      )}
    </form>
  );

  const renderContent = (layout: PetugasViewportLayout, isOnline: boolean) => {
    // 1. Mobile / Android HP view: clean native edge-to-edge white mobile app UI with deep teal header
    if (layout === 'phone') {
      return (
        <div className="flex-1 flex flex-col min-h-full bg-white text-slate-900">
          <header className="px-4 py-3.5 bg-[#071618] text-white border-b border-white/10 flex items-center justify-between gap-3">
            <BrandMark variant="dark" compact />
            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1.5 text-[14px] font-medium ${
                  isOnline ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/')}
                aria-label="Kembali ke Beranda"
                className="text-slate-300 hover:text-white p-1 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
          </header>

          <main className="flex-1 flex flex-col justify-between px-5 py-6">
            <div className="space-y-5">
              <div>
                <div className="inline-flex items-center gap-2 text-emerald-800 font-semibold uppercase tracking-widest text-[14px]">
                  <Compass className="w-4 h-4" />
                  <span>PWA Petugas Lapangan</span>
                </div>
                <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">
                  Masuk Petugas Lapangan
                </h1>
                <p className="mt-1.5 text-slate-600 leading-relaxed">
                  Survei, verifikasi, monitoring, dokumentasi, dan pelaporan wilayah operasi PT Timah Tbk.
                </p>
              </div>

              {renderFormFields(true)}
            </div>

            <p className="mt-6 pt-4 border-t border-slate-200 text-slate-500 leading-relaxed text-[14px]">
              Terpisah dari Portal Pemohon &amp; Internal. Akun petugas dikelola administrator operasional.
            </p>
          </main>
        </div>
      );
    }

    // 2. Tablet view: balanced horizontal split inside tablet frame or physical tablet
    if (layout === 'tablet') {
      return (
        <div className="flex-1 flex flex-col min-h-full bg-[#071618] text-white panel-grid-dark">
          <header className="px-6 py-3.5 border-b border-white/10 bg-[#071618]/92 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <BrandMark variant="dark" compact />
              <span className="h-5 w-px bg-white/15" aria-hidden="true" />
              <span className="text-emerald-300 font-medium">Aplikasi Lapangan (PWA)</span>
            </div>
            <div className="flex items-center gap-4">
              <span
                className={`inline-flex items-center gap-1.5 text-[14px] font-medium ${
                  isOnline ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                <span>{isOnline ? 'Terhubung' : 'Offline'}</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white font-medium cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Beranda</span>
              </button>
            </div>
          </header>

          <main className="flex-1 flex items-center justify-center p-6">
            <div className="w-full max-w-2xl rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-2xl overflow-hidden grid grid-cols-12">
              <div className="col-span-5 bg-[#0B2326] text-white p-6 flex flex-col justify-between border-r border-slate-800">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 text-emerald-300 font-semibold uppercase tracking-widest text-[14px]">
                    <Compass className="w-4 h-4" />
                    <span>PWA Lapangan</span>
                  </div>
                  <h1 className="text-2xl font-bold leading-snug">Masuk Petugas Lapangan</h1>
                  <p className="text-slate-300 leading-relaxed">
                    Aplikasi untuk survei, verifikasi, monitoring, dokumentasi, dan pelaporan di lapangan.
                  </p>
                </div>
                <p className="pt-4 border-t border-white/10 text-slate-400 text-[14px]">
                  Terpisah dari Portal Pemohon dan Portal Internal.
                </p>
              </div>
              <div className="col-span-7 p-6">{renderFormFields(true)}</div>
            </div>
          </main>
        </div>
      );
    }

    // 3. Full Laptop view
    return (
      <div className="flex-1 flex flex-col bg-[#071618] text-white panel-grid-dark">
        <main className="flex-1 flex items-center justify-center px-6 py-10">
          <div className="w-full max-w-md rounded-2xl bg-white text-slate-900 border border-slate-200/80 shadow-2xl overflow-hidden">
            <div className="h-1.5 w-full bg-emerald-600" />
            <div className="p-8 sm:p-9">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-emerald-800 font-semibold uppercase tracking-widest text-[14px]">
                  <Compass className="w-4 h-4" />
                  <span>PWA Petugas Lapangan</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-[14px] font-medium ${
                    isOnline ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                  <span>{isOnline ? 'Terhubung' : 'Offline'}</span>
                </span>
              </div>

              <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
                Masuk Petugas Lapangan
              </h1>
              <p className="mt-2 text-slate-600 leading-relaxed">
                Aplikasi lapangan untuk survei, verifikasi, monitoring, dokumentasi, dan pelaporan di
                wilayah operasi PT Timah Tbk.
              </p>

              <div className="mt-4 py-2 px-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-medium text-[14px]">
                Survei · Verifikasi · Monitoring · Dokumentasi · Pelaporan
              </div>

              <div className="mt-6">{renderFormFields(false)}</div>

              <p className="mt-6 pt-5 border-t border-slate-200 text-slate-500 leading-relaxed text-[14px]">
                Akses ini terpisah dari Portal Pemohon dan Portal Internal. Akun petugas lapangan
                dikelola oleh administrator operasional PT Timah Tbk.
              </p>
            </div>
          </div>
        </main>

        <footer className="py-5 px-6 text-center text-slate-400 border-t border-white/10">
          PT Timah Tbk · Progressive Web App Petugas Lapangan
        </footer>
      </div>
    );
  };

  return (
    <FieldOfficerDeviceShell onNavigateHome={() => onNavigate('/')}>
      {(layout, isOnline) => renderContent(layout, isOnline)}
    </FieldOfficerDeviceShell>
  );
};
