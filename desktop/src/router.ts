type Route = 'dashboard' | 'monitor' | 'settings';
type RouteHandler = (params: Record<string, string>) => void;

class Router {
  private handlers = new Map<Route, RouteHandler>();
  private currentRoute: Route = 'dashboard';
  private currentParams: Record<string, string> = {};

  on(route: Route, handler: RouteHandler) { this.handlers.set(route, handler); }

  navigate(route: Route, params: Record<string, string> = {}) {
    this.currentRoute = route;
    this.currentParams = params;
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
    this.currentRoute = route;
    this.currentParams = agentId ? { agentId } : {};
    this.handlers.get(route)?.(this.currentParams);
  }
}

export const router = new Router();
