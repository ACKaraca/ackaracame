import { isIP } from 'node:net';

const BRACKETED_IPV6_PATTERN = /^\[([^\]]+)\](?::(\d{1,5}))?$/u;
const IPV4_MAPPED_PREFIX = '::ffff:';
const FALLBACK_IP = 'unknown';

export const normalizeIp = (value) => {
  if (typeof value !== 'string') return null;
  let candidate = value.trim();
  if (!candidate) return null;

  if (candidate.startsWith('[')) {
    const match = candidate.match(BRACKETED_IPV6_PATTERN);
    if (!match) return null;
    const [, inner, port] = match;
    if (port !== undefined && Number(port) > 65535) return null;
    if (isIP(inner) !== 6) return null;
    candidate = inner;
  }

  candidate = candidate.toLowerCase();

  if (candidate.startsWith(IPV4_MAPPED_PREFIX)) {
    const mapped = candidate.slice(IPV4_MAPPED_PREFIX.length);
    if (isIP(mapped) === 4) {
      return mapped;
    }
  }

  return isIP(candidate) !== 0 ? candidate : null;
};

const getForwardedForHeader = (headers) => {
  if (!headers || typeof headers !== 'object') return undefined;
  if ('x-forwarded-for' in headers) {
    return headers['x-forwarded-for'];
  }
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === 'x-forwarded-for') {
      return value;
    }
  }
  return undefined;
};

export const extractClientIpFromForwardedFor = (
  forwardedFor,
  { trustedProxyHops = 1 } = {}
) => {
  const rawHeader = Array.isArray(forwardedFor)
    ? forwardedFor.filter((entry) => typeof entry === 'string').join(',')
    : forwardedFor;

  if (typeof rawHeader !== 'string' || !rawHeader.trim()) {
    return null;
  }

  const hops = Number.isSafeInteger(trustedProxyHops) && trustedProxyHops >= 1
    ? trustedProxyHops
    : 1;

  const entries = rawHeader.split(',');
  const targetIndex = entries.length - hops;
  if (targetIndex < 0 || targetIndex >= entries.length) {
    return null;
  }

  return normalizeIp(entries[targetIndex]);
};

export const getRequestIp = (request, { trustedProxyHops = 1 } = {}) => {
  const rawRequest = request?.rawRequest ?? request;
  const forwardedFor = getForwardedForHeader(rawRequest?.headers);
  const proxyAppendedIp = extractClientIpFromForwardedFor(forwardedFor, {
    trustedProxyHops
  });
  if (proxyAppendedIp) {
    return proxyAppendedIp;
  }

  const socketIp = normalizeIp(rawRequest?.socket?.remoteAddress);
  if (socketIp) {
    return socketIp;
  }

  return FALLBACK_IP;
};
