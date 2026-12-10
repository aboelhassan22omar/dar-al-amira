import type { AnalyticsEventMap } from "@amira/types";
export interface AnalyticsProvider {
  track<K extends keyof AnalyticsEventMap>(
    event: K,
    payload: AnalyticsEventMap[K],
  ): void | Promise<void>;
}
const providers = new Set<AnalyticsProvider>();
export const registerAnalytics = (provider: AnalyticsProvider) =>
  providers.add(provider);
export async function track<K extends keyof AnalyticsEventMap>(
  event: K,
  payload: AnalyticsEventMap[K],
) {
  await Promise.allSettled(
    [...providers].map((provider) => provider.track(event, payload)),
  );
}
