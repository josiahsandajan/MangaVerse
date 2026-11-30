import { Alert } from './Alert';
import { Button } from './Button';

export function RequestError({ error, retry }) {
  return (
    <Alert variant="error">
      <p>{error.message}</p>
      {retry && <Button variant="outline" className="mt-3" onClick={retry}>Try again</Button>}
    </Alert>
  );
}
