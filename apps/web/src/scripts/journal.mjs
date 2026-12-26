// The order here is the reading order, independent of publication dates.
const ibmZ = [
  { slug: "s390-linux-kernel", teaser: "Why did a 4 KiB read fetch 16 KiB from disk?" },
  { slug: "running-linux-on-ibm-z", teaser: "The block request took 1.1 ms. What kept the reader waiting?" },
  { slug: "ibm-z-troubleshooting", teaser: "A guest can’t find its root disk. Where do you look first?" },
];

/**
 * @template {{ id: string, data: { date: Date } }} T
 * @param {T[]} posts Published posts, newest first.
 */
export function journalSections(posts) {
  const remaining = new Map(posts.map(post => [post.id, post]));
  const series = [];
  for (const { slug, teaser } of ibmZ) {
    const post = remaining.get(slug);
    // Public builds and partial selections retain the normal latest-article layout.
    if (!post) return { featured: posts[0], series: [], older: posts.slice(1) };
    series.push({ post, teaser });
    remaining.delete(slug);
  }
  const older = [...remaining.values()];
  // Reading order can differ from publication order. A tied date keeps the series first.
  const featured = older.length && series.every(({ post }) => older[0].data.date > post.data.date)
    ? older.shift()
    : undefined;
  return { featured, series, older };
}

/** @param {string | undefined} body */
export function readingMinutes(body) {
  return Math.ceil((body ?? "").split(/\s+/).length / 220);
}

/** @param {Date} date */
export function journalDate(date) {
  return date.toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
  });
}
