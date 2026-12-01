import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { AppLayout } from './components/layout/AppLayout';

const HomePage = lazy(() => import('./pages/HomePage'));
const BrowsePage = lazy(() => import('./pages/BrowsePage'));
const StoryPage = lazy(() => import('./pages/StoryPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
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

export default function App() {
  return (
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
  );
}
