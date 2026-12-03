import { useState } from 'react';
import { apiRequest } from '../../data/api';
import { REPORT_REASONS } from '../../data/reportReasons';
import { Button } from '../ui/Button';
import { RequestError } from '../ui/RequestError';
import { Select } from '../ui/Select';

export function ReportControl({ kind, storyId, targetId }) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);
  const reasons = REPORT_REASONS[kind];

  async function submit(event) {
    event.preventDefault();
    if (sending) return;
    const reason = reasons.length === 1 ? reasons[0].value : new FormData(event.currentTarget).get('reason');
    setSending(true);
    setError(null);
    try {
      await apiRequest('/reports', { method: 'POST', body: { kind, storyId, targetId, reason } });
      setSent(true);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setSending(false);
    }
  }

  return (
    <details className="text-sm">
      <summary className="w-fit cursor-pointer py-2 font-medium text-[var(--mv-text-secondary)]">
        {kind === 'source' ? 'Report broken link' : `Report ${kind}`}
      </summary>
      {sent ? <p role="status" className="text-[var(--mv-success-text)]">Report sent to moderators.</p> : (
        <form onSubmit={submit} className="space-y-2 pb-2">
          {reasons.length > 1 && (
            <Select name="reason" label="Report reason" defaultValue="" disabled={sending} required
              options={[{ value: '', label: 'Choose a reason', disabled: true }, ...reasons]} />
          )}
          {error && <RequestError error={error} />}
          <Button type="submit" variant="outline" size="sm" loading={sending}>Send report</Button>
        </form>
      )}
    </details>
  );
}
