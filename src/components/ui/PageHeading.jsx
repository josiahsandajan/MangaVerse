export function PageHeading({ title, description }) {
  return (
    <header className="mb-6 border-b border-[var(--mv-border-strong)] pb-5 sm:mb-8 sm:pb-6">
      <h1 className="text-2xl font-extrabold sm:text-4xl">{title}</h1>
      {description && (
        <p className="mt-3 max-w-prose text-sm leading-relaxed text-[var(--mv-text-secondary)]">{description}</p>
      )}
    </header>
  );
}
