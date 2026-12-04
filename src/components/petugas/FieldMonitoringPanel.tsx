import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, FileText, PenTool, Printer } from 'lucide-react';
import { uploadPemohonDocument } from '../../lib/pemohonApi';
import { formatRupiahFull, StatusBadge } from '../admin/AdminPrimitives';
import { IntegerInput, parseIntegerInput, parseRupiahInput, RupiahInput } from '../RupiahInput';
import { PpmCase, PpmMonitoringVisit } from '../../types/ppm';

interface FieldMonitoringPanelProps {
  activeCase: PpmCase;
  officerName: string;
  isPhone: boolean;
  saving: boolean;
  onSaveVisit: (visit: PpmMonitoringVisit) => Promise<void>;
}

const LAST_GPS_KEY = 'timah_officer_last_gps_v2';

interface CachedUserLocation {
  coords: string;
  placeName: string;
}

function readCachedLocation(): CachedUserLocation {
  try {
    const raw = window.localStorage.getItem(LAST_GPS_KEY);
    if (!raw) return { coords: '', placeName: '' };
    const parsed = JSON.parse(raw) as Partial<CachedUserLocation>;
    return {
      coords: typeof parsed.coords === 'string' ? parsed.coords : '',
      placeName: typeof parsed.placeName === 'string' ? parsed.placeName : ''
    };
  } catch {
    return { coords: '', placeName: '' };
  }
}

const MONITORING_CHECKLIST_ITEMS = [
  'Kegiatan benar-benar dilaksanakan',
  'Lokasi kegiatan sesuai perencanaan',
  'Penerima manfaat sesuai sasaran',
  'Jumlah penerima manfaat sesuai target',
  'Progres fisik sesuai laporan mitra',
  'Hasil pekerjaan sesuai spesifikasi/kualitas',
  'Penggunaan bantuan sesuai peruntukan',
  'Dokumentasi dan bukti kegiatan tersedia'
] as const;

function nowWib(): string {
  const now = new Date();
  return `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)} WIB`;
}

