import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, UserCheck } from 'lucide-react';
import { ActiveSession, loginApplicantAccount } from '../lib/auth';
import { BrandMark } from '../components/BrandMark';

interface ApplicantLoginPageProps {
  onNavigate: (path: string) => void;
  onAuthenticated: (session: ActiveSession) => void;
}

interface QuickApplicantAccount {
  username: string;
  fullName: string;
  category?: string;
}

const FALLBACK_APPLICANT_ACCOUNTS: QuickApplicantAccount[] = [
  { username: 'pemohon', fullName: 'Kelompok Nelayan Pesisir Belinyu', category: 'Kelompok Masyarakat' }
];

export const ApplicantLoginPage: React.FC<ApplicantLoginPageProps> = ({
  onNavigate,
  onAuthenticated
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [accounts, setAccounts] = useState<QuickApplicantAccount[]>(FALLBACK_APPLICANT_ACCOUNTS);

  useEffect(() => {
    fetch('/api/snapshots/user', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.pemohon) && data.pemohon.length > 0) {
          setAccounts(
            data.pemohon.map((u: QuickApplicantAccount) => ({
              username: u.username,
              fullName: u.fullName,
              category: u.category
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      setError('Masukkan username akun Anda.');
      return;
    }
    if (username.includes('@')) {
      setError('Gunakan username untuk masuk, bukan alamat email.');
      return;
    }
    if (!password) {
      setError('Masukkan kata sandi akun Anda.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const res = await loginApplicantAccount(username, password);
      if ('error' in res) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.session);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#FAFAF8]">
      {/* Left Quiet Institutional Panel */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#0B1521] text-white p-12 panel-grid-dark border-r border-slate-800">
        <div>
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer">
            <BrandMark variant="dark" />
          </button>
        </div>

        <div className="space-y-6 max-w-md">
          <div className="uppercase tracking-widest text-sky-300 font-semibold text-[14px]">
            Akses Pemohon &amp; Mitra
          </div>
          <h2 className="text-4xl font-bold tracking-tight leading-[1.15]">
            Masuk untuk melanjutkan{' '}
            <span className="font-editorial italic font-normal text-sky-300">layanan CSR</span> Anda.
          </h2>
          <p className="text-slate-300 leading-relaxed">
            Gunakan username dan kata sandi akun pemohon yang telah terdaftar pada Portal CSR &amp; TJSL
            PT Timah Tbk.
          </p>
        </div>

        <div className="pt-6 border-t border-white/10 flex items-center justify-between gap-4 text-slate-400">
          <span>Pegawai PT Timah Tbk?</span>
          <button
            type="button"
            onClick={() => onNavigate('/internal/login')}
            className="text-white hover:text-sky-300 font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Portal Internal</span>
          </button>
        </div>
      </aside>

      {/* Right Clean Form Area */}
      <main className="lg:col-span-7 flex flex-col justify-between px-6 py-8 sm:px-12 sm:py-12">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-950 font-medium transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Beranda</span>
          </button>
          <div className="lg:hidden">
            <BrandMark variant="light" compact />
          </div>
        </div>

        <div className="w-full max-w-md mx-auto my-12">
          <div className="space-y-2">
            <span className="uppercase tracking-widest text-sky-800 font-semibold text-[14px]">
              Portal Pemohon
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950">Masuk ke Akun Anda</h1>
            <p className="text-slate-600">
              Untuk masyarakat, kelompok usaha, lembaga, koperasi, dan pelaku UMKM.
            </p>
          </div>

          <div className="mt-5 rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
              <UserCheck className="w-4 h-4 text-sky-700" />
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
                        ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {acc.fullName} ({acc.username})
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="applicant-username" className="block font-semibold text-slate-800">
                Username
              </label>
              <input
                id="applicant-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value.replace(/\s+/g, ''));
                  if (error) setError('');
                }}
                placeholder="Masukkan username (contoh: pemohon)"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B1F33] focus:ring-2 focus:ring-[#0B1F33]/10 transition"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="applicant-password" className="block font-semibold text-slate-800">
                Kata Sandi
              </label>
              <div className="relative">
                <input
                  id="applicant-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Masukkan kata sandi"
                  className="w-full pl-3.5 pr-11 py-2.5 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B1F33] focus:ring-2 focus:ring-[#0B1F33]/10 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2.5 font-medium">
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] disabled:bg-slate-400 text-white font-semibold transition-colors cursor-pointer"
            >
              {isSubmitting ? 'Memeriksa Akun...' : 'Masuk Pemohon'}
            </button>
          </form>

          <div className="mt-7 pt-6 border-t border-slate-200 space-y-3 text-slate-600">
            <p>
              Belum memiliki akun pemohon?{' '}
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="font-semibold text-sky-800 hover:text-sky-950 underline underline-offset-4 cursor-pointer"
              >
                Daftar akun baru
              </button>
            </p>
            <p className="lg:hidden">
              Pegawai PT Timah Tbk?{' '}
              <button
                type="button"
                onClick={() => onNavigate('/internal/login')}
                className="font-semibold text-slate-900 underline underline-offset-4 cursor-pointer"
              >
                Masuk Portal Internal
              </button>
            </p>
          </div>
        </div>

        <div className="text-slate-500 text-center lg:text-left">
          PT Timah Tbk · Portal CSR &amp; TJSL
        </div>
      </main>
    </div>
  );
};
