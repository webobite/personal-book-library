import { NotebookPen } from 'lucide-react';
import { EmptyState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';

export function NotesPage() {
  return (
    <>
      <PageHeader title="Notes" description="Notes and quotes from all your books." />
      <EmptyState
        icon={NotebookPen}
        title="No notes yet"
        description="Notes and memorable quotes you save on a book will collect here."
      />
    </>
  );
}
