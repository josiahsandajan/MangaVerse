import { Fragment } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/Button';
import { Container } from '../ui/Container';
import { EmptyState } from '../ui/EmptyState';
import { PageHeading } from '../ui/PageHeading';
import { RequestError } from '../ui/RequestError';

export function AdminPage({ title, children }) {
  const { user, loading, error, retry } = useAuth();
  const { pathname } = useLocation();
  return (
    <Container className="py-8 sm:py-12">
      <PageHeading title={title} />
      <div className="max-w-4xl">
        {error ? <RequestError error={error} retry={retry} /> : loading ? (
          <p role="status" className="text-sm">Checking administrator access.</p>
        ) : !user ? (
          <EmptyState title="Sign in to continue"
            action={<Button as={Link} to="/login" state={{ returnTo: pathname }}>Sign in</Button>} />
        ) : user.role === 'admin' ? <Fragment key={user.id}>{children}</Fragment> : (
          <EmptyState title="Administrator access is required"
            action={<Button as={Link} to="/">Back to Discover</Button>} />
        )}
      </div>
    </Container>
  );
}
