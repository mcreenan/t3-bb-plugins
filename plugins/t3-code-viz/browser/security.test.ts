import assert from 'node:assert/strict';
import test from 'node:test';
import os from 'node:os';
import net from 'node:net';
import { once } from 'node:events';
import { isLocalAddress, publicAddresses, startPublicProxy } from './publicProxy.js';
import { chromeArguments, PAGE_URL, requestAllowed } from './headlessChrome.js';

test('proxy rejects local networks, translated addresses, and host interfaces', async () => {
  for (const address of ['0.0.0.0', '10.1.2.3', '127.0.0.1', '100.64.0.1', '169.254.169.254', '172.31.0.1', '192.168.2.3', '198.18.0.1', '255.255.255.255', '::1', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', '64:ff9b:1::123', '2001::123']) assert.equal(isLocalAddress(address, net.isIP(address)), true, address);
  for (const entry of Object.values(os.networkInterfaces()).flat()) if (entry) assert.equal(isLocalAddress(entry.address, net.isIP(entry.address)), true);
  assert.equal(isLocalAddress('8.8.8.8', 4), false);
  assert.equal(isLocalAddress('2606:4700:4700::1111', 6), false);
  assert.equal(isLocalAddress('64:ff9b::808:808', 6), false);
  assert.equal(await publicAddresses('127.0.0.1'), undefined);
  assert.equal(await publicAddresses('localhost'), undefined);
});

test('real SOCKS listener refuses a fragmented loopback CONNECT before contacting target', async () => {
  let contacts = 0;
  const target = net.createServer(socket => { contacts++; socket.destroy(); });
  target.listen(0, '127.0.0.1');
  await once(target, 'listening');
  const targetAddress = target.address() as net.AddressInfo;
  const proxy = await startPublicProxy();
  const client = net.connect(proxy.port, '127.0.0.1');
  try {
    await once(client, 'connect');
    const greeted = once(client, 'data');
    client.write(Buffer.from([5]));
    client.write(Buffer.from([1, 0]));
    assert.deepEqual((await greeted)[0], Buffer.from([5, 0]));
    const refused = once(client, 'data');
    const request = Buffer.from([5, 1, 0, 1, 127, 0, 0, 1, targetAddress.port >> 8, targetAddress.port & 255]);
    client.write(request.subarray(0, 5));
    client.write(request.subarray(5));
    assert.equal(((await refused)[0] as Buffer)[1], 2);
    assert.equal(contacts, 0);
  } finally {
    client.destroy();
    await proxy.close();
    await new Promise<void>(resolve => target.close(() => resolve()));
  }
});

test('closing proxy closes its live connections', async () => {
  const proxy = await startPublicProxy();
  const client = net.connect(proxy.port, '127.0.0.1');
  await once(client, 'connect');
  // macOS reports the proxy's reset as an error before 'close'; once() would reject on it.
  client.on('error', () => {});
  const closed = new Promise<void>(resolve => client.once('close', () => resolve()));
  await proxy.close();
  await closed;
  assert.equal(client.destroyed, true);
});

test('preview navigation only serves the page and permits subordinate HTTP documents', () => {
  assert.equal(requestAllowed(PAGE_URL + '#route', 'Document', 'main', 'main'), 'serve');
  assert.equal(requestAllowed('https://example.com/', 'Document', 'main', 'main'), 'deny');
  assert.equal(requestAllowed('https://example.com/', 'Document', undefined, 'main'), 'deny');
  assert.equal(requestAllowed('https://example.com/', 'Document', 'sub', 'main'), 'continue');
  assert.equal(requestAllowed('file:///secret', 'Document', 'sub', 'main'), 'deny');
  assert.equal(requestAllowed('http://bb-page.localhost/secret', 'Script', 'sub', 'main'), 'deny');
});

test('browser launch preserves sandbox and prevents bypass paths', () => {
  const args = chromeArguments('/tmp/private-profile', 12345);
  assert.ok(!args.includes('--no-sandbox'));
  assert.ok(args.includes('--proxy-bypass-list=<-loopback>'));
  assert.ok(args.includes('--force-webrtc-ip-handling-policy=disable_non_proxied_udp'));
  assert.ok(args.includes('--block-new-web-contents'));
  assert.ok(args.includes('--remote-debugging-pipe'));
  assert.ok(!args.some(arg => arg.startsWith('--remote-debugging-port')));
});
