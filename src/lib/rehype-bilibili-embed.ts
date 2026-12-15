export interface HastNode {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

export interface BilibiliVideoInfo {
  bvid: string;
  page: number;
  vertical: boolean;
  canonicalUrl: string;
  embedUrl: string;
}

const BILIBILI_HOSTS = new Set(['bilibili.com', 'www.bilibili.com', 'm.bilibili.com']);
const BVID_PATH_RE = /^\/video\/(BV[0-9A-Za-z]+)\/?$/i;
const VERTICAL_HINTS = new Set(['vertical', 'portrait', '9:16']);

export function parseBilibiliVideoUrl(rawHref: string, linkTitle = ''): BilibiliVideoInfo | undefined {
  let url: URL;
  try {
    url = new URL(rawHref.trim());
  } catch {
    return undefined;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  if (!BILIBILI_HOSTS.has(url.hostname.toLowerCase())) return undefined;

  const match = url.pathname.match(BVID_PATH_RE);
  if (!match) return undefined;

  const bvid = match[1];
  const rawPage = Number.parseInt(url.searchParams.get('p') ?? '1', 10);
  const page = Number.isFinite(rawPage) && rawPage > 1 ? rawPage : 1;

  const hashHint = url.hash.replace(/^#/, '').trim().toLowerCase();
  const titleHint = linkTitle.trim().toLowerCase();
  const vertical = VERTICAL_HINTS.has(hashHint) || VERTICAL_HINTS.has(titleHint);

  const canonicalUrl = page > 1
    ? `https://www.bilibili.com/video/${bvid}/?p=${page}`
    : `https://www.bilibili.com/video/${bvid}/`;

  const embedParams = new URLSearchParams({
    bvid,
    page: String(page),
    danmaku: '0',
    high_quality: '1',
    autoplay: '0',
  });

  return {
    bvid,
    page,
    vertical,
    canonicalUrl,
    embedUrl: `https://player.bilibili.com/player.html?${embedParams.toString()}`,
  };
}

function textContent(node: HastNode): string {
  if (node.type === 'text') return node.value ?? '';
  if (!Array.isArray(node.children)) return '';
  return node.children.map(textContent).join('');
}

function extractStandaloneLink(paragraph: HastNode): HastNode | undefined {
  if (paragraph.type !== 'element' || paragraph.tagName !== 'p') return undefined;
  if (!Array.isArray(paragraph.children)) return undefined;

  const meaningful = paragraph.children.filter((child) => !(
    child.type === 'text' && (child.value ?? '').trim() === ''
  ));
  if (meaningful.length !== 1) return undefined;

  const onlyChild = meaningful[0];
  if (onlyChild.type !== 'element' || onlyChild.tagName !== 'a') return undefined;
  return onlyChild;
}

function buildEmbedFigure(video: BilibiliVideoInfo, label: string): HastNode {
  const captionText = label || `在 B 站观看 ${video.bvid}`;
  const figureClasses = video.vertical
    ? ['video-embed', 'video-embed--vertical']
    : ['video-embed'];

  return {
    type: 'element',
    tagName: 'figure',
    properties: { className: figureClasses },
    children: [
      {
        type: 'element',
        tagName: 'div',
        properties: { className: ['video-embed__frame'] },
        children: [
          {
            type: 'element',
            tagName: 'iframe',
            properties: {
              src: video.embedUrl,
              title: captionText,
              loading: 'lazy',
              referrerPolicy: 'no-referrer',
              allowFullScreen: true,
            },
            children: [],
          },
        ],
      },
      {
        type: 'element',
        tagName: 'figcaption',
        properties: { className: ['video-embed__caption'] },
        children: [
          {
            type: 'element',
            tagName: 'a',
            properties: {
              href: video.canonicalUrl,
              target: '_blank',
              rel: ['noopener', 'noreferrer'],
            },
            children: [{ type: 'text', value: captionText }],
          },
        ],
      },
    ],
  };
}

function transformChildren(node: HastNode): void {
  if (!Array.isArray(node.children)) return;

  for (let i = 0; i < node.children.length; i += 1) {
    const child = node.children[i];
    const link = extractStandaloneLink(child);
    if (link) {
      const href = typeof link.properties?.href === 'string' ? link.properties.href : '';
      const title = typeof link.properties?.title === 'string' ? link.properties.title : '';
      const video = parseBilibiliVideoUrl(href, title);
      if (video) {
        const rawLabel = textContent(link).trim();
        const label = rawLabel && rawLabel !== href ? rawLabel : '';
        node.children[i] = buildEmbedFigure(video, label);
        continue;
      }
    }
    transformChildren(child);
  }
}

export function rehypeBilibiliEmbed() {
  return (tree: HastNode) => {
    transformChildren(tree);
  };
}
