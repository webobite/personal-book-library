import { Library } from 'lucide-react';
import { EmptyState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { STATUS_LABELS } from '@/domain/labels';
import type { ReadingStatus } from '@/domain/types';

export function ShelfPage({ status }: { status?: ReadingStatus }) {
  const title = status ? STATUS_LABELS[status] : 'My Books';
  return (
    <>
      <PageHeader title={title} />
      <EmptyState icon={Library} title="No books here yet" description="Books you add will appear on this shelf." />
    </>
  );
}
