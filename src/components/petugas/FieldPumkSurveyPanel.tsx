import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronRight,
  MapPin,
  Sparkles,
  Upload
} from 'lucide-react';
import { uploadPemohonDocument } from '../../lib/pemohonApi';
import { mutatePumkFlow, nowStampWib } from '../../lib/pumkApi';
import { PumkCase, PumkFlowSnapshot } from '../../types/pumk';
import { formatRupiahCompact, formatRupiahFull, StatusBadge } from '../admin/AdminPrimitives';
import { formatRupiahInputValue, parseRupiahInput, RupiahInput } from '../RupiahInput';

interface FieldPumkSurveyPanelProps {
  pumkFlow: PumkFlowSnapshot | null;
  officerName: string;
  isPhone: boolean;
  onFlowUpdated: (next: PumkFlowSnapshot) => void;
}

export const FieldPumkSurveyPanel: React.FC<FieldPumkSurveyPanelProps> = ({
  pumkFlow,
  officerName,
  isPhone,
  onFlowUpdated
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [geotagLat, setGeotagLat] = useState('-1.8592');
  const [geotagLng, setGeotagLng] = useState('105.7586');
  const [geotagAddress, setGeotagAddress] = useState('');
  const [businessMatch, setBusinessMatch] = useState(true);
  const [observedRevenue, setObservedRevenue] = useState('');
  const [conditionSummary, setConditionSummary] = useState('');
  const [recommendation, setRecommendation] = useState<'Layak' | 'Layak dengan Catatan' | 'Tidak Layak'>(
    'Layak'
  );
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<{ fileName: string; url: string } | null>(null);

  const pendingTasks = useMemo(
    () => (pumkFlow?.cases || []).filter((c) => c.status === 'Survei Lapangan'),
    [pumkFlow]
  );

  const historyTasks = useMemo(
    () =>
      (pumkFlow?.cases || []).filter(
        (c) => c.status !== 'Survei Lapangan' && Boolean(c.fieldSurvey)
      ),
    [pumkFlow]
  );

  const selectedCase: PumkCase | null = useMemo(
    () => (pumkFlow?.cases || []).find((c) => c.id === selectedId) || null,
    [pumkFlow, selectedId]
  );

  useEffect(() => {
    if (!selectedCase) return;
    setFeedback(null);
    if (selectedCase.fieldSurvey) {
      setGeotagLat(selectedCase.fieldSurvey.geotagLat);
      setGeotagLng(selectedCase.fieldSurvey.geotagLng);
      setGeotagAddress(selectedCase.fieldSurvey.geotagAddress);
      setBusinessMatch(selectedCase.fieldSurvey.businessExistsMatch);
      setObservedRevenue(formatRupiahInputValue(String(selectedCase.fieldSurvey.observedMonthlyRevenue)));
      setConditionSummary(selectedCase.fieldSurvey.conditionSummary);
      setRecommendation(selectedCase.fieldSurvey.recommendation);
      setNote(selectedCase.fieldSurvey.note);
      setPhoto(
        selectedCase.fieldSurvey.photoName && selectedCase.fieldSurvey.photoUrl
          ? {
              fileName: selectedCase.fieldSurvey.photoName,
              url: selectedCase.fieldSurvey.photoUrl
            }
          : null
      );
    } else {
      setGeotagAddress(selectedCase.businessProfile.businessAddress);
      setBusinessMatch(true);
      setObservedRevenue(formatRupiahInputValue(String(selectedCase.businessCondition.monthlyRevenue)));
      setConditionSummary('');
      setRecommendation('Layak');
      setNote('');
      setPhoto(null);
    }
  }, [selectedCase?.id]);

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGeotagLat('-1.6184');
      setGeotagLng('105.7751');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeotagLat(pos.coords.latitude.toFixed(5));
        setGeotagLng(pos.coords.longitude.toFixed(5));
        setLocating(false);
      },
      () => {
        // Fallback koordinat wilayah Bangka Belitung bila GPS diblokir browser
        setGeotagLat('-1.6184');
        setGeotagLng('105.7751');
        setLocating(false);
      },
      { timeout: 6000 }
    );
  };

  const handleFillDummy = () => {
    if (!selectedCase) return;
    setGeotagLat('-1.5318');
    setGeotagLng('105.7445');
    setGeotagAddress(selectedCase.businessProfile.businessAddress);
    setBusinessMatch(true);
    setObservedRevenue(formatRupiahInputValue(String(selectedCase.businessCondition.monthlyRevenue)));
    setConditionSummary(
      `Lokasi usaha ${selectedCase.businessProfile.businessName} aktif beroperasi di ${selectedCase.businessProfile.businessAddress}. Peralatan, stok bahan baku, dan tenaga kerja (${selectedCase.businessCondition.workerCount} orang) sesuai data pengajuan.`
    );
    setRecommendation('Layak');
    setNote('Kondisi usaha nyata cocok dengan formulir pengajuan dan siap ekspansi.');
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadPemohonDocument(file);
      setPhoto(uploaded);
    } catch {
      setFeedback({ type: 'err', text: 'Gagal mengunggah foto dokumentasi survei.' });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    if (!conditionSummary.trim()) {
      setFeedback({ type: 'err', text: 'Isi ringkasan kondisi nyata usaha di lapangan.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    const stamp = nowStampWib();
    const baNum = `BA-SURVEI-PUMK/${selectedCase.regNo.replace(/[^0-9]/g, '')}`;
    const obsRev = parseRupiahInput(observedRevenue) || selectedCase.businessCondition.monthlyRevenue;

    try {
      const updated = await mutatePumkFlow((latest) => ({
        ...latest,
        updatedAt: new Date().toISOString(),
        cases: latest.cases.map((c) => {
          if (c.id !== selectedCase.id) return c;
          return {
            ...c,
            stage: 3,
            status: 'Rekomendasi PUMK',
            updatedAt: stamp,
            fieldSurvey: {
              officerName,
              surveyedAt: stamp,
              baSurveyNo: baNum,
              geotagLat,
              geotagLng,
              geotagAddress: geotagAddress.trim() || c.businessProfile.businessAddress,
              businessExistsMatch: businessMatch,
              observedMonthlyRevenue: obsRev,
              conditionSummary: conditionSummary.trim(),
              recommendation,
              photoName: photo?.fileName,
              photoUrl: photo?.url,
              note: note.trim()
            },
            history: [
              {
                id: `h-surv-${Date.now()}`,
                stage: 2,
                action: `Survei Lapangan Geotag Selesai (${recommendation})`,
                actorName: officerName,
                actorRole: 'Petugas Lapangan',
                timestamp: stamp,
                tone: recommendation === 'Tidak Layak' ? 'rose' : 'emerald',
                note: `${baNum} · Geotag (${geotagLat}, ${geotagLng}) · Omzet observasi ${formatRupiahFull(obsRev)}.`
              },
              ...c.history
            ]
          };
        })
      }));
      onFlowUpdated(updated);
      setFeedback({
        type: 'ok',
        text: `Hasil Survei Lapangan (${baNum}) berhasil dikirim ke Analis Pembiayaan PUMK.`
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim hasil survei PUMK.'
      });
    } finally {
      setSaving(false);
    }
  };

  if (selectedCase) {
    const isSubmitted = Boolean(selectedCase.fieldSurvey && selectedCase.status !== 'Survei Lapangan');
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedId(null)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Survei PUMK</span>
        </button>

        {feedback && (
          <div
            className={`rounded-xl border px-3.5 py-3 text-sm ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono font-semibold text-slate-500">{selectedCase.regNo}</span>
            <StatusBadge value={selectedCase.status} />
          </div>
          <div className="text-base font-bold text-slate-950">
            {selectedCase.businessProfile.businessName}
          </div>
          <div className="text-slate-600">
            Pemohon: <strong>{selectedCase.applicantName}</strong> ({selectedCase.identity.representativeName})
          </div>
          <div className="text-slate-600 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0" />
            <span>
              {selectedCase.businessProfile.businessAddress}, {selectedCase.businessProfile.region}
            </span>
          </div>
          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
            <div>
              Plafon Diajukan: <strong>{formatRupiahFull(selectedCase.fundingRequest.requestedAmount)}</strong>
            </div>
            <div>
              Skor 5C Analis:{' '}
              <strong>
                {selectedCase.fiveC ? `${selectedCase.fiveC.creditScore}/100` : '-'}
              </strong>
            </div>
            <div>
              Omzet Dilaporkan: <strong>{formatRupiahFull(selectedCase.businessCondition.monthlyRevenue)}/bln</strong>
            </div>
            <div>
              Legalitas: <strong>{selectedCase.businessProfile.legalityNo}</strong>
            </div>
          </div>
        </div>

        {isSubmitted && selectedCase.fieldSurvey ? (
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 space-y-2 text-sm">
            <div className="font-bold text-emerald-950 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>{selectedCase.fieldSurvey.baSurveyNo} Sudah Dikirim</span>
            </div>
            <div className="text-xs text-slate-700">
              Geotag: <span className="font-mono">{selectedCase.fieldSurvey.geotagLat}, {selectedCase.fieldSurvey.geotagLng}</span> ({selectedCase.fieldSurvey.geotagAddress})
            </div>
            <div className="text-xs text-slate-700">
              Omzet Observasi: <strong>{formatRupiahFull(selectedCase.fieldSurvey.observedMonthlyRevenue)}</strong> · Rekomendasi: <strong>{selectedCase.fieldSurvey.recommendation}</strong>
            </div>
            <p className="text-xs text-slate-700">{selectedCase.fieldSurvey.conditionSummary}</p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmitSurvey}
            className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-slate-950">Form Survei Lapangan PUMK (Geotag)</div>
              <button
                type="button"
                onClick={handleFillDummy}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#072924]" />
                <span>Dummy Survei</span>
              </button>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">Koordinat Geotag Lokasi Usaha</span>
                <button
                  type="button"
                  onClick={handleCaptureGps}
                  className="px-2.5 py-1 rounded bg-[#0B1F33] text-white font-semibold cursor-pointer"
                >
                  {locating ? 'Mengambil GPS...' : 'Ambil Geotag GPS'}
                </button>
              </div>
              <div className={`grid ${isPhone ? 'grid-cols-2' : 'grid-cols-3'} gap-2`}>
                <input
                  type="text"
                  value={geotagLat}
                  onChange={(e) => setGeotagLat(e.target.value)}
                  placeholder="Latitude"
                  className="rounded border border-slate-300 px-2.5 py-1.5 bg-white font-mono"
                />
                <input
                  type="text"
                  value={geotagLng}
                  onChange={(e) => setGeotagLng(e.target.value)}
                  placeholder="Longitude"
                  className="rounded border border-slate-300 px-2.5 py-1.5 bg-white font-mono"
                />
                <input
                  type="text"
                  value={geotagAddress}
                  onChange={(e) => setGeotagAddress(e.target.value)}
                  placeholder="Alamat terverifikasi"
                  className={`${isPhone ? 'col-span-2' : ''} rounded border border-slate-300 px-2.5 py-1.5 bg-white`}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={businessMatch}
                onChange={(e) => setBusinessMatch(e.target.checked)}
                className="w-4 h-4 accent-[#072924]"
              />
              <span>Lokasi, identitas pemilik, dan kegiatan usaha nyata sesuai pengajuan</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-800 mb-1">
                  Omzet Riil Hasil Observasi / Bln
                </label>
                <RupiahInput
                  value={observedRevenue}
                  onValueChange={setObservedRevenue}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-800 mb-1">Rekomendasi Lapangan</label>
                <select
                  value={recommendation}
                  onChange={(e) =>
                    setRecommendation(
                      e.target.value as 'Layak' | 'Layak dengan Catatan' | 'Tidak Layak'
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="Layak">Layak</option>
                  <option value="Layak dengan Catatan">Layak dengan Catatan</option>
                  <option value="Tidak Layak">Tidak Layak</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-800 mb-1">
                Ringkasan Kondisi Nyata Usaha & Aset *
              </label>
              <textarea
                rows={3}
                value={conditionSummary}
                onChange={(e) => setConditionSummary(e.target.value)}
                placeholder="Catat kondisi tempat usaha, mesin/peralatan, stok bahan baku, dan pelanggan..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-800 mb-1">Catatan Tambahan</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer">
                {uploading ? <Upload className="w-4 h-4 animate-pulse" /> : <Camera className="w-4 h-4" />}
                <span>{photo ? `Foto: ${photo.fileName}` : 'Unggah Foto Survei Usaha'}</span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                />
              </label>

              <button
                type="submit"
                disabled={saving || uploading}
                className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-[#072924] hover:bg-[#0B3B33] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Mengirim...' : 'Kirim Hasil Survei & Terbitkan BA Survey PUMK'}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pendingTasks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 text-sm text-slate-600">
          Tidak ada tugas Survei Lapangan PUMK yang menunggu saat ini.
        </div>
      ) : (
        <div className="space-y-3">
          {pendingTasks.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className="w-full text-left rounded-xl border border-slate-200 bg-white hover:border-[#072924] p-4 transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-mono font-semibold text-slate-500">{item.regNo}</span>
                <StatusBadge value={item.status} />
              </div>
              <div className="text-base font-bold text-slate-950 leading-snug">
                {item.businessProfile.businessName}
              </div>
              <div className="text-sm text-slate-600 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 flex-shrink-0 text-slate-400" />
                <span className="truncate">
                  {item.businessProfile.businessAddress}, {item.businessProfile.region}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-sm">
                <span className="text-slate-700 font-medium truncate">
                  {item.applicantName} {item.fiveC ? `· Skor 5C ${item.fiveC.creditScore}` : ''}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#072924] flex-shrink-0">
                  <span>{formatRupiahCompact(item.fundingRequest.requestedAmount)}</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {historyTasks.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Riwayat Sudah Disurvei ({historyTasks.length})
          </h2>
          <div className="space-y-2.5">
            {historyTasks.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className="w-full text-left rounded-xl border border-emerald-200 bg-emerald-50/50 hover:border-emerald-400 p-4 transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-mono font-semibold text-slate-600">{item.regNo}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-semibold">
                    Sudah Disurvei · {item.fieldSurvey?.recommendation}
                  </span>
                </div>
                <div className="text-base font-bold text-slate-950 leading-snug">
                  {item.businessProfile.businessName}
                </div>
                <div className="text-sm text-slate-600 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {item.fieldSurvey?.baSurveyNo} · Geotag ({item.fieldSurvey?.geotagLat},{' '}
                    {item.fieldSurvey?.geotagLng})
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-900">
                    <span>{item.fieldSurvey?.surveyedAt}</span>
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
