import React, { Suspense, lazy, useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, WifiOff, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AccountingProvider, useAccounting } from '../../context/AccountingContext';
import { canAccessView, VIEW_REQUIRED_PERMISSION } from '../../config/viewPermissions';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  buildWorkspaceHash,
  dispatchRecordDeepLink,
  parseWorkspaceLocation,
} from '../../routing/workspaceRoutes';
import { AppHeader } from './AppHeader';
import { SidebarNavigator } from './SidebarNavigator';
import { StatusBar } from './StatusBar';

// Route-level code splitting for all feature workspaces.
const ChartOfAccountsView = lazy(() =>
  import('../views/ChartOfAccountsView').then(m => ({ default: m.ChartOfAccountsView }))
);
const ReportsView = lazy(() =>
  import('../views/ReportsView').then(m => ({ default: m.ReportsView }))
);
const PrintingContractsView = lazy(() =>
  import('../views/PrintingContractsView').then(m => ({ default: m.PrintingContractsView }))
);
const ExaminationView = lazy(() =>
  import('../views/ExaminationView').then(m => ({ default: m.ExaminationView }))
);
const AllDocumentsView = lazy(() =>
  import('../views/AllDocumentsView').then(m => ({ default: m.AllDocumentsView }))
);
const SmartOperationsView = lazy(() =>
  import('../views/SmartOperationsView').then(m => ({ default: m.SmartOperationsView }))
);
const HomeWorkflowView = lazy(() =>
  import('../views/HomeWorkflowView').then(m => ({ default: m.HomeWorkflowView }))
);
const DashboardView = lazy(() =>
  import('../views/DashboardView').then(m => ({ default: m.DashboardView }))
);
const InvoicesView = lazy(() =>
  import('../views/InvoicesView').then(m => ({ default: m.InvoicesView }))
);
const CustomersView = lazy(() =>
  import('../views/CustomersView').then(m => ({ default: m.CustomersView }))
);
const BillsView = lazy(() =>
  import('../views/BillsView').then(m => ({ default: m.BillsView }))
);
const VendorsView = lazy(() =>
  import('../views/VendorsView').then(m => ({ default: m.VendorsView }))
);
const BankingRegisterView = lazy(() =>
  import('../views/BankingRegisterView').then(m => ({ default: m.BankingRegisterView }))
);
const BankReconciliationView = lazy(() =>
  import('../views/BankReconciliationView').then(m => ({ default: m.BankReconciliationView }))
);
const InventoryView = lazy(() =>
  import('../views/InventoryView').then(m => ({ default: m.InventoryView }))
);
const QuickPrintView = lazy(() =>
  import('../views/QuickPrintView').then(m => ({ default: m.QuickPrintView }))
);
const PayrollView = lazy(() =>
  import('../views/PayrollView').then(m => ({ default: m.PayrollView }))
);
const TaxFormsView = lazy(() =>
  import('../views/TaxFormsView').then(m => ({ default: m.TaxFormsView }))
);
const SalesTrendsView = lazy(() =>
  import('../bi/SalesTrendsView').then(m => ({ default: m.SalesTrendsView }))
);
const KpiScorecardView = lazy(() =>
  import('../bi/SalesTrendsView').then(m => ({ default: m.KpiScorecardView }))
);
const BiDashboard = lazy(() =>
  import('../bi/BiDashboard').then(m => ({ default: m.BiDashboard }))
);
const HealthDashboard = lazy(() =>
  import('../admin/HealthDashboard').then(m => ({ default: m.HealthDashboard }))
);
const SubscriptionManager = lazy(() =>
  import('../admin/SubscriptionManager').then(m => ({ default: m.SubscriptionManager }))
);
const VehicleManagement = lazy(() =>
  import('../delivery/VehicleManagement').then(m => ({ default: m.VehicleManagement }))
);
const DriverManagement = lazy(() =>
  import('../delivery/VehicleManagement').then(m => ({ default: m.DriverManagement }))
);
const DeliveryScheduling = lazy(() =>
  import('../delivery/DeliveryScheduling').then(m => ({ default: m.DeliveryScheduling }))
);
const DeliveryNotesView = lazy(() =>
  import('../delivery/DeliveryNotesView').then(m => ({ default: m.DeliveryNotesView }))
);
const SalesOrdersView = lazy(() =>
  import('../views/SalesOrdersView').then(m => ({ default: m.SalesOrdersView }))
);
const WorkOrdersView = lazy(() =>
  import('../views/WorkOrdersView').then(m => ({ default: m.WorkOrdersView }))
);
const LeaveManagementView = lazy(() =>
  import('../payroll/LeaveManagementView').then(m => ({ default: m.LeaveManagementView }))
);
const ConsentManagement = lazy(() =>
  import('../communications/ConsentManagement').then(m => ({ default: m.ConsentManagement }))
);
const InboxView = lazy(() =>
  import('../communications/InboxView').then(m => ({ default: m.InboxView }))
);
const DeductionRulesView = lazy(() =>
  import('../payroll/DeductionRulesView').then(m => ({ default: m.DeductionRulesView }))
);
const SalaryAdvanceModal = lazy(() =>
  import('../payroll/SalaryAdvanceModal').then(m => ({ default: m.SalaryAdvanceModal }))
);
const FinanceControlsView = lazy(() =>
  import('../views/FinanceControlsView').then(m => ({ default: m.FinanceControlsView }))
);
const AiAgentView = lazy(() =>
  import('../views/AiAgentView').then(m => ({ default: m.AiAgentView }))
);
const SettingsView = lazy(() =>
  import('../views/SettingsView').then(m => ({ default: m.SettingsView }))
);
const AccessControlView = lazy(() =>
  import('../views/AccessControlView').then(m => ({ default: m.AccessControlView }))
);
const FixedAssetsView = lazy(() =>
  import('../views/FixedAssetsView').then(m => ({ default: m.FixedAssetsView }))
);
const InventoryOperationsView = lazy(() =>
  import('../views/InventoryOperationsView').then(m => ({ default: m.InventoryOperationsView }))
);
const LotsView = lazy(() =>
  import('../views/LotsView').then(m => ({ default: m.LotsView }))
);
const ProductionScheduleView = lazy(() =>
  import('../views/ProductionScheduleView').then(m => ({ default: m.ProductionScheduleView }))
);
const TaxCodesView = lazy(() =>
  import('../views/TaxCodesView').then(m => ({ default: m.TaxCodesView }))
);
const QuotesView = lazy(() =>
  import('../views/QuotesView').then(m => ({ default: m.QuotesView }))
);
const ComplianceView = lazy(() =>
  import('../views/ComplianceView').then(m => ({ default: m.ComplianceView }))
);

