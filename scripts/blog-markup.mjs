import { isDeepStrictEqual } from 'node:util';
import parseStyle from 'inline-style-parser';
import { html, parse } from 'parse5';
import { SaxesParser } from 'saxes';

export const site = 'https://patrykopilka.me';

export function attr(node, name) {
  // parse5 gives href and xlink:href the same local name. In SVG even an
  // empty href takes precedence over the legacy attribute.
  if (name === 'href' && node.namespaceURI === html.NS.SVG) {
    return node.attrs.find(item => item.name === 'href' && !item.namespace)?.value
      ?? node.attrs.find(item => item.name === 'href' && item.namespace === html.NS.XLINK)?.value;
  }
  return node.attrs.find(item => item.name === name)?.value;
}

const tokens = value => (value ?? '').split(/[\t\n\f\r ]+/);
const hasClass = (node, name) => tokens(attr(node, 'class')).includes(name);
const inactive = node => attr(node, 'hidden') !== undefined || attr(node, 'inert') !== undefined;
const ariaHidden = node => attr(node, 'aria-hidden')?.trim().toLowerCase() === 'true';
const labelledBy = node => attr(node, 'aria-labelledby') !== undefined || attr(node, 'aria-labeledby') !== undefined;
const linkHref = node => node.tagName === 'a' || node.tagName === 'area' ? attr(node, 'href') : undefined;
const children = (node, tag, className) => node.childNodes.filter(child =>
  child.tagName === tag && !inactive(child) && (!className || hasClass(child, className)));
const localRoute = href => href?.startsWith(site + '/') ? href.slice(site.length) : href;

// Only noscript changes the HTML parser's behavior between scripting modes.
export function* parseHtmlDocuments(html) {
  const modes = /<noscript\b/i.test(html) ? [true, false] : [true];
  for (const scriptingEnabled of modes) {
    const document = parse(html, {
      scriptingEnabled,
      onParseError(error) {
        // The HTML parser would otherwise keep only the first attribute.
        if (error.code === 'duplicate-attribute') throw new Error('Duplicate HTML attribute.');
      },
    });
    yield { document, scriptingEnabled };
  }
}

// Templates have a separate content fragment, outside the rendered document.
export function* elements(node) {
  if (node.tagName) yield node;
  for (const child of node.childNodes ?? []) yield* elements(child);
}

// Resolve explicit inline declarations in source order, respecting !important.
function inlineVisibility(style) {
  const values = new Map();
  const priority = /!\s*important$/;
  for (const declaration of parseStyle(style, { silent: true })) {
    if (declaration.type !== 'declaration') continue;
    const name = declaration.property.toLowerCase();
    if (!['display', 'visibility', 'content-visibility'].includes(name)) continue;
    const value = declaration.value.toLowerCase();
    const important = priority.test(value);
    if (!important && values.get(name)?.important) continue;
    values.set(name, { value: value.replace(priority, '').trim(), important });
  }
  return values;
}

// A descendant can restore inherited visibility, but it cannot override an
// ancestor's display:none. Computed stylesheet rules are checked in the browser.
export function hiddenFromOutline(node) {
  let visibility;
  for (let el = node; el?.tagName; el = el.parentNode) {
    if (inactive(el) || ariaHidden(el)) return true;
    const style = attr(el, 'style');
    if (!style) continue;
    const values = inlineVisibility(style);
    if (values.get('display')?.value === 'none' || values.get('content-visibility')?.value === 'hidden') return true;
    const value = values.get('visibility')?.value;
    if (['hidden', 'collapse', 'visible', 'initial'].includes(value)) visibility ??= value;
  }
  return visibility === 'hidden' || visibility === 'collapse';
}

// Share the same destinations between the postbuild verifier and output tests.
// Raw HTML and component titles aren't part of Astro's generated outline.
export function articleSections(article, path) {
  const headings = [];
  let lab;
  for (const node of elements(article)) {
    if (node.tagName === 'h2' && attr(node, 'data-article-section') !== undefined) headings.push(node);
    else if (node.tagName === 'section' && attr(node, 'id') === 'byte-lab' && attr(node, 'data-byte-lab') !== undefined) lab = node;
    else continue;
    if (hiddenFromOutline(node)) throw new Error(`${path}: hidden article destination`);
  }
  return { headings, lab };
}

