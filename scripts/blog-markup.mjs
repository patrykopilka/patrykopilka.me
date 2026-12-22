import { isDeepStrictEqual } from 'node:util';
import { parse } from 'parse5';
import { SaxesParser } from 'saxes';

export const site = 'https://patrykopilka.me';
const attr = (node, name) => node.attrs.find(item => item.name === name)?.value;
const tokens = value => (value ?? '').split(/[\t\n\f\r ]+/);
const hasClass = (node, name) => tokens(attr(node, 'class')).includes(name);
const inactive = node => attr(node, 'hidden') !== undefined || attr(node, 'inert') !== undefined;
const children = (node, tag, className) => node.childNodes.filter(child =>
  child.tagName === tag && !inactive(child) && (!className || hasClass(child, className)));
const localRoute = href => href?.startsWith(site + '/') ? href.slice(site.length) : href;

function text(node, options = {}) {
  if (node.nodeName === '#text') return node.value;
  if (!node.tagName || inactive(node) || ['script', 'style', 'template'].includes(node.tagName)) return '';
  if (node.tagName === 'noscript' && !options.includeFallback) return '';
  if (options.skipDecoration && attr(node, 'aria-hidden') === 'true') return '';
  return node.childNodes.map(child => text(child, options)).join('');
}

// The title link must be the only live link anywhere in its result row.
function hasExtraLink(node, title) {
  return node.childNodes.some(child => {
    if (!child.tagName || child.tagName === 'template' || inactive(child)) return false;
    if (child !== title && child.tagName === 'a' && attr(child, 'href') !== undefined) return true;
    return hasExtraLink(child, title);
  });
}

function resultRoute(row) {
  const headings = children(row, 'h2');
  const anchors = headings.length === 1 ? children(headings[0], 'a') : [];
  const slug = attr(row, 'data-article-slug');
  if (anchors.length !== 1 || !text(anchors[0], { skipDecoration: true }).trim())
    throw new Error('Missing article title link.');
  if (hasExtraLink(row, anchors[0])) throw new Error('Duplicate article link.');
  const route = localRoute(attr(anchors[0], 'href'));
  if (!slug || route !== `/blog/${slug}/`) throw new Error('Invalid article result.');
  return route;
}

function featuredRoute(feature) {
  const headings = children(feature, 'div', 'featured-copy').flatMap(copy => children(copy, 'h2'));
  const href = attr(feature, 'href');
  if (headings.length !== 1 || !text(headings[0], { skipDecoration: true }).trim() || !href || hasExtraLink(feature))
    throw new Error('Invalid featured article.');
  return localRoute(href);
}

function topicLink(anchor, href, includeFallback) {
  const [count] = children(anchor, 'span', 'topic-count');
  return {
    href,
    current: attr(anchor, 'aria-current'),
    ariaLabel: attr(anchor, 'aria-label'),
    text: text(anchor, { includeFallback }),
    count: count && text(count, { includeFallback }),
  };
}

export function matchesTopicLabel(link, heading, count) {
  return Boolean(heading) && link.count === String(count) &&
    link.text === `${heading} ${count}` &&
    link.ariaLabel === `${heading}, ${count} ${count === 1 ? 'article' : 'articles'}`;
}

// With scripting enabled, noscript is raw text. Validate both DOMs and require
// the same topic names and results even when fallback content is rendered.
export function parseBlogPage(html) {
  const page = readPage(html, true);
  if (/<noscript\b/i.test(html)) {
    const fallback = readPage(html, false);
    for (const key of ['canonical', 'ogType', 'heading', 'topicLinks', 'featuredLinks', 'resultLinks']) {
      if (!isDeepStrictEqual(page[key], fallback[key])) throw new Error('Inconsistent fallback markup.');
    }
  }
  return page;
}

