import { useId } from 'react';

export function Checkbox({
  label,
  description,
  checked = false,
  onChange,
  disabled = false,
  id,
  className = '',
  ...props
}) {
  const generatedId = useId();
  const checkboxId = id || generatedId;

  return (
    <label
      htmlFor={checkboxId}
      className={[
        'inline-flex items-start gap-3 select-none',
        disabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="relative flex h-5 w-6 shrink-0 items-center justify-center">
        <input
          id={checkboxId}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={onChange}
          className="peer sr-only"
          {...props}
        />
        <span
          aria-hidden="true"
          className={[
            'whitespace-pre font-mono text-sm font-bold text-[var(--mv-text-secondary)]',
            'peer-checked:text-[var(--mv-accent-text)]',
            'peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--mv-accent-ring)]',
          ].join(' ')}
        >
          {checked ? '[x]' : '[ ]'}
        </span>
      </span>
      {(label || description) && (
        <span className="flex flex-col">
          {label && (
            <span className="text-sm font-medium text-[var(--mv-text-primary)]">
              {label}
            </span>
          )}
          {description && (
            <span className="text-xs text-[var(--mv-text-secondary)]">
              {description}
            </span>
          )}
        </span>
      )}
    </label>
  );
}
