// Export a Pinterest board to pinterest.json, for longbeard-taste.
// Open the board in a logged-in browser (https://www.pinterest.com/<you>/<board>/),
// paste this whole file into the DevTools console, and press Enter. It downloads
// pinterest.json (and pinterest.csv). Move pinterest.json to sources/pinterest.json
// and run `npm run sync`.
//
// It reads the board through the same endpoints the Pinterest web app uses, one page
// of 50 at a time with a pause in between, every section and then the pins outside a
// section. Nothing is sent anywhere but pinterest.com.
//
// Shape: { board: { id, name, url, pin_count }, exported_at, pins: [{
//   id, key, pin_url, title, description, alt_text, source_link, section,
//   dominant_color, image_url (the original), image_736 (a 736 px copy, for
//   uploads over 10 MB), width, height, is_gif, created_at }] }
// key is the first 12 characters of the image's file name: the Figma board
// names each card "ref-NNNN · <key>", so a pin and its card share it.
(async () => {
  const [, username, slug] = location.pathname.split('/');
  const csrf = document.cookie.match(/csrftoken=([^;]+)/)?.[1] || '';
  const get = async (resource, options) => {
    const url = `/resource/${resource}/get/?source_url=${encodeURIComponent(location.pathname)}` +
      `&data=${encodeURIComponent(JSON.stringify({ options, context: {} }))}&_=${Date.now()}`;
    for (let attempt = 1; ; attempt++) {
      const r = await fetch(url, {
        credentials: 'include',
        headers: {
          Accept: 'application/json, text/javascript, */*, q=0.01',
          'X-Requested-With': 'XMLHttpRequest',
          'X-CSRFToken': csrf,
          'X-Pinterest-AppState': 'active',
          'X-Pinterest-Source-Url': location.pathname,
          'X-Pinterest-PWS-Handler': 'www/[username]/[slug].js',
        },
      });
      const text = await r.text();
      if (r.ok) return JSON.parse(text).resource_response;
      // Slow down and try again when Pinterest says too many; give up on anything else.
      if (r.status === 429 && attempt < 5) {
        console.log(`Pinterest asked to slow down; waiting ${attempt * 10}s`);
        await new Promise((done) => setTimeout(done, attempt * 10000));
        continue;
      }
      throw new Error(`${resource} → ${r.status}: ${text.slice(0, 300)}`);
    }
  };
  const all = async (resource, options) => {
    const out = [];
    let bookmark;
    do {
      const res = await get(resource, { ...options, page_size: 50, ...(bookmark && { bookmarks: [bookmark] }) });
      out.push(...(res.data || []));
      bookmark = res.bookmark;
      await new Promise((done) => setTimeout(done, 400));
    } while (bookmark && bookmark !== '-end-');
    return out;
  };
  const keyOf = (url) => (String(url).split('/').pop().match(/^([0-9a-f]{12})/i) || [])[1]?.toLowerCase() || '';
  const pick = (p, section = '') => {
    const orig = p.images?.orig || p.images?.['736x'] || {};
    return {
      id: p.id,
      key: keyOf(orig.url),
      pin_url: `https://www.pinterest.com/pin/${p.id}/`,
      title: p.title || p.grid_title || '',
      description: (p.description || '').trim(),
      alt_text: p.alt_text || p.auto_alt_text || '',
      source_link: p.link || '',
      section,
      dominant_color: p.dominant_color || '',
      image_url: orig.url || '',
      image_736: p.images?.['736x']?.url || '',
      width: orig.width || null,
      height: orig.height || null,
      is_gif: /\.gif($|\?)/i.test(orig.url || ''),
      created_at: p.created_at ? new Date(p.created_at).toISOString() : '',
    };
  };

  const board = (await get('BoardResource', { username, slug, field_set_key: 'detailed' })).data;
  console.log(`Board: ${board.name} (${board.pin_count} pins)`);

  const rows = new Map();
  for (const s of await all('BoardSectionsResource', { board_id: board.id })) {
    for (const p of await all('BoardSectionPinsResource', { section_id: s.id })) if (p.type === 'pin') rows.set(p.id, pick(p, s.title));
    console.log(`Section "${s.title}" done`);
  }
  for (const p of await all('BoardFeedResource', { board_id: board.id })) if (p.type === 'pin' && !rows.has(p.id)) rows.set(p.id, pick(p));

  const pins = [...rows.values()];
  const out = { board: { id: board.id, name: board.name, url: `https://www.pinterest.com${location.pathname}`, pin_count: board.pin_count }, exported_at: new Date().toISOString(), pins };
  const save = (name, text, type) => Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name }).click();
  save('pinterest.json', JSON.stringify(out, null, 1), 'application/json');
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  if (pins.length) save('pinterest.csv', [Object.keys(pins[0]).join(','), ...pins.map((r) => Object.values(r).map(esc).join(','))].join('\n'), 'text/csv');
  console.log(`Exported ${pins.length} of ${board.pin_count} pins${pins.some((p) => !p.key) ? `; ${pins.filter((p) => !p.key).length} have no image key` : ''}`);
})();
