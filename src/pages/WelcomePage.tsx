import React from 'react';
import { ArrowRight, Compass, Lock, UserCheck } from 'lucide-react';
import { ActiveSession } from '../lib/auth';
import { BrandMark } from '../components/BrandMark';

interface WelcomePageProps {
  session: ActiveSession | null;
  onNavigate: (path: string) => void;
}

const SERVICES = [
  {
    no: '01',
    title: 'Pemberdayaan Masyarakat (PPM)',
    desc: 'Program pendidikan, kesehatan, kemandirian ekonomi, serta penguatan kapasitas warga di wilayah operasi.'
  },
  {
    no: '02',
    title: 'Bantuan Sosial & Kedaruratan',
    desc: 'Dukungan sarana umum, kegiatan keagamaan, sosial kemasyarakatan, serta respons cepat tanggap bencana.'
  },
  {
    no: '03',
    title: 'Kemitraan & Pendanaan PUMK',
    desc: 'Akses permodalan bergulir dan pendampingan koperasi serta pelaku UMKM agar tumbuh mandiri.'
  }
];

const STEPS = [
  {
    no: '01',
    title: 'Buat Akun Pemohon',
    desc: 'Daftarkan identitas perorangan, kelompok masyarakat, lembaga, atau usaha Anda menggunakan NIK 16 digit.'
  },
  {
    no: '02',
    title: 'Masuk ke Layanan',
    desc: 'Akses portal kapan saja menggunakan username dan kata sandi akun yang telah terdaftar.'
  },
  {
    no: '03',
    title: 'Tertib & Terbuka',
    desc: 'Setiap pengajuan diproses secara berjenjang sesuai tata kelola perusahaan yang baik.'
  }
];

