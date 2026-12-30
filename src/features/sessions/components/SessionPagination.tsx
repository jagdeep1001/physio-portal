import { ChevronLeft, ChevronRight } from 'lucide-react';

export const SESSION_PATIENT_PAGE_SIZE = 15;

export function SessionPagination({ page, pages, total, onPageChange }: {
  page: number; pages: number; total: number; onPageChange: (page: number) => void;
}) {
  if (total === 0) return null;
  return (
    <nav className="session-pagination" aria-label="Patient pages">
      <span aria-live="polite">
        Patients {(page - 1) * SESSION_PATIENT_PAGE_SIZE + 1}–{Math.min(page * SESSION_PATIENT_PAGE_SIZE, total)} of {total}
      </span>
      <div className="session-pagination-controls">
        <button type="button" className="secondary-button" disabled={page === 1}
          onClick={() => onPageChange(page - 1)}><ChevronLeft size={14} /> Previous</button>
        <span>Page {page} of {pages}</span>
        <button type="button" className="secondary-button" disabled={page === pages}
          onClick={() => onPageChange(page + 1)}>Next <ChevronRight size={14} /></button>
      </div>
    </nav>
  );
}
