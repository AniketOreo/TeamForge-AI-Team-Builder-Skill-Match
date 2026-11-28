// Pure: turns the text of a PDF (a job description or hackathon brief) into a concierge request
// without any AI. Used when no LLM is configured or every provider failed.

/** Collapse whitespace and drop empty lines so the text is cheap to send and easy to scan. */
export function cleanPdfText(text: string): string {
  return text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Skills from the catalog that the text mentions, in catalog order. */
export function skillsIn(text: string, catalog: { name: string }[]): string[] {
  return catalog
    .map((s) => s.name)
    .filter((name) => new RegExp(`(^|[^\\w])${escape(name)}($|[^\\w])`, 'i').test(text));
}

/**
 * Deterministic request: the title line plus the catalog skills the PDF mentions.
 * e.g. "Team for: Backend Engineer, Fintech payments. Need skills: Node.js, PostgreSQL, React."
 */
export function goalFromText(text: string, catalog: { name: string }[]): string {
  const clean = cleanPdfText(text);
  const title = (clean.split('\n').find((l) => l.length >= 4) ?? 'a project').slice(0, 120);
  const skills = skillsIn(clean, catalog);
  const weekend = /\bweekends?\b/i.test(clean) ? ' Free on weekends.' : '';
  return skills.length
    ? `Team for: ${title}. Need skills: ${skills.join(', ')}.${weekend}`
    : `Team for: ${title}. ${clean.slice(0, 600)}`.slice(0, 1000);
}