export const WelcomePage: React.FC<WelcomePageProps> = ({ session, onNavigate }) => {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] text-slate-900">
      {/* Minimalist Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#FAFAF8]/92 backdrop-blur-md">
        <div className="w-full max-w-[1800px] mx-auto px-6 sm:px-10 lg:px-14 xl:px-20 h-20 flex items-center justify-between gap-4">
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer">
            <BrandMark variant="light" />
          </button>

          <nav className="flex items-center gap-2 sm:gap-3">
            {session ? (
              <button
                type="button"
                onClick={() => onNavigate('/sesi')}
                className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-sky-300" />
                <span className="max-w-44 truncate">{session.name}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="px-3.5 py-2 rounded-lg text-slate-700 hover:text-slate-950 hover:bg-slate-200/60 font-semibold transition-colors cursor-pointer"
                >
                  Masuk Pemohon
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="px-4 py-2 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold transition-colors cursor-pointer"
                >
                  Daftar Pemohon
                </button>
                <span className="hidden sm:block h-5 w-px bg-slate-300 mx-1" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => onNavigate('/petugas/login')}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-emerald-900 hover:bg-emerald-50 font-medium transition-colors cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-emerald-700" />
                  <span>PWA Lapangan</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/internal/login')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-200/60 font-medium transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Portal Internal</span>
                </button>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Main Content — Single Authentic Public Welcome Page */}
      <main className="flex-1">
        {/* Hero */}
        <section className="panel-grid-light border-b border-slate-200/80">
          <div className="w-full max-w-[1800px] mx-auto px-6 sm:px-10 lg:px-14 xl:px-20 py-14 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 xl:gap-20 items-center">
              {/* Left Editorial Column */}
              <div className="lg:col-span-7 space-y-7">
                <div className="inline-flex items-center gap-3 text-sky-800 font-semibold tracking-widest uppercase text-[14px]">
                  <span className="w-8 h-[2px] bg-sky-700" aria-hidden="true" />
                  <span>PT Timah Tbk · Anggota MIND ID</span>
                </div>

                <h1 className="text-4xl sm:text-5xl xl:text-[3.75rem] font-bold tracking-tight text-slate-950 leading-[1.08] max-w-3xl">
                  Selamat datang di Portal{' '}
                  <span className="font-editorial italic font-normal text-sky-800 tracking-normal">
                    CSR &amp; TJSL
                  </span>{' '}
                  <span className="whitespace-nowrap">PT Timah Tbk.</span>
                </h1>

                <p className="text-lg xl:text-[1.1875rem] text-slate-600 leading-relaxed max-w-3xl">
                  Satu pintu resmi bagi masyarakat, lembaga, koperasi, dan pelaku UMKM di sekitar wilayah
                  operasi untuk mengakses program pemberdayaan masyarakat, bantuan sosial, dan kemitraan usaha
                  secara tertib dan terbuka.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('/register')}
                    className="px-6 py-3.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] text-white font-semibold inline-flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <span>Daftar sebagai Pemohon</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="px-6 py-3.5 rounded-lg bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 font-semibold transition-colors cursor-pointer"
                  >
                    Masuk Pemohon
                  </button>
                </div>

                <div className="pt-2 text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <span>
                    Pegawai PT Timah Tbk?{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('/internal/login')}
                      className="font-semibold text-slate-900 underline decoration-slate-400 underline-offset-4 hover:text-sky-800 hover:decoration-sky-700 transition-colors cursor-pointer"
                    >
                      Portal Internal
                    </button>
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                 
                </div>
              </div>

              {/* Right Composed Dark Institutional Directory */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-[#0B1521] text-white border border-slate-800 p-7 sm:p-9 panel-grid-dark shadow-xl">
                  <div className="flex items-center justify-between gap-2 pb-5 border-b border-white/10">
                    <span className="uppercase tracking-widest text-sky-300 font-semibold text-[14px]">
                      Ruang Lingkup Layanan
                    </span>
                    <span className="text-slate-400 text-[14px]">3 Pilar Utama</span>
                  </div>

                  <div className="divide-y divide-white/10">
                    {SERVICES.map((item) => (
                      <div key={item.no} className="py-5 first:pt-5 last:pb-5">
                        <div className="flex items-baseline gap-3">
                          <span className="font-mono text-sky-300 font-semibold">{item.no}</span>
                          <h2 className="font-semibold text-white text-[16px]">{item.title}</h2>
                        </div>
                        <p className="mt-1.5 pl-8 text-slate-300 leading-relaxed">{item.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quiet Editorial Steps — Open Typography without Card Boxes */}
        <section className="w-full max-w-[1800px] mx-auto px-6 sm:px-10 lg:px-14 xl:px-20 py-16 sm:py-20">
          <div className="max-w-3xl">
            <span className="uppercase tracking-widest text-slate-500 font-semibold text-[14px]">
              Cara Memulai
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              Tiga langkah sederhana untuk bergabung.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-10 lg:gap-14 xl:gap-16">
            {STEPS.map((step) => (
              <div key={step.no} className="border-t border-slate-300 pt-6">
                <div className="font-mono text-sky-800 font-semibold">{step.no}</div>
                <h3 className="mt-2.5 text-lg font-bold text-slate-950">{step.title}</h3>
                <p className="mt-2 text-slate-600 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Dignified Minimal Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="w-full max-w-[1800px] mx-auto px-6 sm:px-10 lg:px-14 xl:px-20 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="font-semibold text-slate-900">PT Timah Tbk · Portal CSR &amp; TJSL</div>
            <div className="text-slate-500 mt-0.5">
              Jl. Jenderal Sudirman No. 51, Pangkalpinang, Kepulauan Bangka Belitung
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-slate-600 font-medium">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="hover:text-slate-950 transition-colors cursor-pointer"
            >
              Login Pemohon
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="hover:text-slate-950 transition-colors cursor-pointer"
            >
              Register Pemohon
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/petugas/login')}
              className="hover:text-emerald-800 text-emerald-900 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>PWA Petugas Lapangan</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/internal/login')}
              className="hover:text-slate-950 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Login Internal</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
