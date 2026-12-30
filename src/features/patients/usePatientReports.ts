import { useRef, useState } from 'react';
import { reportRepository, type ReportRepository } from '../../data/persistence/reportRepository';
import { todayStr } from '../../lib/displayDate';
import { createId } from '../../lib/ids';
import type { PatientReport } from '../../types';
import type { PatientDraft } from './types';

export function usePatientReports({ storagePatientId, setDraft, draft }: {
  storagePatientId: string;
  setDraft: (d: PatientDraft) => void;
  draft: PatientDraft;
}, reports: ReportRepository = reportRepository) {
  const [newReport, setNewReport] = useState<Omit<PatientReport, 'id'>>({
    title: '', date: todayStr, notes: '', fileUrl: '', fileName: '',
  });

  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [uploadingReport, setUploadingReport] = useState(false);

  const [reportError, setReportError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetReportForm = () => {
    setNewReport({ title: '', date: todayStr, notes: '', fileUrl: '', fileName: '' });
    setSelectedFile(null);
    setReportError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const addReport = async () => {
    if (!newReport.title.trim()) return;
    if (selectedFile && !reports.configured) {
      setReportError('Report uploads require Cloudflare R2. Add VITE_R2_API_URL and VITE_R2_API_TOKEN.');
      return;
    }

    setReportError('');
    setUploadingReport(true);

    try {
      const reportId = createId('report');
      let fileUrl = newReport.fileUrl;
      let fileName = newReport.fileName;

      if (selectedFile) {
        const uploaded = await reports.upload(storagePatientId, reportId, selectedFile);
        fileUrl = uploaded.key;
        fileName = uploaded.fileName;
      }

      const report: PatientReport = {
        ...newReport,
        id: reportId,
        fileUrl: fileUrl || undefined,
        fileName: fileName || undefined,
      };
      setDraft({ ...draft, reports: [...(draft.reports ?? []), report] });
      resetReportForm();
    } catch (error) {
      setReportError(error instanceof Error ? error.message : 'Could not upload report.');
    } finally {
      setUploadingReport(false);
    }
  };

  const removeReport = (reportId: string) => {
    setDraft({ ...draft, reports: (draft.reports ?? []).filter((r) => r.id !== reportId) });
  };
  return { newReport, setNewReport, selectedFile, setSelectedFile, uploadingReport, reportError, fileInputRef, addReport, removeReport };
}
