import parseStyle from 'inline-style-parser';
import { html, parse } from 'parse5';

export function attr(node, name) {
  // parse5 gives href and xlink:href the same local name. In SVG even an
  // empty href takes precedence over the legacy attribute.
  if (name === 'href' && node.namespaceURI === html.NS.SVG) {
    return node.attrs.find(item => item.name === 'href' && !item.namespace)?.value
      ?? node.attrs.find(item => item.name === 'href' && item.namespace === html.NS.XLINK)?.value;
  }
  return node.attrs.find(item => item.name === name)?.value;
}

const inactive = node => attr(node, 'hidden') !== undefined || attr(node, 'inert') !== undefined;
const ariaHidden = node => attr(node, 'aria-hidden')?.trim().toLowerCase() === 'true';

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
export function hidden(node) {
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
