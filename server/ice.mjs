import { createHmac, randomUUID } from 'node:crypto';

// Coturn REST credentials. The long-lived secret stays on the server.
export function relayConfig(env = process.env) {
  const { RELAY_TURN_URLS: raw, RELAY_TURN_SECRET: secret, RELAY_TURN_ONLY: only } = env;
  if (!raw && !secret && !only) return () => ({ iceServers: [] });
  const urls = raw?.split(',').map(url => url.trim());
  if (!urls || urls.length > 5 || !secret || secret.length < 32 ||
      !urls.every(url => {
        const match = /^turns?:([a-z0-9.-]+|\[[0-9a-f:]+\])(?::([0-9]{1,5}))?(?:\?transport=(tcp|udp))?$/i.exec(url);
        return match && (!match[2] || (+match[2] > 0 && +match[2] <= 65535));
      }) || !['true','false',undefined].includes(only)) {
    throw Error('Invalid TURN configuration. Check the testing guide.');
  }
  return () => {
    const username = Math.floor(Date.now()/1000 + 3600) + ':' + randomUUID();
    const credential = createHmac('sha1',secret).update(username).digest('base64');
    return { iceServers:[{ urls, username, credential }], iceTransportPolicy:only === 'true' ? 'relay' : 'all' };
  };
}
