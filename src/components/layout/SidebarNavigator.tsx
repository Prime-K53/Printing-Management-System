import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAccounting } from '../../context/AccountingContext';
import { useAuth } from '../../context/AuthContext';
import { STOCKED_ITEM_TYPES } from '../../types/accounting';
import { canAccessView } from '../../config/viewPermissions';
import {
  GitMerge,
  LayoutDashboard,
  LayoutGrid,
  FileText,
  Users,
  Building2,
  Receipt,
  Landmark,
  Archive,
  Scale,
  Package,
  BadgeDollarSign,
  FileCheck2,
  Percent,
  BookOpen,
  BarChart3,
  Sparkles,
  Settings,
  ShieldCheck,
  Printer,
  FileSpreadsheet,
  Calculator,
  FolderOpen,
  ClipboardCheck,
  Zap,
  TrendingUp,
  Truck,
  Wrench,
  Calendar,
  Activity,
  Megaphone,
  ChevronDown,
  Search,
  Plus,
  Coins,
  Scale as ScaleIcon,
  X,
} from 'lucide-react';

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  count?: string | number;
  countTone?: string;
}

interface NavGroup {
  groupTitle: string;
  items: NavItem[];
}

export const SidebarNavigator: React.FC = () => {
  const {
    currentView,
    setCurrentView,
    invoices,
    bills,
    inventoryItems,
    quickPrintJobs,
    examPapers,
    printingContracts,
    companyProfile,
    setIsNewInvoiceOpen,
    setIsReceivePaymentOpen,
    setIsEnterBillOpen,
    setIsWriteCheckOpen,
    setIsPosModalOpen,
    isSidebarCollapsed,
    isMobileDrawerOpen,
    setIsMobileDrawerOpen,
    activeFinancialYear,
    activeFinancialYearId,
  } = useAccounting();
  const { activeCompany, permissions } = useAuth();
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);
  const quickMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isQuickMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (quickMenuRef.current && !quickMenuRef.current.contains(e.target as Node)) {
        setIsQuickMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsQuickMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [isQuickMenuOpen]);

  // Financial period shown in the sidebar footer, derived from the same
  // company profile the settings screen maintains (no second source of truth).
  const fiscalStartMonth = companyProfile.fiscalYearStartMonth || 1;
  const fiscalNow = new Date();
  const fiscalStartYear =
    fiscalNow.getMonth() + 1 < fiscalStartMonth ? fiscalNow.getFullYear() - 1 : fiscalNow.getFullYear();
  const fiscalMonthName = new Intl.DateTimeFormat('en', { month: 'long' }).format(
    new Date(2020, fiscalStartMonth - 1, 1)
  );
  const companyName = activeCompany?.name?.trim() || 'Company';

  const drawerRef = useRef<HTMLElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  const [filter, setFilter] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  // Accessible drawer behaviour: focus moves into the dialog, Tab is trapped,
  // background scrolling is locked, and focus returns to the header trigger.
  useEffect(() => {
    if (!isMobileDrawerOpen) return;

    // Prefer the header toggle: programmatic opens leave focus elsewhere, and
    // focus must land back on the control that owns the drawer.
    const opener = document.querySelector<HTMLElement>('[data-header-nav-toggle]');
    restoreFocusRef.current =
      opener ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => drawerCloseRef.current?.focus(), 30);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const root = drawerRef.current;
      if (!root) return;

      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter(element => element.getClientRects().length > 0);

      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      const restoreTarget = restoreFocusRef.current;
      if (restoreTarget && document.body.contains(restoreTarget)) {
        window.setTimeout(() => restoreTarget.focus(), 0);
      }
    };
  }, [isMobileDrawerOpen]);

  const openInvoicesCount = invoices.filter(i => i.status !== 'paid').length;
  const openBillsCount = bills.filter(b => b.status === 'open').length;
  const lowStockCount = inventoryItems.filter(
    i => STOCKED_ITEM_TYPES.includes(i.type) && i.onHand <= i.reorderPoint
  ).length;
  const readyExamsCount = examPapers.filter(p => p.status === 'completed').length;
  const activeContractsCount = printingContracts.filter(c => c.status === 'active').length;

  const navGroups: NavGroup[] = [
    {
      groupTitle: 'Workflow & Insights',
      items: [
        { id: 'workflow', label: 'Flow Navigator', icon: GitMerge },
        { id: 'dashboard', label: 'Executive Dashboard', icon: LayoutDashboard },
        { id: 'documents', label: 'All Documents', icon: FolderOpen },
      ],
    },
    {
      groupTitle: 'Customers & Sales',
      items: [
        {
          id: 'invoices',
          label: 'Invoices & A/R',
          icon: FileText,
          count: openInvoicesCount > 0 ? openInvoicesCount : undefined,
          countTone: 'text-blue-600 dark:text-blue-400',
        },
        { id: 'customers', label: 'Customer Center', icon: Users },
        { id: 'quotes', label: 'Quotations', icon: FileText },
        { id: 'sales-orders', label: 'Sales Orders', icon: FileText },
        { id: 'customer-statement', label: 'Customer Statements', icon: FileText },
        { id: 'smart-operations', label: 'Smart Operations', icon: Zap },
      ],
    },
    {
      groupTitle: 'Vendors & Expenses',
      items: [
        {
          id: 'bills',
          label: 'Bills & A/P',
          icon: Receipt,
          count: openBillsCount > 0 ? openBillsCount : undefined,
          countTone: 'text-amber-600 dark:text-amber-400',
        },
        { id: 'vendors', label: 'Vendor Center', icon: Building2 },
      ],
    },
    {
      groupTitle: 'Banking & Ledger',
      items: [
        { id: 'banking', label: 'Check Register', icon: Landmark },
        { id: 'reconciliation', label: 'Bank Reconciliation', icon: Scale },
        { id: 'fixed-assets', label: 'Fixed Assets', icon: Archive },
        { id: 'accounts', label: 'Chart of Accounts', icon: BookOpen },
      ],
    },
    {
      groupTitle: 'Printing Operations & Contracts',
      items: [
        {
          id: 'quick-print',
          label: 'Quick Photocopy & Print',
          icon: Calculator,
          count: quickPrintJobs.length > 0 ? quickPrintJobs.length : undefined,
          countTone: 'text-blue-600 dark:text-blue-400',
        },
        {
          id: 'production-schedule',
          label: 'Production Schedule',
          icon: LayoutGrid,
        },
        { id: 'work-orders', label: 'Work Orders', icon: Wrench },
        {
          id: 'examinations',
          label: 'Examination Module',
          icon: Printer,
          count: readyExamsCount > 0 ? `${readyExamsCount} ready` : undefined,
          countTone: 'text-emerald-600 dark:text-emerald-400',
        },
        {
          id: 'contracts',
          label: 'Printing Contracts',
          icon: FileSpreadsheet,
          count: activeContractsCount > 0 ? activeContractsCount : undefined,
          countTone: 'text-indigo-600 dark:text-indigo-400',
        },
        {
          id: 'inventory',
          label: 'Inventory & BOM Catalog',
          icon: Package,
          count: lowStockCount > 0 ? `${lowStockCount} low` : undefined,
          countTone: 'text-rose-600 dark:text-rose-400',
        },
        {
          id: 'inventory-operations',
          label: 'Inventory Operations',
          icon: Package,
        },
      ],
    },
    {
      groupTitle: 'Payroll & Compliance',
      items: [
        { id: 'payroll', label: 'Payroll Center', icon: BadgeDollarSign },
        { id: 'leave-management', label: 'Leave & Absences', icon: Calendar },
        { id: 'salary-advances', label: 'Salary Advances', icon: BadgeDollarSign },
        { id: 'deduction-rules', label: 'Deduction Rules', icon: FileCheck2 },
        { id: 'tax-forms', label: 'Tax Forms (PAYE / P45)', icon: FileCheck2 },
        { id: 'vendor-1099-summary', label: 'Vendor 1099 Summary', icon: FileText },
        { id: 'tax-codes', label: 'Tax Codes & Rates', icon: Percent },
        { id: 'consent-management', label: 'Consent Management', icon: ShieldCheck },
        { id: 'communications-inbox', label: 'Communications Inbox', icon: Megaphone },
      ],
    },
    {
      groupTitle: 'Analytics & Administration',
      items: [
        { id: 'reports', label: 'Financial Reports', icon: BarChart3 },
        { id: 'bi-dashboard', label: 'BI Dashboard', icon: BarChart3 },
        { id: 'sales-trends', label: 'Sales Trends', icon: TrendingUp },
        { id: 'kpi-scorecard', label: 'KPI Scorecard', icon: BarChart3 },
        { id: 'finance-controls', label: 'Finance Controls', icon: ClipboardCheck },
        { id: 'delivery-notes', label: 'Delivery Notes (POD)', icon: Truck },
        { id: 'delivery-fleet', label: 'Delivery & Fleet', icon: Truck },
        { id: 'health', label: 'System Health', icon: Activity },
        { id: 'system-admin', label: 'System Administration', icon: Settings },
        { id: 'ai-agent', label: 'AI Assistant', icon: Sparkles },
        { id: 'access-control', label: 'Users & Multi-Company', icon: ShieldCheck },
        { id: 'settings', label: 'Master Settings Centre', icon: Settings },
      ],
    },
  ];

  // Only surface modules the signed-in role can actually open. The route guard in
  // App.tsx is the backstop; this keeps the navigation coherent with it.
  const visibleNavGroups: NavGroup[] = navGroups
    .map(group => ({
      ...group,
      items: group.items.filter(item => canAccessView(item.id, permissions)),
    }))
    .filter(group => group.items.length > 0);

  const query = filter.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    if (!query) return visibleNavGroups;
    return visibleNavGroups
      .map(group => ({
        ...group,
        items: group.items.filter(item => item.label.toLowerCase().includes(query)),
      }))
      .filter(group => group.items.length > 0);
  }, [visibleNavGroups, query]);

  const allCollapsed =
    filteredGroups.length > 0 && filteredGroups.every(group => collapsedGroups.has(group.groupTitle));

  const toggleGroup = (title: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };

  const toggleAll = () => {
    setCollapsedGroups(prev => {
      if (filteredGroups.every(group => prev.has(group.groupTitle))) {
        const next = new Set(prev);
        filteredGroups.forEach(group => next.delete(group.groupTitle));
        return next;
      }
      const next = new Set(prev);
      filteredGroups.forEach(group => next.add(group.groupTitle));
      return next;
    });
  };

  const handleNavClick = (id: string) => {
    setCurrentView(id);
    setIsMobileDrawerOpen(false);
  };

  const sidebarQuickItems = [
    { label: 'Point of Sale', icon: Coins, tone: 'text-brand-600 dark:text-brand-400', action: () => setIsPosModalOpen(true) },
    { label: 'New Invoice', icon: FileSpreadsheet, tone: 'text-amber-600 dark:text-amber-400', action: () => setIsNewInvoiceOpen(true) },
    { label: 'Receive Payment', icon: Receipt, tone: 'text-emerald-600 dark:text-emerald-400', action: () => setIsReceivePaymentOpen(true) },
    { label: 'Enter Bill', icon: FileText, tone: 'text-rose-600 dark:text-rose-400', action: () => setIsEnterBillOpen(true) },
    { label: 'Write Check', icon: Landmark, tone: 'text-sky-600 dark:text-sky-400', action: () => setIsWriteCheckOpen(true) },
    { label: 'Bank Reconcile', icon: ScaleIcon, tone: 'text-brand-600 dark:text-brand-400', action: () => setCurrentView('reconciliation') },
  ];

  const sidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col">
      {/* PrimeERP Gold Quick Action pill */}
      <div ref={quickMenuRef} className={`sidebar-quick-wrap ${collapsed ? 'is-collapsed' : ''}`}>
        <button
          type="button"
          onClick={() => setIsQuickMenuOpen(v => !v)}
          aria-expanded={isQuickMenuOpen}
          aria-haspopup="menu"
          title={collapsed ? 'Quick Action' : undefined}
          className={`sidebar-quick-btn ${collapsed ? 'is-collapsed' : ''}`}
        >
          <Plus
            className={`h-4 w-4 shrink-0 transition-transform duration-200 ${isQuickMenuOpen ? 'rotate-45' : ''}`}
            aria-hidden="true"
          />
          {!collapsed && <span>Quick Action</span>}
        </button>

        {isQuickMenuOpen && (
          <div role="menu" aria-label="Quick Actions" className="sidebar-quick-menu">
            <div className="sidebar-quick-accent" aria-hidden="true" />
            <div className="sidebar-quick-heading">Quick Actions</div>
            <div className="sidebar-quick-list">
              {sidebarQuickItems.map(item => {
                const QIcon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    className="sidebar-quick-item"
                    onClick={() => {
                      item.action();
                      setIsQuickMenuOpen(false);
                      setIsMobileDrawerOpen(false);
                    }}
                  >
                    <QIcon className={`h-4 w-4 shrink-0 ${item.tone}`} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3" aria-label="Workspace navigation">
        {filteredGroups.map(group => {
          const isGroupCollapsed = !collapsed && collapsedGroups.has(group.groupTitle);
          return (
            <div key={group.groupTitle} className="nav-group">
              {!collapsed ? (
                <button
                  type="button"
                  className="nav-group-label"
                  onClick={() => toggleGroup(group.groupTitle)}
                  aria-expanded={!isGroupCollapsed}
                >
                  <span className="truncate">{group.groupTitle}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`nav-group-chevron${isGroupCollapsed ? ' is-collapsed' : ''}`}
                  />
                </button>
              ) : null}

              {!isGroupCollapsed
                ? group.items.map(item => {
                    const Icon = item.icon;
                    const isActive = currentView === item.id;

                    return (
                      <button
                        key={item.id}
                        onClick={() => handleNavClick(item.id)}
                        title={collapsed ? item.label : undefined}
                        aria-current={isActive ? 'page' : undefined}
                        aria-label={item.label}
                        className={`nav-item ${collapsed ? 'nav-item-collapsed' : ''} ${
                          isActive ? 'nav-item-active' : ''
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Icon className="nav-icon" />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </div>

                        {!collapsed && item.count !== undefined && (
                          <span
                            className={`nav-count ${
                              isActive ? 'nav-count-active' : item.countTone || ''
                            }`.trim()}
                          >
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })
                : null}
            </div>
          );
        })}

        {filteredGroups.length === 0 ? (
          <p className="sidebar-empty">
            No modules match “{filter}”.
          </p>
        ) : null}
      </nav>

      {!collapsed && filteredGroups.length > 1 ? (
        <div className="sidebar-foot">
          <button type="button" className="sidebar-foot-btn" onClick={toggleAll}>
            {allCollapsed ? 'Expand all groups' : 'Collapse all groups'}
          </button>
        </div>
      ) : null}

      {!collapsed ? (
        <div
          className="sidebar-company"
          title={
            activeFinancialYear
              ? `${companyName} · ${activeFinancialYear.label} (${activeFinancialYear.startDate} to ${activeFinancialYear.endDate})`
              : `${companyName} · Fiscal year starts ${fiscalMonthName}`
          }
          aria-label={`${companyName}, ${activeFinancialYear ? activeFinancialYear.label : `fiscal year ${fiscalStartYear}`}`}
        >
          <Building2 className="sidebar-company-icon" aria-hidden="true" />
          <span className="sidebar-company-copy">
            <span className="sidebar-company-name">{companyName}</span>
            <span className="sidebar-company-fy">
              {activeFinancialYearId === 'all'
                ? 'All Financial Years'
                : activeFinancialYear
                  ? `Year ${activeFinancialYear.yearNumber} · ${activeFinancialYear.code}`
                  : `FY ${fiscalStartYear}`}
            </span>
          </span>
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        id="app-navigation-sidebar"
        aria-label="Main navigation"
        className={`app-sidebar no-print hidden shrink-0 flex-col overflow-y-auto transition-colors select-none lg:flex ${
          isSidebarCollapsed ? 'w-[56px]' : 'w-[248px]'
        }`}
      >
        {sidebarContent(isSidebarCollapsed)}
      </aside>

      {/* Mobile / Narrow Viewport Slide-Over Drawer */}
      {isMobileDrawerOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm"
            aria-hidden="true"
            onClick={() => setIsMobileDrawerOpen(false)}
          />
          <aside
            ref={drawerRef}
            id="app-navigation-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="app-sidebar animate-pop-enter relative z-10 flex h-full w-[248px] max-w-[80vw] flex-col overflow-y-auto shadow-pop"
          >
            <div className="sidebar-drawer-head">
              <span className="sidebar-drawer-title">
                Navigation
              </span>
              <button
                ref={drawerCloseRef}
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="sidebar-drawer-close"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{sidebarContent(false)}</div>
          </aside>
        </div>
      )}
    </>
  );
};