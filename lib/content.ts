import { readClient } from "@/lib/supabase/server";
import {
  CLIENT_BAND,
  TRIAL_BAND,
  CATEGORY_LABEL,
  CLIENTS,
  MILESTONES,
  MILESTONE_BAND,
  MILESTONE_YEARS,
  PROJECTS,
  TEAM,
  PRICING_BAND,
  TESTIMONIAL_BAND,
  TESTIMONIALS,
  type CategoryId,
  type ClientBand,
  type PricingBand,
  type TrialBand,
  type ClientLogo,
  type MilestoneBand,
  type MilestoneYear,
  type Project,
  type TestimonialBand,
} from "@/lib/data";
import { CLIPS, type Clip } from "@/lib/clips";
import { ADDONS, CADENCES, PROJECT_TYPES } from "@/lib/quote";

/**
 * The site's content, read from Supabase.
 *
 * Every fetcher falls back to the bundled sample data if the query fails or
 * returns nothing. A database hiccup should degrade to the previous content,
 * not to an empty page — and it keeps local development working without
 * credentials.
 */

export const revalidate = 0; // admin edits should show up immediately

type Row = Record<string, unknown>;

async function rows(table: string, order = "sort_order"): Promise<Row[]> {
  try {
    const { data, error } = await readClient()
      .from(table)
      .select("*")
      .order(order);
    if (error || !data?.length) return [];
    return data as Row[];
  } catch {
    return [];
  }
}

async function single(table: string): Promise<Row | null> {
  try {
    const { data, error } = await readClient()
      .from(table)
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return null;
    return data as Row;
  } catch {
    return null;
  }
}

const str = (v: unknown, fallback = "") =>
  typeof v === "string" && v ? v : fallback;
const num = (v: unknown, fallback = 0) =>
  typeof v === "number" ? v : Number(v) || fallback;

/* ───────────────────────────────────────────────────────────────── singletons */

export type HeroContent = {
  eyebrow: string;
  headline: string;
  ctaLabel: string;
  ctaHref: string;
  vimeoId: string;
  videoUrl: string;
  statValue: string;
  statLabel: string;
  promiseTitle: string;
  promiseBody: string;
  /** Vimeo's own still for the hero film, shown until the player is playing. */
  poster: string;
};

export async function getHero(): Promise<HeroContent> {
  const r = await single("hero");
  const vimeoId = str(r?.vimeo_id, "1167173477");
  /* The still is fetched here rather than in the browser so it is in the HTML
     the moment the page arrives — the hero used to cover the wait with a
     second, unrelated film, which downloaded 417KB to be thrown away and
     showed the visitor footage that was not the one they were about to
     watch. `vimeoArt` memoises and revalidates daily, so this is not a round
     trip per request. */
  const art = vimeoId ? await vimeoArt(vimeoId) : null;
  return {
    poster: art?.poster ?? "",
    eyebrow: str(
      r?.eyebrow,
      "A video editing studio for teams that publish every week",
    ),
    headline: str(r?.headline, "Cut for retention, not applause"),
    ctaLabel: str(r?.cta_label, "Start a project"),
    ctaHref: str(r?.cta_href, "#onboarding"),
    vimeoId,
    videoUrl: str(r?.video_url),
    statValue: str(r?.stat_value, "+38%"),
    statLabel: str(r?.stat_label, "Median retention lift across 1,240 videos"),
    promiseTitle: str(r?.promise_title, "Five-day first cut"),
    promiseBody: str(
      r?.promise_body,
      "Send the files and we confirm the delivery date the same day.",
    ),
  };
}

export type SiteSettings = {
  studioName: string;
  tagline: string;
  email: string;
  location: string;
  logoUrl: string;
  wordmarkUrl: string;
  socials: { label: string; href: string }[];
};

