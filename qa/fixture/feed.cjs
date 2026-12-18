const { WebSocket, WebSocketServer } = require('ws');

const server = new WebSocketServer({ port: Number(process.env.QUOTE_PORT || 8080), path: '/stream' });
const prices = [
  { s: 'BTCUSDT', c: '39995', b: '39990', a: '40000' },
  { s: 'ETHUSDT', c: '1999', b: '1998', a: '2000' },
];

function publish() {
  const now = Date.now();
  for (const client of server.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    for (const price of prices) {
      client.send(JSON.stringify({ stream: price.s.toLowerCase() + '@ticker',
        data: { ...price, E: now, P: '0' } }));
    }
  }
}

setInterval(publish, 500);
