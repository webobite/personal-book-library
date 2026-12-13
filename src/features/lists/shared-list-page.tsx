import { BookOpen, Link2Off } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { AddToLibraryButton, SnapshotRow, timeAgo } from '@/features/online/online-ui';
import { useRemote } from '@/features/online/use-remote';
import { isOnlineConfigured } from '@/online/config';
import { getSharedList, isShareSlug } from '@/online/lists';

function SharedList({ slug }: { slug: string }) {
  const remote = useRemote(() => getSharedList(slug), [slug]);

  if (remote.loading) return <LoadingState rows={4} />;
  if (remote.error)
    return (
      <ErrorState
        title="Couldn't open this list"
        description={remote.error}
        action={
          <Button variant="outline" onClick={() => void remote.reload()}>
            Try again
          </Button>
        }
      />
    );
  if (!remote.data) return <NotFound />;

  const list = remote.data;
  return (
    <>
      <PageHeader title={list.title} description={`A list from ${list.ownerName}, updated ${timeAgo(list.updatedAt)}`} />
      <div className="grid max-w-3xl gap-4">
        {list.description && <p className="whitespace-pre-wrap text-sm">{list.description}</p>}
        {list.items.length === 0 ? (
          <EmptyState icon={BookOpen} title="This list is empty" />
        ) : (
          <ol className="grid gap-2">
            {list.items.map((item, i) => (
              <li key={`${i}-${item.title}`} className="rounded-xl border bg-card p-3">
                <SnapshotRow book={item}>
                  {item.note && <p className="mt-2 whitespace-pre-wrap text-sm">{item.note}</p>}
                  <div className="mt-2">
                    <AddToLibraryButton book={item} />
                  </div>
                </SnapshotRow>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}

function NotFound() {
  return (
    <EmptyState
      icon={Link2Off}
      title="This list isn't available"
      description="The link may be mistyped, or its owner stopped sharing it."
    />
  );
}

/** A list someone shared with a link. Works without an account. */
export function SharedListPage() {
  const { slug } = useParams();
  if (!isOnlineConfigured) {
    return (
      <EmptyState
        icon={Link2Off}
        title="Shared lists aren't available on this site"
        description="This copy of Bookshelf runs in local-only mode."
      />
    );
  }
  return isShareSlug(slug) ? <SharedList slug={slug} /> : <NotFound />;
}
