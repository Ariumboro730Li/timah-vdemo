import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronRight,
  FileText,
  Lock,
  Pencil,
  PenTool,
  Printer,
  Sparkles
} from 'lucide-react';
import { uploadPemohonDocument } from '../../lib/pemohonApi';
import { formatTrancheLabel } from '../../lib/ppmApi';
import { formatRupiahFull, StatusBadge } from '../admin/AdminPrimitives';
import {
  formatIntegerInputValue,
  formatRupiahInputValue,
  IntegerInput,
  parseIntegerInput,
  parseRupiahInput,
  RupiahInput
} from '../RupiahInput';
import { PpmCase, PpmMonitoringVisit, PpmPaymentTranche } from '../../types/ppm';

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

  // Navigasi lapis 2 (daftar termin) -> lapis 3 (detail / buat / edit laporan per termin)
  const [selectedTermNumber, setSelectedTermNumber] = useState<number | null>(null);
  const [editingVisitId, setEditingVisitId] = useState<string | null>(null);
  const [isCreatingVisit, setIsCreatingVisit] = useState(false);

  // 7. Preview Berita Acara Monitoring
  const [previewVisitId, setPreviewVisitId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const rawTranches = activeCase.agreement?.tranches || [];
  const tranches: PpmPaymentTranche[] =
    rawTranches.length > 0
      ? rawTranches
      : [
          {
            id: 'default-t1',
            termNumber: 1,
            label: 'Termin 1 (Uang Muka / Awal)',
            percentage: 100,
            amount:
              activeCase.disbursement?.disbursedAmount ||
              activeCase.assessment?.approvedAmount ||
              activeCase.requestedAmount ||
              0,
            milestoneCondition: 'Pelaksanaan & monitoring kegiatan sesuai SPK/MoU.',
            status: activeCase.disbursement ? 'Dicairkan' : 'Menunggu',
            disbursedAt: activeCase.disbursement?.processedAt,
            erpReference: activeCase.disbursement?.agreementNo
          }
        ];

  const getVisitsForTerm = (termNum: number) =>
    activeCase.monitoringVisits.filter((v) => (v.termNumber ?? 1) === termNum);

  const selectedTranche =
    selectedTermNumber !== null
      ? tranches.find((t) => t.termNumber === selectedTermNumber) || null
      : null;

  const selectedTerminLabel = selectedTranche
    ? formatTrancheLabel(selectedTranche.label, selectedTranche.termNumber, tranches.length)
    : selectedTermNumber !== null
      ? `Termin ${selectedTermNumber}`
      : '';

  const editingVisit = editingVisitId
    ? activeCase.monitoringVisits.find((v) => v.id === editingVisitId) || null
    : null;

  const resetFormFields = () => {
    setVisitType('Monitoring Rutin');
    setCheckedItems([MONITORING_CHECKLIST_ITEMS[0], MONITORING_CHECKLIST_ITEMS[1]]);
    setPhysicalPercent('70');
    setBudgetUsedEstimate('');
    setBeneficiariesMet('');
    setFieldCondition('');
    setReportAlignment('Sesuai');
    setInterviewNote('');
    setFindings('');
    setPlanDeviation('');
    setIssues('');
    setRisksFound('');
    setFindingPriority('Rendah');
    setLocationPhoto(null);
    setActivityPhoto(null);
    setBeneficiaryPhoto(null);
    setCounterpartName(activeCase.proposalDetail?.identity.picName || '');
    setOfficerSigned(true);
    setCounterpartSigned(false);
    setRecommendation('');
    setActionRequired('');
    setFollowUpPic('Mitra');
    setFollowUpDeadline('');
    setFollowUpStatus('Dalam Proses');
  };

  const populateFormFromVisit = (v: PpmMonitoringVisit) => {
    setVisitType(v.visitType || 'Monitoring Rutin');
    if (v.gpsLocation) setGpsLocation(v.gpsLocation);
    setCheckedItems(
      v.checklistPassed && v.checklistPassed.length > 0
        ? [...v.checklistPassed]
        : [MONITORING_CHECKLIST_ITEMS[0], MONITORING_CHECKLIST_ITEMS[1]]
    );
    setPhysicalPercent(String(v.physicalPercent ?? 0));
    setBudgetUsedEstimate(
      v.budgetUsedEstimate ? formatRupiahInputValue(String(v.budgetUsedEstimate)) : ''
    );
    setBeneficiariesMet(
      v.beneficiariesMet ? formatIntegerInputValue(String(v.beneficiariesMet)) : ''
    );
    setFieldCondition(v.fieldCondition || '');
    setReportAlignment(v.reportAlignment || 'Sesuai');
    setInterviewNote(v.interviewNote || '');
    setFindings(v.findings || '');
    setPlanDeviation(v.planDeviation || '');
    setIssues(v.issues || '');
    setRisksFound(v.risksFound || '');
    setFindingPriority(v.findingPriority || 'Rendah');
    setLocationPhoto(
      v.photoFileName ? { fileName: v.photoFileName, url: v.photoUrl || '/dummy.pdf' } : null
    );
    setActivityPhoto(
      v.activityPhotoFileName
        ? { fileName: v.activityPhotoFileName, url: v.activityPhotoUrl || '/dummy.pdf' }
        : null
    );
    setBeneficiaryPhoto(
      v.beneficiaryPhotoFileName
        ? { fileName: v.beneficiaryPhotoFileName, url: v.beneficiaryPhotoUrl || '/dummy.pdf' }
        : null
    );
    setCounterpartName(v.counterpartName || activeCase.proposalDetail?.identity.picName || '');
    setOfficerSigned(true);
    setCounterpartSigned(Boolean(v.counterpartDigitalSign));
    setRecommendation(v.recommendation || '');
    setActionRequired(v.actionRequired || '');
    setFollowUpPic(v.followUpPic || 'Mitra');
    setFollowUpDeadline(v.followUpDeadline || '');
    setFollowUpStatus(v.followUpStatus || 'Dalam Proses');
  };

  const handleOpenTermin = (tranche: PpmPaymentTranche) => {
    setLocalError(null);
    setPreviewVisitId(null);
    setEditingVisitId(null);
    setSelectedTermNumber(tranche.termNumber);
    const termVisits = getVisitsForTerm(tranche.termNumber);
    if (termVisits.length === 0) {
      resetFormFields();
      setIsCreatingVisit(true);
    } else {
      setIsCreatingVisit(false);
    }
  };

  const handleStartEditVisit = (v: PpmMonitoringVisit) => {
    if (v.reviewStatus === 'Disetujui') return;
    setLocalError(null);
    setPreviewVisitId(null);
    setIsCreatingVisit(false);
    populateFormFromVisit(v);
    setEditingVisitId(v.id);
  };

  const handleFillDummyMonitoring = () => {
    setLocalError(null);
    const latestReport =
      (selectedTermNumber !== null
        ? activeCase.progressReports.find((r) => (r.termNumber ?? 1) === selectedTermNumber)
        : undefined) || activeCase.progressReports[0];
    const targetTrancheAmount = selectedTranche?.amount || 0;
    const disbursedSum =
      targetTrancheAmount ||
      tranches.filter((t) => t.status === 'Dicairkan').reduce((s, t) => s + t.amount, 0);
    const samplePct = latestReport?.percent ?? (selectedTermNumber && selectedTermNumber > 1 ? 85 : 50);
    const sampleSpent =
      latestReport?.spentAmount || disbursedSum || Math.round(activeCase.requestedAmount * 0.45);
    const deadlineDate = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);

    setVisitType('Monitoring Rutin');
    if (!gpsLocation) {
      setGpsLocation('-2.13160, 106.11690');
    }
    setCheckedItems([...MONITORING_CHECKLIST_ITEMS]);
    setPhysicalPercent(String(samplePct));
    setBudgetUsedEstimate(formatRupiahInputValue(String(Math.round(sampleSpent))));
    setBeneficiariesMet(formatIntegerInputValue(String(activeCase.beneficiaryCount || 25)));
    setReportAlignment('Sesuai');
    setFieldCondition(
      `Hasil pengamatan lapangan untuk "${activeCase.title}" di ${activeCase.locationDetail}, ${activeCase.region}: kegiatan berjalan aktif, sarana/bahan utama telah tersedia di lokasi, dan progres fisik sesuai jadwal (${samplePct}%).`
    );
    setInterviewNote(
      `Wawancara dengan perwakilan penerima manfaat (${activeCase.partnerName}): kegiatan dirasakan bermanfaat langsung oleh ${activeCase.beneficiaryCount.toLocaleString('id-ID')} warga sasaran dan pendampingan berjalan lancar.`
    );
    setFindings(
      'Realisasi fisik dan pemanfaatan dana di lapangan selaras dengan laporan mitra dan perjanjian kerja sama.'
    );
    setFindingPriority('Rendah');
    setPlanDeviation('');
    setRisksFound('Potensi hujan sore hari di lokasi; jadwal kegiatan disesuaikan ke pagi hari.');
    setIssues('Tidak ada kendala signifikan; koordinasi pengelola dan warga berjalan baik.');
    setLocationPhoto({ fileName: 'foto-lokasi-monitoring.pdf', url: '/dummy.pdf' });
    setActivityPhoto({ fileName: 'foto-kegiatan-monitoring.pdf', url: '/dummy.pdf' });
    setBeneficiaryPhoto({ fileName: 'foto-penerima-monitoring.pdf', url: '/dummy.pdf' });
    setCounterpartName(activeCase.proposalDetail?.identity.picName || activeCase.partnerName);
    setOfficerSigned(true);
    setCounterpartSigned(true);
    setRecommendation(
      'Pelaksanaan kegiatan berjalan baik dan layak dilanjutkan ke fase monitoring / termin berikutnya.'
    );
    setActionRequired(
      'Melengkapi rekap daftar hadir serta bukti pengeluaran untuk tahap pertanggungjawaban berikutnya.'
    );
    setFollowUpPic('Mitra');
    setFollowUpDeadline(deadlineDate);
    setFollowUpStatus('Dalam Proses');
  };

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

    if (editingVisit && editingVisit.reviewStatus === 'Disetujui') {
      setLocalError('Laporan yang sudah disetujui tidak dapat diedit kembali.');
      return;
    }

    const seq = String(activeCase.monitoringVisits.length + 1).padStart(2, '0');
    const baNo = editingVisit?.baMonitoringNo || `BA-MON/${activeCase.ticketNo}/${seq}`;
    const stamp = visitTimestamp || nowWib();
    const codeSuffix = Date.now().toString().slice(-5);
    const targetTermNumber = selectedTermNumber ?? editingVisit?.termNumber ?? 1;
    const targetTermLabel = selectedTerminLabel || editingVisit?.termLabel || `Termin ${targetTermNumber}`;

    const newVisit: PpmMonitoringVisit = {
      id: editingVisit ? editingVisit.id : `pmon-${Date.now()}`,
      baMonitoringNo: baNo,
      visitedAt: editingVisit?.visitedAt || new Date().toISOString().slice(0, 10),
      visitTimestamp: stamp,
      termNumber: targetTermNumber,
      termLabel: targetTermLabel,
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
      officerDigitalSign: editingVisit?.officerDigitalSign || `DSIGN-PTG-${codeSuffix}`,
      counterpartName: counterpartName.trim(),
      counterpartDigitalSign: editingVisit?.counterpartDigitalSign || `DSIGN-MTR-${codeSuffix}`,
      recommendation: recommendation.trim() || undefined,
      actionRequired: actionRequired.trim() || undefined,
      followUpPic,
      followUpDeadline: followUpDeadline || undefined,
      followUpStatus,
      reviewStatus: 'Menunggu Persetujuan'
    };

    await onSaveVisit(newVisit);
    setEditingVisitId(null);
    setIsCreatingVisit(false);
    setPreviewVisitId(null);
    resetFormFields();
  };

  const previewVisit =
    activeCase.monitoringVisits.find((v) => v.id === previewVisitId) || null;

  // =========================================================================
  // LAPIS 2: DAFTAR PENCAIRAN TERMIN PER PROGRAM
  // =========================================================================
  if (selectedTermNumber === null) {
    const disbursedTranches = tranches.filter((t) => t.status === 'Dicairkan');
    const totalDisbursedAmount = disbursedTranches.reduce((s, t) => s + t.amount, 0);

    return (
      <div className="space-y-3.5 text-sm">
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-base font-bold text-slate-950">
              Daftar Pencairan Termin
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
              {disbursedTranches.length} dari {tranches.length} termin dicairkan
            </span>
          </div>
          <p className="text-slate-600 text-xs leading-relaxed">
            Total dana dicairkan:{' '}
            <strong className="text-slate-900">{formatRupiahFull(totalDisbursedAmount)}</strong>.
            Pilih termin yang sudah dicairkan untuk melihat, membuat, atau mengedit laporan
            monitoring lapangan.
          </p>
        </div>

        <div className="space-y-2.5">
          {tranches.map((tr) => {
            const termLabel = formatTrancheLabel(tr.label, tr.termNumber, tranches.length);
            const termVisits = getVisitsForTerm(tr.termNumber);
            const latestVisit = termVisits[0] || null;
            const reportStatus = latestVisit?.reviewStatus || 'Menunggu Persetujuan';
            const isDisbursed = tr.status === 'Dicairkan';
            const canOpen = isDisbursed || termVisits.length > 0;

            const cardContent = (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-950 text-sm">{termLabel}</div>
                    <div className="text-xs text-slate-600">
                      Porsi {tr.percentage}% ·{' '}
                      <strong className="text-slate-900 tabular-nums">
                        {formatRupiahFull(tr.amount)}
                      </strong>
                    </div>
                  </div>
                  <StatusBadge value={tr.status} />
                </div>

                {tr.disbursedAt && (
                  <div className="text-xs text-emerald-800 font-medium">
                    Dicairkan {tr.disbursedAt}
                    {tr.erpReference ? ` · ${tr.erpReference}` : ''}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  {latestVisit ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-800">
                        {latestVisit.baMonitoringNo || 'Laporan Monitoring'}
                      </span>
                      <StatusBadge value={reportStatus} />
                    </div>
                  ) : (
                    <span className="text-slate-500">
                      {isDisbursed
                        ? 'Belum ada laporan monitoring termin ini'
                        : 'Menunggu pencairan termin'}
                    </span>
                  )}

                  {canOpen && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#072924]">
                      <span>
                        {!latestVisit
                          ? 'Buat Laporan'
                          : reportStatus === 'Disetujui'
                            ? 'Lihat Laporan'
                            : 'Lihat / Edit Laporan'}
                      </span>
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  )}
                </div>
              </div>
            );

            if (!canOpen) {
              return (
                <div
                  key={tr.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 opacity-75"
                >
                  {cardContent}
                </div>
              );
            }

            return (
              <button
                key={tr.id}
                type="button"
                onClick={() => handleOpenTermin(tr)}
                className="w-full text-left rounded-xl border border-slate-200 bg-white hover:border-[#072924] p-4 transition-colors cursor-pointer"
              >
                {cardContent}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // LAPIS 3: LAPORAN MONITORING UNTUK TERMIN TERPILIH
  // =========================================================================
  const termVisits = getVisitsForTerm(selectedTermNumber);
  const showForm = isCreatingVisit || Boolean(editingVisit) || termVisits.length === 0;

  return (
    <div className="space-y-4 text-sm">
      {/* Header navigasi balik ke Lapis 2 + info termin terpilih */}
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => {
            setSelectedTermNumber(null);
            setEditingVisitId(null);
            setIsCreatingVisit(false);
            setPreviewVisitId(null);
            setLocalError(null);
          }}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Termin</span>
        </button>

        {selectedTranche && (
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-950">{selectedTerminLabel}</div>
              <StatusBadge value={selectedTranche.status} />
            </div>
            <div className="text-xs text-slate-600">
              Nilai Termin: <strong className="text-slate-900">{formatRupiahFull(selectedTranche.amount)}</strong> ({selectedTranche.percentage}%)
              {selectedTranche.disbursedAt ? ` · Dicairkan ${selectedTranche.disbursedAt}` : ''}
            </div>
          </div>
        )}
      </div>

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

      {/* FORM BUAT / EDIT LAPORAN MONITORING (jika belum ada laporan atau sedang mengedit) */}
      {showForm ? (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {editingVisit && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-amber-950">
              <div className="text-xs font-semibold">
                Mengedit {editingVisit.baMonitoringNo || 'Laporan Monitoring'} ({selectedTerminLabel})
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingVisitId(null);
                  setIsCreatingVisit(false);
                  setLocalError(null);
                }}
                className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-xs font-semibold text-amber-950 cursor-pointer"
              >
                Batal Edit
              </button>
            </div>
          )}

          {/* Bagian 1: Informasi Kunjungan */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-base font-bold text-slate-950">Informasi Kunjungan</div>
            <button
              type="button"
              onClick={handleFillDummyMonitoring}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#072924]" />
              <span>Dummy Report</span>
            </button>
          </div>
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
          {saving
            ? 'Menyimpan...'
            : editingVisit
              ? 'Simpan Perubahan Laporan Monitoring'
              : 'Simpan Monitoring & Terbitkan Berita Acara'}
        </button>
      </form>
      ) : (
        /* TAMPILAN LAPORAN MONITORING TERMIN INI */
        <div className="space-y-3">
          {termVisits.map((v) => {
            const reportStatus = v.reviewStatus || 'Menunggu Persetujuan';
            const isApproved = reportStatus === 'Disetujui';
            return (
              <div
                key={v.id}
                className="bg-white rounded-xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div>
                    <div className="font-bold text-slate-950">
                      {v.baMonitoringNo || v.visitedAt}
                    </div>
                    <div className="text-xs text-slate-500">
                      {v.visitTimestamp || v.visitedAt} · {v.visitType || 'Monitoring Rutin'}
                    </div>
                  </div>
                  <StatusBadge value={reportStatus} />
                </div>

                {reportStatus === 'Perlu Revisi' && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                    <strong>Perlu Revisi{v.reviewedBy ? ` (${v.reviewedBy})` : ''}:</strong>{' '}
                    {v.reviewNote || 'Silakan perbaiki laporan monitoring dan kirim ulang.'}
                  </div>
                )}

                {isApproved && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 flex items-start gap-2">
                    <Lock className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                    <div>
                      <strong>Laporan disetujui{v.reviewedBy ? ` (${v.reviewedBy})` : ''}:</strong>{' '}
                      {v.reviewNote || 'Laporan telah disetujui dan tidak dapat diedit kembali.'}
                    </div>
                  </div>
                )}

                <div className={`grid grid-cols-1 ${isPhone ? '' : 'sm:grid-cols-2'} gap-2 bg-slate-50 rounded-lg p-3 text-xs text-slate-700`}>
                  <div>
                    <span className="text-slate-500">Progres Fisik:</span>{' '}
                    <strong className="text-slate-950">{v.physicalPercent}%</strong> (
                    {v.reportAlignment || 'Sesuai'})
                  </div>
                  <div>
                    <span className="text-slate-500">Serapan Dana:</span>{' '}
                    <strong className="text-emerald-800">
                      {formatRupiahFull(v.budgetUsedEstimate)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Checklist Lapangan:</span>{' '}
                    <strong>
                      {v.checklistPassed?.length ?? 0}/{v.checklistTotal || 8} sesuai
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Penerima Ditemui:</span>{' '}
                    <strong>{v.beneficiariesMet ?? 0} orang</strong>
                  </div>
                  <div className={isPhone ? '' : 'sm:col-span-2'}>
                    <span className="text-slate-500">Lokasi GPS:</span>{' '}
                    <strong>{v.gpsLocation || '-'}</strong>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-slate-700">
                  <div>
                    <strong className="text-slate-900">Kondisi Hasil Kegiatan:</strong>{' '}
                    {v.fieldCondition}
                  </div>
                  {v.interviewNote && (
                    <div>
                      <strong className="text-slate-900">Wawancara Penerima:</strong>{' '}
                      {v.interviewNote}
                    </div>
                  )}
                  {v.findings && (
                    <div>
                      <strong className="text-slate-900">
                        Temuan ({v.findingPriority || 'Rendah'}):
                      </strong>{' '}
                      {v.findings}
                    </div>
                  )}
                  {v.planDeviation && (
                    <div>
                      <strong className="text-slate-900">Ketidaksesuaian:</strong>{' '}
                      {v.planDeviation}
                    </div>
                  )}
                  {v.risksFound && (
                    <div>
                      <strong className="text-slate-900">Risiko:</strong> {v.risksFound}
                    </div>
                  )}
                  {v.issues && (
                    <div>
                      <strong className="text-slate-900">Kendala:</strong> {v.issues}
                    </div>
                  )}
                  {v.recommendation && (
                    <div>
                      <strong className="text-slate-900">Rekomendasi & Tindak Lanjut:</strong>{' '}
                      {v.recommendation}
                      {v.actionRequired ? ` — ${v.actionRequired}` : ''}
                    </div>
                  )}
                </div>

                {(v.photoFileName || v.activityPhotoFileName || v.beneficiaryPhotoFileName) && (
                  <div className="flex flex-wrap gap-2.5 text-xs pt-1">
                    {v.photoFileName && (
                      <a
                        href={v.photoUrl || '/dummy.pdf'}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-700 hover:underline font-medium"
                      >
                        Foto Lokasi: {v.photoFileName}
                      </a>
                    )}
                    {v.activityPhotoFileName && (
                      <a
                        href={v.activityPhotoUrl || '/dummy.pdf'}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-700 hover:underline font-medium"
                      >
                        Foto Kegiatan: {v.activityPhotoFileName}
                      </a>
                    )}
                    {v.beneficiaryPhotoFileName && (
                      <a
                        href={v.beneficiaryPhotoUrl || '/dummy.pdf'}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-700 hover:underline font-medium"
                      >
                        Foto Penerima: {v.beneficiaryPhotoFileName}
                      </a>
                    )}
                  </div>
                )}

                <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-emerald-800">
                    E-Sign: <code>{v.officerDigitalSign || '-'}</code> /{' '}
                    <code>{v.counterpartDigitalSign || '-'}</code>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewVisitId(v.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Berita Acara</span>
                    </button>
                    {!isApproved && (
                      <button
                        type="button"
                        onClick={() => handleStartEditVisit(v)}
                        className="px-3 py-1.5 rounded-lg bg-[#072924] hover:bg-[#0B3B34] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit Laporan</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
