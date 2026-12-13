import { MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { BookSnapshot } from '@/online/snapshot';
import { startConversation } from '@/online/chat';
import { onlineErrorMessage } from '@/online/errors';

/** Opens (or starts) a private conversation with another reader, optionally with a book ready to send. */
export function MessageButton({
  userId,
  name,
  book,
  label = 'Message',
}: {
  userId: string;
  name: string;
  book?: BookSnapshot;
  label?: string;
}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={busy}
      aria-label={`${label} ${name}`}
      onClick={async () => {
        setBusy(true);
        try {
          const id = await startConversation(userId);
          navigate(`/messages/${id}`, {
            state: book ? { attach: book } : undefined,
          });
        } catch (err) {
          toast.error(onlineErrorMessage(err));
          setBusy(false);
        }
      }}
    >
      <MessageCircle aria-hidden />
      {label}
    </Button>
  );
}
