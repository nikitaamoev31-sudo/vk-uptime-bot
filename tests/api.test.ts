import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CheckHostProvider } from '../src/api/checkHostProvider';
import { HttpSiteChecker } from '../src/api/httpSiteChecker';
import { IpApiProvider } from '../src/api/ipApiProvider';
import { ApiUnavailableError } from '../src/api/types';

const publicDns = async () => ['93.184.216.34'];
const ssl = async () => ({ validTo: new Date('2027-03-01'), daysLeft: 75, issuer: "Let's Encrypt" });

test('HttpSiteChecker: доступный сайт, SSL и время ответа', async () => {
  const checker = new HttpSiteChecker({
    timeoutMs: 1000,
    resolver: publicDns,
    sslReader: ssl,
    fetchFn: async () => new Response('ok', { status: 200 }),
  });
  const r = await checker.check('https://example.com/');
  assert.equal(r.up, true);
  assert.equal(r.statusCode, 200);
  assert.equal(r.ip, '93.184.216.34');
  assert.equal(r.ssl?.daysLeft, 75);
});

test('HttpSiteChecker: ошибка сервера, таймаут, редирект на localhost', async () => {
  const s500 = new HttpSiteChecker({
    timeoutMs: 1000,
    resolver: publicDns,
    sslReader: ssl,
    fetchFn: async () => new Response('', { status: 503 }),
  });
  assert.match((await s500.check('https://example.com/')).error!, /503/);

  const timeout = new HttpSiteChecker({
    timeoutMs: 1000,
    resolver: publicDns,
    fetchFn: async () => {
      throw Object.assign(new Error('t'), { name: 'TimeoutError' });
    },
  });
  const t = await timeout.check('https://example.com/');
  assert.equal(t.up, false);
  assert.match(t.error!, /таймаут/);

  const redirect = new HttpSiteChecker({
    timeoutMs: 1000,
    resolver: async (host) => (host === 'example.com' ? ['93.184.216.34'] : ['127.0.0.1']),
    fetchFn: async () =>
      new Response(null, { status: 302, headers: { location: 'http://internal.example/admin' } }),
  });
  const rr = await redirect.check('https://example.com/');
  assert.equal(rr.up, false);
  assert.match(rr.error!, /внутренних сетей/);
});

test('CheckHostProvider: запуск проверки и опрос результатов', async () => {
  let polls = 0;
  const fetchFn = (async (input: string | URL) => {
    const url = String(input);
    if (url.includes('/check-http')) {
      return Response.json({
        ok: 1,
        request_id: 'abc',
        nodes: { 'de1.node': ['de', 'Germany', 'Frankfurt'], 'us1.node': ['us', 'USA', 'Dallas'] },
      });
    }
    polls++;
    return Response.json(
      polls === 1
        ? { 'de1.node': [[1, 0.081, 'OK', '200', '1.1.1.1']], 'us1.node': null }
        : {
            'de1.node': [[1, 0.081, 'OK', '200', '1.1.1.1']],
            'us1.node': [[0, null, 'Connection timed out', null, null]],
          },
    );
  }) as typeof fetch;
  const provider = new CheckHostProvider({
    baseUrl: 'https://ch.test',
    nodes: 2,
    timeoutMs: 1000,
    pollIntervalMs: 1,
    fetchFn,
  });
  const nodes = await provider.checkFromNodes('https://example.com/');
  assert.equal(polls, 2);
  assert.deepEqual(nodes[0], {
    country: 'Germany',
    city: 'Frankfurt',
    up: true,
    responseMs: 81,
    statusCode: '200',
    message: 'OK',
  });
  assert.equal(nodes[1].up, false);
});

test('внешние API: недоступность превращается в ApiUnavailableError', async () => {
  const down = (async () => new Response('', { status: 502 })) as typeof fetch;
  await assert.rejects(
    new CheckHostProvider({
      baseUrl: 'https://ch.test',
      nodes: 2,
      timeoutMs: 1000,
      fetchFn: down,
    }).checkFromNodes('https://a.b/'),
    ApiUnavailableError,
  );
  await assert.rejects(
    new IpApiProvider('http://ip.test', 1000, down).lookup('1.1.1.1'),
    ApiUnavailableError,
  );
  const fail = (async () => Response.json({ status: 'fail', message: 'private range' })) as typeof fetch;
  assert.equal(await new IpApiProvider('http://ip.test', 1000, fail).lookup('10.0.0.1'), null);
});
