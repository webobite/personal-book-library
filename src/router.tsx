import { createHashRouter, useRouteError } from 'react-router-dom';
import { ErrorState } from '@/components/common/states';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { NotFoundPage } from '@/features/not-found-page';
import type { ReadingStatus } from '@/domain/types';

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

// Each screen loads on first visit, so the first page needs less JavaScript.
function shelf(status?: ReadingStatus) {
  return async () => {
    const { ShelfPage } = await import('@/features/shelf/shelf-page');
    return { Component: () => <ShelfPage status={status} /> };
  };
}

function form(mode: 'create' | 'edit') {
  return async () => {
    const { BookFormPage } = await import('@/features/book-form/book-form-page');
    return { Component: () => <BookFormPage mode={mode} /> };
  };
}

/** Hash routing keeps the built app working on any static host without rewrites. */
export const router = createHashRouter([
  {
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, lazy: async () => ({ Component: (await import('@/features/dashboard/dashboard-page')).DashboardPage }) },
      { path: 'books', lazy: shelf() },
      { path: 'reading', lazy: shelf('reading') },
      { path: 'want-to-read', lazy: shelf('want_to_read') },
      { path: 'completed', lazy: shelf('completed') },
      { path: 'books/new', lazy: form('create') },
      { path: 'books/:bookId', lazy: async () => ({ Component: (await import('@/features/book-details/book-details-page')).BookDetailsPage }) },
      { path: 'books/:bookId/edit', lazy: form('edit') },
      { path: 'notes', lazy: async () => ({ Component: (await import('@/features/notes/notes-page')).NotesPage }) },
      { path: 'libraries', lazy: async () => ({ Component: (await import('@/features/libraries/libraries-page')).LibrariesPage }) },
      { path: 'libraries/:libraryId', lazy: async () => ({ Component: (await import('@/features/libraries/library-page')).LibraryPage }) },
      { path: 'account', lazy: async () => ({ Component: (await import('@/features/account/account-page')).AccountPage }) },
      { path: 'lists', lazy: async () => ({ Component: (await import('@/features/lists/lists-page')).ListsPage }) },
      { path: 'lists/:listId', lazy: async () => ({ Component: (await import('@/features/lists/list-page')).ListPage }) },
      { path: 'shared/:slug', lazy: async () => ({ Component: (await import('@/features/lists/shared-list-page')).SharedListPage }) },
      { path: 'community', lazy: async () => ({ Component: (await import('@/features/community/community-page')).CommunityPage }) },
      { path: 'members', lazy: async () => ({ Component: (await import('@/features/community/members-page')).MembersPage }) },
      { path: 'messages', lazy: async () => ({ Component: (await import('@/features/messages/messages-page')).MessagesPage }) },
      {
        path: 'messages/:conversationId',
        lazy: async () => ({ Component: (await import('@/features/messages/conversation-page')).ConversationPage }),
      },
      { path: 'settings', lazy: async () => ({ Component: (await import('@/features/settings/settings-page')).SettingsPage }) },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
