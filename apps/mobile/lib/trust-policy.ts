export const standardPolicy = { idle: 120_000, warning: 10_000, background: 30_000, absolute: 900_000 };
export const demoPolicy = { ...standardPolicy, idle: 20_000, background: 8_000, absolute: 90_000 };

export function beginTrust(now: number) {
  return { started: now, activity: now, observed: now, backgrounded: null as number | null };
}

export function remainingTrust(trust: ReturnType<typeof beginTrust>, now: number, policy: typeof standardPolicy) {
  if (now < trust.observed || (trust.backgrounded !== null && now - trust.backgrounded >= policy.background)) return 0;
  return Math.max(0, Math.min(trust.activity + policy.idle, trust.started + policy.absolute) - now);
}
