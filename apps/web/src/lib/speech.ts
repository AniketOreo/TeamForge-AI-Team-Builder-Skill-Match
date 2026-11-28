/**
 * Joins the pieces a browser SpeechRecognition hands back into one transcript.
 * Desktop Chrome sends separate pieces ("find a" + "react dev"), but Android Chrome often sends
 * each piece with everything said so far ("find a", "find a react dev"). A piece that starts with
 * the text so far replaces it instead of being added, so nothing is written twice.
 */
export function joinTranscripts(pieces: string[]): string {
  let text = '';
  for (const raw of pieces) {
    const piece = raw.replace(/\s+/g, ' ').trim();
    if (!piece) continue;
    const lower = piece.toLowerCase();
    const sofar = text.toLowerCase();
    if (!text || lower.startsWith(sofar)) text = piece;
    else if (!sofar.endsWith(lower)) text = `${text} ${piece}`;
  }
  return text;
}

/** The transcript of a SpeechRecognition result event, every piece so far (interim ones too). */
export function transcriptOf(results: ArrayLike<ArrayLike<{ transcript: string }>>): string {
  return joinTranscripts(Array.from(results, (r) => r[0]?.transcript ?? ''));
}
