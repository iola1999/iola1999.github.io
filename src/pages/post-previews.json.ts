import type { APIRoute } from 'astro';
import { getPublishedPosts } from '../lib/content';
import { estimateReadingMinutes, formatDate, postPermalink } from '../lib/posts';
import { postDescription, postImage } from '../lib/seo';

export interface PostPreviewRecord {
  title: string;
  date: string;
  category: string;
  description: string;
  ogImage: string;
  minutes: number;
}

export const GET: APIRoute = async () => {
  const posts = await getPublishedPosts();
  const map: Record<string, PostPreviewRecord> = {};

  for (const post of posts) {
    const permalink = postPermalink(post);
    map[permalink] = {
      title: post.data.title,
      date: formatDate(post.data.date),
      category: post.data.category,
      description: postDescription(post),
      ogImage: postImage(post),
      minutes: estimateReadingMinutes(post.body),
    };
  }

  return new Response(JSON.stringify(map), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