export const FieldMonitoringPanel: React.FC<FieldMonitoringPanelProps> = ({
  activeCase,
  officerName,
  isPhone,
  saving,
  onSaveVisit
}) => {
  // 1. Informasi kunjungan (lokasi GPS diambil otomatis di latar belakang dari last location user)
  const [visitType, setVisitType] = useState<
    'Monitoring Rutin' | 'Monitoring Khusus' | 'Tindak Lanjut Temuan'
  >('Monitoring Rutin');
  const [visitTimestamp] = useState(() => nowWib());
  const cachedInit = readCachedLocation();
  const [gpsLocation, setGpsLocation] = useState(cachedInit.coords);
  const [realPlaceName, setRealPlaceName] = useState(cachedInit.placeName);
  const [geoStatus, setGeoStatus] = useState<'detecting' | 'ready' | 'denied'>(
    cachedInit.coords ? 'ready' : 'detecting'
  );

  useEffect(() => {
    let active = true;
    if (!navigator.geolocation) {
      setGeoStatus('denied');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (!active) return;
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const coords = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
        setGpsLocation(coords);
        setGeoStatus('ready');

        let place = coords;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&accept-language=id`
          );
          if (res.ok) {
            const data = (await res.json()) as {
              address?: {
                village?: string;
                suburb?: string;
                city_district?: string;
                town?: string;
                city?: string;
                county?: string;
                state?: string;
              };
              display_name?: string;
            };
            const a = data.address;
            const parts = [
              a?.village || a?.suburb,
              a?.city_district || a?.town,
              a?.city || a?.county,
              a?.state
            ].filter(Boolean);
            if (parts.length > 0) {
              place = parts.join(', ');
            } else if (data.display_name) {
              place = data.display_name.split(',').slice(0, 3).join(',').trim();
            }
          }
        } catch {
          // Offline / reverse geocode unavailable: keep coordinates
        }

        if (!active) return;
        setRealPlaceName(place);
        try {
          window.localStorage.setItem(LAST_GPS_KEY, JSON.stringify({ coords, placeName: place }));
        } catch {
          // ignore
        }
      },
      () => {
        if (!active) return;
        if (!gpsLocation) setGeoStatus('denied');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 300000 }
    );
    return () => {
      active = false;
    };
  }, []);

  // 2. Checklist pemeriksaan lapangan (8 poin)
  const [checkedItems, setCheckedItems] = useState<string[]>([
    MONITORING_CHECKLIST_ITEMS[0],
    MONITORING_CHECKLIST_ITEMS[1]
  ]);

  // 3. Hasil pengamatan
  const [physicalPercent, setPhysicalPercent] = useState('70');
  const [budgetUsedEstimate, setBudgetUsedEstimate] = useState('');
  const [beneficiariesMet, setBeneficiariesMet] = useState('');
  const [fieldCondition, setFieldCondition] = useState('');
  const [reportAlignment, setReportAlignment] = useState<
    'Sesuai' | 'Sebagian Sesuai' | 'Tidak Sesuai'
  >('Sesuai');
  const [interviewNote, setInterviewNote] = useState('');

  // 4. Temuan dan kendala
  const [findings, setFindings] = useState('');
  const [planDeviation, setPlanDeviation] = useState('');
  const [issues, setIssues] = useState('');
  const [risksFound, setRisksFound] = useState('');
  const [findingPriority, setFindingPriority] = useState<'Rendah' | 'Sedang' | 'Tinggi'>('Rendah');

  // 5. Bukti kunjungan (3 foto + tanda tangan digital)
  const [locationPhoto, setLocationPhoto] = useState<{ fileName: string; url: string } | null>(null);
  const [activityPhoto, setActivityPhoto] = useState<{ fileName: string; url: string } | null>(null);
  const [beneficiaryPhoto, setBeneficiaryPhoto] = useState<{ fileName: string; url: string } | null>(
    null
  );
  const [counterpartName, setCounterpartName] = useState(
    activeCase.proposalDetail?.identity.picName || ''
  );
  const [officerSigned, setOfficerSigned] = useState(true);
  const [counterpartSigned, setCounterpartSigned] = useState(false);
  const [uploadingPhotoKey, setUploadingPhotoKey] = useState<string | null>(null);

  // 6. Rekomendasi dan tindak lanjut
  const [recommendation, setRecommendation] = useState('');
  const [actionRequired, setActionRequired] = useState('');
  const [followUpPic, setFollowUpPic] = useState<
    'Mitra' | 'PT Timah' | 'Bersama (Mitra & PT Timah)'
  >('Mitra');
  const [followUpDeadline, setFollowUpDeadline] = useState('');
  const [followUpStatus, setFollowUpStatus] = useState<'Belum Dimulai' | 'Dalam Proses' | 'Selesai'>(
    'Dalam Proses'
  );

  // 7. Preview Berita Acara Monitoring
  const [previewVisitId, setPreviewVisitId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const toggleChecklistItem = (label: string) => {
    setCheckedItems((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const handleUploadPhoto = async (
    key: 'loc' | 'act' | 'ben',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhotoKey(key);
    setLocalError(null);
    try {
      const uploaded = await uploadPemohonDocument(file);
      const obj = { fileName: uploaded.fileName, url: uploaded.url };
      if (key === 'loc') setLocationPhoto(obj);
      else if (key === 'act') setActivityPhoto(obj);
      else setBeneficiaryPhoto(obj);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal mengunggah foto kunjungan.');
    } finally {
      setUploadingPhotoKey(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!fieldCondition.trim()) {
      setLocalError('Tuliskan kondisi hasil kegiatan berdasarkan pengamatan lapangan.');
      return;
    }
    if (!officerSigned) {
      setLocalError('Centang tanda tangan digital petugas lapangan sebelum menyimpan.');
      return;
    }
    if (!counterpartName.trim() || !counterpartSigned) {
      setLocalError(
        'Isi nama pihak yang ditemui dan centang konfirmasi tanda tangan digital pihak yang ditemui.'
      );
      return;
    }

    const seq = String(activeCase.monitoringVisits.length + 1).padStart(2, '0');
    const baNo = `BA-MON/${activeCase.ticketNo}/${seq}`;
    const stamp = visitTimestamp || nowWib();
    const codeSuffix = Date.now().toString().slice(-5);

    const newVisit: PpmMonitoringVisit = {
      id: `pmon-${Date.now()}`,
      baMonitoringNo: baNo,
      visitedAt: new Date().toISOString().slice(0, 10),
      visitTimestamp: stamp,
      officerName,
      visitType,
      gpsLocation: gpsLocation.trim() || 'Lokasi tidak diizinkan perangkat',
      checklistPassed: checkedItems,
      checklistTotal: MONITORING_CHECKLIST_ITEMS.length,
      physicalPercent: Math.min(100, Math.max(0, Number(physicalPercent) || 0)),
      budgetUsedEstimate: parseRupiahInput(budgetUsedEstimate),
      beneficiariesMet: parseIntegerInput(beneficiariesMet) || 0,
      fieldCondition: fieldCondition.trim(),
      reportAlignment,
      interviewNote: interviewNote.trim() || undefined,
      findings: findings.trim() || undefined,
      planDeviation: planDeviation.trim() || undefined,
      issues: issues.trim() || 'Tidak ada kendala besar.',
      risksFound: risksFound.trim() || undefined,
      findingPriority,
      photoFileName: locationPhoto?.fileName,
      photoUrl: locationPhoto?.url,
      activityPhotoFileName: activityPhoto?.fileName,
      activityPhotoUrl: activityPhoto?.url,
      beneficiaryPhotoFileName: beneficiaryPhoto?.fileName,
      beneficiaryPhotoUrl: beneficiaryPhoto?.url,
      officerDigitalSign: `DSIGN-PTG-${codeSuffix}`,
      counterpartName: counterpartName.trim(),
      counterpartDigitalSign: `DSIGN-MTR-${codeSuffix}`,
      recommendation: recommendation.trim() || undefined,
      actionRequired: actionRequired.trim() || undefined,
      followUpPic,
      followUpDeadline: followUpDeadline || undefined,
      followUpStatus
    };

    await onSaveVisit(newVisit);
    setPreviewVisitId(newVisit.id);
    setFieldCondition('');
    setInterviewNote('');
    setFindings('');
    setPlanDeviation('');
    setIssues('');
    setRisksFound('');
    setRecommendation('');
    setActionRequired('');
    setBudgetUsedEstimate('');
    setBeneficiariesMet('');
    setLocationPhoto(null);
    setActivityPhoto(null);
    setBeneficiaryPhoto(null);
    setCounterpartSigned(false);
  };

  const previewVisit =
    activeCase.monitoringVisits.find((v) => v.id === previewVisitId) || null;

  return (
    <div className="space-y-5 text-sm">
      {localError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-800">
          {localError}
        </div>
      )}

      {/* Preview Berita Acara Monitoring (Otomatis Dihasilkan Sistem) */}
      {previewVisit && (
        <div className="rounded-xl border-2 border-[#072924] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <div className="text-slate-500 font-medium">
                Dokumen Otomatis Sistem · PT Timah Tbk
              </div>
              <h3 className="text-base font-bold text-slate-950">
                Berita Acara Monitoring ({previewVisit.baMonitoringNo || previewVisit.visitedAt})
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-lg bg-[#072924] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak / PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewVisitId(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-medium cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>

          <div className={`grid grid-cols-1 ${isPhone ? '' : 'sm:grid-cols-2'} gap-2.5 bg-slate-50 rounded-lg p-3.5`}>
            <div>
              <strong>Program:</strong> {activeCase.ticketNo} — {activeCase.title}
            </div>
            <div>
              <strong>Mitra:</strong> {activeCase.partnerName}
            </div>
            <div>
              <strong>Waktu & Jenis:</strong> {previewVisit.visitTimestamp || previewVisit.visitedAt}{' '}
              ({previewVisit.visitType || 'Monitoring Rutin'})
            </div>
            <div>
              <strong>Lokasi GPS:</strong> {previewVisit.gpsLocation || '-'}
            </div>
            <div>
              <strong>Checklist Lapangan:</strong>{' '}
              {previewVisit.checklistPassed?.length ?? 0} dari{' '}
              {previewVisit.checklistTotal ?? MONITORING_CHECKLIST_ITEMS.length} sesuai
            </div>
            <div>
              <strong>Progres Pengamatan:</strong> {previewVisit.physicalPercent}% (
              {previewVisit.reportAlignment || 'Sesuai'}) · Serapan:{' '}
              {formatRupiahFull(previewVisit.budgetUsedEstimate)}
            </div>
          </div>

          <div className="space-y-1.5 text-slate-700">
            <div>
              <strong>Kondisi Hasil Kegiatan:</strong> {previewVisit.fieldCondition}
            </div>
            {previewVisit.findings && (
              <div>
                <strong>Temuan ({previewVisit.findingPriority}):</strong> {previewVisit.findings}
              </div>
            )}
            {previewVisit.issues && (
              <div>
                <strong>Kendala:</strong> {previewVisit.issues}
              </div>
            )}
            {previewVisit.recommendation && (
              <div>
                <strong>Rekomendasi & Tindak Lanjut:</strong> {previewVisit.recommendation}
                {previewVisit.actionRequired ? ` — ${previewVisit.actionRequired}` : ''} (PIC:{' '}
                {previewVisit.followUpPic || '-'}, Target: {previewVisit.followUpDeadline || '-'},{' '}
                Status: {previewVisit.followUpStatus || '-'})
              </div>
            )}
          </div>

          <div className={`grid grid-cols-1 ${isPhone ? '' : 'sm:grid-cols-2'} gap-3 pt-2 border-t border-slate-200`}>
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="text-slate-500">Tanda Tangan Digital Petugas</div>
              <div className="font-semibold text-slate-950">{previewVisit.officerName}</div>
              <div className="text-emerald-800">
                <code>{previewVisit.officerDigitalSign || 'Terverifikasi'}</code>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="text-slate-500">Tanda Tangan Digital Pihak yang Ditemui</div>
              <div className="font-semibold text-slate-950">
                {previewVisit.counterpartName || activeCase.partnerName}
              </div>
              <div className="text-emerald-800">
                <code>{previewVisit.counterpartDigitalSign || 'Terverifikasi'}</code>
              </div>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {/* Bagian 1: Informasi Kunjungan */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="text-base font-bold text-slate-950">Informasi Kunjungan</div>
          <div className={`grid grid-cols-1 ${isPhone ? '' : 'sm:grid-cols-2'} gap-2 bg-slate-50 rounded-lg p-3 text-slate-700`}>
            <div>
              <span className="text-slate-500">Program:</span>{' '}
              <strong>{activeCase.ticketNo}</strong> — {activeCase.title}
            </div>
            <div>
              <span className="text-slate-500">Mitra:</span>{' '}
              <strong>{activeCase.partnerName}</strong>
            </div>
            <div>
              <span className="text-slate-500">Petugas:</span> <strong>{officerName}</strong>
            </div>
            <div>
              <span className="text-slate-500">Waktu:</span> <strong>{visitTimestamp}</strong>
            </div>
            <div className={isPhone ? '' : 'sm:col-span-2'}>
              <span className="text-slate-500">Lokasi Anda:</span>{' '}
              <strong>
                {realPlaceName
                  ? realPlaceName
                  : gpsLocation
                  ? gpsLocation
                  : geoStatus === 'detecting'
                  ? 'Mendeteksi lokasi perangkat...'
                  : 'Izin lokasi belum diaktifkan di browser'}
              </strong>
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-800 mb-1.5">Jenis Kunjungan</label>
            <select
              value={visitType}
              onChange={(e) =>
                setVisitType(
                  e.target.value as
                    | 'Monitoring Rutin'
                    | 'Monitoring Khusus'
                    | 'Tindak Lanjut Temuan'
                )
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 bg-white"
            >
              <option value="Monitoring Rutin">Monitoring Rutin</option>
              <option value="Monitoring Khusus">Monitoring Khusus</option>
              <option value="Tindak Lanjut Temuan">Tindak Lanjut Temuan</option>
            </select>
          </div>
        </div>

        {/* Bagian 2: Checklist Pemeriksaan Lapangan (8 Poin) */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-base font-bold text-slate-950">Checklist Pemeriksaan Lapangan</div>
            <span className="font-semibold text-emerald-800">
              {checkedItems.length} / {MONITORING_CHECKLIST_ITEMS.length} sesuai
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {MONITORING_CHECKLIST_ITEMS.map((item) => (
              <label
                key={item}
                className="flex items-start gap-2.5 py-2 cursor-pointer text-slate-800"
              >
                <input
                  type="checkbox"
                  checked={checkedItems.includes(item)}
                  onChange={() => toggleChecklistItem(item)}
                  className="w-4 h-4 mt-0.5 flex-shrink-0"
                />
                <span className="leading-snug">{item}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Bagian 3: Hasil Pengamatan */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5">
          <div className="text-base font-bold text-slate-950">Hasil Pengamatan</div>
          <div className={`grid grid-cols-1 ${isPhone ? '' : 'sm:grid-cols-3'} gap-3.5`}>
            <div>
              <label className="block font-medium text-slate-800 mb-1.5">
                Progres Fisik Pengamatan (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={physicalPercent}
                onChange={(e) => setPhysicalPercent(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1.5">
                Perkiraan Serapan Dana (Rp)
              </label>
              <RupiahInput
                value={budgetUsedEstimate}
                onValueChange={setBudgetUsedEstimate}
                placeholder="5.000.000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1.5">
                Penerima Manfaat Ditemui (Orang)
              </label>
              <IntegerInput
                value={beneficiariesMet}
                onValueChange={setBeneficiariesMet}
                placeholder="25"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-800 mb-1.5">
              Kesesuaian Progres dengan Laporan Mitra
            </label>
            <select
              value={reportAlignment}
              onChange={(e) =>
                setReportAlignment(e.target.value as 'Sesuai' | 'Sebagian Sesuai' | 'Tidak Sesuai')
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 bg-white"
            >
              <option value="Sesuai">Sesuai dengan laporan mitra</option>
              <option value="Sebagian Sesuai">Sebagian sesuai (perlu klarifikasi)</option>
              <option value="Tidak Sesuai">Tidak sesuai dengan laporan mitra</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-800 mb-1.5">
              Kondisi Hasil Kegiatan *
            </label>
            <textarea
              rows={2}
              value={fieldCondition}
              onChange={(e) => setFieldCondition(e.target.value)}
              placeholder="Jelaskan kondisi riil kegiatan dan kualitas pekerjaan di lapangan."
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-800 mb-1.5">
              Catatan Hasil Wawancara Penerima Manfaat
            </label>
            <textarea
              rows={2}
              value={interviewNote}
              onChange={(e) => setInterviewNote(e.target.value)}
              placeholder="Tanggapan atau masukan langsung dari penerima manfaat yang ditemui."
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
            />
          </div>
        </div>

        {/* Bagian 4: Temuan dan Kendala */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5">
          <div className="text-base font-bold text-slate-950">Temuan dan Kendala</div>
          <div className={`grid grid-cols-1 ${isPhone ? '' : 'sm:grid-cols-2'} gap-3.5`}>
            <div>
              <label className="block font-medium text-slate-800 mb-1.5">Temuan di Lapangan</label>
              <input
                type="text"
                value={findings}
                onChange={(e) => setFindings(e.target.value)}
                placeholder="Ringkasan temuan utama di lokasi"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1.5">
                Tingkat Prioritas Temuan
              </label>
              <select
                value={findingPriority}
                onChange={(e) =>
                  setFindingPriority(e.target.value as 'Rendah' | 'Sedang' | 'Tinggi')
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 bg-white"
              >
                <option value="Rendah">Rendah (Normal)</option>
                <option value="Sedang">Sedang (Perlu Perhatian)</option>
                <option value="Tinggi">Tinggi (Tindak Lanjut Segera)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1.5">
                Ketidaksesuaian dengan Rencana
              </label>
              <input
                type="text"
                value={planDeviation}
                onChange={(e) => setPlanDeviation(e.target.value)}
                placeholder="Kosongkan jika sesuai rencana"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1.5">Risiko yang Ditemukan</label>
              <input
                type="text"
                value={risksFound}
                onChange={(e) => setRisksFound(e.target.value)}
                placeholder="Contoh: Risiko keterlambatan pasokan bahan"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-800 mb-1.5">Kendala Pelaksanaan</label>
            <input
              type="text"
              value={issues}
              onChange={(e) => setIssues(e.target.value)}
              placeholder="Hambatan pelaksanaan yang ditemukan di lapangan"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
            />
          </div>
        </div>

        {/* Bagian 5: Bukti Kunjungan (3 Foto + Tanda Tangan Digital) */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5">
          <div className="text-base font-bold text-slate-950">
            Bukti Kunjungan & Tanda Tangan Digital
          </div>
          <div className={`grid grid-cols-1 ${isPhone ? '' : 'sm:grid-cols-3'} gap-2.5`}>
            <label className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 p-3 text-center font-semibold text-slate-900 cursor-pointer">
              <Camera className="w-4 h-4 flex-shrink-0" />
              <span className="truncate">
                {uploadingPhotoKey === 'loc'
                  ? 'Mengunggah...'
                  : locationPhoto
                  ? `Lokasi: ${locationPhoto.fileName}`
                  : 'Foto Kondisi Lokasi'}
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={uploadingPhotoKey !== null}
                onChange={(e) => handleUploadPhoto('loc', e)}
                className="hidden"
              />
            </label>

            <label className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 p-3 text-center font-semibold text-slate-900 cursor-pointer">
              <Camera className="w-4 h-4 flex-shrink-0" />
              <span className="truncate">
                {uploadingPhotoKey === 'act'
                  ? 'Mengunggah...'
                  : activityPhoto
                  ? `Kegiatan: ${activityPhoto.fileName}`
                  : 'Foto Hasil Kegiatan'}
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={uploadingPhotoKey !== null}
                onChange={(e) => handleUploadPhoto('act', e)}
                className="hidden"
              />
            </label>

            <label className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 p-3 text-center font-semibold text-slate-900 cursor-pointer">
              <Camera className="w-4 h-4 flex-shrink-0" />
              <span className="truncate">
                {uploadingPhotoKey === 'ben'
                  ? 'Mengunggah...'
                  : beneficiaryPhoto
                  ? `Penerima: ${beneficiaryPhoto.fileName}`
                  : 'Foto Penerima Manfaat'}
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={uploadingPhotoKey !== null}
                onChange={(e) => handleUploadPhoto('ben', e)}
                className="hidden"
              />
            </label>
          </div>

          <div className="border-t border-slate-200 pt-3.5 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer text-slate-800">
              <input
                type="checkbox"
                checked={officerSigned}
                onChange={(e) => setOfficerSigned(e.target.checked)}
                className="w-4 h-4 mt-0.5 flex-shrink-0"
              />
              <PenTool className="w-4 h-4 mt-0.5 text-slate-600 flex-shrink-0" />
              <span className="leading-snug">
                E-Sign (<strong>{officerName}</strong>)
              </span>
            </label>

            <div className={`grid grid-cols-1 ${isPhone ? '' : 'sm:grid-cols-2'} gap-3 items-center`}>
              <input
                type="text"
                value={counterpartName}
                onChange={(e) => setCounterpartName(e.target.value)}
                placeholder="Nama pihak mitra/penerima yang ditemui *"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
              <label className="flex items-start gap-2.5 cursor-pointer text-slate-800">
                <input
                  type="checkbox"
                  checked={counterpartSigned}
                  onChange={(e) => setCounterpartSigned(e.target.checked)}
                  className="w-4 h-4 mt-0.5 flex-shrink-0"
                />
                <span className="leading-snug">Konfirmasi E-Sign pihak yang ditemui *</span>
              </label>
            </div>
          </div>
        </div>

        {/* Bagian 6: Rekomendasi dan Tindak Lanjut */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5">
          <div className="text-base font-bold text-slate-950">Rekomendasi dan Tindak Lanjut</div>
          <div className={`grid grid-cols-1 ${isPhone ? '' : 'sm:grid-cols-2'} gap-3.5`}>
            <div>
              <label className="block font-medium text-slate-800 mb-1.5">Rekomendasi Petugas</label>
              <input
                type="text"
                value={recommendation}
                onChange={(e) => setRecommendation(e.target.value)}
                placeholder="Contoh: Layak lanjut pencairan termin berikutnya"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1.5">
                Tindakan yang Harus Dilakukan
              </label>
              <input
                type="text"
                value={actionRequired}
                onChange={(e) => setActionRequired(e.target.value)}
                placeholder="Contoh: Lengkapi dokumentasi daftar hadir peserta"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1.5">PIC Tindak Lanjut</label>
              <select
                value={followUpPic}
                onChange={(e) =>
                  setFollowUpPic(
                    e.target.value as 'Mitra' | 'PT Timah' | 'Bersama (Mitra & PT Timah)'
                  )
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 bg-white"
              >
                <option value="Mitra">Mitra / Penerima Manfaat</option>
                <option value="PT Timah">PT Timah Tbk</option>
                <option value="Bersama (Mitra & PT Timah)">Bersama (Mitra & PT Timah)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-800 mb-1.5">
                Batas Waktu Penyelesaian
              </label>
              <input
                type="date"
                value={followUpDeadline}
                onChange={(e) => setFollowUpDeadline(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </div>
            <div className={isPhone ? '' : 'sm:col-span-2'}>
              <label className="block font-medium text-slate-800 mb-1.5">Status Tindak Lanjut</label>
              <select
                value={followUpStatus}
                onChange={(e) =>
                  setFollowUpStatus(
                    e.target.value as 'Belum Dimulai' | 'Dalam Proses' | 'Selesai'
                  )
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 bg-white"
              >
                <option value="Belum Dimulai">Belum Dimulai</option>
                <option value="Dalam Proses">Dalam Proses</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || uploadingPhotoKey !== null}
          className="w-full py-2.5 rounded-lg bg-[#072924] hover:bg-[#0B3B34] disabled:opacity-60 text-white text-base font-semibold cursor-pointer"
        >
          {saving ? 'Menyimpan...' : 'Simpan Monitoring & Terbitkan Berita Acara'}
        </button>
      </form>

      {/* Riwayat Kunjungan & Berita Acara Monitoring */}
      {activeCase.monitoringVisits.length > 0 && (
        <div className="border-t border-slate-200 pt-4 space-y-2.5">
          <div className="font-semibold text-slate-900">
            Riwayat Kunjungan & Berita Acara Monitoring ({activeCase.monitoringVisits.length})
          </div>
          {activeCase.monitoringVisits.map((v) => (
            <div key={v.id} className="rounded-lg border border-slate-200 p-3.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-950">
                  {v.baMonitoringNo || v.visitedAt} · Fisik {v.physicalPercent}%
                </span>
                <div className="flex items-center gap-2">
                  {v.findingPriority && <StatusBadge value={`Prioritas ${v.findingPriority}`} />}
                  <button
                    type="button"
                    onClick={() => setPreviewVisitId(v.id)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Berita Acara</span>
                  </button>
                </div>
              </div>
              <p className="text-slate-700">{v.fieldCondition}</p>
              {v.checklistPassed && (
                <div className="text-emerald-800 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Checklist: {v.checklistPassed.length}/{v.checklistTotal || 8} sesuai ·{' '}
                    {v.reportAlignment || 'Sesuai'}
                  </span>
                </div>
              )}
              {v.issues && <div className="text-amber-800">Kendala: {v.issues}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
