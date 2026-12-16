import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MonitorService } from '../src/services/monitorService';
import { downResult, ScriptedChecker, setup, silentLogger, upResult } from './helpers';

function service(script: ConstructorParameters<typeof ScriptedChecker>[0]) {
  const { monitors } = setup();
  const sent: Array<{ user: number; text: string }> = [];
  const checker = new ScriptedChecker(script);
  const svc = new MonitorService(
    monitors,
    checker,
    {
      notify: async (user, text) => {
        sent.push({ user, text });
      },
    },
    5,
    silentLogger,
  );
  return { monitors, sent, svc, checker };
}

const minutes = (base: Date, m: number) => new Date(base.getTime() + m * 60_000);

test('падение подтверждается двумя проверками, восстановление — с длительностью простоя', async () => {
  const { monitors, sent, svc } = service([
    (u) => upResult(u),
    (u) => downResult(u),
    (u) => downResult(u),
    (u) => downResult(u),
    (u) => upResult(u),
  ]);
  monitors.add(7, 'https://site.example/', 5);
  const t0 = new Date('2026-12-16T10:00:00Z');

  await svc.runDueChecks(t0); // up
  await svc.runDueChecks(minutes(t0, 1)); // рано — не проверяется
  await svc.runDueChecks(minutes(t0, 5)); // 1-я ошибка — тишина
  assert.equal(sent.length, 0);
  await svc.runDueChecks(minutes(t0, 10)); // 2-я ошибка — тревога
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /🔴 https:\/\/site.example\/ недоступен/);
  assert.equal(sent[0].user, 7);
  await svc.runDueChecks(minutes(t0, 15)); // всё ещё лежит — без повторов
  assert.equal(sent.length, 1);
  await svc.runDueChecks(minutes(t0, 20)); // поднялся
  assert.match(sent[1].text, /🟢 .* снова работает.*Был недоступен 10 мин/);

  const [stats] = monitors.list(7);
  assert.equal(stats.isUp, true);
});

test('единичный сбой не вызывает уведомления', async () => {
  const { monitors, sent, svc } = service([(u) => upResult(u), (u) => downResult(u), (u) => upResult(u)]);
  monitors.add(1, 'https://flaky.example/', 5);
  const t0 = new Date();
  for (let i = 0; i < 3; i++) await svc.runDueChecks(minutes(t0, i * 5));
  assert.equal(sent.length, 0);
});

test('предупреждение об истекающем SSL — один раз', async () => {
  const soon = { validTo: new Date(), daysLeft: 5 };
  const { monitors, sent, svc } = service([(u) => upResult(u, { ssl: soon })]);
  monitors.add(1, 'https://ssl.example/', 5);
  const t0 = new Date();
  await svc.runDueChecks(t0);
  await svc.runDueChecks(minutes(t0, 5));
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /SSL-сертификат истекает через 5 дн/);
});

test('ошибка отправки уведомления не ломает мониторинг', async () => {
  const { monitors } = setup();
  const svc = new MonitorService(
    monitors,
    new ScriptedChecker([(u) => downResult(u)]),
    {
      notify: async () => {
        throw new Error('VK down');
      },
    },
    5,
    silentLogger,
  );
  monitors.add(1, 'https://x.example/', 5);
  const t0 = new Date();
  await svc.runDueChecks(t0);
  await svc.runDueChecks(minutes(t0, 5));
  assert.equal(monitors.list(1)[0].isUp, false);
});
