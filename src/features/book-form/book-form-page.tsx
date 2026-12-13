import { PageHeader } from '@/components/layout/page-header';

export function BookFormPage({ mode }: { mode: 'create' | 'edit' }) {
  return (
    <>
      <PageHeader title={mode === 'create' ? 'Add book' : 'Edit book'} />
      <p className="text-sm text-muted-foreground">The book form arrives in the next phase.</p>
    </>
  );
}