function readPage(html, scriptingEnabled) {
  const document = parse(html, {
    scriptingEnabled,
    onParseError(error) {
      // The HTML parser would otherwise keep only the first attribute.
      if (error.code === 'duplicate-attribute') throw new Error('Duplicate HTML attribute.');
    },
  });
  const root = document.childNodes.find(node => node.tagName === 'html');
  const head = root.childNodes.find(node => node.tagName === 'head');
  const body = root.childNodes.find(node => node.tagName === 'body');
  if (!head || !body) throw new Error('Invalid blog page structure.');
  const canonicals = head.childNodes.filter(node =>
    node.tagName === 'link' && tokens(attr(node, 'rel')?.toLowerCase()).includes('canonical'));
  const types = head.childNodes.filter(node =>
    node.tagName === 'meta' && tokens(attr(node, 'property')?.toLowerCase()).includes('og:type'));

  const links = [], topicLinks = [], featuredLinks = [], resultLinks = [], headings = [];
  function visit(node, inArticle, inTopics, disabled) {
    if (!node.tagName) return;
    if (node.namespaceURI !== root.namespaceURI) {
      for (const child of node.childNodes) visit(child, inArticle, inTopics, disabled);
      return;
    }
    if (node.tagName === 'template') return;
    // A base element can redirect root-relative links even in the body or
    // inside a hidden element. Templates and script text are not live elements.
    if (node.tagName === 'base' && attr(node, 'href') !== undefined) {
      const base = new URL(attr(node, 'href'), site);
      if (base.origin !== site || base.protocol !== 'https:' || base.username || base.password)
        throw new Error('Unexpected blog base URL.');
    }
    disabled ||= inactive(node);
    if (node.tagName === 'main' && !disabled && !inArticle) {
      for (const intro of children(node, 'section', 'journal-intro')) {
        for (const heading of children(intro, 'h1'))
          headings.push(text(heading, { skipDecoration: true, includeFallback: !scriptingEnabled }).trim());
      }
      featuredLinks.push(...children(node, 'a', 'featured-article').map(featuredRoute));
      for (const section of children(node, 'section', 'older-posts'))
        resultLinks.push(...children(section, 'article').map(resultRoute));
    }
    if (node.tagName === 'article') inArticle = true;
    if (node.tagName === 'nav' && hasClass(node, 'journal-topics')) inTopics = true;
    if (node.tagName === 'a') {
      const href = attr(node, 'href');
      if (href !== undefined) {
        links.push(href);
        if (inTopics && !inArticle && !disabled) topicLinks.push(topicLink(node, href, !scriptingEnabled));
      }
    }
    for (const child of node.childNodes) visit(child, inArticle, inTopics, disabled);
  }
  visit(root, false, false, false);
  return {
    canonical: canonicals.length === 1 ? attr(canonicals[0], 'href') : undefined,
    ogType: types.length === 1 ? attr(types[0], 'content') : undefined,
    heading: headings.length === 1 ? headings[0] : undefined,
    links,
    topicLinks,
    featuredLinks,
    resultLinks,
  };
}

// The site's URL-only sitemap has one loc per url and no extension elements.
export function sitemapLocations(xml) {
  const parser = new SaxesParser({ xmlns: true });
  const path = ['urlset', 'url', 'loc'];
  const locations = [];
  let depth = 0, location;
  parser.on('doctype', () => { throw new Error('Unexpected sitemap doctype.'); });
  parser.on('opentag', ({ uri, local }) => {
    if (uri !== 'http://www.sitemaps.org/schemas/sitemap/0.9' || local !== path[depth])
      throw new Error('Unexpected sitemap element.');
    if (local === 'url') location = undefined;
    if (local === 'loc') {
      if (location !== undefined) throw new Error('Duplicate sitemap location.');
      location = '';
    }
    depth++;
  });
  const text = value => {
    if (depth === path.length) location += value;
    else if (value.trim()) throw new Error('Unexpected sitemap text.');
  };
  parser.on('text', text);
  parser.on('cdata', text);
  parser.on('closetag', ({ local }) => {
    depth--;
    if (local === 'url') {
      if (!location?.trim()) throw new Error('Missing sitemap location.');
      locations.push(location.trim());
    }
  });
  parser.write(xml).close();
  return locations;
}
