import { useId, useState } from 'react';
import { Input } from './Input';

export function PasswordInput({ label = 'Password', ...props }) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
      <Input {...props} id={id} label={label} type={visible ? 'text' : 'password'}
        spellCheck={false} autoCapitalize="none" />
      <button type="button" aria-controls={id} aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        onClick={() => setVisible(!visible)}
        className="mt-[1.625rem] h-11 border border-[var(--mv-border-control)] px-3 text-sm hover:bg-[var(--mv-surface-subtle)]">
        {visible ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}
