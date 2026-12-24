import { describe, expect, it } from 'vitest';
import { countCodeLines, rehypeCodeEnhance, type HastNode } from './rehype-code-enhance';

function makeShikiPre(language: string, lineCount: number): HastNode {
  return {
    type: 'element',
    tagName: 'pre',
    properties: {
      className: ['astro-code', 'github-dark'],
      dataLanguage: language,
    },
    children: [
      {
        type: 'element',
        tagName: 'code',
        properties: {},
        children: Array.from({ length: lineCount }, (_, i) => ({
          type: 'element',
          tagName: 'span',
          properties: { className: ['line'] },
          children: [{ type: 'text', value: `line ${i + 1}` }],
        })),
      },
    ],
  };
}

describe('rehypeCodeEnhance', () => {
  it('为普通代码块包装语言标签与一键复制按钮，不折叠短代码', () => {
    const tree: HastNode = {
      type: 'root',
      children: [makeShikiPre('python', 6)],
    };

    rehypeCodeEnhance()(tree);

    const wrapper = tree.children?.[0];
    expect(wrapper?.properties?.className).toEqual(['code-block']);
    expect(wrapper?.properties?.['data-collapsible']).toBeUndefined();

    const head = wrapper?.children?.[0];
    const langNode = head?.children?.[0];
    expect(langNode?.children?.[0]?.value).toBe('Python');

    const copyBtn = head?.children?.[1]?.children?.[0];
    expect(copyBtn?.properties?.command).toBe('--copy');
    expect(copyBtn?.properties?.commandfor).toBe('code-block-1');

    const pre = wrapper?.children?.[1]?.children?.[0];
    expect(pre?.properties?.id).toBe('code-block-1');
    expect(pre?.properties?.tabIndex).toBe(0);
  });

  it('超过 18 行的代码块自动折叠并生成展开按钮', () => {
    const pre = makeShikiPre('ts', 24);
    expect(countCodeLines(pre)).toBe(24);

    const tree: HastNode = { type: 'root', children: [pre] };
    rehypeCodeEnhance()(tree);

    const wrapper = tree.children?.[0];
    expect(wrapper?.properties?.['data-collapsible']).toBe('true');
    expect(wrapper?.properties?.['data-collapsed']).toBe('true');

    const toggle = wrapper?.children?.[2];
    expect(toggle?.tagName).toBe('button');
    expect(toggle?.properties?.ariaExpanded).toBe('false');
    expect(toggle?.children?.[0]?.value).toBe('展开全部 24 行');
  });
});
