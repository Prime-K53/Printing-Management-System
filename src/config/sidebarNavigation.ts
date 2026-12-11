import type { LucideIcon } from 'lucide-react';
import {
  BUSINESS_HUBS,
  GLOBAL_WORKSPACE_ITEMS,
  type NavBadgeTone,
} from './navigationConfig';

export type { NavBadgeTone };

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  aliases?: string[];
  badgeKey?: string;
  badgeTone?: NavBadgeTone;
  badgeSuffix?: string;
  badgeAriaSuffix?: string;
}

export interface SidebarNavGroup {
  groupTitle: string;
  items: SidebarNavItem[];
}

/**
 * Legacy-compatible grouped view derived from the authoritative
 * `navigationConfig.ts` hierarchy so no duplicate definitions exist.
 */
export const SIDEBAR_NAV_GROUPS: SidebarNavGroup[] = [
  {
    groupTitle: 'Global Workspace',
    items: GLOBAL_WORKSPACE_ITEMS.map(item => ({
      id: item.id,
      label: item.label,
      icon: item.icon,
      aliases: item.aliases,
    })),
  },
  ...BUSINESS_HUBS.map(hub => ({
    groupTitle: hub.title,
    items: hub.modules.map(mod => ({
      id: mod.routeViewId,
      label: mod.label,
      icon: mod.icon,
      aliases: mod.aliases,
      badgeKey: mod.badgeKey,
      badgeTone: mod.badgeTone,
      badgeSuffix: mod.badgeSuffix,
      badgeAriaSuffix: mod.badgeAriaSuffix,
    })),
  })),
];

export const SIDEBAR_ITEM_BY_ID: Map<string, SidebarNavItem> = new Map(
  SIDEBAR_NAV_GROUPS.flatMap(group => group.items.map(item => [item.id, item] as const))
);

export const SIDEBAR_DEFAULT_COLLAPSED_GROUPS: string[] = [];
