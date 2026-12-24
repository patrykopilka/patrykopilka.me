import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import { markArticleSections } from './src/scripts/article-outline.mjs';

export default defineConfig({
  site: import.meta.env.PUBLIC_SITE_URL || 'https://patrykopilka.me',
  markdown: { processor: unified({ rehypePlugins: [markArticleSections] }) },
  integrations: [mdx()],
});
