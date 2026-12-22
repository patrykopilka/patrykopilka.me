export function topicSlug(tag: string) {
  return tag.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function topicHref(slug: string) {
  return `/blog/topics/${slug}/`;
}

export function topicLinks(tags: string[]) {
  const topics = new Map<string, string>();
  for (const tag of tags) {
    const slug = topicSlug(tag);
    if (slug && !topics.has(slug)) topics.set(slug, tag.trim());
  }
  return [...topics].map(([slug, label]) => ({ label, slug, href: topicHref(slug) }));
}

export type TopicFilter = ReturnType<typeof topicLinks>[number] & { count: number };

// Count each article once, even when two spellings normalize to the same topic.
export function topicFilters(articles: { data: { tags: string[] } }[]) {
  const filters = new Map<string, TopicFilter>();
  for (const { data } of articles) {
    for (const link of topicLinks(data.tags)) {
      const filter = filters.get(link.slug);
      if (filter) filter.count++;
      else filters.set(link.slug, { ...link, count: 1 });
    }
  }
  return [...filters.values()].sort((a, b) => a.label.localeCompare(b.label, "en"));
}
