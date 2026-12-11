import "server-only";

import { isIP } from "node:net";

export function resolveClientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (process.env.NODE_ENV !== "production") {
    const candidate = forwarded?.split(",")[0]?.trim();
    return candidate && isIP(candidate) ? candidate : "local-development";
  }

  const trustedProxyCount = Number(process.env.TRUSTED_PROXY_COUNT);
  if (!Number.isInteger(trustedProxyCount) || trustedProxyCount < 1 || !forwarded) return null;
  const chain = forwarded.split(",").map((part) => part.trim());
  if (chain.length < trustedProxyCount) return null;
  const candidate = chain[chain.length - trustedProxyCount];
  return candidate && isIP(candidate) ? candidate : null;
}