export function verifyHeadingsAndIds(document, path) {
  const ids = new Set();
  let previous = 0, titles = 0;
  for (const node of elements(document)) {
    const id = attr(node, 'id');
    if (id) {
      if (ids.has(id)) throw new Error(`${path}: duplicate ID ${id}`);
      ids.add(id);
    }
    if (!/^h[1-6]$/.test(node.tagName)) continue;
    const level = Number(node.tagName[1]);
    if (level === 1) titles++;
    if (level > previous + 1) throw new Error(`${path}: heading jumps from h${previous} to h${level}`);
    previous = level;
  }
  if (titles !== 1) throw new Error(`${path}: expected one h1`);
}

// TopicNav uses plain inline text when the link has no direct label. A role
// can replace even nonempty text with a title, and widgets can add a value.
const topicTextTags = new Set([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'code', 'em', 'i', 'mark', 'noscript', 's',
  'small', 'span', 'strong', 'sub', 'sup', 'u', 'wbr',
]);

function overridesTopicText(node, content) {
  if (labelledBy(node) || attr(node, 'aria-label') !== undefined) return true;
  const role = attr(node, 'role')?.trim().toLowerCase();
  if (role && role !== 'none' && role !== 'presentation' && !(node.tagName === 'a' && role === 'link')) return true;
  if (node.tagName === 'img') return Boolean(attr(node, 'alt') ?? attr(node, 'title'));
  if (node.tagName === 'input') return attr(node, 'type')?.toLowerCase() !== 'hidden';
  return !topicTextTags.has(node.tagName) || (!content.trim() && Boolean(attr(node, 'title')?.trim()));
}

function text(node, options = {}) {
  if (node.nodeName === '#text') return node.value;
  if (!node.tagName || inactive(node) || ['script', 'style', 'template'].includes(node.tagName)) return '';
  if (node.tagName === 'noscript' && !options.includeFallback) return '';
  if (options.skipDecoration && ariaHidden(node)) return '';
  const content = node.childNodes.map(child => text(child, options)).join('');
  if (options.topicName && overridesTopicText(node, content)) throw new Error('Unexpected topic label override.');
  return content;
}

