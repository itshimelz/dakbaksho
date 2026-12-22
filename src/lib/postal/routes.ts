export type WorkspaceRouteTab =
  | 'desk'
  | 'transit'
  | 'letterbox'
  | 'keepsakes'
  | 'atlas'
  | 'profile'
  | 'contacts'
  | 'collection'
  | 'settings';

export const WORKSPACE_TAB_PATHS: Record<WorkspaceRouteTab, string> = {
  desk: '/',
  transit: '/transit',
  letterbox: '/letterbox',
  keepsakes: '/keepsakes',
  atlas: '/atlas',
  profile: '/profile',
  contacts: '/contacts',
  collection: '/collection',
  settings: '/settings',
};

const PATH_TO_TAB: Record<string, WorkspaceRouteTab> = {
  '/': 'desk',
  '/transit': 'transit',
  '/letterbox': 'letterbox',
  '/keepsakes': 'keepsakes',
  '/atlas': 'atlas',
  '/profile': 'profile',
  '/contacts': 'contacts',
  '/collection': 'collection',
  '/settings': 'settings',
};

export function isWorkspaceTab(value: string | null | undefined): value is WorkspaceRouteTab {
  if (!value) return false;
  return Object.prototype.hasOwnProperty.call(WORKSPACE_TAB_PATHS, value);
}

export function pathnameToWorkspaceTab(pathname: string): WorkspaceRouteTab | null {
  const normalized = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  return PATH_TO_TAB[normalized] ?? null;
}
