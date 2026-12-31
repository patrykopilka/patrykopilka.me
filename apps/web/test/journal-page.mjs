// A small page that arrives and departs with the same scripts as the Journal.
// Everything before the header of a built page holds the shared transition code.
export function journalPage(html, portfolio, journal, home) {
  const end = html.indexOf('<header');
  if (end < 0) throw new Error('The built page has no header');
  return html.slice(0, end)
    .replace('<html ', `<html data-portfolio="${portfolio}" data-journal="${journal}" `)
    .replace(/<title>.*?<\/title>/, '<title>Journal</title>') + `
    <div class="site-shell">
      <nav><a href="${home}">Portfolio</a></nav>
      <main id="main" tabindex="-1">
        <h1>Small details. <span style="display:inline-block;transform:skew(-9deg)">Deep systems.</span></h1>
      </main>
      <footer class="site-footer"><a href="${home}">Patryk Opilka</a></footer>
    </div>
  </body>
</html>`;
}
