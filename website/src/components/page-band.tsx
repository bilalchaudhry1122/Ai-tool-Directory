/** Slim dark band at the top of inner pages, continuing the header. */
export function PageBand({
  title,
  sub,
  crumb,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  crumb?: React.ReactNode;
}) {
  return (
    <section className="ink-grid border-b border-ink-line text-ink-text">
      <div className="page-pad mx-auto max-w-7xl py-10 md:py-12">
        {crumb ? <div className="mb-3 text-sm text-ink-muted">{crumb}</div> : null}
        <h1 className="font-display text-[clamp(1.9rem,3.6vw,2.9rem)] font-bold leading-tight tracking-tight text-white">
          {title}
        </h1>
        {sub ? <p className="mt-2 max-w-2xl text-ink-muted">{sub}</p> : null}
      </div>
    </section>
  );
}
