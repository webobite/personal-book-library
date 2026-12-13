import type { ReactNode } from 'react';

/**
 * A screen's title block. The title is set large in the serif with a short
 * laterite rule under the eyebrow, like a chapter opening, so screens read as
 * pages of one book rather than panels of a dashboard.
 */
export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b pb-5 sm:mb-9">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2 text-brand">{eyebrow}</p>}
        <h1 className="font-serif text-[2rem] leading-[1.05] font-normal tracking-[-0.015em] sm:text-[2.6rem]">{title}</h1>
        {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
