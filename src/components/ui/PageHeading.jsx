export function PageHeading({ title, description }) {
  return (
    <header className="mb-6 border-y border-dashed border-[var(--mv-border-strong)] py-4 sm:mb-8 sm:py-5">
      <h1 className="text-2xl font-extrabold sm:text-4xl">{title}</h1>
      {description && (
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--mv-text-secondary)]">{description}</p>
      )}
    </header>
  );
}
