import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  Archive,
  BadgeDollarSign,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CircleDollarSign,
  ClipboardCheck,
  ClipboardList,
  Cog,
  FileCheck2,
  FileSpreadsheet,
  FolderOpen,
  Gauge,
  GitMerge,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  Megaphone,
  MessageSquareQuote,
  Package,
  Percent,
  Printer,
  Receipt,
  Route,
  Scale,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Wallet,
  Wrench,
  Zap,
  Calculator,
} from 'lucide-react';

/**
 * Single source of truth for sidebar navigation structure.
 *
 * Badges are resolved in the component by `badgeKey` (local counts are the
 * fallback; `/api/navigation/badges` values win when present). `tone` maps to
 * the semantic `.nav-count-*` classes in shell.css — never raw colour classes.
 */
export type NavBadgeTone = 'warning' | 'success' | 'danger';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Search aliases (matched alongside the label). */
  aliases?: string[];
  /** Key into the badges payload / local count map. */
  badgeKey?: string;
  badgeTone?: NavBadgeTone;
  /** How the numeric count is rendered, e.g. "3 low". */
  badgeSuffix?: string;
  /** Spoken suffix for screen readers, e.g. "open invoices". */
  badgeAriaSuffix?: string;
}

export interface SidebarNavGroup {
  groupTitle: string;
  items: SidebarNavItem[];
}

