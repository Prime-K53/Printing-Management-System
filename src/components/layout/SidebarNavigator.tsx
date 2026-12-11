import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Check, ChevronRight, ChevronsUpDown, Printer, X } from 'lucide-react';
import { useAccounting } from '../../context/AccountingContext';
import { useAuth } from '../../context/AuthContext';
import { useCompanyIdentity } from '../../hooks/useCompanyIdentity';
import { useNavigationBadges } from '../../hooks/useNavigationBadges';
import { parseWorkspaceLocation, type WorkspaceRouteQuery } from '../../routing/workspaceRoutes';
import {
  getAuthorizedGlobalItems,
  getAuthorizedHubs,
  getHubActionableBadgeCount,
  resolveHubForView,
} from '../../config/navigationConfig';
import { FinancialYearSwitcher } from './header/FinancialYearSwitcher';

export const SidebarNavigator: React.FC = () => {
  const {
    currentView,
    setCurrentView,
    isSidebarCollapsed,
    setIsSidebarCollapsed,
    isMobileDrawerOpen,
    setIsMobileDrawerOpen,
  } = useAccounting();

  const auth = useAuth();
  const permissions = auth.permissions ?? [];
  const activeCompany = auth.activeCompany;
  const companies = auth.companies ?? [];
  const switchCompany = auth.switchCompany;

  const companyIdentity = useCompanyIdentity(activeCompany?.id);
  const badges = useNavigationBadges(currentView);

  const navScrollRef = useRef<HTMLElement>(null);

  const [isFyOpen, setIsFyOpen] = useState(false);
  const [isCompanyMenuOpen, setIsCompanyMenuOpen] = useState(false);
  const companyMenuRef = useRef<HTMLDivElement>(null);

  const currentRouteQuery = useMemo(() => {
    if (typeof window === 'undefined') return undefined;
    const parsed = parseWorkspaceLocation(window.location);
    if (parsed && parsed.view === currentView) return parsed.query;
    return undefined;
  }, [currentView]);

  const activeHubMatch = useMemo(
    () => resolveHubForView(currentView, currentRouteQuery),
    [currentView, currentRouteQuery]
  );

  // Close Company switcher menu on outside click / Escape
  useEffect(() => {
    if (!isCompanyMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (companyMenuRef.current && !companyMenuRef.current.contains(e.target as Node)) {
        setIsCompanyMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCompanyMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [isCompanyMenuOpen]);

  // Keep active item visible inside scrollable nav
  useEffect(() => {
    const root = navScrollRef.current;
    if (!root) return;
    const activeTargetId = activeHubMatch ? activeHubMatch.hub.id : currentView;
    try {
      const el = root.querySelector<HTMLElement>(`[data-nav-id="${CSS.escape(activeTargetId)}"]`);
      el?.scrollIntoView({ block: 'nearest' });
    } catch {
      // jsdom / older engines
    }
  }, [activeHubMatch, currentView, isSidebarCollapsed]);

  // Accessible mobile drawer focus trap & background scroll lock
  const drawerRef = useRef<HTMLElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isMobileDrawerOpen) return;

    const opener = document.querySelector<HTMLElement>('[data-header-nav-toggle]');
    restoreFocusRef.current =
      opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => drawerCloseRef.current?.focus(), 30);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsMobileDrawerOpen(false);
        return;
      }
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
  }, [isMobileDrawerOpen, setIsMobileDrawerOpen]);

  const authorizedGlobals = useMemo(
    () => getAuthorizedGlobalItems(permissions),
    [permissions]
  );

  const authorizedHubs = useMemo(
    () => getAuthorizedHubs(permissions),
    [permissions]
  );

  const handleNavigate = (viewId: string, queryParams?: WorkspaceRouteQuery) => {
    setCurrentView(viewId, queryParams);
    setIsMobileDrawerOpen(false);
  };

  const orgDisplayName =
    companyIdentity.company?.name?.trim() ||
    activeCompany?.name?.trim() ||
    'Prime Printing';
  const canSwitchCompany = companies.length > 1 && typeof switchCompany === 'function';

  const sidebarContent = (collapsed: boolean) => (
    <div className="flex h-full min-h-0 flex-col">
      {/* Prime Printing Brand Identity */}
      <div className={`sidebar-brand-wrap ${collapsed ? 'is-collapsed' : ''}`}>
        <button
          type="button"
          onClick={() => handleNavigate('workflow')}
          title={collapsed ? 'Prime Printing — Flow Navigator' : 'Go to Flow Navigator'}
          aria-label="Prime Printing Home"
          className={`sidebar-brand-btn ${collapsed ? 'is-collapsed' : ''}`}
        >
          <span className="sidebar-brand-emblem" aria-hidden="true">
            <Printer className="h-4 w-4" strokeWidth={2} />
          </span>
          {!collapsed && (
            <span className="sidebar-brand-copy">
              <span className="sidebar-brand-title">Prime Printing</span>
              <span className="sidebar-brand-subtitle">Enterprise Suite</span>
            </span>
          )}
        </button>
      </div>

      {/* Primary Scrollable Navigation */}
      <nav
        ref={navScrollRef}
        className="flex-1 space-y-1 overflow-y-auto px-2 py-2.5"
        aria-label="Prime Printing Enterprise Suite"
      >
        <>
            {/* Section 1: Global Workspace */}
            {authorizedGlobals.length > 0 && (
              <div className="nav-group" role="group" aria-label="Global Workspace">
                {!collapsed && (
                  <div className="sidebar-section-label">Global Workspace</div>
                )}
                {authorizedGlobals.map(item => {
                  const Icon = item.icon;
                  const isActive = currentView === item.routeViewId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-nav-id={item.id}
                      onClick={() => handleNavigate(item.routeViewId)}
                      title={collapsed ? item.label : undefined}
                      data-tooltip={collapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      aria-label={item.label}
                      className={`nav-item ${collapsed ? 'nav-item-collapsed has-tooltip' : ''} ${
                        isActive ? 'nav-item-active' : ''
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon className="nav-icon" aria-hidden="true" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Section 2: Business Hubs */}
            {authorizedHubs.length > 0 && (
              <div className="nav-group" role="group" aria-label="Business Hubs">
                {!collapsed && (
                  <div className="sidebar-section-label">Business Hubs</div>
                )}
                {authorizedHubs.map(hub => {
                  const HubIcon = hub.icon;
                  const isHubLanding = currentView === hub.id;
                  const isChildActive = !isHubLanding && activeHubMatch?.hub.id === hub.id;
                  const isActive = isHubLanding || isChildActive;
                  const hubBadge = getHubActionableBadgeCount(hub.id, permissions, badges);
                  const hasBadge = hubBadge.count > 0;
                  const badgeDisplay = hubBadge.count > 99 ? '99+' : String(hubBadge.count);
                  const ariaLabel = hasBadge
                    ? `${hub.title}: ${hubBadge.count} items needing attention`
                    : hub.title;

                  return (
                    <button
                      key={hub.id}
                      type="button"
                      data-nav-id={hub.id}
                      data-hub-active={isActive ? 'true' : undefined}
                      onClick={() => handleNavigate(hub.id)}
                      title={collapsed ? ariaLabel : undefined}
                      data-tooltip={collapsed ? hub.title : undefined}
                      aria-current={isHubLanding ? 'page' : undefined}
                      aria-label={ariaLabel}
                      className={`nav-item ${collapsed ? 'nav-item-collapsed has-tooltip' : ''} ${
                        isActive ? 'nav-item-active' : ''
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="relative shrink-0">
                          <HubIcon className="nav-icon" aria-hidden="true" />
                          {collapsed && hasBadge && (
                            <span
                              className={`nav-count-dot ${
                                hubBadge.tone === 'warning' ? 'is-warning' : ''
                              }`}
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        {!collapsed && <span className="truncate">{hub.title}</span>}
                      </span>

                      {!collapsed && (
                        <span className="flex shrink-0 items-center gap-1.5">
                          {hasBadge && (
                            <span
                              className={`nav-count ${
                                isActive
                                  ? 'nav-count-active'
                                  : hubBadge.tone === 'warning'
                                    ? 'nav-count-warning'
                                    : hubBadge.tone === 'success'
                                      ? 'nav-count-success'
                                      : ''
                              }`.trim()}
                              aria-hidden="true"
                            >
                              {badgeDisplay}
                            </span>
                          )}
                          <ChevronRight
                            className={`h-3.5 w-3.5 transition-opacity ${
                              isActive ? 'opacity-90' : 'opacity-40'
                            }`}
                            aria-hidden="true"
                          />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
        </>
      </nav>

      {/* Organisation & Financial-Year Context Footer */}
      {!collapsed ? (
        <div className="sidebar-org-footer" aria-label="Organisation and financial year context">
          <div ref={companyMenuRef} className="relative">
            {canSwitchCompany ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsCompanyMenuOpen(v => !v)}
                  aria-haspopup="menu"
                  aria-expanded={isCompanyMenuOpen}
                  aria-label={`Active organisation: ${orgDisplayName}. Click to switch organisation`}
                  className="sidebar-org-trigger"
                >
                  <Building2 className="sidebar-company-icon" aria-hidden="true" />
                  <span className="sidebar-company-copy min-w-0 flex-1 text-left">
                    <span className="sidebar-company-name">{orgDisplayName}</span>
                    {activeCompany?.role && (
                      <span className="sidebar-company-fy">{activeCompany.role}</span>
                    )}
                  </span>
                  <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-65" aria-hidden="true" />
                </button>

                {isCompanyMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Switch organisation"
                    className="sidebar-company-menu"
                  >
                    <div className="sidebar-company-menu-title">Switch Organisation</div>
                    {companies.map(c => {
                      const isCurrent = activeCompany?.id === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isCurrent}
                          onClick={() => {
                            setIsCompanyMenuOpen(false);
                            void switchCompany(Number(c.id));
                          }}
                          className={`sidebar-company-menu-item ${isCurrent ? 'is-active' : ''}`}
                        >
                          <span className="min-w-0 flex-1 truncate">{c.name}</span>
                          {isCurrent && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className="sidebar-org-static" title={orgDisplayName}>
                <Building2 className="sidebar-company-icon" aria-hidden="true" />
                <span className="sidebar-company-copy min-w-0 flex-1">
                  <span className="sidebar-company-name">{orgDisplayName}</span>
                  {companyIdentity.company?.baseCurrency && (
                    <span className="sidebar-company-fy">
                      {companyIdentity.company.baseCurrency}
                      {activeCompany?.role ? ` · ${activeCompany.role}` : ''}
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>

          <FinancialYearSwitcher
            open={isFyOpen}
            onOpenChange={setIsFyOpen}
            variant="sidebar"
            placement="top"
            align="start"
          />
        </div>
      ) : (
        <div
          className="sidebar-org-footer is-collapsed"
          title={orgDisplayName}
          aria-label={`Organisation: ${orgDisplayName}`}
        >
          <Building2 className="sidebar-company-icon" aria-hidden="true" />
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Compact Hub Sidebar */}
      <aside
        id="app-navigation-sidebar"
        aria-label="Main navigation"
        className={`app-sidebar no-print hidden shrink-0 flex-col transition-[width] duration-200 ease-out select-none lg:flex ${
          isSidebarCollapsed ? 'w-[68px]' : 'w-[248px]'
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
            className="app-sidebar animate-pop-enter relative z-10 flex h-full w-[248px] max-w-[82vw] flex-col overflow-hidden shadow-pop"
          >
            <div className="sidebar-drawer-head">
              <span className="sidebar-drawer-title">Prime Printing Enterprise Suite</span>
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
            <div className="min-h-0 flex-1 flex flex-col overflow-hidden">
              {sidebarContent(false)}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
