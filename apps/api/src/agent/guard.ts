// Pure input guard: the request is data. Flags injection attempts and strips contact details
// before anything reaches an LLM. Plans are re-checked against the skills table anyway.

const INJECTION = /\b(ignore|disregard|forget)\b.{0,40}\b(instructions|rules|prompt|above)\b|\bsystem prompt\b|\byou are now\b|\bact as\b/i;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const PHONE = /\+?\d[\d\s-]{8,}\d/g;

export function guardInput(message: string) {
  const flagged = INJECTION.test(message);
  const cleaned = message.replace(EMAIL, '[email]').replace(PHONE, '[phone]').slice(0, 1000);
  return { cleaned, flagged, redacted: cleaned !== message.slice(0, 1000) };
}
