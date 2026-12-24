import { describe, expect, it } from 'vitest';
import {
  parseStandaloneIframe,
  rehypeHtmlEmbed,
  type HastNode,
} from './rehype-html-embed';

describe('parseStandaloneIframe', () => {
  it('解析标准 iframe 标签并规范化高度与标题', () => {
    const parsed = parseStandaloneIframe(
      '<iframe src="https://dedede-mono.viola.workers.dev" title="的地得体在线演示" height="620"></iframe>',
    );
    expect(parsed).toMatchObject({
      src: 'https://dedede-mono.viola.workers.dev',
      title: '的地得体在线演示',
      height: '620px',
      showCaption: true,
    });
  });

  it('支持 data-aspect 与关闭底部说明', () => {
    const parsed = parseStandaloneIframe(
      '<iframe src="https://example.com/demo" data-aspect="16/9" data-caption="false" allowfullscreen></iframe>',
    );
    expect(parsed).toMatchObject({
      src: 'https://example.com/demo',
      title: 'example.com/demo',
      aspect: '16 / 9',
      showCaption: false,
    });
    expect(parsed?.attrs.allowfullscreen).toBe(true);
  });

  it('忽略非独立 iframe 的自定义 HTML 片段', () => {
    expect(parseStandaloneIframe('<div class="box"><iframe src="https://example.com"></iframe></div>'))
      .toBeUndefined();
    expect(parseStandaloneIframe('<details><summary>展开</summary><p>内容</p></details>'))
      .toBeUndefined();
  });
});

describe('rehypeHtmlEmbed', () => {
  it('将独立 raw iframe 节点转为带外链说明的 figure 容器并补齐默认属性', () => {
    const tree: HastNode = {
      type: 'root',
      children: [
        {
          type: 'raw',
          value: '<iframe src="https://dedede-mono.viola.workers.dev" title="的地得体在线演示" height="620"></iframe>',
        },
      ],
    };

    rehypeHtmlEmbed()(tree);

    const figure = tree.children?.[0];
    expect(figure?.tagName).toBe('figure');
    expect(figure?.properties?.className).toEqual(['html-embed', 'html-embed--iframe']);

    const frame = figure?.children?.[0];
    expect(frame?.properties?.className).toEqual(['html-embed__frame']);
    expect(frame?.properties?.style).toBe('--embed-height: 620px');

    const iframe = frame?.children?.[0];
    expect(iframe?.tagName).toBe('iframe');
    expect(iframe?.properties?.src).toBe('https://dedede-mono.viola.workers.dev');
    expect(iframe?.properties?.title).toBe('的地得体在线演示');
    expect(iframe?.properties?.loading).toBe('lazy');
    expect(iframe?.properties?.referrerPolicy).toBe('strict-origin-when-cross-origin');

    const captionLink = figure?.children?.[1]?.children?.[0];
    expect(captionLink?.tagName).toBe('a');
    expect(captionLink?.properties?.href).toBe('https://dedede-mono.viola.workers.dev');
    expect(captionLink?.children?.[0]?.value).toBe('的地得体在线演示（新窗口打开）');
  });

  it('支持处理被 remark 包进段落里的成对 raw iframe 节点', () => {
    const tree: HastNode = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'p',
          properties: {},
          children: [
            { type: 'raw', value: '<iframe src="https://example.com/embed" loading="eager">' },
            { type: 'raw', value: '</iframe>' },
          ],
        },
      ],
    };

    rehypeHtmlEmbed()(tree);

    const figure = tree.children?.[0];
    expect(figure?.tagName).toBe('figure');
    const iframe = figure?.children?.[0]?.children?.[0];
    expect(iframe?.properties?.loading).toBe('eager');
  });

  it('保留其他任意原生 HTML 块不做破坏性改写', () => {
    const tree: HastNode = {
      type: 'root',
      children: [
        {
          type: 'raw',
          value: '<div class="custom-widget"><button type="button">试一下</button></div>',
        },
      ],
    };

    rehypeHtmlEmbed()(tree);

    expect(tree.children?.[0]).toEqual({
      type: 'raw',
      value: '<div class="custom-widget"><button type="button">试一下</button></div>',
    });
  });
});
