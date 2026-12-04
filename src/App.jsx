import { Component, lazy, Suspense, useEffect, useRef } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { AppLayout } from './components/layout/AppLayout';
import { Button } from './components/ui/Button';
import { Container } from './components/ui/Container';

const HomePage = lazy(() => import('./pages/HomePage'));
const BrowsePage = lazy(() => import('./pages/BrowsePage'));
const StoryPage = lazy(() => import('./pages/StoryPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const PasswordRecoveryPage = lazy(() => import('./pages/PasswordRecoveryPage'));
const AccountSettingsPage = lazy(() => import('./pages/AccountSettingsPage'));
const LibraryPage = lazy(() => import('./pages/LibraryPage'));
const ReadingListsPage = lazy(() => import('./pages/ReadingListsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const ModerationPage = lazy(() => import('./pages/ModerationPage'));
const CreateStoryPage = lazy(() => import('./pages/CreateStoryPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const DesignSystemPage = import.meta.env.DEV
  ? lazy(() => import('./pages/DesignSystemPage'))
  : null;

function LoadingFallback() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="flex min-h-screen items-center justify-center bg-[var(--mv-bg)] text-sm text-[var(--mv-text-secondary)]"
    >
      <span className="sr-only">Loading…</span>
    </div>
  );
}

function PageLoadError() {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);

  return (
    <Container as="main" className="py-12">
      <h1 id="route-load-error" ref={heading} tabIndex={-1} className="text-2xl font-bold">MangaVerse could not load this page</h1>
      <p className="mt-2 text-sm text-[var(--mv-text-secondary)]">Check your connection, then reload this page.</p>
      <Button className="mt-5" onClick={() => window.location.reload()}>Reload page</Button>
    </Container>
  );
}

class PageErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <PageLoadError /> : this.props.children;
  }
}

export default function App() {
  return (
    <PageErrorBoundary>
      <ThemeProvider>
        <BrowserRouter>
          <AuthProvider>
            <Suspense fallback={<LoadingFallback />}>
              <Routes>
                <Route element={<AppLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/browse" element={<BrowsePage />} />
                  <Route path="/story/:id" element={<StoryPage />} />
                  <Route path="/login" element={<AuthPage key="login" />} />
                  <Route path="/register" element={<AuthPage key="register" register />} />
                  <Route path="/forgot-password" element={<PasswordRecoveryPage key="forgot" />} />
                  <Route path="/reset-password" element={<PasswordRecoveryPage key="reset" reset />} />
                  <Route path="/settings" element={<AccountSettingsPage />} />
                  <Route path="/library" element={<LibraryPage />} />
                  <Route path="/library/lists/:listId?" element={<ReadingListsPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                  <Route path="/profile/:username" element={<ProfilePage />} />
                  <Route path="/admin/moderation" element={<ModerationPage />} />
                  <Route path="/admin/stories/new" element={<CreateStoryPage />} />
                  <Route path="/admin/stories/:id/edit" element={<CreateStoryPage edit />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>

                {import.meta.env.DEV && DesignSystemPage && (
                  <Route path="/design-system" element={<DesignSystemPage />} />
                )}
              </Routes>
            </Suspense>
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </PageErrorBoundary>
  );
}
