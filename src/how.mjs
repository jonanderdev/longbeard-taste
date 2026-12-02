// How a reference works, for an agent that builds from it: the measured values in a short,
// readable shape, not the picture alone. Read from the card's profile (measured from its picture,
// and from its live page when it has one) and, for a clip, from what was recorded or measured
// with it. Nothing here is guessed: a value that was not measured is left out, and not_known
// says what is missing.
//
//   howOf(card) → { from, colour, space, type?, motion?, finish?, clip?, not_known }

const top = (list, n) => (Array.isArray(list) ? list.slice(0, n) : []);
const pct = (x) => (typeof x === "number" ? `${x}%` : undefined);
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length) && !(typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length)));

export function howOf(c) {
  const image = c.profile?.image || null;
  const page = c.profile?.page && !c.profile.page.flag ? c.profile.page : null;
  const t = image?.traits || {};
  const not_known = [];
  const out = { from: page ? "the live page and its picture" : image ? "the picture" : c.source?.motion ? "what was recorded or measured with its clip" : "nothing measured yet" };

  if (image) {
    out.colour = clean({
      ground: page?.ground || t.ground,
      ink: t.ink,
      common: top(image.common, 5).map((x) => `${x.colour} ${x.share}%`),
      loud: top(image.loud, 3).map((x) => `${x.colour} ${x.share}%`),
    });
    out.space = clean({ empty: pct(t.empty), pictures: pct(page?.traits?.pictures ?? t.pictures), busy: pct(t.busy), margin: pct(page?.traits?.margin), radius: page?.traits?.radius, align: page?.traits?.align });
  } else not_known.push("colours and space: the picture was not measured (npm run sync measures it)");

  if (page) {
    out.type = clean({
      fonts: top(page.fonts, 6),
      display: page.traits?.display,
      body: page.traits?.body,
      scale: page.traits?.scale,
      largest: top(page.texts, 4).map((x) => clean({ text: x.text, face: x.face, size: x.size, weight: x.weight, style: x.style === "normal" ? undefined : x.style, tracking: x.tracking === "normal" ? undefined : x.tracking, leading: x.leading, case: x.case === "none" ? undefined : x.case })),
    });
    out.motion = top(page.motion, 8).map((m) => clean({ kind: m.kind, on: m.on, property: m.property, ms: m.ms, delay: m.delay || undefined, easing: m.easing, repeat: m.iteration, trigger: m.trigger, uses: m.uses > 1 ? m.uses : undefined }));
    if (page.motionMore) out.motion_more = page.motionMore;
    const finish = clean(page.finish || {});
    if (Object.keys(finish).length) out.finish = finish;
    if (page.unread) not_known.push(`unread on the page: ${JSON.stringify(page.unread)}`);
  } else if (c.source?.site) not_known.push("type and motion of the live page: not measured yet (npm run sync measures it, with Chrome)");
  else if (!c.source?.motion) not_known.push("type faces and motion: a picture has no page to read them from");

  const made = c.source?.made_with, measured = c.source?.measured;
  if (c.source?.motion) {
    out.clip = clean({
      file: `motion/${c.source.motion}`,
      name: measured?.name || made?.preset,
      seconds: measured?.measured?.video?.seconds ?? made?.recorded_seconds,
      loop_seconds: made?.loop_seconds,
      easing: made?.easing || measured?.spec?.easing_summary,
      timeline: measured?.spec?.timeline,
      spec: measured?.spec ? clean({ ...measured.spec, timeline: undefined, easing_summary: undefined }) : undefined,
      settings: made?.settings,
      note: made?.note,
      how_measured: measured?.measured?.how,
    });
    if (measured?.not_known) not_known.push(`clip: ${measured.not_known}`);
  }
  out.not_known = not_known;
  return out;
}
