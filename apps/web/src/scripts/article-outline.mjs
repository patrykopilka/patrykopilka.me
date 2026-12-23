// Mark the same h2 elements Astro collects for the outline. At this point
// authored HTML and MDX components still have distinct syntax tree nodes.
export function markArticleSections() {
  return function visit(node) {
    if (node.type === "element" && node.tagName === "h2") {
      node.properties["data-article-section"] = "";
    }
    node.children?.forEach(visit);
  };
}

/** @param {import('astro').MarkdownHeading[]} headings */
export function articleOutline(headings) {
  return headings.filter(heading => heading.depth === 2).map(({ slug, text }) => {
    // A preface or a worked example can appear anywhere between chapters.
    const prefix = /^(\d+)\.?\s+(?=\S)/.exec(text);
    return {
      slug,
      number: prefix ? prefix[1].padStart(2, "0") : "",
      title: prefix ? text.slice(prefix[0].length) : text,
    };
  });
}
