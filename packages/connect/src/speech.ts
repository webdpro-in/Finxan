import { CURRENCIES, D, currencyPlaces, currencySymbol, formatMoney, trim, type Currency, type Value } from "@finxan/engine";

/** The first letter of every voice name. American and British English are separate accents. */
export type Lang = "a" | "b" | "h" | "e" | "f" | "i" | "p" | "j" | "z";
export interface Language { code: Lang; name: string; own: string; tag: string; voices: string[] }

const v = (code: Lang, women: string, men: string) => [...women.split(" ").filter(Boolean).map((n) => `${code}f_${n}`), ...men.split(" ").filter(Boolean).map((n) => `${code}m_${n}`)];
/** Eight languages and 54 voices. The first voice is the one used until the person chooses. */
export const LANGUAGES: Language[] = [
  { code: "a", name: "English (American)", own: "English", tag: "en-US", voices: v("a", "heart bella nicole alloy aoede jessica kore nova river sarah sky", "michael fenrir puck adam echo eric liam onyx santa") },
  { code: "b", name: "English (British)", own: "English (UK)", tag: "en-GB", voices: v("b", "emma isabella alice lily", "george fable daniel lewis") },
  { code: "h", name: "Hindi", own: "हिन्दी", tag: "hi", voices: v("h", "alpha beta", "omega psi") },
  { code: "e", name: "Spanish", own: "Español", tag: "es", voices: v("e", "dora", "alex santa") },
  { code: "f", name: "French", own: "Français", tag: "fr", voices: v("f", "siwis", "") },
  { code: "i", name: "Italian", own: "Italiano", tag: "it", voices: v("i", "sara", "nicola") },
  { code: "p", name: "Portuguese (Brazil)", own: "Português", tag: "pt-BR", voices: v("p", "dora", "alex santa") },
  { code: "j", name: "Japanese", own: "日本語", tag: "ja", voices: v("j", "alpha gongitsune nezumi tebukuro", "kumo") },
  { code: "z", name: "Chinese (Mandarin)", own: "中文", tag: "zh-CN", voices: v("z", "xiaoxiao xiaobei xiaoni xiaoyi", "yunxi yunjian yunxia yunyang") },
];
export const language = (code: Lang): Language => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0]!;
/** "hf_alpha" reads "Alpha, woman". */
export const voiceName = (id: string): string => `${id.slice(3, 4).toUpperCase()}${id.slice(4)}, ${id[1] === "f" ? "woman" : "man"}`;

/** Languages that write 40,53 instead of 40.53. */
const COMMA = new Set<Lang>(["e", "f", "i", "p"]);
const WORDS: Record<Lang, { rupees: string; dollars: string; percent: string; times: string; minus: string; months: string; ever: string }> = {
  a: { rupees: " rupees", dollars: " dollars", percent: " percent", times: " times", minus: "minus ", months: " months", ever: "indefinitely" },
  b: { rupees: " rupees", dollars: " dollars", percent: " percent", times: " times", minus: "minus ", months: " months", ever: "indefinitely" },
  h: { rupees: " रुपये", dollars: " डॉलर", percent: " प्रतिशत", times: " गुना", minus: "माइनस ", months: " महीने", ever: "लगातार" },
  e: { rupees: " rupias", dollars: " dólares", percent: " por ciento", times: " veces", minus: "menos ", months: " meses", ever: "indefinidamente" },
  f: { rupees: " roupies", dollars: " dollars", percent: " pour cent", times: " fois", minus: "moins ", months: " mois", ever: "indéfiniment" },
  i: { rupees: " rupie", dollars: " dollari", percent: " per cento", times: " volte", minus: "meno ", months: " mesi", ever: "a tempo indeterminato" },
  p: { rupees: " rúpias", dollars: " dólares", percent: " por cento", times: " vezes", minus: "menos ", months: " meses", ever: "por tempo indeterminado" },
  j: { rupees: "ルピー", dollars: "ドル", percent: "パーセント", times: "倍", minus: "マイナス", months: "か月", ever: "無期限に" },
  z: { rupees: "卢比", dollars: "美元", percent: "%", times: "倍", minus: "负", months: "个月", ever: "很长时间" },
};

