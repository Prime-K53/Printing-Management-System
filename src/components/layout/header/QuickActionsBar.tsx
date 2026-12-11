import React, { useRef } from 'react';
import { ChevronDown, Plus, Zap, type LucideIcon } from 'lucide-react';
import {
  QUICK_ACTIONS,
  type HeaderActionId,
  type HeaderMenuItem,
  type QuickActionDefinition,
} from '../../../config/navigation';
import type { HeaderTier } from '../../../hooks/useResponsiveHeader';
import { DropdownPanel } from './DropdownPanel';
import { HeaderMenuItems } from './HeaderMenuItems';

const toMenuItem = (action: QuickActionDefinition): HeaderMenuItem => ({
  id: `quick-${action.id}`,
  label: action.label,
  icon: action.icon,
  shortcut: action.shortcut,
  action: action.action,
  tone: action.tone === 'gold' ? 'accent' : 'default',
});

const actionTitle = (action: QuickActionDefinition) =>
  action.shortcut ? `${action.label} (${action.shortcut})` : action.label;

/** The single most common create action, used by the split button's main face. */
const PRIMARY_CREATE_ACTION = QUICK_ACTIONS.find(action => action.id === 'invoice') ?? QUICK_ACTIONS[0];

interface QuickMenuProps {
  id: string;
  label: string;
  accessibleLabel?: string;
  panelHeading: string;
  icon: LucideIcon;
  items: QuickActionDefinition[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAction: (action: HeaderActionId) => void;
  onNavigate?: (view: string) => void;
  triggerClassName: string;
  panelClassName?: string;
}

const QuickMenu: React.FC<QuickMenuProps> = ({
  id,
  label,
  accessibleLabel,
  panelHeading,
  icon: Icon,
  items,
  open,
  onOpenChange,
  onAction,
  onNavigate,
  triggerClassName,
  panelClassName = '',
}) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const buttonId = `hdr-${id}-button`;
  const panelId = `hdr-${id}-menu`;

  const handleSelect = (item: HeaderMenuItem) => {
    onOpenChange(false);
    if (item.action) onAction(item.action);
    else if (item.targetView) onNavigate?.(item.targetView);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  };

  return (
    <div className="hdr-quick-menu-wrap">
      <button
        ref={triggerRef}
        id={buttonId}
        type="button"
        className={triggerClassName}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={accessibleLabel}
        onClick={() => onOpenChange(!open)}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) onOpenChange(true);
          }
        }}
      >
        <Icon aria-hidden="true" className="hdr-quick-btn-icon" />
        <span>{label}</span>
        <ChevronDown aria-hidden="true" className="hdr-quick-chevron" />
      </button>

      <DropdownPanel
        id={panelId}
        open={open}
        onClose={() => onOpenChange(false)}
        anchorRef={triggerRef}
        labelledBy={buttonId}
        align="start"
        className={`hdr-quick-panel ${panelClassName}`.trim()}
      >
        <div className="hdr-menu-heading" aria-hidden="true">
          {panelHeading}
        </div>
        <HeaderMenuItems items={items.map(toMenuItem)} onSelect={handleSelect} />
      </DropdownPanel>
    </div>
  );
};

interface NewSplitButtonProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAction: (action: HeaderActionId) => void;
  onNavigate?: (view: string) => void;
}

/**
 * The single create entry point in the top bar: a primary action face plus a
 * chevron menu carrying every quick action. Replaces the always-visible row of
 * quick-action buttons so the bar stays one row tall.
 */
const NewSplitButton: React.FC<NewSplitButtonProps> = ({ open, onOpenChange, onAction, onNavigate }) => {
  const menuRef = useRef<HTMLButtonElement>(null);
  const buttonId = 'hdr-new-button';
  const panelId = 'hdr-new-menu';

  const handleSelect = (item: HeaderMenuItem) => {
    onOpenChange(false);
    if (item.action) onAction(item.action);
    else if (item.targetView) onNavigate?.(item.targetView);
    window.setTimeout(() => menuRef.current?.focus(), 0);
  };

  return (
    <div className="hdr-new">
      <button
        type="button"
        className="hdr-new-face"
        onClick={() => onAction(PRIMARY_CREATE_ACTION.action)}
        title={actionTitle(PRIMARY_CREATE_ACTION)}
        aria-label={actionTitle(PRIMARY_CREATE_ACTION)}
      >
        <Plus aria-hidden="true" className="hdr-new-icon" />
        <span className="hdr-new-label">New</span>
      </button>
      <button
        ref={menuRef}
        id={buttonId}
        type="button"
        className="hdr-new-toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="More create actions"
        title="More create actions"
        onClick={() => onOpenChange(!open)}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) onOpenChange(true);
          }
        }}
      >
        <ChevronDown aria-hidden="true" className="hdr-new-chevron" />
      </button>

      <DropdownPanel
        id={panelId}
        open={open}
        onClose={() => onOpenChange(false)}
        anchorRef={menuRef}
        labelledBy={buttonId}
        align="start"
        className="hdr-quick-panel hdr-quick-panel-wide"
      >
        <div className="hdr-menu-heading" aria-hidden="true">
          Create
        </div>
        <HeaderMenuItems items={QUICK_ACTIONS.map(toMenuItem)} onSelect={handleSelect} />
      </DropdownPanel>
    </div>
  );
};

interface QuickActionsBarProps {
  tier: HeaderTier;
  openMenuId: string | null;
  onOpenChange: (id: string | null) => void;
  onAction: (action: HeaderActionId) => void;
  onNavigate?: (view: string) => void;
}

export const QuickActionsBar: React.FC<QuickActionsBarProps> = ({
  tier,
  openMenuId,
  onOpenChange,
  onAction,
  onNavigate,
}) => {
  if (tier === 'mobile') {
    return (
      <div className="hdr-quick-actions" aria-label="Quick actions">
        <QuickMenu
          id="quick-actions"
          label="Quick Actions"
          accessibleLabel="Quick actions"
          panelHeading="Quick Actions"
          icon={Zap}
          items={QUICK_ACTIONS}
          open={openMenuId === 'quick-actions'}
          onOpenChange={open => onOpenChange(open ? 'quick-actions' : null)}
          onAction={onAction}
          onNavigate={onNavigate}
          triggerClassName="hdr-quick-menu-trigger"
          panelClassName="hdr-quick-panel-wide"
        />
      </div>
    );
  }

  return (
    <div className="hdr-quick-actions" aria-label="Quick actions">
      <NewSplitButton
        open={openMenuId === 'quick-new'}
        onOpenChange={open => onOpenChange(open ? 'quick-new' : null)}
        onAction={onAction}
        onNavigate={onNavigate}
      />
    </div>
  );
};