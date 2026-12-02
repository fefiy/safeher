export function LegalPage({
  title,
  note,
  sections,
}: {
  title: string;
  note: string;
  sections: Array<{ title: string; body: string }>;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{title}</h1>
      <p className="mt-3 inline-block rounded-full bg-peach-soft px-3 py-1 text-xs font-medium text-peach">{note}</p>
      <div className="mt-8 space-y-6">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-lg font-semibold text-ink">{s.title}</h2>
            <p className="mt-1 text-ink-muted">{s.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