export const SIDEBAR_NAV_GROUPS: SidebarNavGroup[] = [
  {
    groupTitle: 'Workflow & Insights',
    items: [
      { id: 'workflow', label: 'Flow Navigator', icon: GitMerge, aliases: ['process', 'pipeline'] },
      { id: 'dashboard', label: 'Executive Dashboard', icon: LayoutDashboard, aliases: ['home', 'overview'] },
      { id: 'documents', label: 'All Documents', icon: FolderOpen, aliases: ['files', 'library'] },
    ],
  },
  {
    groupTitle: 'Customers & Sales',
    items: [
      {
        id: 'invoices',
        label: 'Invoices & A/R',
        icon: Receipt,
        aliases: ['accounts receivable', 'bill customer', 'sales invoice'],
        badgeKey: 'openInvoices',
        badgeAriaSuffix: 'open invoices',
      },
      { id: 'customers', label: 'Customer Center', icon: Users, aliases: ['clients', 'debtors'] },
      { id: 'quotes', label: 'Quotations', icon: MessageSquareQuote, aliases: ['estimates', 'proposals'] },
      { id: 'sales-orders', label: 'Sales Orders', icon: ShoppingCart, aliases: ['orders', 'SO'] },
      { id: 'delivery-notes', label: 'Delivery Notes (POD)', icon: Truck, aliases: ['proof of delivery', 'POD', 'dispatch notes'] },
      { id: 'delivery-fleet', label: 'Delivery & Fleet', icon: Route, aliases: ['vehicles', 'drivers', 'fleet'] },
      { id: 'customer-statement', label: 'Customer Statements', icon: ScrollText, aliases: ['statements', 'AR statement'] },
      { id: 'smart-operations', label: 'Smart Operations', icon: Zap, aliases: ['till', 'counter', 'POS operations'] },
    ],
  },
  {
    groupTitle: 'Vendors & Expenses',
    items: [
      {
        id: 'bills',
        label: 'Bills & A/P',
        icon: Wallet,
        aliases: ['accounts payable', 'supplier bills'],
        badgeKey: 'openBills',
        badgeTone: 'warning',
        badgeAriaSuffix: 'open bills',
      },
      { id: 'vendors', label: 'Vendor Center', icon: Building2, aliases: ['suppliers', 'creditors'] },
    ],
  },
  {
    groupTitle: 'Banking & Ledger',
    items: [
      { id: 'banking', label: 'Check Register', icon: Landmark, aliases: ['bank account', 'cheques'] },
      { id: 'reconciliation', label: 'Bank Reconciliation', icon: Scale, aliases: ['rec', 'bank rec'] },
      { id: 'fixed-assets', label: 'Fixed Assets', icon: Archive, aliases: ['assets', 'equipment register'] },
      { id: 'accounts', label: 'Chart of Accounts', icon: BookOpen, aliases: ['GL', 'ledger accounts', 'COA'] },
    ],
  },
  {
    groupTitle: 'Printing Operations & Contracts',
    items: [
      {
        id: 'quick-print',
        label: 'Quick Photocopy & Print',
        icon: Calculator,
        aliases: ['photocopy', 'quick print', 'counter printing'],
        badgeKey: 'activeQuickJobs',
        badgeAriaSuffix: 'active print jobs',
      },
      { id: 'production-schedule', label: 'Production Schedule', icon: LayoutGrid, aliases: ['schedule', 'planner'] },
      { id: 'work-orders', label: 'Work Orders', icon: Wrench, aliases: ['jobs', 'production jobs'] },
      {
        id: 'examinations',
        label: 'Examination Module',
        icon: Printer,
        aliases: ['exams', 'exam papers'],
        badgeKey: 'readyExams',
        badgeTone: 'success',
        badgeSuffix: 'ready',
        badgeAriaSuffix: 'exam papers ready',
      },
      {
        id: 'contracts',
        label: 'Printing Contracts',
        icon: FileSpreadsheet,
        aliases: ['contracts', 'retainers'],
        badgeKey: 'activeContracts',
        badgeAriaSuffix: 'active contracts',
      },
      {
        id: 'inventory',
        label: 'Inventory & BOM Catalog',
        icon: Package,
        aliases: ['stock', 'materials', 'catalogue'],
        badgeKey: 'lowStock',
        badgeTone: 'danger',
        badgeSuffix: 'low',
        badgeAriaSuffix: 'items low on stock',
      },
      { id: 'inventory-operations', label: 'Inventory Operations', icon: ArrowLeftRight, aliases: ['stock movements', 'adjustments', 'goods in'] },
    ],
  },
  {
    groupTitle: 'Payroll & Compliance',
    items: [
      { id: 'payroll', label: 'Payroll Center', icon: CircleDollarSign, aliases: ['salaries', 'wages'] },
      { id: 'leave-management', label: 'Leave & Absences', icon: Calendar, aliases: ['leave', 'absence'] },
      { id: 'salary-advances', label: 'Salary Advances', icon: BadgeDollarSign, aliases: ['advances', 'loans'] },
      { id: 'deduction-rules', label: 'Deduction Rules', icon: SlidersHorizontal, aliases: ['deductions', 'rules'] },
      { id: 'tax-forms', label: 'Tax Forms (PAYE / P45)', icon: FileCheck2, aliases: ['PAYE', 'P45', 'tax forms'] },
      { id: 'tax-codes', label: 'Tax Codes & Rates', icon: Percent, aliases: ['tax', 'rates'] },
      { id: 'consent-management', label: 'Consent Management', icon: UserCheck, aliases: ['consent', 'privacy'] },
      { id: 'communications-inbox', label: 'Communications Inbox', icon: Megaphone, aliases: ['messages', 'whatsapp inbox'] },
      {
        id: 'notifications',
        label: 'Notification Centre',
        icon: Bell,
        aliases: ['alerts', 'notifications'],
        badgeKey: 'unreadNotifications',
        badgeTone: 'danger',
        badgeAriaSuffix: 'unread notifications',
      },
    ],
  },
  {
    groupTitle: 'Analytics & Administration',
    items: [
      { id: 'reports', label: 'Financial Reports', icon: BarChart3, aliases: ['reports', 'financial statements'] },
      { id: 'bi-dashboard', label: 'BI Dashboard', icon: Gauge, aliases: ['analytics', 'insights'] },
      { id: 'sales-trends', label: 'Sales Trends', icon: TrendingUp, aliases: ['trends', 'sales analysis'] },
      { id: 'kpi-scorecard', label: 'KPI Scorecard', icon: Target, aliases: ['kpi', 'scorecard'] },
      { id: 'finance-controls', label: 'Finance Controls', icon: ClipboardCheck, aliases: ['controls', 'approvals'] },
      { id: 'system-admin', label: 'System Administration', icon: Cog, aliases: ['admin', 'system'] },
      { id: 'ai-agent', label: 'AI Assistant', icon: Sparkles, aliases: ['AI', 'assistant'] },
      { id: 'access-control', label: 'Users & Multi-Company', icon: ShieldCheck, aliases: ['users', 'roles', 'companies', 'permissions'] },
      { id: 'settings', label: 'Master Settings Centre', icon: Settings, aliases: ['settings', 'configuration', 'preferences'] },
    ],
  },
];

export const SIDEBAR_ITEM_BY_ID: Map<string, SidebarNavItem> = new Map(
  SIDEBAR_NAV_GROUPS.flatMap(group => group.items.map(item => [item.id, item] as const))
);

/** Groups that start collapsed on first run (persisted choice wins after). */
export const SIDEBAR_DEFAULT_COLLAPSED_GROUPS: string[] = [
  'Payroll & Compliance',
  'Analytics & Administration',
];
