export interface HastNode {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

export interface ParsedIframe {
  attrs: Record<string, string | boolean>;
  src: string;
  title: string;
  height?: string;
  aspect?: string;
  showCaption: boolean;
}

const STANDALONE_IFRAME_RE = /^<iframe\b([^>]*)>([\s\S]*?)<\/iframe>$/i;
const ATTR_RE = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const SAFE_DIMENSION_RE = /^\d+(?:\.\d+)?(?:px|rem|em|vh|svh|dvh|%)?$/;
const SAFE_ASPECT_RE = /^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/;
const BOOLEAN_ATTRS = new Set(['allowfullscreen', 'credentialless']);

function decodeEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function normalizeDimension(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!SAFE_DIMENSION_RE.test(trimmed)) return undefined;
  return /^\d+(?:\.\d+)?$/.test(trimmed) ? `${trimmed}px` : trimmed;
}

function normalizeAspect(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!SAFE_ASPECT_RE.test(trimmed)) return undefined;
  return trimmed.replace(/\s*\/\s*/, ' / ');
}

function defaultLabelForSrc(src: string): string {
  try {
    const url = new URL(src);
    return url.pathname === '/' ? url.host : `${url.host}${url.pathname}`;
  } catch {
    return src;
  }
}

export function parseStandaloneIframe(rawHtml: string): ParsedIframe | undefined {
  const match = STANDALONE_IFRAME_RE.exec(rawHtml.trim());
  if (!match) return undefined;

  const attrSource = match[1] ?? '';
  const attrs: Record<string, string | boolean> = {};
  for (const attrMatch of attrSource.matchAll(ATTR_RE)) {
    const rawName = attrMatch[1].toLowerCase();
    const rawValue = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4];
    if (rawValue === undefined) {
      attrs[rawName] = BOOLEAN_ATTRS.has(rawName) ? true : '';
    } else {
      attrs[rawName] = decodeEntities(rawValue);
    }
  }

  const src = typeof attrs.src === 'string' ? attrs.src.trim() : '';
  if (!src) return undefined;

  const rawHeight = typeof attrs['data-height'] === 'string'
    ? attrs['data-height']
    : (typeof attrs.height === 'string' ? attrs.height : undefined);
  const rawAspect = typeof attrs['data-aspect'] === 'string' ? attrs['data-aspect'] : undefined;
  const rawCaption = typeof attrs['data-caption'] === 'string'
    ? attrs['data-caption'].trim().toLowerCase()
    : undefined;
  const title = typeof attrs.title === 'string' && attrs.title.trim()
    ? attrs.title.trim()
    : defaultLabelForSrc(src);

  return {
    attrs,
    src,
    title,
    height: normalizeDimension(rawHeight),
    aspect: normalizeAspect(rawAspect),
    showCaption: rawCaption !== 'false' && rawCaption !== '0' && rawCaption !== 'none',
  };
}

function buildIframeFigure(parsed: ParsedIframe): HastNode {
  const iframeProps: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(parsed.attrs)) {
    if (key === 'height' || key === 'width' || key === 'frameborder' || key.startsWith('data-')) {
      continue;
    }
    if (key === 'allowfullscreen') {
      iframeProps.allowFullScreen = true;
      continue;
    }
    if (key === 'referrerpolicy') {
      iframeProps.referrerPolicy = value;
      continue;
    }
    iframeProps[key] = value;
  }

  iframeProps.src = parsed.src;
  iframeProps.title = parsed.title;
  iframeProps.loading ??= 'lazy';
  iframeProps.referrerPolicy ??= 'strict-origin-when-cross-origin';

  const frameClasses = ['html-embed__frame'];
  const frameStyles: string[] = [];
  if (parsed.aspect) {
    frameClasses.push('html-embed__frame--aspect');
    frameStyles.push(`--embed-aspect: ${parsed.aspect}`);
  }
  if (parsed.height) {
    frameStyles.push(`--embed-height: ${parsed.height}`);
  }

  const children: HastNode[] = [
    {
      type: 'element',
      tagName: 'div',
      properties: {
        className: frameClasses,
        ...(frameStyles.length ? { style: frameStyles.join('; ') } : {}),
      },
      children: [
        {
          type: 'element',
          tagName: 'iframe',
          properties: iframeProps,
          children: [],
        },
      ],
    },
  ];

  if (parsed.showCaption) {
    const isHttp = /^https?:\/\//i.test(parsed.src);
    const captionChild: HastNode = isHttp
      ? {
          type: 'element',
          tagName: 'a',
          properties: {
            href: parsed.src,
            target: '_blank',
            rel: ['noopener', 'noreferrer'],
          },
          children: [{ type: 'text', value: `${parsed.title}（新窗口打开）` }],
        }
      : { type: 'text', value: parsed.title };

    children.push({
      type: 'element',
      tagName: 'figcaption',
      properties: { className: ['html-embed__caption'] },
      children: [captionChild],
    });
  }

  return {
    type: 'element',
    tagName: 'figure',
    properties: { className: ['html-embed', 'html-embed--iframe'] },
    children,
  };
}

function extractStandaloneRawIframe(node: HastNode): ParsedIframe | undefined {
  if (node.type === 'raw' && typeof node.value === 'string') {
    return parseStandaloneIframe(node.value);
  }

  if (node.type === 'element' && node.tagName === 'p' && Array.isArray(node.children)) {
    const meaningful = node.children.filter((child) => !(
      child.type === 'text' && (child.value ?? '').trim() === ''
    ));
    if (meaningful.length === 1 && meaningful[0].type === 'raw' && typeof meaningful[0].value === 'string') {
      return parseStandaloneIframe(meaningful[0].value);
    }
    if (
      meaningful.length === 2
      && meaningful[0].type === 'raw'
      && meaningful[1].type === 'raw'
      && typeof meaningful[0].value === 'string'
      && typeof meaningful[1].value === 'string'
    ) {
      return parseStandaloneIframe(`${meaningful[0].value}${meaningful[1].value}`);
    }
  }

  return undefined;
}

function transformChildren(node: HastNode): void {
  if (!Array.isArray(node.children)) return;

  for (let i = 0; i < node.children.length; i += 1) {
    const child = node.children[i];
    const parsed = extractStandaloneRawIframe(child);
    if (parsed) {
      node.children[i] = buildIframeFigure(parsed);
      continue;
    }
    transformChildren(child);
  }
}

/**
 * 将 Markdown 中独立书写的裸 <iframe> 包装为响应式的 <figure class="html-embed"> 容器，
 * 自动补齐 lazy loading、标题与外链说明（RSS 阅读器剥离 iframe 时仍保留直达入口）；
 * 其他自定义原生 HTML 块原样透传给 rehype-raw 渲染。
 */
export function rehypeHtmlEmbed() {
  return (tree: HastNode) => {
    transformChildren(tree);
  };
}
