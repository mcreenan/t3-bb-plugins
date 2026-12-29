import { lookup } from 'node:dns/promises';
import net from 'node:net';
import os from 'node:os';

const local = new net.BlockList();
for (const [address, prefix] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) local.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [['::', 96], ['64:ff9b:1::', 48], ['2001::', 32], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) local.addSubnet(address, prefix, 'ipv6');
const nat64 = new net.BlockList();
nat64.addSubnet('64:ff9b::', 96, 'ipv6');
const sixToFour = new net.BlockList();
sixToFour.addSubnet('2002::', 16, 'ipv6');

function ipv6Groups(address: string): number[] {
  const bare = address.split('%')[0]!;
  const dotted = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(bare);
  const text = dotted ? `${bare.slice(0, dotted.index)}${((+dotted[1]! << 8) | +dotted[2]!).toString(16)}:${((+dotted[3]! << 8) | +dotted[4]!).toString(16)}` : bare;
  const [head = '', tail] = text.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  return [...left, ...Array<string>(tail === undefined ? 0 : 8 - left.length - right.length).fill('0'), ...right].map(part => Number.parseInt(part, 16));
}

export function isLocalAddress(address: string, family: number): boolean {
  const type = family === 6 ? 'ipv6' : 'ipv4';
  if (local.check(address, type)) return true;
  const own = new net.BlockList();
  for (const item of Object.values(os.networkInterfaces()).flat()) if (item) own.addAddress(item.address, item.family === 'IPv6' ? 'ipv6' : 'ipv4');
  if (own.check(address, type)) return true;
  if (family === 6) {
    const at = nat64.check(address, 'ipv6') ? 6 : sixToFour.check(address, 'ipv6') ? 1 : -1;
    if (at !== -1) {
      const groups = ipv6Groups(address);
      const high = groups[at] ?? 0;
      const low = groups[at + 1] ?? 0;
      return isLocalAddress([high >> 8, high & 255, low >> 8, low & 255].join('.'), 4);
    }
  }
  return false;
}

export async function publicAddresses(host: string): Promise<Array<{ address: string; family: number }> | undefined> {
  const addresses = net.isIP(host) ? [{ address: host, family: net.isIP(host) }] : await lookup(host, { all: true, verbatim: true }).catch(() => []);
  return addresses.length && !addresses.some(item => isLocalAddress(item.address, item.family)) ? addresses : undefined;
}

const reply = (code: number) => Buffer.from([5, code, 0, 1, 0, 0, 0, 0, 0, 0]);

export interface PublicProxy { port: number; close(): Promise<void> }

export async function startPublicProxy(): Promise<PublicProxy> {
  const sockets = new Set<net.Socket>();
  const track = (socket: net.Socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => socket.destroy());
    socket.setTimeout(20_000, () => socket.destroy());
    return socket;
  };
  const server = net.createServer(client => {
    track(client);
    let data = Buffer.alloc(0);
    let greeted = false;
    const refuse = (code: number) => client.end(reply(code), () => client.destroy());
    const onData = (chunk: Buffer) => {
      data = Buffer.concat([data, chunk]);
      if (data.length > 65_536) return void client.destroy();
      if (!greeted) {
        if (data.length < 2 || data.length < 2 + data[1]!) return;
        if (data[0] !== 5 || !data.subarray(2, 2 + data[1]!).includes(0)) return void client.end(Buffer.from([5, 255]));
        data = data.subarray(2 + data[1]!);
        greeted = true;
        client.write(Buffer.from([5, 0]));
      }
      if (data.length < 5) return;
      const type = data[3];
      const end = type === 1 ? 10 : type === 3 ? 7 + data[4]! : type === 4 ? 22 : -1;
      if (end === -1 || data[0] !== 5 || data[2] !== 0 || data[1] !== 1) return void refuse(7);
      if (data.length < end) return;
      const host = type === 1 ? [...data.subarray(4, 8)].join('.') : type === 3 ? data.subarray(5, 5 + data[4]!).toString('latin1') : Array.from({ length: 8 }, (_, index) => data.readUInt16BE(4 + index * 2).toString(16)).join(':');
      const port = data.readUInt16BE(end - 2);
      if (!port) return void refuse(7);
      client.off('data', onData);
      const early: Buffer[] = [data.subarray(end)];
      let bytes = early[0]!.length;
      const hold = (part: Buffer) => { bytes += part.length; if (bytes > 65_536) client.destroy(); else early.push(part); };
      client.on('data', hold);
      void publicAddresses(host).then(addresses => {
        if (client.destroyed) return;
        client.off('data', hold);
        if (!addresses) return void refuse(2);
        client.pause();
        const upstream = track(net.connect({ host, port, autoSelectFamily: true, lookup: (_name, options, callback) => options.all ? callback(null, addresses) : callback(null, addresses[0]!.address, addresses[0]!.family) }));
        upstream.once('connect', () => {
          client.write(reply(0));
          for (const part of early) upstream.write(part);
          upstream.pipe(client);
          client.pipe(upstream);
        });
        upstream.on('close', () => client.destroy());
        client.on('close', () => upstream.destroy());
      }).catch(() => client.destroy());
    };
    client.on('data', onData);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve(); });
  });
  server.on('error', () => { for (const socket of sockets) socket.destroy(); });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Preview proxy has no listening address.');
  return { port: address.port, close: () => new Promise<void>(resolve => { for (const socket of sockets) socket.destroy(); server.close(() => resolve()); }) };
}
