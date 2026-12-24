export interface HastNode {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const COLLAPSE_LINE_THRESHOLD = 18;

const LANG_LABELS: Record<string, string> = {
  js: 'JavaScript',
  javascript: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  jsx: 'JSX',
  py: 'Python',
  python: 'Python',
  sh: 'Shell',
  bash: 'Bash',
  zsh: 'Zsh',
  shell: 'Shell',
  rs: 'Rust',
  rust: 'Rust',
  go: 'Go',
  c: 'C',
  cpp: 'C++',
  'c++': 'C++',
  objc: 'Objective-C',
  'objective-c': 'Objective-C',
  'objective-c++': 'Objective-C++',
  swift: 'Swift',
  sol: 'Solidity',
  solidity: 'Solidity',
  html: 'HTML',
  css: 'CSS',
  json: 'JSON',
  jsonc: 'JSONC',
  yaml: 'YAML',
  yml: 'YAML',
  toml: 'TOML',
  md: 'Markdown',
  markdown: 'Markdown',
  sql: 'SQL',
  diff: 'Diff',
  asm: 'Assembly',
  text: 'Text',
  plaintext: 'Text',
  txt: 'Text',
};

function classListOf(node: HastNode): string[] {
  const raw = node.properties?.className;
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string');
  if (typeof raw === 'string') return raw.trim().split(/\s+/).filter(Boolean);
  return [];
}

function readLanguage(pre: HastNode): string {
  const props = pre.properties ?? {};
  const fromData = props.dataLanguage ?? props['data-language'];
  if (typeof fromData === 'string' && fromData.trim()) {
    const key = fromData.trim().toLowerCase();
    return LANG_LABELS[key] ?? fromData.trim();
  }

  const code = pre.children?.find((c) => c.type === 'element' && c.tagName === 'code');
  if (code) {
    for (const cls of classListOf(code)) {
      if (cls.startsWith('language-')) {
        const key = cls.slice('language-'.length).toLowerCase();
        return LANG_LABELS[key] ?? cls.slice('language-'.length);
      }
    }
  }
  return 'Text';
}

function countLineSpans(node: HastNode): number {
  let count = 0;
  if (node.type === 'element' && node.tagName === 'span' && classListOf(node).includes('line')) {
    return 1;
  }
  if (!Array.isArray(node.children)) return 0;
  for (const child of node.children) {
    count += countLineSpans(child);
  }
  return count;
}

function collectText(node: HastNode): string {
  if (node.type === 'text') return node.value ?? '';
  if (!Array.isArray(node.children)) return '';
  return node.children.map(collectText).join('');
}

export function countCodeLines(pre: HastNode): number {
  const bySpans = countLineSpans(pre);
  if (bySpans > 0) return bySpans;
  const text = collectText(pre).replace(/\n$/, '');
  if (!text) return 0;
  return text.split('\n').length;
}

function isTargetPre(node: HastNode): boolean {
  if (node.type !== 'element' || node.tagName !== 'pre') return false;
  const classes = classListOf(node);
  if (classes.includes('astro-code')) return true;
  return Boolean(node.children?.some((c) => c.type === 'element' && c.tagName === 'code'));
}

function buildCopySvg(kind: 'copy' | 'check'): HastNode {
  if (kind === 'copy') {
    return {
      type: 'element',
      tagName: 'svg',
      properties: {
        className: ['copy-btn__icon', 'copy-btn__icon--copy'],
        viewBox: '0 0 16 16',
        width: '14',
        height: '14',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: '1.5',
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        ariaHidden: 'true',
      },
      children: [
        {
          type: 'element',
          tagName: 'rect',
          properties: { x: '5.5', y: '5.5', width: '8', height: '8', rx: '1.5' },
          children: [],
        },
        {
          type: 'element',
          tagName: 'path',
          properties: { d: 'M10.5 5.5V3.75A1.25 1.25 0 0 0 9.25 2.5h-5.5A1.25 1.25 0 0 0 2.5 3.75v5.5A1.25 1.25 0 0 0 3.75 10.5H5.5' },
          children: [],
        },
      ],
    };
  }

  return {
    type: 'element',
    tagName: 'svg',
    properties: {
      className: ['copy-btn__icon', 'copy-btn__icon--check'],
      viewBox: '0 0 16 16',
      width: '14',
      height: '14',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: '1.8',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      ariaHidden: 'true',
    },
    children: [
      {
        type: 'element',
        tagName: 'path',
        properties: { d: 'M3.5 8.5 6.5 11.5 12.5 4.5' },
        children: [],
      },
    ],
  };
}

function wrapCodeBlock(pre: HastNode, index: number): HastNode {
  const lang = readLanguage(pre);
  const lines = countCodeLines(pre);
  const collapsible = lines > COLLAPSE_LINE_THRESHOLD;
  const codeId = `code-block-${index}`;

  pre.properties ??= {};
  pre.properties.id = codeId;
  pre.properties.tabIndex = 0;

  const headChildren: HastNode[] = [
    {
      type: 'element',
      tagName: 'span',
      properties: { className: ['code-block__lang'] },
      children: [{ type: 'text', value: collapsible ? `${lang} · ${lines} 行` : lang }],
    },
    {
      type: 'element',
      tagName: 'span',
      properties: { className: ['copy'] },
      children: [
        {
          type: 'element',
          tagName: 'button',
          properties: {
            type: 'button',
            className: ['copy-btn'],
            command: '--copy',
            commandfor: codeId,
            ariaLabel: `复制 ${lang} 代码`,
          },
          children: [
            buildCopySvg('copy'),
            buildCopySvg('check'),
            {
              type: 'element',
              tagName: 'span',
              properties: { className: ['copy-btn__label'] },
              children: [{ type: 'text', value: '复制' }],
            },
          ],
        },
        {
          type: 'element',
          tagName: 'span',
          properties: { className: ['copy-tip'], role: 'status' },
          children: [],
        },
      ],
    },
  ];

  const children: HastNode[] = [
    {
      type: 'element',
      tagName: 'div',
      properties: { className: ['code-block__head'] },
      children: headChildren,
    },
    {
      type: 'element',
      tagName: 'div',
      properties: { className: ['code-block__body'] },
      children: [pre],
    },
  ];

  if (collapsible) {
    children.push({
      type: 'element',
      tagName: 'button',
      properties: {
        type: 'button',
        className: ['code-block__toggle'],
        ariaExpanded: 'false',
        'data-lines': String(lines),
      },
      children: [{ type: 'text', value: `展开全部 ${lines} 行` }],
    });
  }

  return {
    type: 'element',
    tagName: 'div',
    properties: {
      className: ['code-block'],
      ...(collapsible ? { 'data-collapsible': 'true', 'data-collapsed': 'true' } : {}),
    },
    children,
  };
}

/**
 * 为 Shiki 代码块补充顶栏（语言标签 + Invoker Commands 一键复制按钮）与长代码块折叠开关。
 */
export function rehypeCodeEnhance() {
  return (tree: HastNode) => {
    let counter = 0;

    function visit(node: HastNode): void {
      if (!Array.isArray(node.children)) return;
      if (node.type === 'element' && classListOf(node).includes('code-block')) return;

      for (let i = 0; i < node.children.length; i += 1) {
        const child = node.children[i];
        if (isTargetPre(child)) {
          counter += 1;
          node.children[i] = wrapCodeBlock(child, counter);
          continue;
        }
        visit(child);
      }
    }

    visit(tree);
  };
}
