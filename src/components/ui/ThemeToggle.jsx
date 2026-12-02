import { useTheme } from '../../context/ThemeContext';
import { Button } from './Button';

export function ThemeToggle({ className = '' }) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggleTheme}
      className={className}
    >
      {isDark ? 'Light mode' : 'Dark mode'}
    </Button>
  );
}
