type Route = 'dashboard' | 'monitor' | 'settings';
type RouteHandler = (params: Record<string, string>) => void;

const VALID_ROUTES: Route[] = ['dashboard', 'monitor', 'settings'];

class Router {
  private handlers = new Map<Route, RouteHandler>();
  private _currentRoute: Route = 'dashboard';
  private _currentParams: Record<string, string> = {};

  get currentRoute(): Route { return this._currentRoute; }
  get currentParams(): Record<string, string> { return this._currentParams; }

  on(route: Route, handler: RouteHandler) { this.handlers.set(route, handler); }

  navigate(route: Route, params: Record<string, string> = {}) {
    this._currentRoute = route;
    this._currentParams = params;
    window.location.hash = route + (params.agentId ? `/${params.agentId}` : '');
    this.handlers.get(route)?.(params);
  }

  init() {
    window.addEventListener('hashchange', () => this.parseHash());
    this.parseHash();
  }

  private parseHash() {
    const hash = window.location.hash.slice(1) || 'dashboard';
    const [route, agentId] = hash.split('/') as [Route, string?];
    if (!VALID_ROUTES.includes(route)) {
      window.location.hash = '#dashboard';
      return;
    }
    this._currentRoute = route;
    this._currentParams = agentId ? { agentId } : {};
    this.handlers.get(route)?.(this._currentParams);
  }
}

export const router = new Router();