export async function getSettings(): Promise<SiteSettings> {
  const r = await single("site_settings");
  const socials = Array.isArray(r?.socials)
    ? (r.socials as { label: string; href: string }[])
    : [
        { label: "YouTube", href: "https://youtube.com/@caparisonstudio" },
        { label: "Instagram", href: "https://instagram.com/caparisonstudio" },
        {
          label: "LinkedIn",
          href: "https://linkedin.com/company/caparisonstudio",
        },
      ];
  return {
    studioName: str(r?.studio_name, "Caparison Studio"),
    tagline: str(
      r?.tagline,
      "A video editing studio for teams that publish every week.",
    ),
    // The saved row can still hold the retired address. Any other saved value wins.
    email: str(
      r?.email === "hello@caparisonstudio.com" ? null : r?.email,
      "zahid@caparisonstudios.com",
    ),
    location: str(r?.location, "Cut in Berlin · Delivered worldwide"),
    logoUrl: str(r?.logo_url, "/logo-mark.png"),
    wordmarkUrl: str(r?.wordmark_url, "/logo-wordmark.png"),
    socials,
  };
}

export async function getOnboardingCopy() {
  const r = await single("onboarding");
  return {
    heading: str(r?.heading, "Four questions. Two minutes."),
    subhead: str(
      r?.subhead,
      "You'll see the price before you send it, and hear back today.",
    ),
    note: str(
      r?.note,
      "Indicative only. We confirm the final number after seeing the footage.",
    ),
  };
}

/* ────────────────────────────────────────────────────────────── collections */

export async function getTrustedBy(): Promise<string[]> {
  const r = await rows("trusted_by");
  return r.length ? r.map((x) => str(x.name)) : CLIENTS;
}

export async function getCategories() {
  const r = await rows("categories");
  if (!r.length) {
    return {
      list: [
        { id: "all", label: "All work" },
        ...// the bundled set, minus the synthetic "all"
        (await import("@/lib/data")).CATEGORIES.filter((c) => c.id !== "all"),
      ],
      labelById: CATEGORY_LABEL as Record<string, string>,
    };
  }
  return {
    list: [
      { id: "all", label: "All work" },
      ...r.map((c) => ({ id: str(c.slug), label: str(c.label) })),
    ],
    labelById: Object.fromEntries(
      r.map((c) => [str(c.slug), str(c.short_label) || str(c.label)]),
    ) as Record<string, string>,
  };
}

export async function getProcessSteps() {
  const r = await rows("process_steps");
  if (!r.length) return MILESTONES;
  return r.map((s) => ({
    step: str(s.step),
    title: str(s.title),
    copy: str(s.copy),
    when: str(s.timing),
  }));
}

export async function getTeam() {
  const r = await rows("team_members");
  if (!r.length) return TEAM;
  return r.map((m) => ({
    initials: str(m.initials),
    name: str(m.name),
    role: str(m.designation),
    photo: str(m.photo_url) || undefined,
  }));
}

/**
 * The years on the clock, and the two lines above it.
 *
 * A row with no year is a year somebody has added and not filled in yet. The
 * dial draws one numeral per row, so counting a blank one puts an empty mark
 * on the face and a tick of dead air in the walk — it is listed in the panel,
 * where it can be finished, and left off the clock until it has a year on it.
 */
export async function getMilestones(): Promise<MilestoneYear[]> {
  const r = await rows("milestones");
  if (!r.length) return MILESTONE_YEARS;
  const mapped = r
    .map((m) => ({
      year: str(m.year),
      title: str(m.title),
      copy: str(m.copy),
      hue: num(m.hue, 152),
      image: str(m.image_url) || undefined,
    }))
    .filter((m) => m.year);
  return mapped.length ? mapped : MILESTONE_YEARS;
}

export async function getMilestoneBand(): Promise<MilestoneBand> {
  const r = await single("milestones_band");
  return {
    heading: str(r?.heading, MILESTONE_BAND.heading),
    subhead: str(r?.subhead, MILESTONE_BAND.subhead),
  };
}

