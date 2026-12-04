import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { ActiveSession, ApplicantCategory, OPERATIONAL_REGIONS } from '../../lib/auth';
import { fetchPemohonProfile, updatePemohonProfile } from '../../lib/pemohonApi';
import { PemohonProfile } from '../../types/pemohon';

interface ProfileSectionProps {
  username: string;
  onSessionUpdated: (session: ActiveSession) => void;
}

const CATEGORIES: ApplicantCategory[] = [
  'Perorangan',
  'Kelompok Masyarakat',
  'Lembaga / Koperasi',
  'Pelaku UMKM'
];

export const ProfileSection: React.FC<ProfileSectionProps> = ({ username, onSessionUpdated }) => {
  const [profile, setProfile] = useState<PemohonProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPemohonProfile(username)
      .then((data) => {
        if (active) setProfile(data);
      })
      .catch((err) => {
        if (active) {
          setFeedback({
            type: 'err',
            text: err instanceof Error ? err.message : 'Gagal memuat profil Anda.'
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [username]);

  const handleField = (key: keyof PemohonProfile, value: string) => {
    setProfile((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setFeedback(null);
    try {
      const result = await updatePemohonProfile({
        username: profile.username,
        category: profile.category,
        fullName: profile.fullName,
        nik: profile.nik,
        email: profile.email,
        phone: profile.phone,
        region: profile.region,
        address: profile.address,
        legalityNo: profile.legalityNo,
        leaderName: profile.leaderName,
        businessField: profile.businessField,
        bankName: profile.bankName,
        bankAccount: profile.bankAccount,
        bankAccountHolder: profile.bankAccountHolder
      });
      setProfile(result.profile);
      onSessionUpdated(result.session);
      setFeedback({ type: 'ok', text: 'Profil organisasi/perorangan berhasil diperbarui.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan perubahan profil.'
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-base text-slate-600">
        Memuat data profil...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 text-base text-rose-800">
        {feedback?.text || 'Data profil pemohon tidak ditemukan.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-950">Profil Organisasi / Perorangan</h1>
        <p className="mt-1 text-base text-slate-600">
          Pastikan identitas, kontak, dan rekening pencairan Anda selalu benar agar proses
          verifikasi dan penyaluran berjalan lancar.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2.5 ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 flex-shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-6"
      >
        {/* Identitas */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-950">Identitas Pemohon</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Username Akun
              </label>
              <input
                type="text"
                value={profile.username}
                disabled
                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-base text-slate-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Kategori Pemohon
              </label>
              <select
                value={profile.category}
                onChange={(e) => handleField('category', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 bg-white focus:border-slate-900 focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Nama Lengkap / Nama Organisasi <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={profile.fullName}
                onChange={(e) => handleField('fullName', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Nama Ketua / Penanggung Jawab
              </label>
              <input
                type="text"
                value={profile.leaderName || ''}
                onChange={(e) => handleField('leaderName', e.target.value)}
                placeholder="Isi jika mewakili kelompok, lembaga, atau koperasi"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                NIK Penanggung Jawab (16 Digit) <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                maxLength={16}
                value={profile.nik}
                onChange={(e) => handleField('nik', e.target.value.replace(/\D/g, ''))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Nomor Legalitas (NIB / SK Kelompok / Akta)
              </label>
              <input
                type="text"
                value={profile.legalityNo || ''}
                onChange={(e) => handleField('legalityNo', e.target.value)}
                placeholder="Opsional untuk perorangan"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Bidang Kegiatan / Usaha Utama
              </label>
              <input
                type="text"
                value={profile.businessField || ''}
                onChange={(e) => handleField('businessField', e.target.value)}
                placeholder="Contoh: Perikanan Tangkap & Olahan Hasil Laut"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Kontak & Alamat */}
        <div className="border-t border-slate-200 pt-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-950">Kontak & Alamat</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Nomor HP / WhatsApp Aktif <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={profile.phone}
                onChange={(e) => handleField('phone', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Alamat Email Kontak
              </label>
              <input
                type="email"
                value={profile.email}
                onChange={(e) => handleField('email', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Wilayah Kabupaten / Kota
              </label>
              <select
                value={profile.region}
                onChange={(e) => handleField('region', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 bg-white focus:border-slate-900 focus:outline-none"
              >
                {OPERATIONAL_REGIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Alamat Lengkap (Jalan / Dusun / Desa)
              </label>
              <input
                type="text"
                value={profile.address || ''}
                onChange={(e) => handleField('address', e.target.value)}
                placeholder="Contoh: Dusun Pesisir RT 03, Desa Gunung Muda, Belinyu"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Rekening Pencairan */}
        <div className="border-t border-slate-200 pt-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-950">Rekening Bank Pencairan</h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Digunakan apabila pengajuan Anda disetujui untuk pencairan dana bantuan atau PUMK.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">Nama Bank</label>
              <input
                type="text"
                value={profile.bankName || ''}
                onChange={(e) => handleField('bankName', e.target.value)}
                placeholder="Contoh: Bank Sumsel Babel / BRI"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Nomor Rekening
              </label>
              <input
                type="text"
                value={profile.bankAccount || ''}
                onChange={(e) => handleField('bankAccount', e.target.value)}
                placeholder="Contoh: 142090123456"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-800 mb-1.5">
                Nama Pemilik Rekening
              </label>
              <input
                type="text"
                value={profile.bankAccountHolder || ''}
                onChange={(e) => handleField('bankAccountHolder', e.target.value)}
                placeholder="Sesuai buku rekening"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-5 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg bg-[#0B1F33] hover:bg-[#132F4C] disabled:opacity-60 text-white text-base font-semibold cursor-pointer"
          >
            {saving ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
          </button>
        </div>
      </form>
    </div>
  );
};
