import React, { Suspense, lazy } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPortal } from './components/auth/AuthPortal';
import { AppDialogHost } from './design-system';
import { InstallAppPrompt } from './pwa/InstallAppPrompt';

// Split the entire authenticated workspace (AccountingContext, header, sidebar,
// global modals, and PDF renderer) out of the unauthenticated initial shell.
const AuthenticatedShell = lazy(() => import('./components/layout/AuthenticatedShell'));

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[UI Error Boundary]', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-900">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-pop dark:border-white/10 dark:bg-slate-900">
            <div className="h-1.5 w-full bg-gradient-to-r from-rose-500 via-rose-400 to-amber-400" />
            <div className="space-y-4 p-7">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="space-y-1.5">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  This screen could not be displayed
                </h1>
                <p className="text-body leading-relaxed text-slate-500 dark:text-slate-400">
                  The interface hit an unexpected rendering error. Your server data was not changed. Reload
                  to continue; if it repeats, share the details below with an administrator.
                </p>
              </div>
              <pre className="max-h-32 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-2xs leading-relaxed whitespace-pre-wrap text-rose-700 dark:border-white/10 dark:bg-slate-950 dark:text-rose-300">
                {this.state.error.message}
              </pre>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="btn btn-primary w-full"
              >
                Reload workspace
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ShellLoadingSpinner: React.FC<{ message: string }> = ({ message }) => (
  <div
    role="status"
    aria-busy="true"
    className="flex h-screen flex-col items-center justify-center gap-4 bg-slate-50 text-slate-500 dark:bg-slate-900 dark:text-slate-400"
  >
    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-card dark:bg-slate-900">
      <Loader2 className="h-5 w-5 animate-spin text-brand-600 dark:text-brand-400" />
    </span>
    <p className="text-xs font-semibold tracking-wide">{message}</p>
  </div>
);

const AuthenticatedWorkspace: React.FC = () => {
  const { loading, authenticated } = useAuth();

  if (loading) {
    return <ShellLoadingSpinner message="Verifying session and company access..." />;
  }

  if (!authenticated) {
    return <AuthPortal />;
  }

  return (
    <Suspense fallback={<ShellLoadingSpinner message="Loading ERP workspace..." />}>
      <AuthenticatedShell />
    </Suspense>
  );
};

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <AuthenticatedWorkspace />
      </AuthProvider>
      <InstallAppPrompt />
      <AppDialogHost />
    </AppErrorBoundary>
  );
}
