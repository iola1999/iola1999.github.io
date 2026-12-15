import { describe, it, expect } from 'vitest';
import {
  parseBilibiliVideoUrl,
  rehypeBilibiliEmbed,
  type HastNode,
} from './rehype-bilibili-embed';

describe('parseBilibiliVideoUrl', () => {
  it('解析标准横屏 B 站视频链接', () => {
    expect(parseBilibiliVideoUrl('https://www.bilibili.com/video/BV1eDxF6bE2h/')).toEqual({
      bvid: 'BV1eDxF6bE2h',
      page: 1,
      vertical: false,
      canonicalUrl: 'https://www.bilibili.com/video/BV1eDxF6bE2h/',
      embedUrl:
        'https://player.bilibili.com/player.html?bvid=BV1eDxF6bE2h&page=1&danmaku=0&high_quality=1&autoplay=0',
    });
  });

  it('通过 #vertical 或 title 标记识别竖屏视频并清理规范链接中的 hash', () => {
    const byHash = parseBilibiliVideoUrl('https://www.bilibili.com/video/BV1qj1Xz3EG3/#vertical');
    expect(byHash?.vertical).toBe(true);
    expect(byHash?.canonicalUrl).toBe('https://www.bilibili.com/video/BV1qj1Xz3EG3/');

    const byTitle = parseBilibiliVideoUrl('https://www.bilibili.com/video/BV1qj1Xz3EG3/', '9:16');
    expect(byTitle?.vertical).toBe(true);
  });

  it('保留分 P 参数', () => {
    const info = parseBilibiliVideoUrl('https://m.bilibili.com/video/BV1RnCbzYETU?p=2');
    expect(info?.page).toBe(2);
    expect(info?.canonicalUrl).toBe('https://www.bilibili.com/video/BV1RnCbzYETU/?p=2');
    expect(info?.embedUrl).toContain('page=2');
  });

  it('忽略非 B 站视频链接', () => {
    expect(parseBilibiliVideoUrl('https://www.bilibili.com/')).toBeUndefined();
    expect(parseBilibiliVideoUrl('https://github.com/iola1999/hackios-redmi-k90-annibale')).toBeUndefined();
    expect(parseBilibiliVideoUrl('/2026/11/10/HackiOS-Redmi-K90-iOS26/')).toBeUndefined();
  });
});

describe('rehypeBilibiliEmbed', () => {
  it('将独立段落中的 B 站视频链接转为 figure 播放器并保留 figcaption 原链接', () => {
    const tree: HastNode = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'p',
          properties: {},
          children: [
            {
              type: 'element',
              tagName: 'a',
              properties: { href: 'https://www.bilibili.com/video/BV1qj1Xz3EG3/#vertical' },
              children: [{ type: 'text', value: '红米 K90 刷 iOS26 进展 2：挺流畅了' }],
            },
          ],
        },
      ],
    };

    rehypeBilibiliEmbed()(tree);

    const figure = tree.children?.[0];
    expect(figure?.tagName).toBe('figure');
    expect(figure?.properties?.className).toEqual(['video-embed', 'video-embed--vertical']);

    const iframe = figure?.children?.[0]?.children?.[0];
    expect(iframe?.tagName).toBe('iframe');
    expect(iframe?.properties?.src).toContain('bvid=BV1qj1Xz3EG3');
    expect(iframe?.properties?.src).toContain('autoplay=0');
    expect(iframe?.properties?.loading).toBe('lazy');
    expect(iframe?.properties?.title).toBe('红米 K90 刷 iOS26 进展 2：挺流畅了');

    const captionLink = figure?.children?.[1]?.children?.[0];
    expect(captionLink?.tagName).toBe('a');
    expect(captionLink?.properties?.href).toBe('https://www.bilibili.com/video/BV1qj1Xz3EG3/');
  });

  it('保留行内文字中的 B 站链接不做转换', () => {
    const tree: HastNode = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'p',
          properties: {},
          children: [
            { type: 'text', value: '演示见 ' },
            {
              type: 'element',
              tagName: 'a',
              properties: { href: 'https://www.bilibili.com/video/BV1eDxF6bE2h/' },
              children: [{ type: 'text', value: 'B 站视频' }],
            },
          ],
        },
      ],
    };

    rehypeBilibiliEmbed()(tree);

    expect(tree.children?.[0]?.tagName).toBe('p');
  });
});
