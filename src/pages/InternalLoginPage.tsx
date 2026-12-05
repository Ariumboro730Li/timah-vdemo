import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import { ActiveSession, loginInternalWithCredentials, loginInternalWithSso } from '../lib/auth';
import { BrandMark } from '../components/BrandMark';

interface InternalLoginPageProps {
  onNavigate: (path: string) => void;
  onAuthenticated: (session: ActiveSession) => void;
}

interface QuickInternalAccount {
  username: string;
  fullName: string;
  role: string;
}

const FALLBACK_INTERNAL_ACCOUNTS: QuickInternalAccount[] = [
  { username: 'perencanaan', fullName: 'Budi Santoso', role: 'PIC Perencanaan' },
  { username: 'reviewer', fullName: 'Dian Pratama', role: 'Reviewer BI/BK' },
  { username: 'kadiv', fullName: 'Hendri Wijaya', role: 'Kepala Divisi' },
  { username: 'direksi', fullName: 'Ir. Rahmat Hidayat', role: 'Direksi / Komite' },
  { username: 'implementasi', fullName: 'Siti Rahmawati', role: 'Bidang Implementasi' },
  { username: 'komite', fullName: 'Drs. Agus Setiawan', role: 'Komite Seleksi' },
  { username: 'pumk_verifikator', fullName: 'Rendra Wijaya', role: 'Admin / Verifikator PUMK' },
  { username: 'pumk_analis', fullName: 'Nadia Kusuma', role: 'Analis Pembiayaan PUMK' },
  { username: 'superadmin', fullName: 'Super Admin', role: 'Super Admin' }
];

export const InternalLoginPage: React.FC<InternalLoginPageProps> = ({
  onNavigate,
  onAuthenticated
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [accounts, setAccounts] = useState<QuickInternalAccount[]>(FALLBACK_INTERNAL_ACCOUNTS);

  useEffect(() => {
    fetch('/api/snapshots/user', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.internalUsers) && data.internalUsers.length > 0) {
          setAccounts(
            data.internalUsers.map((u: QuickInternalAccount) => ({
              username: u.username,
              fullName: u.fullName,
              role: u.role
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectQuickUser = (acc: QuickInternalAccount) => {
    setUsername(acc.username);
    setPassword('12345678');
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Masukkan username dan kata sandi.');
      return;
    }
    if (username.includes('@')) {
      setError('Gunakan username internal untuk masuk, bukan alamat email.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const res = await loginInternalWithCredentials(username, password);
      if ('error' in res) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.session);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSsoLogin = async () => {
    setIsSubmitting(true);
    setError('');
    try {
      const res = await loginInternalWithSso();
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
    <div className="min-h-screen flex flex-col bg-[#090F17] text-white panel-grid-dark">
      {/* Minimalist Dark Top Header */}
      <header className="border-b border-white/10 bg-[#090F17]/85 backdrop-blur-sm">
        <div className="w-full max-w-[1800px] mx-auto px-6 sm:px-10 lg:px-14 xl:px-20 h-20 flex items-center justify-between gap-4">
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer">
            <BrandMark variant="dark" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 text-slate-300 hover:text-white font-medium transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Halaman Publik</span>
          </button>
        </div>
      </header>

      {/* Centered Enterprise Login Card */}
      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-lg rounded-2xl bg-white text-slate-900 border border-slate-200/80 shadow-2xl overflow-hidden">
          <div className="h-1 w-full bg-[#0284C7]" />

          <div className="p-8 sm:p-9">
            <div className="inline-flex items-center gap-2 text-sky-800 font-semibold uppercase tracking-widest text-[14px]">
              <ShieldCheck className="w-4 h-4" />
              <span>Portal Internal</span>
            </div>

            <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              Masuk Sistem Internal
            </h1>
            <p className="mt-1.5 text-slate-600">
              Akses khusus pegawai dan administrator CSR/TJSL PT Timah Tbk.
            </p>

            {/* Pilih User Cepat */}
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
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
                      onClick={() => handleSelectQuickUser(acc)}
                      className={`px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#0B1F33] text-white border-[#0B1F33]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {acc.role}
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="internal-username" className="block font-semibold text-slate-800">
                  Username
                </label>
                <input
                  id="internal-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value.replace(/\s+/g, ''));
                    if (error) setError('');
                  }}
                  placeholder="Masukkan username (contoh: superadmin)"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B1F33] focus:ring-2 focus:ring-[#0B1F33]/10 transition"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="internal-password" className="block font-semibold text-slate-800">
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="internal-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Masukkan kata sandi pegawai"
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
                {isSubmitting ? 'Memverifikasi...' : 'Masuk ke Sistem Internal'}
              </button>
            </form>

            {/* Hairline Separator + Corporate SSO Option */}
            <div className="my-6 flex items-center gap-3">
              <span className="h-px flex-1 bg-slate-200" />
              <span className="text-slate-500 text-[14px]">atau</span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSsoLogin}
              className="w-full py-3 px-4 rounded-lg bg-slate-50 hover:bg-slate-100 disabled:opacity-60 border border-slate-300 text-slate-900 font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-sky-800" />
              <span>Masuk dengan SSO Korporat</span>
            </button>

            <p className="mt-6 pt-5 border-t border-slate-200 text-slate-500 leading-relaxed text-[14px]">
              Portal internal tidak menyediakan pendaftaran mandiri. Hubungi Divisi TI atau Administrator CSR
              PT Timah Tbk untuk aktivasi akun pegawai.
            </p>
          </div>
        </div>
      </main>

      <footer className="py-5 px-6 text-center text-slate-400 border-t border-white/10">
        PT Timah Tbk · Lingkungan Akses Internal Terbatas
      </footer>
    </div>
  );
};