// Lazy-loaded global modals and PDF preview renderer so initial bundle stays compact
// and @react-pdf/renderer is fetched only when a document preview is opened.
const CommandPalette = lazy(() =>
  import('../modals/CommandPalette').then(m => ({ default: m.CommandPalette }))
);
const NewInvoiceModal = lazy(() =>
  import('../modals/NewInvoiceModal').then(m => ({ default: m.NewInvoiceModal }))
);
const ReceivePaymentModal = lazy(() =>
  import('../modals/ReceivePaymentModal').then(m => ({ default: m.ReceivePaymentModal }))
);
const EnterBillModal = lazy(() =>
  import('../modals/EnterBillModal').then(m => ({ default: m.EnterBillModal }))
);
const WriteCheckModal = lazy(() =>
  import('../modals/WriteCheckModal').then(m => ({ default: m.WriteCheckModal }))
);
const JournalEntryModal = lazy(() =>
  import('../modals/JournalEntryModal').then(m => ({ default: m.JournalEntryModal }))
);
const NewCustomerModal = lazy(() =>
  import('../modals/NewCustomerModal').then(m => ({ default: m.NewCustomerModal }))
);
const NewVendorModal = lazy(() =>
  import('../modals/NewVendorModal').then(m => ({ default: m.NewVendorModal }))
);
const NewItemModal = lazy(() =>
  import('../modals/NewItemModal').then(m => ({ default: m.NewItemModal }))
);
const NewEmployeeModal = lazy(() =>
  import('../modals/NewEmployeeModal').then(m => ({ default: m.NewEmployeeModal }))
);
const AiDocumentOcrModal = lazy(() =>
  import('../modals/AiDocumentOcrModal').then(m => ({ default: m.AiDocumentOcrModal }))
);
const PayBillsModal = lazy(() =>
  import('../modals/PayBillsModal').then(m => ({ default: m.PayBillsModal }))
);
const IifImportModal = lazy(() =>
  import('../modals/IifImportModal').then(m => ({ default: m.IifImportModal }))
);
const CustomerStatementModal = lazy(() =>
  import('../modals/CustomerStatementModal').then(m => ({ default: m.CustomerStatementModal }))
);
const PrimeDocumentPreviewModal = lazy(() =>
  import('../modals/PrimeDocumentPreviewModal').then(m => ({ default: m.PrimeDocumentPreviewModal }))
);
const PreviewModal = lazy(() =>
  import('../../pdf/PreviewModal').then(m => ({ default: m.PreviewModal }))
);
const PosModal = lazy(() =>
  import('../modals/PosModal').then(m => ({ default: m.PosModal }))
);
const TransactionSuccessModal = lazy(() =>
  import('../modals/TransactionSuccessModal').then(m => ({ default: m.TransactionSuccessModal }))
);

