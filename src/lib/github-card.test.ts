import { describe, expect, it } from 'vitest';
import { parseGitHubUrl, rehypeGitHubLinks, type HastNode } from './github-card';

describe('parseGitHubUrl', () => {
  it('解析仓库主页链接', () => {
    expect(parseGitHubUrl('https://github.com/iola1999/dedede-mono')).toEqual({
      kind: 'repo',
      owner: 'iola1999',
      repo: 'dedede-mono',
      canonicalUrl: 'https://github.com/iola1999/dedede-mono',
      apiUrl: 'https://api.github.com/repos/iola1999/dedede-mono',
      ogImageUrl: 'https://opengraph.githubassets.com/1/iola1999/dedede-mono',
      fallbackTitle: 'iola1999/dedede-mono',
      fallbackSubtitle: 'GitHub 开源仓库',
    });
  });

  it('解析 Issue 与 PR 链接', () => {
    const issue = parseGitHubUrl('https://github.com/iola1999/hackios-redmi-k90-annibale/issues/46');
    expect(issue).toMatchObject({
      kind: 'issue',
      owner: 'iola1999',
      repo: 'hackios-redmi-k90-annibale',
      number: 46,
      apiUrl: 'https://api.github.com/repos/iola1999/hackios-redmi-k90-annibale/issues/46',
      ogImageUrl: 'https://opengraph.githubassets.com/1/iola1999/hackios-redmi-k90-annibale/issues/46',
    });

    const pr = parseGitHubUrl('https://github.com/iola1999/dedede-mono/pull/12#discussion_r1');
    expect(pr).toMatchObject({
      kind: 'pull',
      number: 12,
      apiUrl: 'https://api.github.com/repos/iola1999/dedede-mono/pulls/12',
      ogImageUrl: 'https://opengraph.githubassets.com/1/iola1999/dedede-mono/pull/12',
    });
  });

  it('解析 Releases 与具体 Tag 链接，并跳过直接下载链接', () => {
    const releases = parseGitHubUrl('https://github.com/iola1999/dedede-mono/releases');
    expect(releases).toMatchObject({
      kind: 'releases',
      apiUrl: 'https://api.github.com/repos/iola1999/dedede-mono/releases/latest',
      ogImageUrl: 'https://opengraph.githubassets.com/1/iola1999/dedede-mono',
    });

    const tag = parseGitHubUrl('https://github.com/iola1999/dedede-mono/releases/tag/v2.0.0');
    expect(tag).toMatchObject({
      kind: 'release',
      tag: 'v2.0.0',
      apiUrl: 'https://api.github.com/repos/iola1999/dedede-mono/releases/tags/v2.0.0',
      ogImageUrl: 'https://opengraph.githubassets.com/1/iola1999/dedede-mono/releases/tag/v2.0.0',
    });

    expect(
      parseGitHubUrl('https://github.com/iola1999/dedede-mono/releases/latest/download/dedede-mono.zip'),
    ).toBeUndefined();
  });

  it('解析仓库内文件/目录与用户主页链接', () => {
    const blob = parseGitHubUrl('https://github.com/chromiumembedded/cef/blob/master/include/internal/cef_types.h#L154');
    expect(blob).toMatchObject({
      kind: 'path',
      owner: 'chromiumembedded',
      repo: 'cef',
      subpath: 'include/internal/cef_types.h',
      apiUrl: 'https://api.github.com/repos/chromiumembedded/cef',
    });

    const user = parseGitHubUrl('https://github.com/iola1999');
    expect(user).toMatchObject({
      kind: 'user',
      owner: 'iola1999',
      apiUrl: 'https://api.github.com/users/iola1999',
    });
  });

  it('忽略非 GitHub 域名和保留路径', () => {
    expect(parseGitHubUrl('https://678234.xyz/')).toBeUndefined();
    expect(parseGitHubUrl('https://github.com/')).toBeUndefined();
    expect(parseGitHubUrl('https://github.com/topics/rust')).toBeUndefined();
    expect(parseGitHubUrl('https://github.com/settings/profile')).toBeUndefined();
  });
});

describe('rehypeGitHubLinks', () => {
  it('为命中的 GitHub 文本链接追加 gh-link 类名，跳过图片与非目标链接', () => {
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
              properties: { href: 'https://github.com/justfont/The-Write-Right-Font' },
              children: [{ type: 'text', value: '就是不错字' }],
            },
            {
              type: 'element',
              tagName: 'a',
              properties: { href: 'https://github.com/iola1999/dedede-mono/releases/latest/download/dedede-mono.zip' },
              children: [{ type: 'text', value: '下载包' }],
            },
            {
              type: 'element',
              tagName: 'a',
              properties: { href: 'https://github.com/iola1999/dedede-mono' },
              children: [{ type: 'element', tagName: 'img', properties: { src: '/a.png' }, children: [] }],
            },
            {
              type: 'element',
              tagName: 'a',
              properties: { href: 'https://678234.xyz/' },
              children: [{ type: 'text', value: '博客' }],
            },
          ],
        },
      ],
    };

    rehypeGitHubLinks()(tree);

    const links = tree.children?.[0]?.children ?? [];
    expect(links[0]?.properties?.className).toEqual(['gh-link']);
    expect(links[1]?.properties?.className).toBeUndefined();
    expect(links[2]?.properties?.className).toBeUndefined();
    expect(links[3]?.properties?.className).toBeUndefined();
  });
});
