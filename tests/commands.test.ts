import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiUnavailableError } from '../src/api/types';
import { downResult, ScriptedChecker, setup, upResult } from './helpers';

test('этап 1: /hello-world и «Привет»', async () => {
  const { router } = setup();
  assert.match(await router.handle(1, '/hello-world'), /Привет/);
  assert.match(await router.handle(1, 'привет!'), /Привет/);
});

test('/help перечисляет команды', async () => {
  const text = await setup().router.handle(1, '/help');
  for (const c of ['/check', '/world', '/watch', '/list', '/unwatch', '/history'])
    assert.ok(text.includes(c), c);
});

test('/check: статус, скорость, хостинг и запись в историю', async () => {
  const { router, history } = setup();
  const reply = await router.handle(1, '/check example.com');
  assert.match(reply, /✅ https:\/\/example.com\/ доступен/);
  assert.match(reply, /Нидерланды, Амстердам/);
  assert.equal(history.latest(1, 10)[0].summary, 'доступен, 200, 120 мс');
});

test('/check: сайт недоступен, ip-api недоступен — ответ всё равно есть', async () => {
  const { router, history } = setup({
    checker: new ScriptedChecker([(u) => ({ ...downResult(u), ip: '1.2.3.4' })]),
    hostInfo: {
      lookup: async () => {
        throw new ApiUnavailableError('down');
      },
    },
  });
  const reply = await router.handle(1, 'проверить example.com');
  assert.match(reply, /❌.*недоступен/);
  assert.match(reply, /Данные о сервере сейчас недоступны/);
  assert.equal(history.latest(1, 10)[0].success, false);
});

test('без адреса бот спрашивает его, неверный ввод — повтор', async () => {
  const { router } = setup();
  assert.match(await router.handle(1, '/check'), /Какой сайт проверить/);
  assert.match(await router.handle(1, 'не сайт'), /пробелов/);
  assert.match(await router.handle(1, 'example.com'), /доступен/);
  assert.match(await router.handle(1, 'example.com'), /не поддерживается/);
});

test('/world: результат по странам и недоступность check-host', async () => {
  assert.match(await setup().router.handle(1, '/world example.com'), /доступен не везде/);
  const { router } = setup({
    globalChecker: {
      checkFromNodes: async () => {
        throw new ApiUnavailableError('down');
      },
    },
  });
  assert.match(await router.handle(1, '/world example.com'), /недоступен, получить информацию не удалось/);
});

test('/watch, /list, /unwatch и лимит сайтов', async () => {
  const { router } = setup({ maxMonitorsPerUser: 2 });
  assert.match(await router.handle(1, '/watch a.example'), /Добавил https:\/\/a.example\//);
  assert.match(await router.handle(1, '/watch a.example'), /уже следите/);
  await router.handle(1, '/watch b.example');
  assert.match(await router.handle(1, '/watch c.example'), /максимум за 2/);

  const list = await router.handle(1, '/list');
  assert.match(list, /1\. https:\/\/a.example\//);
  assert.match(list, /2\. https:\/\/b.example\//);

  assert.match(await router.handle(1, '/unwatch 1'), /Больше не слежу за https:\/\/a.example\//);
  assert.match(await router.handle(1, '/unwatch 5'), /нет/);
  assert.match(await router.handle(1, '/unwatch abc'), /номер сайта/);
});

test('данные пользователей не смешиваются: история и мониторинг', async () => {
  const { router } = setup();
  await router.handle(100, '/check one.example');
  await router.handle(100, '/watch one.example');
  await router.handle(200, '/check two.example');

  const history100 = await router.handle(100, '/history');
  assert.match(history100, /one\.example/);
  assert.doesNotMatch(history100, /two\.example/);
  assert.match(await router.handle(200, '/list'), /пока не следите/);
  assert.match(await router.handle(300, '/history'), /пока нет/);
  assert.match(await router.handle(200, '/unwatch 1'), /нет/);
});

test('неизвестная команда', async () => {
  const { router } = setup();
  assert.match(await router.handle(1, '/weather'), /не поддерживается.*\/help/s);
});

test('upResult helper sanity', () => assert.equal(upResult('x').up, true));

test('/watch сразу сохраняет первую проверку', async () => {
  const { router } = setup();
  await router.handle(1, '/watch a.example');
  const list = await router.handle(1, '/list');
  assert.match(list, /🟢 работает/);
  assert.match(list, /Аптайм за 24 ч: 100% \(1 проверка\)/);
});
