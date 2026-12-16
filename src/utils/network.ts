import { lookup } from 'node:dns/promises';
import net from 'node:net';

const blockList = new net.BlockList();
// IPv4: loopback, частные сети, link-local (в т.ч. метаданные облаков), CGNAT, служебные
for (const [addr, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const) {
  blockList.addSubnet(addr, prefix, 'ipv4');
}
// IPv6: loopback, unspecified, ULA, link-local (IPv4-mapped разбираем отдельно)
for (const [addr, prefix] of [
  ['::1', 128],
  ['::', 128],
  ['fc00::', 7],
  ['fe80::', 10],
] as const) {
  blockList.addSubnet(addr, prefix, 'ipv6');
}

export function isPrivateAddress(address: string): boolean {
  // ::ffff:127.0.0.1 — это IPv4 внутри IPv6, проверяем как IPv4
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  const ip = mapped ? mapped[1] : address;
  const family = net.isIP(ip);
  if (family === 0) return false;
  return blockList.check(ip, family === 4 ? 'ipv4' : 'ipv6');
}

export class UnsafeTargetError extends Error {
  override name = 'UnsafeTargetError';
}

export type Resolver = (host: string) => Promise<string[]>;

export const dnsResolver: Resolver = async (host) =>
  (await lookup(host, { all: true, verbatim: true })).map((r) => r.address);

/**
 * Защита от SSRF: бот не должен проверять localhost и внутренние сети сервера,
 * на котором работает. Возвращает IP, на который указывает домен.
 */
export async function resolvePublicHost(host: string, resolve: Resolver = dnsResolver): Promise<string> {
  const bare = host.replace(/^\[|\]$/g, '');
  if (bare === 'localhost' || bare.endsWith('.localhost') || bare.endsWith('.local')) {
    throw new UnsafeTargetError('Локальные адреса проверять нельзя.');
  }
  let addresses: string[];
  try {
    addresses = net.isIP(bare) ? [bare] : await resolve(bare);
  } catch {
    throw new UnsafeTargetError(`Домен ${bare} не найден. Проверьте написание.`);
  }
  if (addresses.length === 0) throw new UnsafeTargetError(`Домен ${bare} не найден.`);
  if (addresses.some(isPrivateAddress)) {
    throw new UnsafeTargetError('Адреса внутренних сетей проверять нельзя — только публичные сайты.');
  }
  return addresses[0];
}
