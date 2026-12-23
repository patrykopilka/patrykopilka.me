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
