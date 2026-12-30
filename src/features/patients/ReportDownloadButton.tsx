import { ExternalLink, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { reportRepository, type ReportRepository } from '../../data/persistence/reportRepository';
import type { PatientReport } from '../../types';

export function ReportDownloadButton({ report, reports = reportRepository }: { report: PatientReport; reports?: ReportRepository }) {
  const [opening, setOpening] = useState(false);

  if (!report.fileUrl) return null;

  if (!reports.isStored(report.fileUrl)) {
    return (
      <a className="secondary-button icon-only" href={report.fileUrl} target="_blank" rel="noreferrer" title="Open report">
        <ExternalLink size={14} />
      </a>
    );
  }

  return (
    <button
      className="secondary-button icon-only"
      type="button"
      disabled={opening}
      title={report.fileName ? `Open ${report.fileName}` : 'Open report'}
      onClick={async () => {
        setOpening(true);
        try {
          await reports.open(report.fileUrl!);
        } catch (error) {
          window.alert(error instanceof Error ? error.message : 'Could not open report.');
        } finally {
          setOpening(false);
        }
      }}
    >
      {opening ? <Loader2 size={14} className="icon-spin" /> : <ExternalLink size={14} />}
    </button>
  );
}
