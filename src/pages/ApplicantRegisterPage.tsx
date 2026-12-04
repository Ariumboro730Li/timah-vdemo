import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Sparkles } from 'lucide-react';
import {
  ActiveSession,
  ApplicantCategory,
  OPERATIONAL_REGIONS,
  registerApplicantAccount
} from '../lib/auth';
import { BrandMark } from '../components/BrandMark';

interface ApplicantRegisterPageProps {
  onNavigate: (path: string) => void;
  onAuthenticated: (session: ActiveSession) => void;
}

const CATEGORIES: ApplicantCategory[] = [
  'Perorangan',
  'Kelompok Masyarakat',
  'Lembaga / Koperasi',
  'Pelaku UMKM'
];

export const ApplicantRegisterPage: React.FC<ApplicantRegisterPageProps> = ({
  onNavigate,
  onAuthenticated
}) => {
  const [category, setCategory] = useState<ApplicantCategory>('Kelompok Masyarakat');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [nik, setNik] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [region, setRegion] = useState<string>(OPERATIONAL_REGIONS[0]);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const cleanNik = nik.replace(/\D/g, '');
  const cleanUsername = username.trim().toLowerCase();

  const handleFillDummyApplicant = () => {
    const suffix = String(Math.floor(10 + Math.random() * 90));
    const nikTail = String(Math.floor(100000000000 + Math.random() * 899999999999));

    const templates: Record<
      ApplicantCategory,
      { username: string; fullName: string; email: string; region: string }[]
    > = {
      Perorangan: [
        {
          username: `hendra.bangka.${suffix}`,
          fullName: 'Hendra Wijaya',
          email: `hendra.wijaya${suffix}@mail.id`,
          region: 'Kabupaten Bangka'
        },
        {
          username: `siti.peternak.${suffix}`,
          fullName: 'Siti Aminah',
          email: `siti.aminah${suffix}@mail.id`,
          region: 'Kabupaten Bangka Tengah'
        },
        {
          username: `rizky.nelayan.${suffix}`,
          fullName: 'Rizky Saputra',
          email: `rizky.saputra${suffix}@mail.id`,
          region: 'Kabupaten Bangka Selatan'
        },
        {
          username: `agus.pangan.${suffix}`,
          fullName: 'Agus Setiawan',
          email: `agus.setiawan${suffix}@mail.id`,
          region: 'Kabupaten Belitung'
        }
      ],
      'Kelompok Masyarakat': [
        {
          username: `ternak.koba.${suffix}`,
          fullName: 'Kelompok Ternak Kambing Etawa Koba',
          email: `ternak.koba${suffix}@mail.id`,
          region: 'Kabupaten Bangka Tengah'
        },
        {
          username: `tani.pangan.${suffix}`,
          fullName: 'Kelompok Tani Pangan Lestari Mendo Barat',
          email: `tani.mendobarat${suffix}@mail.id`,
          region: 'Kabupaten Bangka'
        },
        {
          username: `mina.toboali.${suffix}`,
          fullName: 'Pokdakan Mina Bahari Toboali',
          email: `mina.toboali${suffix}@mail.id`,
          region: 'Kabupaten Bangka Selatan'
        },
        {
          username: `ayam.jebus.${suffix}`,
          fullName: 'Kelompok Ternak Ayam Kampung Mandiri Jebus',
          email: `ternak.jebus${suffix}@mail.id`,
          region: 'Kabupaten Bangka Barat'
        },
        {
          username: `kwt.manggar.${suffix}`,
          fullName: 'Kelompok Wanita Tani Pengolah Pangan Manggar',
          email: `kwt.manggar${suffix}@mail.id`,
          region: 'Kabupaten Belitung Timur'
        },
        {
          username: `nelayan.kurau.${suffix}`,
          fullName: 'Kelompok Nelayan Tangkap Batu Kurau',
          email: `nelayan.kurau${suffix}@mail.id`,
          region: 'Kabupaten Bangka Tengah'
        }
      ],
      'Lembaga / Koperasi': [
        {
          username: `kop.pangan.${suffix}`,
          fullName: 'Koperasi Produsen Pangan Sejahtera Sungailiat',
          email: `koperasi.pangan${suffix}@mail.id`,
          region: 'Kabupaten Bangka'
        },
        {
          username: `kop.ternak.${suffix}`,
          fullName: 'Koperasi Peternak Sapi & Pakan Air Gegas',
          email: `koperasi.airgegas${suffix}@mail.id`,
          region: 'Kabupaten Bangka Selatan'
        },
        {
          username: `kop.nelayan.${suffix}`,
          fullName: 'Koperasi Nelayan Maju Bersama Tanjungpandan',
          email: `koperasi.tanjungpandan${suffix}@mail.id`,
          region: 'Kabupaten Belitung'
        },
        {
          username: `bumdes.mentok.${suffix}`,
          fullName: 'BUMDes Lumbung Pangan Desa Mentok',
          email: `bumdes.mentok${suffix}@mail.id`,
          region: 'Kabupaten Bangka Barat'
        }
      ],
      'Pelaku UMKM': [
        {
          username: `umkm.kerupuk.${suffix}`,
          fullName: 'UMKM Kerupuk Ikan & Terasi Pangkalbalam',
          email: `umkm.pangkalbalam${suffix}@mail.id`,
          region: 'Kota Pangkalpinang'
        },
        {
          username: `umkm.telur.${suffix}`,
          fullName: 'UMKM Peternakan Puyuh & Telur Asin Koba',
          email: `umkm.puyuhkoba${suffix}@mail.id`,
          region: 'Kabupaten Bangka Tengah'
        },
        {
          username: `umkm.sagu.${suffix}`,
          fullName: 'UMKM Olahan Tepung Sagu & Mie Belitung',
          email: `umkm.sagubelitung${suffix}@mail.id`,
          region: 'Kabupaten Belitung'
        },
        {
          username: `umkm.abon.${suffix}`,
          fullName: 'UMKM Abon Ikan & Sambal Lingkung Karimun',
          email: `umkm.abonkarimun${suffix}@mail.id`,
          region: 'Kabupaten Karimun (Kepulauan Riau)'
        }
      ]
    };

    const pool = templates[category];
    const candidates = pool.filter((item) => item.fullName !== fullName);
    const list = candidates.length > 0 ? candidates : pool;
    const sample = list[Math.floor(Math.random() * list.length)];

    setUsername(sample.username);
    setFullName(sample.fullName);
    setNik(`1901${nikTail}`);
    setPhone(`081271${suffix}${Math.floor(10000 + Math.random() * 89999)}`);
    setEmail(sample.email);
    setRegion(sample.region);
    setPassword('Pemohon123!');
    setConfirmPassword('Pemohon123!');
    setAgreed(true);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!/^[a-z0-9._-]{4,32}$/.test(cleanUsername)) {
      setError('Username wajib 4–32 karakter (huruf kecil, angka, titik, atau garis bawah tanpa spasi).');
      return;
    }
    if (!fullName.trim()) {
      setError('Nama lengkap atau nama lembaga/kelompok wajib diisi.');
      return;
    }
    if (cleanNik.length !== 16) {
      setError(`NIK penanggung jawab harus tepat 16 digit angka (saat ini ${cleanNik.length}/16 digit).`);
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Format alamat email kontak tidak valid.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 9) {
      setError('Masukkan nomor HP / WhatsApp aktif minimal 9 digit.');
      return;
    }
    if (password.length < 8) {
      setError('Kata sandi minimal terdiri dari 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak sama dengan kata sandi.');
      return;
    }
    if (!agreed) {
      setError('Centang pernyataan kebenaran data terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const res = await registerApplicantAccount({
        username: cleanUsername,
        category,
        fullName,
        nik: cleanNik,
        email,
        phone,
        region,
        password
      });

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
      {/* Left Institutional Guide Column */}
      <aside className="hidden lg:flex lg:col-span-4 flex-col justify-between bg-[#0B1521] text-white p-11 panel-grid-dark border-r border-slate-800">
        <div>
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer">
            <BrandMark variant="dark" />
          </button>
        </div>

        <div className="space-y-6">
          <div className="uppercase tracking-widest text-sky-300 font-semibold text-[14px]">
            Registrasi Pemohon
          </div>
          <h2 className="text-3xl font-bold tracking-tight leading-snug">
            Satu akun untuk seluruh pengajuan program &amp; bantuan.
          </h2>
          <ul className="space-y-4 pt-2 text-slate-300 border-t border-white/10">
            <li className="pt-4">
              <span className="font-mono text-sky-300 mr-2.5">01</span>
              Identitas berbasis NIK 16 digit untuk mencegah duplikasi bantuan.
            </li>
            <li>
              <span className="font-mono text-sky-300 mr-2.5">02</span>
              Terbuka bagi perorangan, kelompok warga, lembaga, koperasi, dan UMKM.
            </li>
            <li>
              <span className="font-mono text-sky-300 mr-2.5">03</span>
              Data akun tersimpan ke src/snapshots/user.json portal PT Timah Tbk.
            </li>
          </ul>
        </div>

        <div className="pt-6 border-t border-white/10 text-slate-400">
          Sudah punya akun?{' '}
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="text-white hover:text-sky-300 font-semibold underline underline-offset-4 cursor-pointer"
          >
            Masuk di sini
          </button>
        </div>
      </aside>

      {/* Right Clean Registration Form */}
      <main className="lg:col-span-8 flex flex-col justify-between px-6 py-8 sm:px-12 sm:py-10">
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

        <div className="w-full max-w-xl mx-auto my-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <span className="uppercase tracking-widest text-sky-800 font-semibold text-[14px]">
                Pendaftaran Akun Baru
              </span>
              <h1 className="text-3xl font-bold tracking-tight text-slate-950">
                Daftar sebagai Pemohon
              </h1>
              <p className="text-slate-600">
                Lengkapi identitas penanggung jawab atau lembaga Anda di bawah ini.
              </p>
            </div>
            <button
              type="button"
              onClick={handleFillDummyApplicant}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Sparkles className="w-4 h-4 text-sky-700" />
              <span>Isi Data Dummy</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
            {/* Applicant Category */}
            <div className="space-y-2">
              <label className="block font-semibold text-slate-800">Kategori Pemohon *</label>
              <div className="grid grid-cols-2 gap-2.5">
                {CATEGORIES.map((item) => {
                  const active = category === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setCategory(item)}
                      className={`px-3.5 py-2.5 rounded-lg border text-left font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0B1F33] bg-[#0B1F33] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="reg-username" className="block font-semibold text-slate-800">
                  Username Akun *
                </label>
                <input
                  id="reg-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32));
                    if (error) setError('');
                  }}
                  placeholder="Contoh: nelayan.belinyu (tanpa spasi, min. 4 karakter)"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 font-mono text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B1F33] focus:ring-2 focus:ring-[#0B1F33]/10 transition"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="reg-name" className="block font-semibold text-slate-800">
                  {category === 'Perorangan'
                    ? 'Nama Lengkap Sesuai KTP *'
                    : 'Nama Kelompok / Lembaga / Usaha *'}
                </label>
                <input
                  id="reg-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={
                    category === 'Perorangan'
                      ? 'Contoh: Budi Santoso'
                      : 'Contoh: Kelompok Nelayan Pesisir Belinyu'
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B1F33] focus:ring-2 focus:ring-[#0B1F33]/10 transition"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="reg-nik" className="font-semibold text-slate-800">
                    NIK Penanggung Jawab (16 Digit) *
                  </label>
                  <span
                    className={`font-mono font-semibold ${
                      cleanNik.length === 16
                        ? 'text-emerald-700'
                        : cleanNik.length > 0
                        ? 'text-amber-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {cleanNik.length}/16 digit
                  </span>
                </div>
                <input
                  id="reg-nik"
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  value={nik}
                  onChange={(e) => {
                    setNik(e.target.value.replace(/\D/g, '').slice(0, 16));
                    if (error) setError('');
                  }}
                  placeholder="1901051408860099"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 font-mono text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B1F33] focus:ring-2 focus:ring-[#0B1F33]/10 transition"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-phone" className="block font-semibold text-slate-800">
                  Nomor HP / WhatsApp *
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/[^\d+\-\s]/g, ''));
                    if (error) setError('');
                  }}
                  placeholder="0812xxxxxxxx"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B1F33] focus:ring-2 focus:ring-[#0B1F33]/10 transition"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="block font-semibold text-slate-800">
                  Email Kontak (Opsional)
                </label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="nama@email.com"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B1F33] focus:ring-2 focus:ring-[#0B1F33]/10 transition"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="reg-region" className="block font-semibold text-slate-800">
                  Wilayah / Kabupaten *
                </label>
                <select
                  id="reg-region"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 text-slate-900 outline-none focus:border-[#0B1F33] focus:ring-2 focus:ring-[#0B1F33]/10 transition"
                >
                  {OPERATIONAL_REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-pass" className="block font-semibold text-slate-800">
                  Kata Sandi (Min. 8 Karakter) *
                </label>
                <div className="relative">
                  <input
                    id="reg-pass"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Minimal 8 karakter"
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

              <div className="space-y-1.5">
                <label htmlFor="reg-pass-confirm" className="block font-semibold text-slate-800">
                  Konfirmasi Kata Sandi *
                </label>
                <input
                  id="reg-pass-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Ulangi kata sandi"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B1F33] focus:ring-2 focus:ring-[#0B1F33]/10 transition"
                />
              </div>
            </div>

            <label className="flex items-start gap-3 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => {
                  setAgreed(e.target.checked);
                  if (error) setError('');
                }}
                className="mt-1 w-4 h-4 accent-[#0B1F33] rounded"
              />
              <span className="text-slate-600 leading-relaxed">
                Saya menyatakan bahwa data yang disampaikan adalah benar dan bersedia diverifikasi sesuai
                ketentuan program CSR &amp; TJSL PT Timah Tbk.
              </span>
            </label>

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
              {isSubmitting ? 'Menyimpan ke snapshots/user.json...' : 'Buat Akun Pemohon'}
            </button>
          </form>

          <p className="mt-6 text-slate-600 text-center">
            Sudah memiliki akun pemohon?{' '}
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="font-semibold text-sky-800 hover:text-sky-950 underline underline-offset-4 cursor-pointer"
            >
              Masuk di sini
            </button>
          </p>
        </div>

        <div className="text-slate-500 text-center lg:text-left">
          PT Timah Tbk · Portal CSR &amp; TJSL
        </div>
      </main>
    </div>
  );
};
