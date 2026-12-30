import { ClipboardList } from 'lucide-react';

export function EmptyState({ message }: { message: string }) {
  return <div className="empty-state"><ClipboardList size={22} /><span>{message}</span></div>;
}