export async function getPricingTiers() {
  const r = await rows("pricing_tiers");
  if (!r.length) return null; // component keeps its built-in tiers
  return r.map((t) => ({
    name: str(t.name),
    price: str(t.price),
    unit: str(t.unit),
    copy: str(t.description),
    features: Array.isArray(t.features) ? (t.features as string[]) : [],
    featured: Boolean(t.featured),
    cta: str(t.cta_label, "Start a project"),
  }));
}

/**
 * The wording around the tiers, and the band of three points under them.
 *
 * A blank title drops its point, the same way a blank figure drops a stat in
 * the clients band: a studio with two things worth saying should not be made
 * to invent a third.
 */
export async function getPricingBand(): Promise<PricingBand> {
  const r = await single("pricing_band");
  const b = PRICING_BAND;
  const note = (t: unknown, body: unknown, i: number) => ({
    title: str(t, b.notes[i].title),
    body: str(body, b.notes[i].body),
  });
  return {
    eyebrow: str(r?.eyebrow, b.eyebrow),
    heading: str(r?.heading, b.heading),
    headingAccent: str(r?.heading_accent, b.headingAccent),
    subhead: str(r?.subhead, b.subhead),
    fromLabel: str(r?.from_label, b.fromLabel),
    notes: [
      note(r?.note_one_title, r?.note_one_body, 0),
      note(r?.note_two_title, r?.note_two_body, 1),
      note(r?.note_three_title, r?.note_three_body, 2),
    ].filter((n) => n.title),
    ctaLabel: str(r?.cta_label, b.ctaLabel),
    ctaHref: str(r?.cta_href, b.ctaHref),
    ctaNote: str(r?.cta_note, b.ctaNote),
  };
}

export async function getFaqs() {
  const r = await rows("faqs");
  if (!r.length) return null;
  return r.map((f) => ({ q: str(f.question), a: str(f.answer) }));
}

export async function getProjectTypes() {
  const r = await rows("project_types");
  if (!r.length) return PROJECT_TYPES;
  return r
    .map((t) => ({
      id: str(t.slug),
      label: str(t.name),
      copy: str(t.description),
      rate: num(t.per_video_cost),
      /* The column was added after the table was; a row written before it
         exists is a per-video rate, which is what three of the four are. */
      unit: str(t.unit, "video"),
      firstCut: num(t.first_cut_days, 5),
    }))
    /* A rate of nothing is a row somebody started and has not finished, and
       on this form it reads as an offer: the card says "from $0/video" and
       the estimate beside it agrees. The panel still lists it, so it can be
       given a price — the public form simply does not offer it until it has
       one. */
    .filter((t) => t.rate > 0);
}

export async function getCadences() {
  const r = await rows("cadences");
  if (!r.length) return CADENCES;
  return r.map((c) => ({
    id: str(c.slug),
    label: str(c.label),
    perMonth: num(c.per_month, 1),
    multiplier: num(c.multiplier, 1),
  }));
}

export async function getAddons() {
  const r = await rows("addons");
  if (!r.length) return ADDONS;
  return r.map((a) => ({
    id: str(a.slug),
    label: str(a.label),
    copy: str(a.description),
    price: num(a.price),
  }));
}

/* ─────────────────────────────────────────────────────────── videos & clips */

export type LoadedProject = Project & {
  thumbnail?: string;
  vimeoId?: string;
  /** width / height of the actual film, so the wall can lay it out uncropped. */
  aspect?: number;
};

const POSTER_TTL_MS = 24 * 60 * 60 * 1000;
const posterMemo = new Map<string, { art: VimeoArt | null; at: number }>();

type VimeoArt = { poster: string; aspect: number };

/**
 * Vimeo's own poster for a video, and the film's shape.
 *
 * oEmbed is the only way to reach the still: the CDN path carries an opaque
 * hash, so there is nothing to build out of the id alone. The same response
 * carries `width` and `height`, which is where the aspect ratio comes from —
 * asking for it here means the wall can size a tile to the real film on the
 * server, with no measuring pass and no reflow once the images land.
 *
 * Failures are silent by design — a video that is private, deleted or merely
 * slow should cost the wall its poster, never the page.
 */
