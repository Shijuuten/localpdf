import type { ReactNode } from 'react';

interface Props { title: string; settings?: ReactNode; action: ReactNode; children: ReactNode }

export default function Workspace({ title, settings, action, children }: Props) {
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <div className="min-w-0 flex-1 space-y-3">{children}</div>
        <aside className="rounded-md border border-line bg-surface md:w-[300px] md:shrink-0">
          {settings && <div className="space-y-3 p-3 empty:hidden">{settings}</div>}
          <div className="sticky bottom-0 rounded-md border-t border-line bg-surface p-3">{action}</div>
        </aside>
      </div>
    </div>
  );
}
