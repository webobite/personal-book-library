import { createHashRouter, useRouteError } from 'react-router-dom';
import { ErrorState } from '@/components/common/states';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { BookDetailsPage } from '@/features/book-details/book-details-page';
import { BookFormPage } from '@/features/book-form/book-form-page';
import { DashboardPage } from '@/features/dashboard/dashboard-page';
import { NotFoundPage } from '@/features/not-found-page';
import { NotesPage } from '@/features/notes/notes-page';
import { SettingsPage } from '@/features/settings/settings-page';
import { ShelfPage } from '@/features/shelf/shelf-page';

function RouteError() {
  const error = useRouteError();
  console.error(error);
  return (
    <ErrorState
      title="Something went wrong"
      description="This screen hit an unexpected error. Your saved books are not affected."
      action={<Button onClick={() => window.location.reload()}>Reload</Button>}
    />
  );
}

/** Hash routing keeps the built app working on any static host without rewrites. */
export const router = createHashRouter([
  {
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'books', element: <ShelfPage /> },
      { path: 'reading', element: <ShelfPage status="reading" /> },
      { path: 'want-to-read', element: <ShelfPage status="want_to_read" /> },
      { path: 'completed', element: <ShelfPage status="completed" /> },
      { path: 'books/new', element: <BookFormPage mode="create" /> },
      { path: 'books/:bookId', element: <BookDetailsPage /> },
      { path: 'books/:bookId/edit', element: <BookFormPage mode="edit" /> },
      { path: 'notes', element: <NotesPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