const ViewLoadingFallback: React.FC = () => (
  <div className="p-6 sm:p-8" role="status" aria-busy="true" aria-label="Loading workspace module">
    <div className="flex items-center gap-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
      <Loader2 className="h-4 w-4 animate-spin text-brand-600 dark:text-brand-400" />
      <span>Loading workspace module…</span>
    </div>
    <div className="mt-5 space-y-4">
      <div className="skeleton h-9 w-72 max-w-full" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="skeleton h-36 rounded-2xl" />
        <div className="skeleton h-36 rounded-2xl" />
        <div className="skeleton h-36 rounded-2xl" />
      </div>
      <div className="skeleton h-56 w-full rounded-2xl" />
    </div>
  </div>
);

const ModalLoadingFallback: React.FC<{ label: string; onDismiss: () => void }> = ({ label, onDismiss }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={`Loading ${label}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-xs"
      onClick={onDismiss}
    >
      <div
        className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm font-medium text-slate-700 shadow-pop dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
        onClick={e => e.stopPropagation()}
      >
        <Loader2 className="h-4 w-4 animate-spin text-brand-600 dark:text-brand-400" />
        <span>Loading {label}…</span>
        <button
          type="button"
          onClick={onDismiss}
          className="ml-2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          aria-label={`Cancel loading ${label}`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

class ModalErrorBoundary extends React.Component<
  { label: string; onDismiss: () => void; children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label={`${this.props.label} failed to load`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-pop dark:border-rose-500/30 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
              <div className="space-y-1.5">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Could not open {this.props.label}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {this.state.error.message || 'An unexpected loading error occurred.'}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  this.setState({ error: null });
                  this.props.onDismiss();
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const LazyModalSlot: React.FC<{
  open: boolean;
  label: string;
  onDismiss: () => void;
  children: React.ReactNode;
}> = ({ open, label, onDismiss, children }) => {
  if (!open) return null;
  return (
    <ModalErrorBoundary label={label} onDismiss={onDismiss}>
      <Suspense fallback={<ModalLoadingFallback label={label} onDismiss={onDismiss} />}>
        {children}
      </Suspense>
    </ModalErrorBoundary>
  );
};

const AccessDeniedView: React.FC<{ viewId: string; onHome: () => void }> = ({ viewId, onHome }) => {
  const required = VIEW_REQUIRED_PERMISSION[viewId];
  const label = viewId.replace(/-/g, ' ');
  return (
    <div className="p-6 sm:p-8">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-pop dark:border-white/10 dark:bg-slate-900">
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-amber-300 to-slate-300" />
        <div className="space-y-4 p-7">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              You do not have access to this module
            </h1>
            <p className="text-body leading-relaxed text-slate-500 dark:text-slate-400">
              The <strong className="text-slate-700 dark:text-slate-300">{label}</strong> module
              {required ? (
                <>
                  {' '}requires the{' '}
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-2xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {required}
                  </span>{' '}
                  permission
                </>
              ) : null}
              , which your role does not hold. Ask an administrator to grant it, or return to the
              workflow overview.
            </p>
          </div>
          <button type="button" onClick={onHome} className="btn btn-primary w-full">
            Back to Flow Navigator
          </button>
        </div>
      </div>
    </div>
  );
};

const AppContent: React.FC = () => {
  const { activeCompany, permissions } = useAuth();
  const isOnline = useOnlineStatus();
  const {
    currentView,
    setCurrentView,
    companyProfile,
    updateCompanyProfile,
    activeShortcutNotice,
    dismissShortcutNotice,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isNewInvoiceOpen,
    setIsNewInvoiceOpen,
    isReceivePaymentOpen,
    setIsReceivePaymentOpen,
    isEnterBillOpen,
    setIsEnterBillOpen,
    isWriteCheckOpen,
    setIsWriteCheckOpen,
    isJournalEntryOpen,
    setIsJournalEntryOpen,
    isNewCustomerOpen,
    setIsNewCustomerOpen,
    isNewVendorOpen,
    setIsNewVendorOpen,
    isNewItemOpen,
    setIsNewItemOpen,
    isNewEmployeeOpen,
    setIsNewEmployeeOpen,
    isOcrScannerOpen,
    setIsOcrScannerOpen,
    isPayBillsOpen,
    setIsPayBillsOpen,
    isIifImportOpen,
    setIsIifImportOpen,
    isStatementOpen,
    setIsStatementOpen,
    isPosModalOpen,
    setIsPosModalOpen,
    previewDocument,
    closeDocumentPreview,
    primePreview,
    closePrimePreview,
    transactionSuccess,
    closeTransactionSuccess,
  } = useAccounting();
  const [routeHydrated, setRouteHydrated] = React.useState(false);

  useEffect(() => {
    if (!activeCompany) return;
    if (
      companyProfile.name !== activeCompany.name ||
      companyProfile.currentUserRole !== activeCompany.role
    ) {
      updateCompanyProfile({
        name: activeCompany.name,
        currentUserRole: activeCompany.role,
      });
    }
  }, [activeCompany, companyProfile.name, companyProfile.currentUserRole, updateCompanyProfile]);

  useEffect(() => {
    const applyLocation = () => {
      const parsed = parseWorkspaceLocation(window.location);
      if (parsed) {
        setCurrentView(parsed.view as any);
        dispatchRecordDeepLink(parsed);
      }
    };

    applyLocation();
    setRouteHydrated(true);
    window.addEventListener('hashchange', applyLocation);
    window.addEventListener('popstate', applyLocation);
    return () => {
      window.removeEventListener('hashchange', applyLocation);
      window.removeEventListener('popstate', applyLocation);
    };
  }, [setCurrentView]);

  useEffect(() => {
    if (!routeHydrated) return;
    const parsed = parseWorkspaceLocation(window.location);
    const keepRecord = parsed && parsed.view === currentView ? parsed.recordRef : null;
    const nextHash = buildWorkspaceHash(currentView, keepRecord);
    if (!window.location.hash) {
      window.history.replaceState(null, '', nextHash);
    } else if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  }, [currentView, routeHydrated]);

  const renderActiveView = () => {
    switch (currentView) {
      case 'workflow':
        return <HomeWorkflowView />;
      case 'dashboard':
        return <DashboardView />;
      case 'invoices':
        return <InvoicesView />;
      case 'quotes':
        return <QuotesView />;
      case 'customers':
        return <CustomersView />;
      case 'bills':
        return <BillsView />;
      case 'vendors':
        return <VendorsView />;
      case 'banking':
        return <BankingRegisterView />;
      case 'fixed-assets':
        return <FixedAssetsView />;
      case 'reconciliation':
        return <BankReconciliationView />;
      case 'inventory':
        return <InventoryView />;
      case 'inventory-operations':
        return <InventoryOperationsView />;
      case 'lots':
        return <LotsView />;
      case 'estimates':
        return <QuotesView />;
      case 'quick-print':
        return <QuickPrintView />;
      case 'examinations':
        return <ExaminationView />;
      case 'production-schedule':
        return <ProductionScheduleView />;
      case 'contracts':
        return <PrintingContractsView />;
      case 'payroll':
        return <PayrollView />;
      case 'tax-forms':
        return <TaxFormsView />;
      case 'tax-codes':
        return <TaxCodesView />;
      case 'customer-statement':
      case 'vendor-1099-summary':
        return <ComplianceView />;
      case 'accounts':
        return <ChartOfAccountsView />;
      case 'reports':
        return <ReportsView />;
      case 'finance-controls':
        return <FinanceControlsView />;
      case 'ai-agent':
        return <AiAgentView />;
      case 'settings':
        return <SettingsView />;
      case 'access-control':
        return <AccessControlView />;
      case 'documents':
        return <AllDocumentsView />;
      case 'smart-operations':
        return <SmartOperationsView />;
      case 'sales-trends':
        return <SalesTrendsView />;
      case 'kpi-scorecard':
        return <KpiScorecardView />;
      case 'bi-dashboard':
        return <BiDashboard />;
      case 'health':
        return <HealthDashboard />;
      case 'system-admin':
        return <SubscriptionManager />;
      case 'delivery-notes':
        return <DeliveryNotesView />;
      case 'sales-orders':
        return <SalesOrdersView />;
      case 'work-orders':
        return <WorkOrdersView />;
      case 'leave-management':
        return <LeaveManagementView />;
      case 'delivery-fleet':
        return (
          <div className="space-y-6 p-6">
            <DeliveryScheduling />
            <VehicleManagement />
            <DriverManagement />
          </div>
        );
      case 'consent-management':
        return <ConsentManagement />;
      case 'communications-inbox':
        return <InboxView />;
      case 'deduction-rules':
        return <DeductionRulesView />;
      case 'salary-advances':
        return <SalaryAdvanceModal onClose={() => setCurrentView('payroll')} />;
      default:
        return <HomeWorkflowView />;
    }
  };

  return (
    <div
      className={`theme-${companyProfile.theme} app-root flex h-screen flex-col overflow-hidden font-sans text-slate-900 transition-colors dark:text-slate-100`}
    >
      <a href="#main-workspace" className="skip-link">
        Skip to main content
      </a>

      <AppHeader />

      <div className="flex-1 flex overflow-hidden min-h-0">
        <SidebarNavigator />

        <main id="main-workspace" tabIndex={-1} className="app-canvas flex-1 overflow-y-auto focus:outline-none print:overflow-visible">
          {!isOnline && (
            <div
              role="status"
              aria-live="polite"
              className="no-print mx-4 mt-3 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
            >
              <WifiOff className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
              <span>
                <strong>Offline — online-only mode.</strong> Financial, inventory, payroll, and settings changes require an active server connection and are not queued in the background. Leave open forms intact, reconnect, and retry.
              </span>
            </div>
          )}
          <Suspense fallback={<ViewLoadingFallback />}>
            {canAccessView(currentView, permissions) ? (
              renderActiveView()
            ) : (
              <AccessDeniedView viewId={currentView} onHome={() => setCurrentView('workflow')} />
            )}
          </Suspense>
        </main>
      </div>

      <StatusBar />

      {activeShortcutNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`animate-toast-enter no-print fixed right-4 bottom-11 z-50 flex max-w-sm items-center gap-3 rounded-xl border py-3 pr-2.5 pl-3.5 text-body font-medium shadow-pop backdrop-blur-md ${
            activeShortcutNotice.tone === 'error'
              ? 'border-rose-500/30 bg-rose-600 text-white'
              : activeShortcutNotice.tone === 'warning'
              ? 'border-amber-400/40 bg-amber-400 text-amber-950'
              : activeShortcutNotice.tone === 'info'
              ? 'border-brand-500/40 bg-brand-600 text-white'
              : 'border-slate-200/80 bg-white text-slate-800 dark:border-white/10 dark:bg-slate-900 dark:text-slate-100'
          }`}
        >
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              activeShortcutNotice.tone === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-500/15'
                : 'bg-white/15'
            }`}
            aria-hidden="true"
          >
            {activeShortcutNotice.tone === 'error' ? (
              <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
            ) : activeShortcutNotice.tone === 'warning' ? (
              <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
            ) : activeShortcutNotice.tone === 'info' ? (
              <Info className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.75} />
            )}
          </span>
          <span className="min-w-0 flex-1 leading-snug">{activeShortcutNotice.text}</span>
          <button
            type="button"
            onClick={dismissShortcutNotice}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/10 dark:hover:bg-white/10"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      <LazyModalSlot open={isCommandPaletteOpen} label="Command Palette" onDismiss={() => setIsCommandPaletteOpen(false)}>
        <CommandPalette />
      </LazyModalSlot>
      <LazyModalSlot open={isNewInvoiceOpen} label="New Invoice" onDismiss={() => setIsNewInvoiceOpen(false)}>
        <NewInvoiceModal />
      </LazyModalSlot>
      <LazyModalSlot open={isReceivePaymentOpen} label="Receive Payment" onDismiss={() => setIsReceivePaymentOpen(false)}>
        <ReceivePaymentModal />
      </LazyModalSlot>
      <LazyModalSlot open={isEnterBillOpen} label="Enter Bill" onDismiss={() => setIsEnterBillOpen(false)}>
        <EnterBillModal />
      </LazyModalSlot>
      <LazyModalSlot open={isWriteCheckOpen} label="Write Check" onDismiss={() => setIsWriteCheckOpen(false)}>
        <WriteCheckModal />
      </LazyModalSlot>
      <LazyModalSlot open={isJournalEntryOpen} label="Journal Entry" onDismiss={() => setIsJournalEntryOpen(false)}>
        <JournalEntryModal />
      </LazyModalSlot>
      <LazyModalSlot open={isNewCustomerOpen} label="New Customer" onDismiss={() => setIsNewCustomerOpen(false)}>
        <NewCustomerModal />
      </LazyModalSlot>
      <LazyModalSlot open={isNewVendorOpen} label="New Vendor" onDismiss={() => setIsNewVendorOpen(false)}>
        <NewVendorModal />
      </LazyModalSlot>
      <LazyModalSlot open={isNewItemOpen} label="New Inventory Item" onDismiss={() => setIsNewItemOpen(false)}>
        <NewItemModal />
      </LazyModalSlot>
      <LazyModalSlot open={isNewEmployeeOpen} label="New Employee" onDismiss={() => setIsNewEmployeeOpen(false)}>
        <NewEmployeeModal />
      </LazyModalSlot>
      <LazyModalSlot open={isOcrScannerOpen} label="AI Document OCR" onDismiss={() => setIsOcrScannerOpen(false)}>
        <AiDocumentOcrModal />
      </LazyModalSlot>
      <LazyModalSlot open={isPayBillsOpen} label="Pay Bills" onDismiss={() => setIsPayBillsOpen(false)}>
        <PayBillsModal />
      </LazyModalSlot>
      <LazyModalSlot open={isIifImportOpen} label="IIF Import" onDismiss={() => setIsIifImportOpen(false)}>
        <IifImportModal />
      </LazyModalSlot>
      <LazyModalSlot open={isStatementOpen} label="Customer Statement" onDismiss={() => setIsStatementOpen(false)}>
        <CustomerStatementModal />
      </LazyModalSlot>
      <LazyModalSlot open={Boolean(previewDocument)} label="Document Preview" onDismiss={closeDocumentPreview}>
        <PrimeDocumentPreviewModal />
      </LazyModalSlot>
      <LazyModalSlot open={Boolean(primePreview)} label="PDF Document Preview" onDismiss={closePrimePreview}>
        <PreviewModal
          isOpen={!!primePreview}
          onClose={closePrimePreview}
          type={primePreview?.type as any}
          data={primePreview?.data ?? null}
          title={primePreview?.title}
        />
      </LazyModalSlot>
      <LazyModalSlot open={isPosModalOpen} label="Point of Sale Terminal" onDismiss={() => setIsPosModalOpen(false)}>
        <PosModal />
      </LazyModalSlot>
      <LazyModalSlot open={Boolean(transactionSuccess)} label="Transaction Confirmation" onDismiss={closeTransactionSuccess}>
        <TransactionSuccessModal payload={transactionSuccess} onClose={closeTransactionSuccess} />
      </LazyModalSlot>
    </div>
  );
};

export const AuthenticatedShell: React.FC = () => (
  <AccountingProvider>
    <AppContent />
  </AccountingProvider>
);

export default AuthenticatedShell;
