import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPrivateAddress, resolvePublicHost } from '../src/utils/network';
import { validateUrl } from '../src/utils/validation';

test('validateUrl нормализует адрес и отсекает мусор', () => {
  assert.deepEqual(validateUrl('VK.com'), { ok: true, value: 'https://vk.com/' });
  assert.deepEqual(validateUrl('http://example.com/health#x'), {
    ok: true,
    value: 'http://example.com/health',
  });
  assert.equal(validateUrl('').ok, false);
  assert.equal(validateUrl('ftp://example.com').ok, false);
  assert.equal(validateUrl('просто текст').ok, false);
  assert.equal(validateUrl('localhost').ok, false);
  assert.equal(validateUrl('https://user:pass@example.com').ok, false);
});

test('isPrivateAddress распознаёт внутренние сети', () => {
  for (const ip of [
    '127.0.0.1',
    '10.1.2.3',
    '172.20.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '::1',
    'fd00::1',
  ]) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  for (const ip of ['8.8.8.8', '93.184.216.34', '2a00:1450:4001::200e'])
    assert.equal(isPrivateAddress(ip), false, ip);
});

test('resolvePublicHost блокирует домен, указывающий на внутренний адрес', async () => {
  await assert.rejects(
    resolvePublicHost('evil.example', async () => ['127.0.0.1']),
    /внутренних сетей/,
  );
  await assert.rejects(resolvePublicHost('localhost'), /Локальные/);
  await assert.rejects(
    resolvePublicHost('nope.example', async () => {
      throw new Error('ENOTFOUND');
    }),
    /не найден/,
  );
  assert.equal(await resolvePublicHost('ok.example', async () => ['8.8.8.8']), '8.8.8.8');
});
