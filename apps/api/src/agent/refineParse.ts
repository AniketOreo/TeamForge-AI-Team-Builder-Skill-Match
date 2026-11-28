/** Pure: which current team members the instruction asks to drop ("swap Asha for…", "without Dev"). */
export function namesToRemove(instruction: string, people: { userId: string; name: string }[]): string[] {
  const q = instruction.toLowerCase();
  if (!/\b(swap|replace|remove|drop|without|instead of|not)\b/.test(q)) return [];
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return people
    .filter((p) => {
      const full = p.name.toLowerCase();
      const first = full.split(/\s+/)[0];
      return new RegExp(`\\b${esc(full)}\\b`).test(q) || (first.length > 1 && new RegExp(`\\b${esc(first)}\\b`).test(q));
    })
    .map((p) => p.userId);
}
