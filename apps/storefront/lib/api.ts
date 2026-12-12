/**
 * The storefront talks to the API over HTTP only — it never imports Prisma. Server
 * components use the internal address (the service name inside Docker), while the
 * browser uses the public one, so the same code path works in both places.
 */

export const publicApiBase =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";

/**
 * The store's own public address (sitemap, robots, canonical links). STOREFRONT_URL is set where the
 * server runs; NEXT_PUBLIC_STOREFRONT_URL is written into the build, so a page rendered without the
 * runtime variable still names the real domain, never localhost.
 */
export const siteUrl = () =>
  (process.env.STOREFRONT_URL || process.env.NEXT_PUBLIC_STOREFRONT_URL || "http://localhost:3000").replace(/\/$/, "");

const serverApiBase =
  process.env.API_INTERNAL_URL ?? process.env.API_URL ?? publicApiBase;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code = "REQUEST_FAILED") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

type ErrorBody = { error?: string; code?: string };

const readError = async (response: Response) => {
  try {
    const body = (await response.json()) as ErrorBody;
    return new ApiError(
      response.status,
      body.error ?? "تعذّر تنفيذ الطلب",
      body.code ?? "REQUEST_FAILED",
    );
  } catch {
    return new ApiError(response.status, "تعذّر تنفيذ الطلب");
  }
};

/**
 * Server-side read. `revalidate` keeps catalogue pages fast without going stale
 * for long: an edit in Admin shows up within the window, and `revalidate: 0`
 * is used where the answer must be current.
 */
export async function serverFetch<T>(
  path: string,
  options: { revalidate?: number; tags?: string[] } = {},
): Promise<T> {
  const response = await fetch(`${serverApiBase}${path}`, {
    headers: { accept: "application/json" },
    next: {
      revalidate: options.revalidate ?? 60,
      ...(options.tags ? { tags: options.tags } : {}),
    },
  });
  if (!response.ok) throw await readError(response);
  return (await response.json()) as T;
}

/** Server-side read that tolerates an unreachable API, for optional sections. */
export async function serverFetchOptional<T>(
  path: string,
  options: { revalidate?: number } = {},
): Promise<T | null> {
  try {
    return await serverFetch<T>(path, options);
  } catch {
    return null;
  }
}

/** Browser-side request. Credentials are included so account cookies travel. */
export async function clientFetch<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const response = await fetch(`${publicApiBase}${path}`, {
    method: options.method ?? "GET",
    credentials: "include",
    headers: {
      accept: "application/json",
      ...(options.body === undefined
        ? {}
        : { "content-type": "application/json" }),
    },
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    ...(options.signal ? { signal: options.signal } : {}),
  });
  if (!response.ok) throw await readError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const buildQuery = (
  params: Record<string, string | number | boolean | undefined>,
) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value !== undefined && value !== "" && value !== false)
      search.set(key, String(value));
  const query = search.toString();
  return query ? `?${query}` : "";
};
