import { Shield } from './AsciiIcons';
import { Badge } from './Badge';

export function AdminBadge() {
  return <Badge variant="accent" icon={Shield} className="shrink-0 leading-4">Admin</Badge>;
}
