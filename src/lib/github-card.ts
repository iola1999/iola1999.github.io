export interface HastNode {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

export type GitHubTargetKind = 'repo' | 'issue' | 'pull' | 'release' | 'releases' | 'path' | 'user';
export type LinkPlatform = 'github' | 'post' | 'bilibili' | 'x' | 'wikipedia' | 'mdn' | 'npm' | 'youtube';

export interface InternalPostTarget {
  permalink: string;
  href: string;
}

export interface GitHubLinkTarget {
  kind: GitHubTargetKind;
  owner: string;
  repo?: string;
  number?: number;
  tag?: string;
  subpath?: string;
  canonicalUrl: string;
  apiUrl: string;
  ogImageUrl?: string;
  fallbackTitle: string;
  fallbackSubtitle: string;
}

const GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);

const RESERVED_OWNERS = new Set([
  'about',
  'account',
  'apps',
  'blog',
  'collections',
  'contact',
  'customer-stories',
  'enterprise',
  'events',
  'explore',
  'features',
  'gist',
  'issues',
  'login',
  'logout',
  'marketplace',
  'new',
  'notifications',
  'orgs',
  'organizations',
  'pricing',
  'pulls',
  'readme',
  'search',
  'security',
  'settings',
  'signup',
  'site',
  'sponsors',
  'team',
  'topics',
  'trending',
]);

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9._-]+$/;
const INTERNAL_POST_PATH_RE = /^\/(\d{4})\/(\d{2})\/(\d{2})\/([^/?#]+)\/?$/;
const SITE_HOSTS = new Set(['678234.xyz', 'www.678234.xyz', 'iola1999.github.io']);

export function parseInternalPostUrl(rawHref: string, currentOrigin?: string): InternalPostTarget | undefined {
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed.startsWith('#')) return undefined;

  let pathname = '';
  let href = trimmed;

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    try {
      const parsed = new URL(trimmed, 'https://local.invalid');
      pathname = parsed.pathname;
    } catch {
      return undefined;
    }
  } else {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
      const host = parsed.hostname.toLowerCase();
      const sameOrigin = Boolean(currentOrigin && parsed.origin === currentOrigin);
      if (!sameOrigin && !SITE_HOSTS.has(host)) return undefined;
      pathname = parsed.pathname;
      href = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return undefined;
    }
  }

  const match = INTERNAL_POST_PATH_RE.exec(pathname);
  if (!match) return undefined;

  const permalink = `/${match[1]}/${match[2]}/${match[3]}/${match[4]}/`;
  return { permalink, href };
}

