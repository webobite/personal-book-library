import { Link } from 'react-router-dom';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <ErrorState
      title="Page not found"
      description="That page doesn't exist."
      action={
        <Button asChild variant="outline">
          <Link to="/">Go to the dashboard</Link>
        </Button>
      }
    />
  );
}
