import { D, formatDate, type Calc, type Dec, type Value } from "@finxan/engine";

/** Everything an AI reply may legitimately quote. */
export class KnownNumbers {
  private values: Dec[] = [];
  private dates = new Set<string>();

  add(raw: string | number): this {
    const s = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) this.dates.add(s);
    else if (/^[+-]?\d+(\.\d+)?$/.test(s)) this.values.push(new D(s).abs());
    return this;
  }
  addValue(v: Value): this {
    return v.kind === "money" ? this.add(v.amount) : v.kind === "status" ? this : this.add(v.value);
  }
  addCalc(c: Calc): this {
    this.addValue(c.value);
    c.inputs.forEach((i) => this.addValue(i.value));
    return this;
  }
  /** Numbers the user typed in their own question. */
  addText(text: string): this {
    for (const n of findNumbers(text)) this.values.push(n.value);
    for (const d of text.match(/\d{4}-\d{2}-\d{2}/g) ?? []) this.dates.add(d);
    for (const w of text.toLowerCase().match(/[a-z]+/g) ?? []) if (w in SPELLED) this.values.push(new D(SPELLED[w]!));
    return this;
  }

  /** Numbers in the reply that match nothing we calculated or were given. */
  unmatched(reply: string): string[] {
    let text = reply.replace(/^\s*\d+[.)]\s/gm, " ");
    for (const iso of this.dates) for (const form of dateForms(iso)) text = text.replace(new RegExp(form, "gi"), " ");
    const bad = findNumbers(text).filter((n) => !this.values.some((v) => matches(v, n)));
    return [...new Set(bad.map((n) => n.raw.trim()))];
  }
}

const SCALE: Record<string, string> = {
  k: "1000", thousand: "1000", l: "100000", lac: "100000", lakh: "100000", lakhs: "100000", m: "1000000", million: "1000000",
  cr: "10000000", crore: "10000000", crores: "10000000", b: "1000000000", bn: "1000000000", billion: "1000000000",
  t: "1000000000000", tn: "1000000000000", trillion: "1000000000000",
};
const SPELLED: Record<string, number> = Object.fromEntries("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ").map((w, i) => [w, i + 1]).concat([["thirty", 30], ["forty", 40], ["fifty", 50]]));
interface Found { raw: string; value: Dec; scale: Dec; places: number }

function findNumbers(text: string): Found[] {
  const out: Found[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)(\s?(?:thousand|lakhs?|lac|crores?|million|billion|trillion|cr|bn|tn|[klmbt])\b)?/gi;
  for (const m of text.matchAll(re)) {
    const digits = m[1]!.replace(/,/g, "");
    const scale = new D(SCALE[(m[2] ?? "").trim().toLowerCase()] ?? 1);
    out.push({ raw: m[0], value: new D(digits).times(scale), scale, places: digits.split(".")[1]?.length ?? 0 });
  }
  return out;
}

/** True when the reply's number is the known value rounded to the precision the reply used. */
function matches(known: Dec, n: Found): boolean {
  const scaled = known.div(n.scale);
  const quoted = n.value.div(n.scale);
  // "0" must be a real zero, not a small number rounded away.
  if (quoted.isZero()) return known.isZero();
  return scaled.toDecimalPlaces(n.places).eq(quoted);
}

const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function dateForms(iso: string): string[] {
  const [y, m, d] = iso.split("-") as [string, string, string];
  const long = LONG[+m - 1]!, short = formatDate(iso).split(" ")[1]!;
  const day = `0?${+d}(?:st|nd|rd|th)?`;
  return [iso, ...[long, short].flatMap((name) => [`${day}(?: of)? ${name},? ${y}`, `${name} ${day},? ${y}`, `${name},? ${y}`])];
}
