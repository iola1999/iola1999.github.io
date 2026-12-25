import { describe, expect, it } from 'vitest';
import type { CollectionEntry } from 'astro:content';
import {
  absoluteUrl,
  absolutizeHtml,
  breadcrumbJsonLd,
  excerptFromMarkdown,
  extractMarkdownImages,
  personJsonLd,
  postDescription,
  postImage,
  postJsonLd,
  postOgImagePath,
  stripMarkdown,
  truncateDescription,
  versionedImagePath,
  websiteJsonLd,
} from './seo';

function mockPost(overrides: Partial<CollectionEntry<'posts'>> = {}): CollectionEntry<'posts'> {
  return {
    id: 'Example-Post',
    collection: 'posts',
    body: '第一段正文，应该成为摘要。\n\n![图](/upload/example.png)',
    data: {
      title: '示例文章',
      date: new Date('2026-06-18T20:00:00+08:00'),
      category: '折腾',
      tags: ['SEO', 'Astro'],
      draft: false,
    },
    ...overrides,
  } as CollectionEntry<'posts'>;
}

describe('seo helpers', () => {
  it('normalizes absolute URLs against site URL', () => {
    expect(absoluteUrl('/a/b/')).toBe('https://678234.xyz/a/b/');
    expect(absoluteUrl('https://example.com/x')).toBe('https://example.com/x');
  });

  it('strips common markdown syntax for descriptions', () => {
    expect(stripMarkdown('## 标题\n\n这是 [链接](https://example.com) 和 `code`。'))
      .toBe('标题 这是 链接 和 code。');
  });

  it('strips embedded style, script, and iframe blocks from excerpts', () => {
    const markdown = [
      '<style>.demo { color: red; }</style>',
      '<iframe src="https://example.com/demo">不支持 iframe</iframe>',
      '<script>console.log("hi")</script>',
      '真正的文章正文段落，应该作为摘要被提取出来。',
    ].join('\n\n');
    expect(excerptFromMarkdown(markdown)).toBe('真正的文章正文段落，应该作为摘要被提取出来。');
  });

  it('skips disclaimer paragraphs when deriving excerpts', () => {
    const markdown = '> 声明：本文包含 AI 辅助创作。\n\n真正的正文从这里开始，应该用于 SEO 摘要。';
    expect(excerptFromMarkdown(markdown)).toBe('真正的正文从这里开始，应该用于 SEO 摘要。');
  });

  it('skips markdown headings when deriving excerpts', () => {
    const markdown = '> 声明：本文仅记录个人测试。\n\n## 结论\n\n这是一段足够完整的正文摘要，不应该被前面的标题替代。';
    expect(excerptFromMarkdown(markdown)).toBe('这是一段足够完整的正文摘要，不应该被前面的标题替代。');
  });

  it('truncates long descriptions', () => {
    expect(truncateDescription('a'.repeat(200))).toHaveLength(160);
  });

  it('prefers explicit post description and image', () => {
    const post = mockPost({
      data: {
        ...mockPost().data,
        description: '手写摘要',
        ogImage: '/custom-og.png',
      },
    });
    expect(postDescription(post)).toBe('手写摘要');
    expect(postImage(post)).toBe('/custom-og.png?v=20261225-hackios-ir');
  });

  it('uses generated post OG card by default', () => {
    expect(postOgImagePath(mockPost())).toBe('/og/posts/Example-Post.png');
    expect(postImage(mockPost())).toBe('/og/posts/Example-Post.png?v=20261225-hackios-ir');
  });

  it('appends OG image version without dropping existing query strings', () => {
    expect(versionedImagePath('/og/example.png?x=1')).toBe('/og/example.png?x=1&v=20261225-hackios-ir');
  });

  it('absolutizes root-relative src/href/srcset in RSS content HTML', () => {
    const html = '<picture><source type="image/webp" srcset="/optimized/a-768w.webp 768w, /optimized/a-1536w.webp 1536w"/>'
      + '<img src="/upload/a.png" alt=""/></picture><a href="/2026/06/18/Example-Post/">继续阅读</a>';
    const out = absolutizeHtml(html);
    expect(out).toContain('srcset="https://678234.xyz/optimized/a-768w.webp 768w, https://678234.xyz/optimized/a-1536w.webp 1536w"');
    expect(out).toContain('src="https://678234.xyz/upload/a.png"');
    expect(out).toContain('href="https://678234.xyz/2026/06/18/Example-Post/"');
  });

  it('leaves absolute, protocol-relative and anchor URLs untouched', () => {
    const html = '<a href="https://example.com/x">a</a><img src="//cdn.example.com/i.png"/><a href="#section">b</a>';
    expect(absolutizeHtml(html)).toBe(html);
  });

  it('builds BlogPosting JSON-LD with canonical article URL and body images', () => {
    const jsonLd = postJsonLd(mockPost());
    expect(jsonLd['@type']).toBe('BlogPosting');
    expect(jsonLd.url).toBe('https://678234.xyz/2026/06/18/Example-Post/');
    expect(jsonLd.keywords).toEqual(['折腾', 'SEO', 'Astro']);
    expect(jsonLd.image).toEqual([
      'https://678234.xyz/og/posts/Example-Post.png?v=20261225-hackios-ir',
      'https://678234.xyz/upload/example.png',
    ]);
    expect((jsonLd.author as Record<string, unknown>).sameAs).toEqual(['https://github.com/iola1999']);
  });

  it('extracts deduplicated markdown images while ignoring fenced code blocks', () => {
    const md = [
      '[![首图](/upload/a.png)](/upload/a.png)',
      '![重复](/upload/a.png)',
      '![外链](https://cdn.example.com/b.webp "说明")',
      '```markdown',
      '![代码块内忽略](/upload/ignored.png)',
      '```',
    ].join('\n\n');
    expect(extractMarkdownImages(md)).toEqual([
      'https://678234.xyz/upload/a.png',
      'https://cdn.example.com/b.webp',
    ]);
  });

  it('omits plaintext email in Person JSON-LD and keeps tagline in WebSite JSON-LD', () => {
    const person = personJsonLd();
    expect(person.email).toBeUndefined();
    expect(person.sameAs).toEqual(['https://github.com/iola1999']);

    const site = websiteJsonLd();
    expect(site.alternateName).toBe('影言 · 个人博客');
    expect(typeof site.description).toBe('string');
  });

  it('builds BreadcrumbList JSON-LD', () => {
    const jsonLd = breadcrumbJsonLd([
      { name: '首页', href: '/' },
      { name: '文章', href: '/2026/06/18/Example-Post/' },
    ]);
    expect(jsonLd['@type']).toBe('BreadcrumbList');
    expect(jsonLd.itemListElement).toHaveLength(2);
  });
});