/** An engine value written for one language. Null when finxan has no number to show. */
export function tell(value: Value, lang: Lang): string | null {
  const w = WORDS[lang], local = (s: string) => (COMMA.has(lang) ? s.replace(/[.,]/g, (c) => (c === "." ? "," : ".")) : s);
  switch (value.kind) {
    case "money": {
      const n = new D(value.amount);
      if (lang === "a" || lang === "b" || value.currency !== "INR" && lang === "h") return formatMoney(n, value.currency);
      if (lang === "h") return formatMoney(n, value.currency).replace(" lakh", " लाख").replace(" cr", " करोड़");
      const whole = n.abs().gte(100), [a, b] = n.abs().toFixed(whole ? 0 : currencyPlaces(value.currency)).split(".");
      return `${n.lt(0) ? "−" : ""}${currencySymbol(value.currency)}${local(a!.replace(/\B(?=(\d{3})+$)/g, ",") + (b && +b ? `.${b}` : ""))}`;
    }
    case "months": { const n = trim(new D(value.value), 1); return `${local(n)}${n === "1" && (lang === "a" || lang === "b") ? " month" : w.months}`; }
    case "percent": return `${local(trim(new D(value.value)))}%`;
    case "multiple": return `${local(trim(new D(value.value)))}${w.times}`;
    case "number": return local(trim(new D(value.value)));
    case "status": return ["not-burning", "never-runs-out", "beyond-horizon"].includes(value.code) ? w.ever : null;
    default: return null;
  }
}

const UNIT: Record<string, string> = { lakh: "100000", लाख: "100000", cr: "10000000", crore: "10000000", करोड़: "10000000", K: "1000", M: "1000000", B: "1000000000", T: "1000000000000" };
const BIG: Record<string, string> = { K: "thousand", M: "million", B: "billion", T: "trillion", cr: "crore" };
/** The currency's own word, with the space it needs before it: " euros", "ユーロ". */
export function currencyWord(c: Currency, lang: Lang): string {
  if (c === "INR" || c === "USD") return WORDS[lang][c === "INR" ? "rupees" : "dollars"];
  const word = new Intl.NumberFormat(language(lang).tag, { style: "currency", currency: c, currencyDisplay: "name" }).formatToParts(5).find((p) => p.type === "currency")?.value ?? c;
  return lang === "j" || lang === "z" ? word : ` ${word}`;
}
const SIGNS = new Map(CURRENCIES.map((c) => [currencySymbol(c).trim(), c]));
const SIGN = [...SIGNS.keys()].sort((a, b) => b.length - a.length).map((s) => (/^[A-Z]{3}$/.test(s) ? `\\b${s}` : s.replace(/\$/g, "\\$"))).join("|");
const MONEY = new RegExp(`(?:([−-])\\s?)?(${SIGN})\\s?(\\d[\\d.,]*\\d|\\d)(?:\\s?(lakh|crore|cr\\b|लाख|करोड़|[KMBT]\\b))?`, "g");
/** Rewrites symbols the way people say them, so the voice reads "₹5 lakh" as "5 lakh rupees". It never changes an amount. */
export function speakable(text: string, lang: Lang): string {
  const w = WORDS[lang], comma = COMMA.has(lang), english = lang === "a" || lang === "b";
  const plain = (s: string) => (comma && /^\d{1,3}(\.\d{3})+(,\d+)?$|^\d+,\d+$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, ""));
  const say = (s: string) => (comma ? s.replace(".", ",") : s);
  return text
    .replace(/[*_#`]+/g, "").replace(/^\s*[-•]\s+/gm, "")
    .replace(MONEY, (_, sign: string | undefined, symbol: string, digits: string, unit?: string) => {
      const n = plain(digits), money = currencyWord(SIGNS.get(symbol)!, lang), minus = sign ? w.minus : "";
      if (!unit) return `${minus}${say(n)}${money}`;
      if (english) return `${minus}${n} ${BIG[unit] ?? unit}${money}`;
      if (lang === "h" && "lakh crore cr लाख करोड़".split(" ").includes(unit)) return `${minus}${n} ${UNIT[unit] === "100000" ? "लाख" : "करोड़"}${money}`;
      return `${minus}${say(new D(n).times(UNIT[unit]!).toFixed())}${money}`;
    })
    .replace(/([−-]?)(\d[\d.,]*\d|\d)\s?%/g, (_, sign: string, n: string) => `${sign ? w.minus : ""}${say(plain(n))}${w.percent}`)
    .replace(/(\d)x\b/g, `$1${w.times}`)
    .replace(/(\d),(?=\d{3}\b|\d{2},)/g, comma ? "$1," : "$1")
    .replace(/−(?=\d)/g, w.minus).trim();
}
