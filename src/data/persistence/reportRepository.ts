import {
ACCEPTED_REPORT_TYPES,
deletePatientReports,
isR2Configured,
isStoredReportKey,
openStoredReport,
uploadPatientReport,
} from '../../lib/r2';

export { ACCEPTED_REPORT_TYPES };

export interface ReportRepository {
  configured: boolean;
  isStored: typeof isStoredReportKey;
  upload: typeof uploadPatientReport;
  open: typeof openStoredReport;
  removePatient: typeof deletePatientReports;
}

export const reportRepository: ReportRepository = {
  configured: isR2Configured,
  isStored: isStoredReportKey,
  upload: uploadPatientReport,
  open: openStoredReport,
  removePatient: deletePatientReports,
};