async function vimeoArt(id: string): Promise<VimeoArt | null> {
  const hit = posterMemo.get(id);
  if (hit && Date.now() - hit.at < POSTER_TTL_MS) return hit.art;

  let art: VimeoArt | null = null;
  try {
    const endpoint = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(
      `https://vimeo.com/${id}`,
    )}&width=1280`;
    // The page is dynamic, so this is what keeps a wall of twenty-five videos
    // from being twenty-five round trips on every single request. The memo
    // above covers the case where a dynamic segment declines to cache it.
    const res = await fetch(endpoint, { next: { revalidate: 86400 } });
    if (res.ok) {
      const data = (await res.json()) as {
        thumbnail_url?: unknown;
        width?: unknown;
        height?: unknown;
      };
      if (typeof data.thumbnail_url === "string") {
        const w = Number(data.width);
        const h = Number(data.height);
        art = {
          poster: data.thumbnail_url,
          // A vertical cut and a widescreen one are the same row of pixels
          // without this, which is what was slicing faces in half.
          aspect: w > 0 && h > 0 ? w / h : 16 / 9,
        };
      }
    }
  } catch {
    art = null;
  }

  posterMemo.set(id, { art, at: Date.now() });
  return art;
}

export async function getProjects(): Promise<LoadedProject[]> {
  const [vids, cats] = await Promise.all([
    rows("videos", "sort_order"),
    rows("categories"),
  ]);
  if (!vids.length) return PROJECTS;

  const slugById = new Map(cats.map((c) => [String(c.id), str(c.slug)]));

  const mapped: LoadedProject[] = vids
    .filter((v) => v.published !== false)
    .map((v) => ({
      slug: str(v.slug),
      title: str(v.title),
      client: str(v.client),
      duration: str(v.duration),
      format: str(v.format),
      cat: (slugById.get(String(v.category_id)) || "yt") as CategoryId,
      hue: num(v.hue, 0.45),
      featured: Boolean(v.featured),
      poster: str(v.thumbnail_url) || undefined,
      thumbnail: str(v.thumbnail_url) || undefined,
      vimeoId: str(v.vimeo_id) || undefined,
      study: {
        summary: str(v.summary),
        challenge: str(v.challenge),
        approach: str(v.approach),
        results: Array.isArray(v.results)
          ? (v.results as Project["study"]["results"])
          : [],
        // Retention curves are illustrative and not editable from the panel.
        retention: PROJECTS.find((p) => p.slug === str(v.slug))?.study
          .retention ?? {
          before: [1, 0.7, 0.55, 0.45, 0.38, 0.33, 0.29, 0.26, 0.24, 0.22, 0.2],
          after: [1, 0.88, 0.79, 0.72, 0.66, 0.61, 0.57, 0.53, 0.5, 0.47, 0.44],
        },
      },
    }));

  /* Almost nothing added from the panel carries a thumbnail of its own — the
     poster is Vimeo's, and asking is the only way to get it. Resolved in
     parallel, and a thumbnail set by hand always wins.

     Asked for even when the thumbnail is set by hand, because the same call
     carries the aspect ratio, and a hand-picked still is no reason to lay the
     tile out in the wrong shape. */
  const art = await Promise.all(
    mapped.map((p) => (p.vimeoId ? vimeoArt(p.vimeoId) : null)),
  );

  return mapped.map((p, i) => {
    const a = art[i];
    if (!a) return p;
    const poster = p.poster || a.poster;
    return { ...p, poster, thumbnail: poster, aspect: a.aspect };
  });
}

export async function getClipsBySlug(): Promise<Record<string, Clip[]>> {
  const [vids, clips] = await Promise.all([
    rows("videos"),
    rows("video_clips"),
  ]);
  if (!vids.length || !clips.length) return CLIPS;

  const slugById = new Map(vids.map((v) => [String(v.id), str(v.slug)]));
  const out: Record<string, Clip[]> = {};
  for (const c of clips) {
    const slug = slugById.get(String(c.video_id));
    if (!slug) continue;
    (out[slug] ??= []).push({
      id: String(c.id),
      title: str(c.title),
      duration: str(c.duration),
      src: str(c.video_url) || undefined,
      poster: str(c.thumbnail_url) || undefined,
    });
  }
  return Object.keys(out).length ? out : CLIPS;
}

/* ──────────────────────────────────────────────────────────── testimonials */

/** A client's own three figures, as value/label pairs from the panel. */
function statsOf(v: unknown): { value: string; label: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => {
      const r = x as Record<string, unknown>;
      return { value: str(r.value), label: str(r.label) };
    })
    .filter((x) => x.value || x.label);
}

export type LoadedTestimonial = {
  id: string;
  name: string;
  role: string;
  company: string;
  initials: string;
  quote: string;
  video?: string;
  poster?: string;
  vimeoId?: string;
  avatar?: string;
  /** width / height of the film, so the player is the shape of the picture. */
  aspect?: number;
  stats: { value: string; label: string }[];
};

export async function getTestimonials(): Promise<LoadedTestimonial[]> {
  const r = await rows("testimonials");
  if (!r.length) {
    return TESTIMONIALS.map((x) => ({
      id: x.id,
      name: x.name,
      role: x.role,
      company: x.company,
      initials: x.initials,
      quote: x.quote,
      video: x.video,
      poster: x.poster,
      avatar: x.avatar,
      stats: x.stats ?? [],
    }));
  }

  /* The figures are the testimonial's own now. They used to be borrowed from
     the project named by `video_ref`, which meant a client could only show a
     number that happened to be modelled as a before/after pair on a piece of
     work — and every row added from the panel has an empty `results`, so most
     of them showed nothing at all. */
  const mapped: LoadedTestimonial[] = r.map((x) => ({
    id: String(x.id),
    name: str(x.name),
    role: str(x.role),
    company: str(x.company),
    initials: str(x.initials),
    quote: str(x.quote),
    video: str(x.video_url) || undefined,
    poster: str(x.poster_url) || undefined,
    vimeoId: str(x.vimeo_id) || undefined,
    avatar: str(x.avatar_url) || undefined,
    stats: statsOf(x.stats),
  }));

  /* The same call the work deck makes, for the same two reasons: a testimonial
     added from the panel carries no still of its own, and the player has to
     know the film's shape before it draws a box round it. Most of these are
     shot vertically, so guessing 16:9 is guessing wrong. */
  const art = await Promise.all(
    mapped.map((x) => (x.vimeoId ? vimeoArt(x.vimeoId) : null)),
  );

  return mapped.map((x, i) => {
    const a = art[i];
    if (!a) return x;
    return { ...x, poster: x.poster || a.poster, aspect: a.aspect };
  });
}

/* ───────────────────────────────────────────────── the band around them */

export async function getTestimonialBand(): Promise<TestimonialBand> {
  const r = await single("testimonial_band");
  const b = TESTIMONIAL_BAND;
  return {
    eyebrow: str(r?.eyebrow, b.eyebrow),
    heading: str(r?.heading, b.heading),
    subhead: str(r?.subhead, b.subhead),
    headingAccent: str(r?.heading_accent, b.headingAccent),
    scriptLine: str(r?.script_line, b.scriptLine),
    noteWide: str(r?.note_wide, b.noteWide),
    noteReel: str(r?.note_reel, b.noteReel),
    logosLabel: str(r?.logos_label, b.logosLabel),
    logosMore: str(r?.logos_more, b.logosMore),
  };
}

export async function getTrialBand(): Promise<TrialBand> {
  const r = await single("trial_band");
  const b = TRIAL_BAND;
  const step = (t: unknown, body: unknown, i: number) => ({
    title: str(t, b.steps[i].title),
    body: str(body, b.steps[i].body),
  });
  return {
    eyebrow: str(r?.eyebrow, b.eyebrow),
    heading: str(r?.heading, b.heading),
    headingAccent: str(r?.heading_accent, b.headingAccent),
    subhead: str(r?.subhead, b.subhead),
    /* A blank point is dropped rather than drawn as an empty row: three is
       what the design carries, and two is a legitimate thing to want. */
    points: [
      str(r?.point_one, b.points[0]),
      str(r?.point_two, b.points[1]),
      str(r?.point_three, b.points[2]),
    ].filter(Boolean),
    steps: [
      step(r?.step_one_title, r?.step_one_body, 0),
      step(r?.step_two_title, r?.step_two_body, 1),
      step(r?.step_three_title, r?.step_three_body, 2),
    ].filter((x) => x.title),
    noteTop: str(r?.note_top, b.noteTop),
    noteBottom: str(r?.note_bottom, b.noteBottom),
    formTitle: str(r?.form_title, b.formTitle),
    formSubhead: str(r?.form_subhead, b.formSubhead),
    buttonLabel: str(r?.button_label, b.buttonLabel),
    formNote: str(r?.form_note, b.formNote),
  };
}

export async function getClientBand(): Promise<ClientBand> {
  const r = await single("client_band");
  const b = CLIENT_BAND;
  const pair = (v: unknown, l: unknown, i: number) => ({
    value: str(v, b.stats[i].value),
    label: str(l, b.stats[i].label),
  });
  return {
    eyebrow: str(r?.eyebrow, b.eyebrow),
    heading: str(r?.heading, b.heading),
    headingAccent: str(r?.heading_accent, b.headingAccent),
    subhead: str(r?.subhead, b.subhead),
    /* A figure with no number is not a figure. Blanking the value in the
       panel is how a studio with three worth quoting drops the fourth. */
    stats: [
      pair(r?.stat_one_value, r?.stat_one_label, 0),
      pair(r?.stat_two_value, r?.stat_two_label, 1),
      pair(r?.stat_three_value, r?.stat_three_label, 2),
      pair(r?.stat_four_value, r?.stat_four_label, 3),
    ].filter((x) => x.value),
  };
}

/**
 * The marks under the testimonials.
 *
 * `client_logos` is the curated list — the ones whose logo has been uploaded —
 * and it leads. `trusted_by`, the longer list of names that feeds the hero,
 * follows with everyone who has not been given a mark yet, matched by name so
 * nobody appears twice. Both are answering the same question, and the strip
 * fills in as the files arrive rather than emptying out with the first one.
 *
 * What it does NOT fall back to is the bundled sample. Those are invented
 * companies, and a strip headed "trusted by" is a claim about who the studio
 * has worked for — filling it with names nobody has worked for is a lie the
 * page tells on its own. An empty list draws no strip at all, which is the
 * honest answer when there is nothing to put in it.
 */
export async function getClientLogos(): Promise<ClientLogo[]> {
  const r = await rows("client_logos");
  /* A row with neither a name nor a mark is a half-made entry, not a client.
     Adding one in the panel creates it blank and it is filled in afterwards —
     counted, it takes the list over from `trusted_by` the moment the Add
     button is pressed and leaves an empty cell in the grid until someone
     finishes typing. */
  const curated = r
    .map((x) => ({
      id: String(x.id),
      name: str(x.name),
      logo: str(x.logo_url) || undefined,
      href: str(x.href) || undefined,
    }))
    .filter((x) => x.name || x.logo);

  /* The two lists are merged rather than one replacing the other, so the
     strip fills up as marks are uploaded instead of emptying out. Curated
     first, then every name from `trusted_by` that has not already been given
     a mark. If `client_logos` won outright, uploading the first logo would
     replace ten clients with one — the section would look worse for every
     upload until the last. */
  const claimed = new Set(curated.map((x) => x.name.trim().toLowerCase()));
  const fallback = await rows("trusted_by");
  const rest = fallback
    .map((x) => ({ id: String(x.id), name: str(x.name) }))
    .filter((x) => x.name && !claimed.has(x.name.trim().toLowerCase()));

  return [...curated, ...rest];
}
