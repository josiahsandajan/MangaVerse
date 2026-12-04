import { useEffect, useState } from 'react';
import { Input } from './Input';

export function EmailCodeInput({ autoFocus = false }) {
  return <Input label="Six-digit verification code" name="code" autoComplete="one-time-code" inputMode="numeric"
    pattern="[0-9]{6}" maxLength={6} required autoFocus={autoFocus} />;
}

export function useCodeCooldown(initialSeconds = 0) {
  const [end, setEnd] = useState(() => Date.now() + initialSeconds * 1000);
  const [now, setNow] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((end - now) / 1000));
  useEffect(() => {
    if (!remaining) return undefined;
    const timer = setTimeout(() => setNow(Date.now()), 250);
    return () => clearTimeout(timer);
  }, [end, now, remaining]);
  return [remaining, (seconds) => {
    if (seconds > 0) {
      const start = Date.now();
      setNow(start);
      setEnd(start + seconds * 1000);
    }
  }];
}
