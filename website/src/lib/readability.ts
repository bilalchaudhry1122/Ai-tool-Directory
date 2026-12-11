/**
 * Readability checks for a blog post (like Yoast's Readability tab), for English text.
 * Advice only. Every number here is measured from the text; nothing is guessed.
 */
import { paragraphTexts, plainText, subheadings } from "./rich-text";
import { bodyParts, scoreOf, type Rating, type SeoCheck, type SeoInput } from "./seo-check";

export type ReadabilityReport = {
  score: number;
  rating: Rating;
  checks: SeoCheck[];
  /** Flesch reading ease, 0 (very hard) to 100 (very easy). */
  flesch: number;
};

const TRANSITIONS = [
  "also", "besides", "furthermore", "moreover", "in addition", "additionally", "however", "but", "yet",
  "although", "though", "instead", "meanwhile", "nevertheless", "still", "otherwise", "on the other hand",
  "in contrast", "similarly", "likewise", "for example", "for instance", "such as", "in particular",
  "especially", "because", "since", "so", "therefore", "thus", "as a result", "consequently", "first",
  "second", "third", "next", "then", "finally", "lastly", "after", "before", "later", "now", "today",
  "in short", "overall", "in fact", "indeed", "of course", "while", "whereas", "unlike", "even so",
  "that said", "in other words", "to sum up", "above all", "at the same time",
];
const TRANSITION_RE = new RegExp(`\\b(${TRANSITIONS.map((t) => t.replace(/ /g, "\\s+")).join("|")})\\b`, "i");
// A form of "to be/get" followed by a past participle: "is used", "were quickly made".
const PASSIVE_RE =
  /\b(am|is|are|was|were|be|been|being|get|gets|got|gotten)\s+(?:\w+ly\s+)?(\w+ed|built|made|done|given|known|shown|seen|sold|told|found|kept|paid|held|led|left|lost|meant|put|read|run|said|sent|set|spent|taken|thought|won|written|chosen|driven|grown|hidden|spoken|broken|drawn)\b/i;

function sentencesOf(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=["“(\[]?[A-Z0-9])/)
    .map((s) => s.trim())
    .filter((s) => /[a-z]/i.test(s));
}

const wordsOf = (s: string) => s.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w));

function syllables(word: string): number {
  let w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  return Math.max(1, (w.match(/[aeiouy]{1,2}/g) ?? []).length);
}

const pct = (n: number, of: number) => (of ? Math.round((n * 100) / of) : 0);

export function readabilityReport(p: Pick<SeoInput, "content">): ReadabilityReport {
  const parts = bodyParts(p.content);
  const sentences = parts.flatMap((t) => paragraphTexts(t)).flatMap(sentencesOf);
  const allWords = sentences.flatMap(wordsOf);
  const checks: SeoCheck[] = [];
  const add = (id: string, label: string, status: Rating, tip?: string) =>
    checks.push({ id, label, status, ...(status !== "good" && tip ? { tip } : {}) });

  if (allWords.length < 50) {
    return { score: 0, rating: "bad", flesch: 0, checks: [{ id: "short", label: "Not enough text to check yet", status: "bad", tip: "Write at least 50 words." }] };
  }

  // Flesch reading ease (English)
  const syl = allWords.reduce((s, w) => s + syllables(w), 0);
  const flesch = Math.max(0, Math.min(100, Math.round(206.835 - 1.015 * (allWords.length / sentences.length) - 84.6 * (syl / allWords.length))));
  add("flesch", `Reading ease: ${flesch} (${flesch >= 70 ? "easy" : flesch >= 60 ? "fairly easy" : flesch >= 50 ? "fairly hard" : flesch >= 30 ? "hard" : "very hard"})`,
    flesch >= 60 ? "good" : flesch >= 50 ? "ok" : "bad",
    "Use shorter sentences and everyday words. Aim for 60 or more.");

  const long = sentences.filter((s) => wordsOf(s).length > 20).length;
  const longPct = pct(long, sentences.length);
  add("sentences", `Long sentences: ${longPct}% have more than 20 words`, longPct <= 25 ? "good" : longPct <= 30 ? "ok" : "bad",
    "Split long sentences; at most 1 in 4 should have more than 20 words.");

  const longestPara = Math.max(0, ...parts.flatMap(paragraphTexts).map((t) => wordsOf(t).length));
  add("paragraphs", `Longest paragraph: ${longestPara} words`, longestPara <= 150 ? "good" : longestPara <= 200 ? "ok" : "bad",
    "Split long paragraphs (leave a blank line); keep each under 150 words.");

  // Text under one heading: the intro, and each section body split by the headings written in it (## to ######).
  const stretches = [p.content.intro, ...p.content.points.map((x) => x.body), p.content.takeaway].flatMap((t) =>
    t.split(/^#{1,6}\s+.+$/m).map((chunk) => wordsOf(plainText(chunk)).length),
  );
  const longest = Math.max(0, ...stretches);
  add("subheadings", `Text between headings: at most ${longest} words`, longest <= 300 ? "good" : longest <= 350 ? "ok" : "bad",
    "Break up long sections with a heading (the Heading menu above the text box) every 300 words or so.");

  const passive = pct(sentences.filter((s) => PASSIVE_RE.test(s)).length, sentences.length);
  add("passive", `Passive voice: ${passive}% of sentences`, passive <= 10 ? "good" : passive <= 15 ? "ok" : "bad",
    "Say who does what: “The tool creates…” instead of “… is created by the tool”.");

  const trans = pct(sentences.filter((s) => TRANSITION_RE.test(s)).length, sentences.length);
  add("transitions", `Transition words: ${trans}% of sentences`, trans >= 30 ? "good" : trans >= 20 ? "ok" : "bad",
    "Link ideas with words like “however”, “for example”, “because”, “so”, “also”.");

  let run = 1;
  let worst = 1;
  for (let i = 1; i < sentences.length; i++) {
    const first = (s: string) => wordsOf(s)[0]?.toLowerCase().replace(/[^a-z0-9]/g, "");
    run = first(sentences[i]) && first(sentences[i]) === first(sentences[i - 1]) ? run + 1 : 1;
    worst = Math.max(worst, run);
  }
  add("variety", "Sentence beginnings vary", worst >= 3 ? "ok" : "good",
    `${worst} sentences in a row start with the same word; vary how they begin.`);

  const subs = parts.flatMap(subheadings).length + p.content.points.length;
  if (subs === 0) add("structure", "Headings", "bad", "Add section headings so readers can scan the post.");

  return { ...scoreOf(checks), checks, flesch };
}
