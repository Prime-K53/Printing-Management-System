import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  Check,
  ChevronDown,
  ChevronsUpDown,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  X,
} from 'lucide-react';
import { useAccounting } from '../../context/AccountingContext';
import { useAuth } from '../../context/AuthContext';
import { useCompanyIdentity } from '../../hooks/useCompanyIdentity';
import { useNavigationBadges } from '../../hooks/useNavigationBadges';
import {
  buildWorkspaceHash,
  parseWorkspaceLocation,
  type WorkspaceRouteQuery,
} from '../../routing/workspaceRoutes';
import {
  getAuthorizedGlobalItems,
  getAuthorizedHubs,
  getHubActionableBadgeCount,
  resolveHubForView,
  resolveModuleBadge,
  type BusinessHubDefinition,
  type HubModuleDefinition,
} from '../../config/navigationConfig';
import { FinancialYearSwitcher } from './header/FinancialYearSwitcher';

/**
 * Daily-work modules pinned above the hub tree so the most frequent printing
 * jobs are one click away instead of hub-landing → tile. Resolved against the
 * authorised hub modules, so unpermitted pins simply disappear.
 */
const PINNED_MODULE_IDS = ['quick-print', 'invoices', 'contracts'] as const;

type SidebarSurface = 'desktop' | 'drawer';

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

  // Hub accordion: expanded hub ids. The active hub auto-expands (below) so
  // the current module is visible without hunting through the tree.
  const [expandedHubIds, setExpandedHubIds] = useState<ReadonlySet<string>>(new Set());
  // Collapsed-rail flyout: hub being previewed + its fixed-panel top offset.
  const [flyout, setFlyout] = useState<{ hubId: string; top: number } | null>(null);
  const flyoutCloseTimer = useRef<number | null>(null);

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

  useEffect(() => {
    if (!activeHubMatch) return;
    setExpandedHubIds(prev => {
      if (prev.has(activeHubMatch.hub.id)) return prev;
      const next = new Set(prev);
      next.add(activeHubMatch.hub.id);
      return next;
    });
  }, [activeHubMatch]);

  // Close Company switcher menu on outside click / Escape (drawer surface)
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
    const activeTargetId =
      activeHubMatch?.module?.id ?? (activeHubMatch ? activeHubMatch.hub.id : currentView);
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

  const pinnedModules = useMemo(() => {
    const pinned: Array<{ hub: BusinessHubDefinition; module: HubModuleDefinition }> = [];
    for (const moduleId of PINNED_MODULE_IDS) {
      for (const hub of authorizedHubs) {
        const module = hub.modules.find(m => m.id === moduleId);
        if (module) {
          pinned.push({ hub, module });
          break;
        }
      }
    }
    return pinned;
  }, [authorizedHubs]);

  const handleNavigate = (viewId: string, queryParams?: WorkspaceRouteQuery) => {
    setFlyout(null);
    setCurrentView(viewId, queryParams);
    setIsMobileDrawerOpen(false);
  };

  const toggleHub = (hubId: string) => {
    setExpandedHubIds(prev => {
      const next = new Set(prev);
      if (next.has(hubId)) next.delete(hubId);
      else next.add(hubId);
      return next;
    });
  };

  const isModuleActive = (module: HubModuleDefinition) => {
    const viewMatches =
      currentView === module.routeViewId || (module.routeAliases?.includes(currentView) ?? false);
    if (!viewMatches) return false;
    if (!module.queryParams) return true;
    return Object.entries(module.queryParams).every(
      ([key, value]) => currentRouteQuery?.[key as keyof WorkspaceRouteQuery] === value
    );
  };

  const openFlyout = (hub: BusinessHubDefinition, el: HTMLElement) => {
    if (flyoutCloseTimer.current) window.clearTimeout(flyoutCloseTimer.current);
    const rect = el.getBoundingClientRect();
    const top = Math.max(8, Math.min(rect.top, window.innerHeight - 360));
    setFlyout({ hubId: hub.id, top });
  };

  const scheduleFlyoutClose = () => {
    if (flyoutCloseTimer.current) window.clearTimeout(flyoutCloseTimer.current);
    flyoutCloseTimer.current = window.setTimeout(() => setFlyout(null), 180);
  };

  const cancelFlyoutClose = () => {
    if (flyoutCloseTimer.current) window.clearTimeout(flyoutCloseTimer.current);
  };

  const orgDisplayName =
    companyIdentity.company?.name?.trim() ||
    activeCompany?.name?.trim() ||
    'Prime Printing';
  const canSwitchCompany = companies.length > 1 && typeof switchCompany === 'function';

  const badgeClassName = (tone: string, isActive: boolean) =>
    isActive
      ? 'nav-count-active'
      : tone === 'warning'
        ? 'nav-count-warning'
        : tone === 'success'
          ? 'nav-count-success'
          : tone === 'danger'
            ? 'nav-count-danger'
            : '';

  // Module row used by the pinned section, hub accordions and the flyout.
  const renderModuleItem = (
    hub: BusinessHubDefinition,
    module: HubModuleDefinition,
    variant: 'pinned' | 'sub' | 'flyout'
  ) => {
    const Icon = module.icon;
    const isActive = isModuleActive(module);
    const badge = resolveModuleBadge(module, badges);
    const ariaLabel = badge
      ? `${module.label}: ${badge.count} ${badge.ariaSuffix}`
      : module.label;
    const className =
      variant === 'flyout'
        ? `sidebar-flyout-item${isActive ? ' is-active' : ''}`
        : `nav-item ${variant === 'sub' ? 'nav-subitem' : ''}${isActive ? ' nav-item-active' : ''}`.trim();

    return (
      <a
        key={`${variant}-${hub.id}-${module.id}`}
        href={buildWorkspaceHash(module.routeViewId, null, module.queryParams)}
        data-nav-id={module.id}
        data-hub-id={hub.id}
        onClick={event => {
          event.preventDefault();
          handleNavigate(module.routeViewId, module.queryParams);
        }}
        aria-current={isActive ? 'page' : undefined}
        aria-label={ariaLabel}
        title={variant === 'flyout' ? undefined : module.label}
        className={className}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Icon className="nav-icon" aria-hidden="true" />
          <span className="truncate">{module.label}</span>
        </span>
        {badge && (
          <span
            className={`${variant === 'flyout' ? 'nav-count' : 'nav-count'} ${badgeClassName(badge.tone, isActive)}`.trim()}
            aria-hidden="true"
          >
            {badge.count > 99 ? '99+' : badge.count}
          </span>
        )}
      </a>
    );
  };

  // Organisation + financial-year controls. Desktop context lives in the
  // topbar (single source); the drawer repeats them only because the open
  // drawer occludes the topbar. The desktop footer is a collapse toggle.
  const drawerOrgFooter = (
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
  );

  const sidebarContent = (collapsed: boolean, surface: SidebarSurface) => (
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
        ref={surface === 'desktop' ? navScrollRef : undefined}
        className="flex-1 space-y-1 overflow-y-auto px-2 py-2.5"
        aria-label="Prime Printing Enterprise Suite"
      >
        {/* Pinned daily-work modules (one click, no hub landing) */}
        {pinnedModules.length > 0 && (
          <div className="nav-group" role="group" aria-label="Pinned">
            {!collapsed && <div className="sidebar-section-label">Pinned</div>}
            {pinnedModules.map(({ hub, module }) => {
              if (!collapsed) return renderModuleItem(hub, module, 'pinned');
              const Icon = module.icon;
              const isActive = isModuleActive(module);
              return (
                <a
                  key={`pinned-collapsed-${module.id}`}
                  href={buildWorkspaceHash(module.routeViewId, null, module.queryParams)}
                  data-nav-id={module.id}
                  onClick={event => {
                    event.preventDefault();
                    handleNavigate(module.routeViewId, module.queryParams);
                  }}
                  title={module.label}
                  data-tooltip={module.label}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={module.label}
                  className={`nav-item nav-item-collapsed has-tooltip${isActive ? ' nav-item-active' : ''}`}
                >
                  <Icon className="nav-icon" aria-hidden="true" />
                </a>
              );
            })}
          </div>
        )}

        {/* Global Workspace */}
        {authorizedGlobals.length > 0 && (
          <div className="nav-group" role="group" aria-label="Global Workspace">
            {!collapsed && <div className="sidebar-section-label">Global Workspace</div>}
            {authorizedGlobals.map(item => {
              const Icon = item.icon;
              const isActive = currentView === item.routeViewId;
              return (
                <a
                  key={item.id}
                  href={buildWorkspaceHash(item.routeViewId)}
                  data-nav-id={item.id}
                  onClick={event => {
                    event.preventDefault();
                    handleNavigate(item.routeViewId);
                  }}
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
                </a>
              );
            })}
          </div>
        )}

        {/* Business Hubs: accordion when expanded, flyout rail when collapsed */}
        {authorizedHubs.length > 0 && (
          <div className="nav-group" role="group" aria-label="Business Hubs">
            {!collapsed && <div className="sidebar-section-label">Business Hubs</div>}
            {authorizedHubs.map(hub => {
              const HubIcon = hub.icon;
              const isHubLanding = currentView === hub.id;
              const isChildActive = !isHubLanding && activeHubMatch?.hub.id === hub.id;
              const isActive = isHubLanding || isChildActive;
              const hubBadge = getHubActionableBadgeCount(hub.id, permissions, badges);
              const hasBadge = hubBadge.count > 0;
              const badgeDisplay = hubBadge.count > 99 ? '99+' : String(hubBadge.count);
              const hubAriaLabel = hasBadge
                ? `${hub.title}: ${hubBadge.count} items needing attention`
                : hub.title;

              if (collapsed) {
                return (
                  <a
                    key={hub.id}
                    href={buildWorkspaceHash(hub.id)}
                    data-nav-id={hub.id}
                    data-hub-active={isActive ? 'true' : undefined}
                    onClick={event => {
                      event.preventDefault();
                      handleNavigate(hub.id);
                    }}
                    onMouseEnter={event => openFlyout(hub, event.currentTarget)}
                    onMouseLeave={scheduleFlyoutClose}
                    onFocus={event => openFlyout(hub, event.currentTarget)}
                    onBlur={scheduleFlyoutClose}
                    aria-current={isHubLanding ? 'page' : undefined}
                    aria-label={hubAriaLabel}
                    className={`nav-item nav-item-collapsed${isActive ? ' nav-item-active' : ''}`}
                  >
                    <span className="relative shrink-0">
                      <HubIcon className="nav-icon" aria-hidden="true" />
                      {hasBadge && (
                        <span
                          className={`nav-count-dot ${
                            hubBadge.tone === 'warning' ? 'is-warning' : ''
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </a>
                );
              }

              const expanded = expandedHubIds.has(hub.id);
              return (
                <div key={hub.id}>
                  <div className="nav-hub-row">
                    <button
                      type="button"
                      data-nav-id={hub.id}
                      data-hub-active={isActive ? 'true' : undefined}
                      onClick={() => toggleHub(hub.id)}
                      aria-expanded={expanded}
                      aria-controls={`sidebar-hub-modules-${surface}-${hub.id}`}
                      aria-current={isHubLanding ? 'page' : undefined}
                      aria-label={hubAriaLabel}
                      className={`nav-item${isActive ? ' nav-item-active' : ''}`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <HubIcon className="nav-icon" aria-hidden="true" />
                        <span className="truncate">{hub.title}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {hasBadge && (
                          <span
                            className={`nav-count ${badgeClassName(hubBadge.tone, isActive)}`.trim()}
                            aria-hidden="true"
                          >
                            {badgeDisplay}
                          </span>
                        )}
                        <ChevronDown
                          className={`nav-hub-chevron${expanded ? ' is-expanded' : ''}`}
                          aria-hidden="true"
                        />
                      </span>
                    </button>
                    <a
                      href={buildWorkspaceHash(hub.id)}
                      onClick={event => {
                        event.preventDefault();
                        handleNavigate(hub.id);
                      }}
                      aria-label={`Open ${hub.title} hub`}
                      title="Open hub page"
                      className="nav-hub-open"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                  {expanded && (
                    <div
                      id={`sidebar-hub-modules-${surface}-${hub.id}`}
                      role="group"
                      aria-label={`${hub.title} modules`}
                      className="nav-hub-modules"
                    >
                      {hub.modules.map(module => renderModuleItem(hub, module, 'sub'))}
                      <a
                        href={buildWorkspaceHash(hub.id)}
                        onClick={event => {
                          event.preventDefault();
                          handleNavigate(hub.id);
                        }}
                        className="nav-hub-all"
                      >
                        <span>Open {hub.title} hub</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </nav>

      {/* Collapsed-rail flyout (fixed so the scrollable nav cannot clip it) */}
      {collapsed && flyout && surface === 'desktop' && (() => {
        const hub = authorizedHubs.find(h => h.id === flyout.hubId);
        if (!hub) return null;
        return (
          <div
            role="menu"
            aria-label={hub.title}
            className="sidebar-flyout"
            style={{ top: flyout.top }}
            onMouseEnter={cancelFlyoutClose}
            onMouseLeave={() => setFlyout(null)}
            onFocus={cancelFlyoutClose}
            onKeyDown={event => {
              if (event.key === 'Escape') setFlyout(null);
            }}
          >
            <div className="sidebar-flyout-title">{hub.title}</div>
            {hub.modules.map(module => renderModuleItem(hub, module, 'flyout'))}
            <a
              href={buildWorkspaceHash(hub.id)}
              onClick={event => {
                event.preventDefault();
                handleNavigate(hub.id);
              }}
              className="sidebar-flyout-item sidebar-flyout-open"
            >
              <span className="truncate">Open hub page</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          </div>
        );
      })()}

      {/* Footer: drawer keeps org/FY (it occludes the topbar); the desktop
          sidebar footer is the collapse control. Company/FY single source is
          the topbar context cluster. */}
      {surface === 'drawer' ? (
        drawerOrgFooter
      ) : collapsed ? (
        <div className="sidebar-org-footer is-collapsed">
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed(false)}
            title={`Expand sidebar — ${orgDisplayName}`}
            aria-label={`Expand sidebar — ${orgDisplayName}`}
            className="sidebar-collapse-btn is-collapsed"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="sidebar-org-footer">
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed(true)}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            className="sidebar-collapse-btn"
          >
            <PanelLeftClose className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Collapse sidebar</span>
          </button>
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
        {sidebarContent(isSidebarCollapsed, 'desktop')}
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
              {sidebarContent(false, 'drawer')}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