export function detectLinkPlatform(rawHref: string, currentOrigin?: string): LinkPlatform | undefined {
  if (parseInternalPostUrl(rawHref, currentOrigin)) return 'post';
  if (parseGitHubUrl(rawHref)) return 'github';

  let url: URL;
  try {
    url = new URL(rawHref.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;

  const host = url.hostname.toLowerCase();
  if (host === 'bilibili.com' || host.endsWith('.bilibili.com') || host === 'b23.tv') return 'bilibili';
  if (host === 'x.com' || host === 'www.x.com' || host === 'twitter.com' || host === 'www.twitter.com') return 'x';
  if (host === 'wikipedia.org' || host.endsWith('.wikipedia.org')) return 'wikipedia';
  if (host === 'developer.mozilla.org') return 'mdn';
  if (host === 'npmjs.com' || host === 'www.npmjs.com') return 'npm';
  if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'youtu.be') return 'youtube';
  return undefined;
}

function cleanSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function parseGitHubUrl(rawHref: string): GitHubLinkTarget | undefined {
  let url: URL;
  try {
    url = new URL(rawHref.trim());
  } catch {
    return undefined;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  if (!GITHUB_HOSTS.has(url.hostname.toLowerCase())) return undefined;

  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length === 0) return undefined;

  const owner = cleanSegment(segments[0]);
  if (!OWNER_RE.test(owner) || RESERVED_OWNERS.has(owner.toLowerCase())) {
    return undefined;
  }

  if (segments.length === 1) {
    const canonicalUrl = `https://github.com/${owner}`;
    return {
      kind: 'user',
      owner,
      canonicalUrl,
      apiUrl: `https://api.github.com/users/${encodeURIComponent(owner)}`,
      fallbackTitle: `@${owner}`,
      fallbackSubtitle: 'GitHub 用户主页',
    };
  }

  const repo = cleanSegment(segments[1]).replace(/\.git$/i, '');
  if (!repo || !REPO_RE.test(repo)) return undefined;

  const repoSlug = `${owner}/${repo}`;
  const repoApi = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const repoOg = `https://opengraph.githubassets.com/1/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  if (segments.length === 2) {
    return {
      kind: 'repo',
      owner,
      repo,
      canonicalUrl: `https://github.com/${repoSlug}`,
      apiUrl: repoApi,
      ogImageUrl: repoOg,
      fallbackTitle: repoSlug,
      fallbackSubtitle: 'GitHub 开源仓库',
    };
  }

  const section = segments[2].toLowerCase();

  if ((section === 'issues' || section === 'pull') && segments[3] && /^\d+$/.test(segments[3])) {
    const number = Number.parseInt(segments[3], 10);
    const kind = section === 'pull' ? 'pull' : 'issue';
    const pathSegment = kind === 'pull' ? 'pull' : 'issues';
    return {
      kind,
      owner,
      repo,
      number,
      canonicalUrl: `https://github.com/${repoSlug}/${pathSegment}/${number}`,
      apiUrl: `${repoApi}/${kind === 'pull' ? 'pulls' : 'issues'}/${number}`,
      ogImageUrl: `${repoOg}/${pathSegment}/${number}`,
      fallbackTitle: `${repoSlug} #${number}`,
      fallbackSubtitle: kind === 'pull' ? 'Pull Request' : 'Issue',
    };
  }

  if (section === 'releases') {
    if (segments[3]?.toLowerCase() === 'tag' && segments[4]) {
      const tag = cleanSegment(segments.slice(4).join('/'));
      return {
        kind: 'release',
        owner,
        repo,
        tag,
        canonicalUrl: `https://github.com/${repoSlug}/releases/tag/${encodeURIComponent(tag)}`,
        apiUrl: `${repoApi}/releases/tags/${encodeURIComponent(tag)}`,
        ogImageUrl: `${repoOg}/releases/tag/${encodeURIComponent(tag)}`,
        fallbackTitle: `${repoSlug} · ${tag}`,
        fallbackSubtitle: 'GitHub Release',
      };
    }

    if (segments[3]?.toLowerCase() === 'latest' && segments[4]?.toLowerCase() === 'download') {
      return undefined;
    }

    return {
      kind: 'releases',
      owner,
      repo,
      canonicalUrl: `https://github.com/${repoSlug}/releases`,
      apiUrl: `${repoApi}/releases/latest`,
      ogImageUrl: repoOg,
      fallbackTitle: `${repoSlug} · Releases`,
      fallbackSubtitle: '发布版本列表',
    };
  }

  if ((section === 'blob' || section === 'tree') && segments.length >= 4) {
    const subpath = segments.slice(4).map(cleanSegment).join('/');
    return {
      kind: 'path',
      owner,
      repo,
      subpath: subpath || cleanSegment(segments[3]),
      canonicalUrl: url.href,
      apiUrl: repoApi,
      ogImageUrl: repoOg,
      fallbackTitle: repoSlug,
      fallbackSubtitle: subpath ? `${section === 'blob' ? '文件' : '目录'} ${subpath}` : repoSlug,
    };
  }

  if (section === 'issues' || section === 'pulls' || section === 'discussions' || section === 'actions') {
    return {
      kind: 'path',
      owner,
      repo,
      subpath: section,
      canonicalUrl: url.href,
      apiUrl: repoApi,
      ogImageUrl: repoOg,
      fallbackTitle: `${repoSlug} · ${section}`,
      fallbackSubtitle: 'GitHub 仓库页面',
    };
  }

  return undefined;
}

function hasMediaChild(node: HastNode): boolean {
  if (!Array.isArray(node.children)) return false;
  return node.children.some((child) => (
    (child.type === 'element' && (child.tagName === 'img' || child.tagName === 'picture' || child.tagName === 'svg'))
    || hasMediaChild(child)
  ));
}

function appendClassName(properties: Record<string, unknown>, className: string): void {
  const existing = properties.className;
  if (Array.isArray(existing)) {
    if (!existing.includes(className)) existing.push(className);
    return;
  }
  if (typeof existing === 'string' && existing.trim()) {
    const tokens = existing.trim().split(/\s+/);
    if (!tokens.includes(className)) tokens.push(className);
    properties.className = tokens;
    return;
  }
  properties.className = [className];
}

function isEmbedCaption(node: HastNode): boolean {
  const classes = node.properties?.className;
  const list = Array.isArray(classes)
    ? classes
    : typeof classes === 'string'
      ? classes.split(/\s+/)
      : [];
  return list.includes('video-embed__caption') || list.includes('html-embed__caption');
}

function decorateGitHubLinks(node: HastNode): void {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'element' && isEmbedCaption(node)) return;
  if (node.type === 'element' && node.tagName === 'a') {
    const href = typeof node.properties?.href === 'string' ? node.properties.href : '';
    const platform = href && !hasMediaChild(node) ? detectLinkPlatform(href) : undefined;
    if (platform) {
      node.properties ??= {};
      appendClassName(node.properties, 'link-icon');
      appendClassName(node.properties, `link-icon--${platform}`);
    }
    return;
  }
  if (!Array.isArray(node.children)) return;
  for (const child of node.children) {
    decorateGitHubLinks(child);
  }
}

/**
 * 构建期给文章正文中命中的 GitHub、站内文章及高频技术平台链接打上前置图标类名，
 * 与客户端悬停预览复用同一套 URL 解析规则，首屏即渲染图标且无布局抖动。
 */
export function rehypeGitHubLinks() {
  return (tree: HastNode) => {
    decorateGitHubLinks(tree);
  };
}
