import { Library, Plus, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';

export function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" description="Your reading at a glance." />
      <EmptyState
        icon={Library}
        title="Your shelf is empty"
        description="Add the first book you're reading, or bring in a backup you exported earlier."
        action={
          <>
            <Button asChild>
              <Link to="/books/new">
                <Plus aria-hidden />
                Add a book
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/settings">
                <Upload aria-hidden />
                Import a backup
              </Link>
            </Button>
          </>
        }
      />
    </>
  );
}
