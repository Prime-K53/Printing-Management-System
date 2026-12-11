import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAccounting } from '../../context/AccountingContext';
import { useAuth } from '../../context/AuthContext';
import { STOCKED_ITEM_TYPES } from '../../types/accounting';
import { canAccessView } from '../../config/viewPermissions';
import {
  SIDEBAR_DEFAULT_COLLAPSED_GROUPS,
  SIDEBAR_ITEM_BY_ID,
  SIDEBAR_NAV_GROUPS,
  type SidebarNavGroup,
  type SidebarNavItem,
} from '../../config/sidebarNavigation';
import {
  ChevronDown,
  Coins,
  FileSpreadsheet,
  FileText,
  Landmark,
  Plus,
  Receipt,
  Scale,
  Search,
  X,
} from 'lucide-react';

type BadgeCounts = Record<string, number | null | undefined>;

const COLLAPSED_GROUPS_STORAGE_KEY = 'nexus.sidebar.collapsedGroups.v1';
const RECENT_STORAGE_KEY = 'nexus.sidebar.recent.v1';
const RECENT_LIMIT = 5;

function readStoredStringArray(key: string): string[] | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter(v => typeof v === 'string') : null;
  } catch {
    return null;
  }
}

function storeStringArray(key: string, values: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(values));
  } catch {
    // Storage unavailable (private mode / quota) — navigation still works.
  }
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
    setIsNewInvoiceOpen,
    setIsReceivePaymentOpen,
    setIsEnterBillOpen,
    setIsWriteCheckOpen,
    setIsPosModalOpen,
    isSidebarCollapsed,
    isMobileDrawerOpen,
    setIsMobileDrawerOpen,
  } = useAccounting();
  const { permissions } = useAuth();

  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);
  const [quickActiveIndex, setQuickActiveIndex] = useState(0);
  const quickMenuRef = useRef<HTMLDivElement>(null);
  const quickButtonRef = useRef<HTMLButtonElement>(null);
  const quickItemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [filter, setFilter] = useState('');
  const filterInputRef = useRef<HTMLInputElement>(null);
  const navScrollRef = useRef<HTMLElement>(null);

  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => {
    const stored = readStoredStringArray(COLLAPSED_GROUPS_STORAGE_KEY);
    return new Set(stored ?? SIDEBAR_DEFAULT_COLLAPSED_GROUPS);
  });
  const [recentIds, setRecentIds] = useState<string[]>(() => readStoredStringArray(RECENT_STORAGE_KEY) ?? []);
  const [serverBadges, setServerBadges] = useState<BadgeCounts>({});
  const [flyout, setFlyout] = useState<{ title: string; items: SidebarNavItem[]; top: number } | null>(null);

  // ── Quick Action menu: outside-click / Escape close (focus returns to the pill) ──
  useEffect(() => {
    if (!isQuickMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (quickMenuRef.current && !quickMenuRef.current.contains(e.target as Node)) {
        setIsQuickMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsQuickMenuOpen(false);
        quickButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    // Land focus on the first action so keyboard users can arrow through the menu.
    const focusTimer = window.setTimeout(() => quickItemRefs.current[0]?.focus(), 0);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [isQuickMenuOpen]);

  // ── Persist group collapse choices ──────────────────────────────────────────
  useEffect(() => {
    storeStringArray(COLLAPSED_GROUPS_STORAGE_KEY, [...collapsedGroups]);
  }, [collapsedGroups]);

  // ── Recent views (most-recent first, deduped, permission-checked at render) ──
  useEffect(() => {
    if (!SIDEBAR_ITEM_BY_ID.has(currentView)) return;
    setRecentIds(prev => {
      if (prev[0] === currentView) return prev;
      const next = [currentView, ...prev.filter(id => id !== currentView)].slice(0, RECENT_LIMIT);
      storeStringArray(RECENT_STORAGE_KEY, next);
      return next;
    });
  }, [currentView]);

  // ── Server badge counts (local counts remain the fallback) ──────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/navigation/badges', { credentials: 'include' });
        if (!res.ok) return;
        const payload = (await res.json()) as { badges?: BadgeCounts };
        if (!cancelled && payload.badges) setServerBadges(payload.badges);
      } catch {
        // Offline / older server — local counts still render.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentView]);

  // ── "/" focuses the filter when not already typing somewhere ────────────────
  useEffect(() => {
    if (isSidebarCollapsed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      e.preventDefault();
      filterInputRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isSidebarCollapsed]);

  // ── Keep the active item visible when navigation happens elsewhere ─────────
  useEffect(() => {
    if (filter.trim()) return;
    const root = navScrollRef.current;
    if (!root) return;
    try {
      const el = root.querySelector<HTMLElement>(`[data-nav-id="${CSS.escape(currentView)}"]`);
      el?.scrollIntoView({ block: 'nearest' });
    } catch {
      // jsdom / older engines: scrolling the active item is a nicety only.
    }
  }, [currentView, isSidebarCollapsed, filter]);

  const drawerRef = useRef<HTMLElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  // Accessible drawer behaviour: focus moves into the dialog, Tab is trapped,
  // background scrolling is locked, and focus returns to the header trigger.
  useEffect(() => {
    if (!isMobileDrawerOpen) return;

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

  // Local badge fallbacks derived from already-loaded collections.
  const localBadges = useMemo<BadgeCounts>(
    () => ({
      openInvoices: invoices.filter(
        i => !['paid', 'voided', 'cancelled', 'written_off'].includes(i.status as string)
      ).length,
      openBills: bills.filter(b => b.status === 'open').length,
      lowStock: inventoryItems.filter(
        i => STOCKED_ITEM_TYPES.includes(i.type) && i.onHand <= i.reorderPoint
      ).length,
      readyExams: examPapers.filter(p => p.status === 'completed').length,
      activeContracts: printingContracts.filter(c => c.status === 'active').length,
      activeQuickJobs: quickPrintJobs.length,
      unreadNotifications: undefined,
    }),
    [invoices, bills, inventoryItems, examPapers, printingContracts, quickPrintJobs]
  );

  const badgeValueFor = useCallback(
    (item: SidebarNavItem): number | undefined => {
      if (!item.badgeKey) return undefined;
      const fromServer = serverBadges[item.badgeKey];
      if (typeof fromServer === 'number') return fromServer;
      const local = localBadges[item.badgeKey];
      return typeof local === 'number' ? local : undefined;
    },
    [localBadges, serverBadges]
  );

  const visibleNavGroups: SidebarNavGroup[] = useMemo(
    () =>
      SIDEBAR_NAV_GROUPS
        .map(group => ({
          ...group,
          items: group.items.filter(item => canAccessView(item.id, permissions)),
        }))
        .filter(group => group.items.length > 0),
    [permissions]
  );

  const query = filter.trim().toLowerCase();
  const isFiltering = query.length > 0;

  const filteredGroups = useMemo(() => {
    if (!isFiltering) return visibleNavGroups;
    return visibleNavGroups
      .map(group => {
        const groupMatches = group.groupTitle.toLowerCase().includes(query);
        return {
          ...group,
          items: groupMatches
            ? group.items
            : group.items.filter(
                item =>
                  item.label.toLowerCase().includes(query) ||
                  item.aliases?.some(alias => alias.toLowerCase().includes(query))
              ),
        };
      })
      .filter(group => group.items.length > 0);
  }, [visibleNavGroups, isFiltering, query]);

  const recentItems = useMemo(() => {
    if (isFiltering) return [];
    const visible = new Set(visibleNavGroups.flatMap(g => g.items.map(i => i.id)));
    return recentIds
      .filter(id => visible.has(id) && id !== currentView)
      .map(id => SIDEBAR_ITEM_BY_ID.get(id))
      .filter((item): item is SidebarNavItem => Boolean(item))
      .slice(0, RECENT_LIMIT);
  }, [isFiltering, recentIds, visibleNavGroups, currentView]);

  const allCollapsed =
    filteredGroups.length > 0 &&
    !isFiltering &&
    filteredGroups.every(group => collapsedGroups.has(group.groupTitle));

  const toggleGroup = (title: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };

  const toggleAll = () => {
    if (isFiltering) return;
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (filteredGroups.every(group => prev.has(group.groupTitle))) {
        filteredGroups.forEach(group => next.delete(group.groupTitle));
      } else {
        filteredGroups.forEach(group => next.add(group.groupTitle));
      }
      return next;
    });
  };

  const handleNavClick = (id: string) => {
    setCurrentView(id);
    setIsMobileDrawerOpen(false);
    setFlyout(null);
  };

  const sidebarQuickItems = [
    { label: 'Point of Sale', icon: Coins, tone: 'text-brand-600 dark:text-brand-400', action: () => setIsPosModalOpen(true) },
    { label: 'New Invoice', icon: FileSpreadsheet, tone: 'text-amber-600 dark:text-amber-400', action: () => setIsNewInvoiceOpen(true) },
    { label: 'Receive Payment', icon: Receipt, tone: 'text-emerald-600 dark:text-emerald-400', action: () => setIsReceivePaymentOpen(true) },
    { label: 'Enter Bill', icon: FileText, tone: 'text-rose-600 dark:text-rose-400', action: () => setIsEnterBillOpen(true) },
    { label: 'Write Check', icon: Landmark, tone: 'text-sky-600 dark:text-sky-400', action: () => setIsWriteCheckOpen(true) },
    { label: 'Bank Reconcile', icon: Scale, tone: 'text-brand-600 dark:text-brand-400', action: () => setCurrentView('reconciliation') },
  ];

  const onQuickMenuKeyDown = (e: React.KeyboardEvent) => {
    const count = sidebarQuickItems.length;
    const focusAt = (idx: number) => {
      const wrapped = ((idx % count) + count) % count;
      setQuickActiveIndex(wrapped);
      quickItemRefs.current[wrapped]?.focus();
    };
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusAt(quickActiveIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusAt(quickActiveIndex - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusAt(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusAt(count - 1);
    } else if (e.key === 'Tab') {
      setIsQuickMenuOpen(false);
    }
  };

  const openFlyout = (group: SidebarNavGroup, anchor: HTMLElement) => {
    const rect = anchor.getBoundingClientRect();
    const top = Math.max(8, Math.min(rect.top, window.innerHeight - 340));
    setFlyout({ title: group.groupTitle, items: group.items, top });
  };

  const renderNavItem = (item: SidebarNavItem, collapsed: boolean, group?: SidebarNavGroup) => {
    const Icon = item.icon;
    const isActive = currentView === item.id;
    const badge = badgeValueFor(item);
    const hasBadge = badge !== undefined && badge > 0;
    const badgeText = hasBadge
      ? item.badgeSuffix
        ? `${badge} ${item.badgeSuffix}`
        : badge > 99
          ? '99+'
          : String(badge)
      : undefined;
    const ariaLabel = hasBadge
      ? `${item.label}: ${badge} ${item.badgeAriaSuffix ?? item.badgeSuffix ?? 'items'}`
      : item.label;

    return (
      <button
        key={item.id}
        type="button"
        data-nav-id={item.id}
        onClick={() => handleNavClick(item.id)}
        onMouseEnter={e => {
          if (collapsed && group) openFlyout(group, e.currentTarget);
        }}
        onFocus={e => {
          if (collapsed && group) openFlyout(group, e.currentTarget);
        }}
        title={collapsed ? item.label : undefined}
        aria-current={isActive ? 'page' : undefined}
        aria-label={ariaLabel}
        className={`nav-item ${collapsed ? 'nav-item-collapsed' : ''} ${isActive ? 'nav-item-active' : ''}`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative shrink-0">
            <Icon className="nav-icon" />
            {collapsed && hasBadge && <span className="nav-count-dot" aria-hidden="true" />}
          </span>
          {!collapsed && <span className="truncate">{item.label}</span>}
        </div>

        {!collapsed && badgeText && (
          <span
            className={`nav-count ${isActive ? 'nav-count-active' : item.badgeTone ? `nav-count-${item.badgeTone}` : ''}`.trim()}
            aria-hidden="true"
          >
            {badgeText}
          </span>
        )}
      </button>
    );
  };

  const sidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col" onMouseLeave={() => collapsed && setFlyout(null)}>
      {/* PrimeERP Gold Quick Action pill */}
      <div ref={quickMenuRef} className={`sidebar-quick-wrap ${collapsed ? 'is-collapsed' : ''}`}>
        <button
          ref={quickButtonRef}
          type="button"
          onClick={() => {
            setQuickActiveIndex(0);
            setIsQuickMenuOpen(v => !v);
          }}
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
          <div
            role="menu"
            aria-label="Quick Actions"
            className="sidebar-quick-menu"
            onKeyDown={onQuickMenuKeyDown}
          >
            <div className="sidebar-quick-accent" aria-hidden="true" />
            <div className="sidebar-quick-heading">Quick Actions</div>
            <div className="sidebar-quick-list">
              {sidebarQuickItems.map((item, idx) => {
                const QIcon = item.icon;
                return (
                  <button
                    key={item.label}
                    ref={el => {
                      quickItemRefs.current[idx] = el;
                    }}
                    type="button"
                    role="menuitem"
                    tabIndex={idx === quickActiveIndex ? 0 : -1}
                    className="sidebar-quick-item"
                    onMouseEnter={() => setQuickActiveIndex(idx)}
                    onFocus={() => setQuickActiveIndex(idx)}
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

      {/* Module filter (expanded sidebar only; styles in shell.css .sidebar-filter) */}
      {!collapsed && (
        <div className="sidebar-filter">
          <Search className="sidebar-filter-icon" aria-hidden="true" />
          <input
            ref={filterInputRef}
            type="text"
            className="sidebar-filter-input"
            placeholder="Filter modules…  ( / )"
            aria-label="Filter navigation modules"
            value={filter}
            onChange={e => setFilter(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') {
                setFilter('');
                e.currentTarget.blur();
              }
            }}
          />
          {filter && (
            <button
              type="button"
              className="sidebar-filter-clear"
              aria-label="Clear module filter"
              onClick={() => {
                setFilter('');
                filterInputRef.current?.focus();
              }}
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <nav
        ref={navScrollRef}
        className="flex-1 space-y-1 overflow-y-auto px-2 py-3"
        aria-label="Workspace navigation"
      >
        {!collapsed && recentItems.length > 0 && (
          <div className="nav-group">
            <div className="nav-group-label" aria-hidden="true">
              <span className="truncate">Recent</span>
            </div>
            {recentItems.map(item => renderNavItem(item, false))}
          </div>
        )}

        {filteredGroups.map(group => {
          const isGroupCollapsed = !collapsed && !isFiltering && collapsedGroups.has(group.groupTitle);
          return (
            <div key={group.groupTitle} className="nav-group">
              {!collapsed ? (
                <button
                  type="button"
                  className="nav-group-label"
                  onClick={() => !isFiltering && toggleGroup(group.groupTitle)}
                  aria-expanded={!isGroupCollapsed}
                  disabled={isFiltering}
                >
                  <span className="truncate">{group.groupTitle}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`nav-group-chevron${isGroupCollapsed ? ' is-collapsed' : ''}`}
                  />
                </button>
              ) : null}

              {!isGroupCollapsed
                ? group.items.map(item => renderNavItem(item, collapsed, group))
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

      {/* Collapsed-mode group flyout (fixed positioning escapes the scroll clip) */}
      {collapsed && flyout && (
        <div
          className="sidebar-flyout"
          style={{ top: flyout.top }}
          onMouseEnter={() => setFlyout(f => f)}
          onMouseLeave={() => setFlyout(null)}
        >
          <div className="sidebar-flyout-title">{flyout.title}</div>
          {flyout.items.map(item => {
            const FIcon = item.icon;
            const isActive = currentView === item.id;
            const badge = badgeValueFor(item);
            return (
              <button
                key={item.id}
                type="button"
                className={`sidebar-flyout-item ${isActive ? 'is-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNavClick(item.id)}
              >
                <FIcon className="nav-icon" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
                {badge !== undefined && badge > 0 && (
                  <span
                    className={`nav-count ${isActive ? 'nav-count-active' : item.badgeTone ? `nav-count-${item.badgeTone}` : ''}`.trim()}
                  >
                    {item.badgeSuffix ? `${badge} ${item.badgeSuffix}` : badge > 99 ? '99+' : badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {!collapsed && filteredGroups.length > 1 && !isFiltering ? (
        <div className="sidebar-foot">
          <button type="button" className="sidebar-foot-btn" onClick={toggleAll}>
            {allCollapsed ? 'Expand all groups' : 'Collapse all groups'}
          </button>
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
        className={`app-sidebar no-print hidden shrink-0 flex-col overflow-y-auto transition-[width] duration-200 ease-out select-none lg:flex ${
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
