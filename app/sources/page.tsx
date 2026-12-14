import { ASSETS } from "@/lib/assets";
import Link from "next/link";
import facts from "@/data/facts.json";
import credits from "@/lib/credits.json";
import styles from "./sources.module.css";

export const metadata = { title: "Sources · Jewel City, 1915", description: "Every source and image credit behind Jewel City." };

type Claim = { source: string };
type Fact = { claims?: Claim[] };
type Source = { title: string; author?: string; year?: number | null; url?: string; license?: string };
const SOURCES = facts.sources as Record<string, Source>;
const LANDMARKS = facts.landmarks as unknown as Record<string, { name: string; facts?: Record<string, Fact>; card?: { source: string } }>;
const SITE = facts.site as unknown as Record<string, Fact>;
const CREDITS = credits as Record<string, { caption: string; book: string; via: string }>;

const label = (k: string) => k.replace(/_/g, " ");

// what each source is actually used for, read from the claims in facts.json
function usedFor() {
  const out = new Map<string, Set<string>>();
  const add = (src: string, what: string) => { if (!out.has(src)) out.set(src, new Set()); out.get(src)!.add(what); };
  for (const l of Object.values(LANDMARKS)) {
    for (const [k, f] of Object.entries(l.facts ?? {})) for (const c of f.claims ?? []) add(c.source, `${l.name}: ${label(k)}`);
    if (l.card) add(l.card.source, `${l.name}: card text`);
  }
  for (const [k, f] of Object.entries(SITE)) for (const c of f.claims ?? []) add(c.source, `Site: ${label(k)}`);
  return out;
}

export default function Sources() {
  const used = usedFor();
  return (
    <main className={styles.page}>
      <Link href="/" className={styles.back}>← Back to the fair</Link>
      <h1 className={styles.h1}>Sources</h1>
      <p className={styles.lede}>
        Every number and sentence in Jewel City comes from these. Sizes, positions and card text are pulled from <code>data/facts.json</code>, where each fact keeps the quote it came from.
      </p>

      <section>
        <h2 className={styles.h2}>Texts, maps and data</h2>
        <ol className={styles.list}>
          {Object.entries(SOURCES).map(([id, s]) => (
            <li key={id} className={styles.item}>
              <p className={styles.title}>
                {s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}
              </p>
              <p className={styles.meta}>{[s.author, s.year].filter(Boolean).join(", ")}{s.license ? ` · ${s.license}` : ""}</p>
              {used.get(id) && <p className={styles.used}>Used for {[...used.get(id)!].join(" · ")}</p>}
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className={styles.h2}>Photos</h2>
        <p className={styles.lede}>
          The landmark cards use hand-tinted plates from <em>{Object.values(CREDITS)[0]?.book}</em>, scanned by the{" "}
          <a href="https://archive.org/details/colortypesofpana00pana" target="_blank" rel="noreferrer">Internet Archive</a>. Not in copyright.
        </p>
        <ul className={styles.photos}>
          {Object.entries(CREDITS).map(([file, c]) => (
            <li key={file} className={styles.photo}>
              {/* eslint-disable-next-line @next/next/no-img-element -- small local archive thumbnails */}
              <img src={`/${file}`} alt={c.caption} width={480} height={306} />
              <p>{c.caption}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className={styles.h2}>3D assets and textures</h2>
        <ul className={styles.list}>
          {ASSETS.map((a) => (
            <li key={a.url + a.what} className={styles.item}>
              <a href={a.url} className={styles.title} target="_blank" rel="noreferrer">{a.title}</a>
              <p>{a.author} · {a.license}</p>
              <p>{a.what}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className={styles.foot}>
        2026 buildings: © Overture Maps Foundation, including © OpenStreetMap contributors (ODbL). The 1915 layout was traced from the USGS exposition map and checked against the official guide.
      </p>
    </main>
  );
}