// A visible image can activate areas in a hidden map anywhere in the same
// document. Index the definitions separately for each scripting mode.
function linkedMapNames(document) {
  const names = new Set();
  for (const map of elements(document)) {
    if (map.tagName !== 'map') continue;
    for (const area of elements(map)) {
      if (area.tagName !== 'area' || attr(area, 'href') === undefined) continue;
      // Chrome also resolves an ID and tolerates a leading # in the name.
      const name = attr(map, 'name')?.replace(/^#/, '');
      const id = attr(map, 'id');
      if (name) names.add(name);
      if (id) names.add(id);
      break;
    }
  }
  return names;
}

// Only the expected title links may be live inside a result row or feature.
function hasExtraLink(node, maps, allowed = []) {
  return node.childNodes.some(child => {
    if (!child.tagName || child.tagName === 'template' || inactive(child)) return false;
    if (!allowed.includes(child) && linkHref(child) !== undefined) return true;
    if (child.tagName === 'img') {
      const ref = attr(child, 'usemap');
      if (ref?.includes('#') && maps.has(ref.slice(ref.indexOf('#') + 1))) return true;
    }
    return hasExtraLink(child, maps, allowed);
  });
}

function rowRoute(row, anchor) {
  const slug = attr(row, 'data-article-slug');
  const route = localRoute(attr(anchor, 'href'));
  if (!slug || route !== `/blog/${slug}/`) throw new Error('Invalid article result.');
  return route;
}

function resultRoute(row, maps) {
  const headings = children(row, 'h2');
  const anchors = headings.length === 1 ? children(headings[0], 'a') : [];
  if (anchors.length !== 1 || !text(anchors[0], { skipDecoration: true }).trim())
    throw new Error('Missing article title link.');
  if (hasExtraLink(row, maps, anchors)) throw new Error('Duplicate article link.');
  return rowRoute(row, anchors[0]);
}

function featuredRoute(feature, maps) {
  const headings = children(feature, 'div', 'featured-copy').flatMap(copy => children(copy, 'h2'));
  const href = attr(feature, 'href');
  if (headings.length !== 1 || !text(headings[0], { skipDecoration: true }).trim() || !href || hasExtraLink(feature, maps))
    throw new Error('Invalid featured article.');
  return localRoute(href);
}

function latestRoute(section, maps) {
  const anchors = children(section, 'a', 'lead');
  if (anchors.length !== 1 || hasExtraLink(section, maps, anchors))
    throw new Error('Expected one latest article link.');
  const [link] = anchors;
  const titles = children(link, 'div').flatMap(copy => children(copy, 'h2'));
  if (titles.length !== 1 || hiddenFromOutline(titles[0]) || !text(titles[0], { skipDecoration: true }).trim())
    throw new Error('Missing latest article title.');
  const id = attr(titles[0], 'id');
  if (!id || attr(link, 'aria-labelledby') !== id) throw new Error('Invalid latest article label.');
  return rowRoute(link, link);
}

function seriesRoutes(section, maps) {
  const spreads = children(section, 'div', 'series-spread');
  const lists = spreads.flatMap(spread => children(spread, 'ol', 'series-list'));
  const parts = lists.length === 1 ? children(lists[0], 'li') : [];
  if (parts.length !== 3) throw new Error('Incomplete featured series.');
  const anchors = parts.map(part => children(part, 'a', 'part')[0]);
  if (hasExtraLink(section, maps, anchors)) throw new Error('Duplicate series link.');
  return parts.map((part, i) => {
    const anchor = anchors[i];
    if (!anchor) throw new Error('Missing series link.');
    const numbers = children(anchor, 'span', 'serial');
    const titles = children(anchor, 'div', 'piece').flatMap(piece => children(piece, 'h3'));
    if (titles.length !== 1 || hiddenFromOutline(titles[0]) || !text(titles[0], { skipDecoration: true }).trim())
      throw new Error('Missing series title.');
    if (numbers.length !== 1 || hiddenFromOutline(numbers[0]) ||
        text(numbers[0], { skipDecoration: true }).trim() !== `Part ${String(i + 1).padStart(2, '0')}`)
      throw new Error('Invalid series part number.');
    const number = attr(numbers[0], 'id'), title = attr(titles[0], 'id');
    if (!number || !title || attr(anchor, 'aria-labelledby') !== `${number} ${title}`)
      throw new Error('Invalid series link label.');
    return rowRoute(part, anchor);
  });
}

function topicLink(anchor, href, includeFallback) {
  // TopicNav names filters directly. An ID reference takes precedence over
  // aria-label, even when the referenced text is hidden or in a fallback.
  if (labelledBy(anchor)) throw new Error('Unexpected topic label override.');
  for (let node = anchor; node?.tagName; node = node.parentNode) {
    if (ariaHidden(node)) throw new Error('Hidden topic link.');
  }
  const [count] = children(anchor, 'span', 'topic-count');
  return {
    href,
    current: attr(anchor, 'aria-current'),
    // "All topics" normally derives its name from its non-decorative text.
    accessibleName: attr(anchor, 'aria-label') ?? text(anchor, { includeFallback, skipDecoration: true, topicName: true }),
    text: text(anchor, { includeFallback }),
    count: count && text(count, { includeFallback }),
  };
}

export function matchesTopicLabel(link, heading, count) {
  return Boolean(heading) && link.count === String(count) &&
    link.text === `${heading} ${count}` &&
    link.accessibleName === `${heading}, ${count} ${count === 1 ? 'article' : 'articles'}`;
}

// Pass a path for full pages to check document structure as well as navigation.
// Other links may differ, so keep each rendering's links for route validation.
export function parseBlogPage(html, path) {
  const linksByMode = [];
  let page;
  for (const { document, scriptingEnabled } of parseHtmlDocuments(html)) {
    if (path) verifyHeadingsAndIds(document, path);
    const { links, ...content } = readPage(document, scriptingEnabled, path);
    if (page && !isDeepStrictEqual(page, content)) throw new Error('Inconsistent fallback markup.');
    page = content;
    linksByMode.push(links);
  }
  return { ...page, linksByMode };
}

function readPage(document, scriptingEnabled, path) {
  const root = document.childNodes.find(node => node.tagName === 'html');
  const head = root.childNodes.find(node => node.tagName === 'head');
  const body = root.childNodes.find(node => node.tagName === 'body');
  if (!head || !body) throw new Error('Invalid blog page structure.');
  const canonicals = head.childNodes.filter(node =>
    node.tagName === 'link' && tokens(attr(node, 'rel')?.toLowerCase()).includes('canonical'));
  const canonical = canonicals.length === 1 ? attr(canonicals[0], 'href') : undefined;
  const pageURL = new URL(path ?? canonical ?? '/', site);
  const types = head.childNodes.filter(node =>
    node.tagName === 'meta' && tokens(attr(node, 'property')?.toLowerCase()).includes('og:type'));

  const maps = linkedMapNames(document);
  const links = [], topicLinks = [], featuredLinks = [], latestLinks = [], seriesLinks = [], resultLinks = [], headings = [];
  function visit(node, inArticle, inTopics, disabled) {
    if (!node.tagName) return;
    if (node.namespaceURI !== root.namespaceURI) {
      const href = node.tagName === 'a' ? attr(node, 'href') : undefined;
      if (href !== undefined) links.push(href);
      for (const child of node.childNodes) visit(child, inArticle, inTopics, disabled);
      return;
    }
    if (node.tagName === 'template') return;
    // A different document on the same origin also redirects #main and the
    // table of contents. Resolve relative bases against the actual page.
    if (node.tagName === 'base' && attr(node, 'href') !== undefined) {
      const base = new URL(attr(node, 'href'), pageURL);
      base.hash = '';
      if (base.origin !== site || base.href !== pageURL.href) throw new Error('Unexpected blog base URL.');
    }
    disabled ||= inactive(node);
    if (node.tagName === 'main' && !disabled && !inArticle) {
      for (const intro of children(node, 'section', 'journal-intro')) {
        for (const heading of children(intro, 'h1'))
          headings.push(text(heading, { skipDecoration: true, includeFallback: !scriptingEnabled }).trim());
      }
      for (const feature of children(node, 'a', 'featured-article'))
        featuredLinks.push(featuredRoute(feature, maps));
      const series = children(node, 'section', 'featured-series');
      for (const section of children(node, 'section', 'newest')) {
        if (latestLinks.length || !series.length || node.childNodes.indexOf(section) > node.childNodes.indexOf(series[0]))
          throw new Error('The latest article must appear once before the featured series.');
        latestLinks.push(latestRoute(section, maps));
      }
      for (const section of series) {
        if (seriesLinks.length) throw new Error('Duplicate featured series.');
        seriesLinks.push(...seriesRoutes(section, maps));
      }
      for (const section of children(node, 'section', 'older-posts'))
        for (const row of children(section, 'article')) resultLinks.push(resultRoute(row, maps));
    }
    if (node.tagName === 'article') {
      if (path && hasClass(node, 'article-body')) articleSections(node, path);
      inArticle = true;
    }
    if (node.tagName === 'nav' && hasClass(node, 'journal-topics')) inTopics = true;
    const href = linkHref(node);
    if (href !== undefined) {
      links.push(href);
      if (node.tagName === 'a' && inTopics && !inArticle && !disabled)
        topicLinks.push(topicLink(node, href, !scriptingEnabled));
    }
    for (const child of node.childNodes) visit(child, inArticle, inTopics, disabled);
  }
  visit(root, false, false, false);
  return {
    canonical,
    ogType: types.length === 1 ? attr(types[0], 'content') : undefined,
    heading: headings.length === 1 ? headings[0] : undefined,
    links,
    topicLinks,
    featuredLinks,
    latestLinks,
    seriesLinks,
    resultLinks,
  };
}

// Classify encoded prefixes and separators alike. Route matching below still
// uses the original separators, so %2F cannot stand in for a directory slash.
const isBlogPath = pathname => /^\/blog(?:\/|$)/.test(decodeURIComponent(pathname));

// Article prose can link to a published directory or its index file. Resolve
// relative URLs before decoding, and leave encoded separators such as %2F intact.
export function verifyArticleLinks(linksByMode, article, routes) {
  for (const href of new Set(linksByMode.flat())) {
    const url = new URL(href, site + article);
    if (url.origin !== site || !isBlogPath(url.pathname)) continue;
    const path = decodeURI(url.pathname);
    const directory = path.replace(/\/index\.html$/, '/');
    const route = directory.endsWith('/') ? directory : directory + '/';
    if (!routes.has(route)) throw new Error('Missing article link destination.');
  }
}

// A listing must cover its expected routes and cannot include stale ones.
// Sitemap entries must also be absolute and unique.
export function verifyBlogLinks(links, routes, page) {
  const sitemap = page === undefined;
  const missing = new Set(routes);
  for (const href of links) {
    if (!sitemap && href.startsWith('#')) continue;
    const { pathname, origin } = new URL(href, sitemap ? undefined : site + page);
    if (sitemap && origin !== site) throw new Error('Unexpected sitemap origin.');
    // Decode only to identify blog links. The original URL must still match
    // the exact published route, even when an encoded alias would resolve.
    if (!isBlogPath(pathname)) continue;
    const relativeLink = !sitemap && href === pathname;
    if (!routes.has(pathname) || (!relativeLink && href !== site + pathname))
      throw new Error('Unexpected blog link.');
    if (!missing.delete(pathname) && sitemap) throw new Error('Duplicate blog sitemap entry.');
  }
  if (missing.size) throw new Error('Missing blog link.');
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
