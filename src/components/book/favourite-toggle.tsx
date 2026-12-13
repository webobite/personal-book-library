import { Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function FavouriteToggle({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-pressed={value}
      aria-label={value ? 'Remove from favourites' : 'Add to favourites'}
      onClick={() => onChange(!value)}
    >
      <Heart className={cn('transition-colors', value ? 'animate-[pop_360ms_var(--ease-out)] fill-brand text-brand' : 'text-muted-foreground')} />
    </Button>
  );
}
