import { parse } from 'parse5';
import { SaxesParser } from 'saxes';

const attr = (node, name) => node.attrs.find(item => item.name === name)?.value;
const tokens = value => (value ?? '').split(/[\t\n\f\r ]+/);

// Read the same generated navigation in postbuild and in the artifact tests.
// parse5 keeps template contents in a separate fragment and script text as text.
export function parseBlogPage(html) {
  const document = parse(html, {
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

  const links = [], topicLinks = [];
  function visit(node, inArticle, inTopics) {
    if (node.namespaceURI !== root.namespaceURI || node.tagName === 'template') return;
    if (node.tagName === 'article') inArticle = true;
    if (node.tagName === 'nav' && tokens(attr(node, 'class')).includes('journal-topics')) inTopics = true;
    if (node.tagName === 'a') {
      const href = attr(node, 'href');
      if (href !== undefined) {
        links.push(href);
        if (inTopics && !inArticle) topicLinks.push(href);
      }
    }
    for (const child of node.childNodes) visit(child, inArticle, inTopics);
  }
  visit(body, false, false);
  return {
    canonical: canonicals.length === 1 ? attr(canonicals[0], 'href') : undefined,
    ogType: types.length === 1 ? attr(types[0], 'content') : undefined,
    links,
    topicLinks,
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
