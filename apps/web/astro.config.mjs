import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { markArticleSections } from './src/scripts/article-outline.mjs';

export default defineConfig({
  site: import.meta.env.PUBLIC_SITE_URL || 'https://patrykopilka.me',
  markdown: { rehypePlugins: [markArticleSections] },
  integrations: [mdx()],
});
