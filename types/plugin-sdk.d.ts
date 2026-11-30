// XRSS Hub Plugin TypeScript SDK Ambient Declarations
// Compatible with ES2023 modules evaluated in XRSS's QuickJS sandbox.

export interface HubHttpRequestOptions {
  query?: Record<string, string | number | boolean | null | undefined>;
  headers?: Record<string, string>;
  body?: string | Record<string, unknown>;
}

export interface HubHttpResponse {
  readonly status: number;
  readonly url: string;
  readonly headers: Record<string, string>;
  text(): string;
  json<T = any>(): T;
}

export interface HubHttpClient {
  get(url: string, options?: HubHttpRequestOptions): HubHttpResponse;
  post(url: string, options?: HubHttpRequestOptions): HubHttpResponse;
}

export interface HubHtmlParser {
  /** Select matching elements and return outerHTML strings (up to 200 nodes). */
  select(html: string, cssSelector: string): string[];
  /** Extract normalized text of the first matched element (or whole fragment if selector is empty). */
  text(html: string, cssSelector?: string): string;
  /** Extract an attribute value from the first matched element. */
  attr(html: string, cssSelector: string, attrName: string): string;
  /** Extract innerHTML of the first matched element. */
  html(html: string, cssSelector: string): string;
  /** Resolve a relative URL against a base URL. */
  resolveUrl(baseUrl: string, relativeUrl: string): string;
}

export interface HubContext {
  readonly params: Record<string, string>;
  readonly query: Record<string, string>;
  readonly settings: Record<string, any>;
  readonly req: {
    param(key?: string): any;
    query(key?: string): any;
  };
  readonly http: HubHttpClient;
  readonly html: HubHtmlParser;
}

export interface HubFeedItem {
  title: string;
  link?: string;
  description?: string;
  content?: string | { html?: string; text?: string };
  pubDate?: string;
  author?: string | Array<{ name: string }>;
  guid?: string;
  category?: string | string[];
  commentsUrl?: string;
  enclosure_url?: string;
  enclosure_type?: string;
  enclosure_length?: number;
}

export interface HubFeedData {
  title: string;
  description?: string;
  link?: string;
  image?: string;
  item?: HubFeedItem[];
  items?: HubFeedItem[];
}

export interface HubRoute {
  /** RSSHub-style route path (e.g. "/repos/:user/:type?"). */
  path: string;
  name: string;
  description?: string;
  example?: string;
  parameters?: Record<string, string>;
  handler(ctx: HubContext): Promise<HubFeedData> | HubFeedData;
}

export interface HubSettingOption {
  label: string;
  value: string;
}

export interface HubSettingField {
  key: string;
  label: string;
  type?: "text" | "password" | "select" | "switch";
  description?: string;
  default?: string | boolean;
  options?: HubSettingOption[];
}

export interface HubPluginDefinition {
  id: string;
  name: string;
  version?: string;
  description?: string;
  baseUrl?: string;
  group?: string;
  settings?: HubSettingField[];
  routes: HubRoute[];
}

declare global {
  function definePlugin(def: HubPluginDefinition): HubPluginDefinition;
}

export {};
