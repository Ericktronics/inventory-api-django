import type { ReactNode } from "react";

export default function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="rounded-xl border border-dashed bg-card px-6 py-10 text-center">
      <h2 className="text-base font-semibold">{title}</h2>
      {children && <p className="mt-1 text-sm text-muted-foreground">{children}</p>}
    </section>
  );
}
