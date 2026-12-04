import { useTheme } from '../../context/ThemeContext';
import { Select } from './Select';

const OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

export function ThemeToggle({ className = '' }) {
  const { preference, setPreference } = useTheme();

  return (
    <Select className={className} aria-label="Theme" options={OPTIONS}
      value={preference} onChange={(event) => setPreference(event.target.value)} />
  );
}
