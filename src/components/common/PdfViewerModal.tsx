import React from 'react';
import { ProposalDocument } from '../../types';
import { Modal } from './Modal';
import { FileText, ExternalLink, Download } from 'lucide-react';

interface PdfViewerModalProps {
  document: ProposalDocument | null;
  subtitle?: string;
  onClose: () => void;
}

export function formatPdfFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildPdfDownloadUrl(doc: ProposalDocument): string {
  if (doc.url.startsWith('blob:') || doc.url.startsWith('data:')) {
    return doc.url;
  }
  const sep = doc.url.includes('?') ? '&' : '?';
  return `${doc.url}${sep}download=1&name=${encodeURIComponent(doc.fileName)}`;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  document,
  subtitle,
  onClose
}) => {
  if (!document) return null;

  const downloadUrl = buildPdfDownloadUrl(document);

  return (
    <Modal
      isOpen={Boolean(document)}
      onClose={onClose}
      title={`Pratinjau Proposal PDF — ${document.fileName}`}
      maxWidth="max-w-5xl"
      footer={
        <>
          <a
            href={document.url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Buka di Tab Baru</span>
          </a>
          <a
            href={downloadUrl}
            download={document.fileName}
            className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Unduh PDF</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold"
          >
            Tutup
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center flex-shrink-0">
              <FileText className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="font-bold text-slate-900 truncate">{document.fileName}</div>
              <div className="text-slate-600">
                {subtitle ? `${subtitle} • ` : ''}Ukuran: {formatPdfFileSize(document.sizeBytes)}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
            Format PDF Terverifikasi
          </span>
        </div>

        <div className="rounded-xl overflow-hidden border border-slate-300 bg-slate-100 h-[68vh]">
          <iframe
            src={document.url}
            title={document.fileName}
            className="w-full h-full border-0"
          />
        </div>
      </div>
    </Modal>
  );
};
