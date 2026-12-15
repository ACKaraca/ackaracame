import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractClientIpFromForwardedFor,
  getRequestIp,
  normalizeIp,
  rateLimitSubject
} from './request-ip.js';

test('single-IP X-Forwarded-For headers resolve to the normalized client IP', () => {
  assert.equal(
    getRequestIp({
      rawRequest: {
        ip: '198.51.100.99',
        headers: { 'x-forwarded-for': ' 203.0.113.50 ' },
        socket: { remoteAddress: '127.0.0.1' }
      }
    }),
    '203.0.113.50'
  );

  assert.equal(
    getRequestIp({
      rawRequest: {
        headers: { 'x-forwarded-for': '2001:DB8::1' },
        socket: { remoteAddress: '::1' }
      }
    }),
    '2001:db8::1'
  );
});

test('multi-hop spoofed X-Forwarded-For headers resolve to the right-most proxy-appended IP', () => {
  const first = getRequestIp({
    rawRequest: {
      ip: '198.51.100.1',
      headers: { 'x-forwarded-for': '198.51.100.1, 203.0.113.50' },
      socket: { remoteAddress: '10.0.0.1' }
    }
  });
  const second = getRequestIp({
    rawRequest: {
      ip: '198.51.100.2',
      headers: { 'x-forwarded-for': '198.51.100.2, 203.0.113.50' },
      socket: { remoteAddress: '10.0.0.1' }
    }
  });
  const garbagePrefix = getRequestIp({
    rawRequest: {
      ip: 'not-an-ip',
      headers: { 'x-forwarded-for': 'not-an-ip, 198.51.100.3, 203.0.113.50' },
      socket: { remoteAddress: '10.0.0.1' }
    }
  });

  assert.equal(first, '203.0.113.50');
  assert.equal(second, '203.0.113.50');
  assert.equal(garbagePrefix, '203.0.113.50');
});

test('trustedProxyHops selects the configured hop from the right', () => {
  const request = {
    rawRequest: {
      headers: { 'x-forwarded-for': '198.51.100.9, 203.0.113.50, 35.191.0.1' },
      socket: { remoteAddress: '10.0.0.2' }
    }
  };

  assert.equal(getRequestIp(request, { trustedProxyHops: 2 }), '203.0.113.50');
  assert.equal(
    getRequestIp(
      {
        rawRequest: {
          headers: { 'x-forwarded-for': '203.0.113.50' },
          socket: { remoteAddress: '10.0.0.2' }
        }
      },
      { trustedProxyHops: 2 }
    ),
    '10.0.0.2'
  );
});

test('IPv6 brackets and IPv4-mapped ::ffff: prefixes are normalized', () => {
  assert.equal(normalizeIp('[2001:DB8::1]'), '2001:db8::1');
  assert.equal(normalizeIp('[2001:DB8::1]:443'), '2001:db8::1');
  assert.equal(normalizeIp('::ffff:203.0.113.50'), '203.0.113.50');
  assert.equal(normalizeIp('[::FFFF:203.0.113.50]'), '203.0.113.50');
  assert.equal(normalizeIp('[203.0.113.50]'), null);
  assert.equal(normalizeIp('[2001:db8::1]:99999'), null);
  assert.equal(normalizeIp('[2001:db8::1]:abc'), null);

  assert.equal(
    getRequestIp({
      rawRequest: {
        headers: { 'X-Forwarded-For': '198.51.100.1, ::ffff:203.0.113.50' },
        socket: { remoteAddress: '::ffff:127.0.0.1' }
      }
    }),
    '203.0.113.50'
  );
});

test('malformed X-Forwarded-For entries fall back to socket.remoteAddress', () => {
  const malformedHeaders = [
    'not-an-ip',
    '198.51.100.1, not-an-ip',
    '198.51.100.1, 203.0.113.999',
    '203.0.113.50, ',
    '   ',
    ''
  ];

  for (const header of malformedHeaders) {
    assert.equal(
      getRequestIp({
        rawRequest: {
          ip: '198.51.100.1',
          headers: { 'x-forwarded-for': header },
          socket: { remoteAddress: '::ffff:192.0.2.10' }
        }
      }),
      '192.0.2.10',
      `expected fallback for header: ${JSON.stringify(header)}`
    );
  }
});

test('missing headers fall back to socket.remoteAddress and then unknown', () => {
  assert.equal(
    getRequestIp({
      rawRequest: {
        ip: '198.51.100.1',
        headers: {},
        socket: { remoteAddress: '192.0.2.25' }
      }
    }),
    '192.0.2.25'
  );

  assert.equal(
    getRequestIp({
      rawRequest: {
        ip: '198.51.100.1',
        headers: {},
        socket: { remoteAddress: 'invalid-socket-ip' }
      }
    }),
    'unknown'
  );

  assert.equal(getRequestIp({ rawRequest: {} }), 'unknown');
  assert.equal(getRequestIp(null), 'unknown');
});

test('array-valued X-Forwarded-For headers are parsed from the right', () => {
  assert.equal(
    extractClientIpFromForwardedFor(['198.51.100.1', '198.51.100.2, 203.0.113.50']),
    '203.0.113.50'
  );
});

test('IPv6 clients share one rate-limit key per /64 and IPv4 keys stay whole', () => {
  assert.equal(rateLimitSubject('203.0.113.50'), '203.0.113.50');
  assert.equal(rateLimitSubject('unknown'), 'unknown');
  assert.equal(rateLimitSubject('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), '2001:db8:1:2::/64');
  assert.equal(rateLimitSubject('2001:db8:1:2::1'), '2001:db8:1:2::/64');
  assert.equal(rateLimitSubject('2001:0db8:0001:0002:0:0:0:9'), '2001:db8:1:2::/64');
  assert.equal(rateLimitSubject('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(rateLimitSubject('::1'), '0:0:0:0::/64');
  assert.notEqual(rateLimitSubject('2001:db8:1:3::1'), rateLimitSubject('2001:db8:1:2::1'));
});
