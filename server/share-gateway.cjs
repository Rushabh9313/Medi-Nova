const http = require('node:http');
const { randomBytes } = require('node:crypto');
const express = require('express');

// This gateway only listens on loopback. The shared browser origin is ngrok HTTPS.
const app = express();
const invite = randomBytes(24).toString('base64url');
const session = randomBytes(32).toString('base64url');
const apiPort = Number(process.env.PORT || 5000);
const uiPort = Number(process.env.SHARE_UI_PORT || 8128);
const gatewayPort = Number(process.env.SHARE_PORT || 8131);

function enter(res) {
  res.cookie('mn_share', session, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 86400000 });
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }).redirect(303, '/');
}

function invitationForm(res, invalid = false) {
  res.status(invalid ? 403 : 200).set({
    'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
  }).type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Open MediNova</title>
    <style>
    * { box-sizing: border-box } body { margin: 0; min-height: 100svh; display: grid; place-items: center; background: #f0f8f8; color: #153438; font: 1rem/1.5 system-ui }
    main { width: min(92vw,28rem); padding: 2rem; border: 1px solid #b5d4d4; border-radius: 1rem; background: white }
    h1 { margin: 0 } label,input,button { display: block; width: 100% } input,button { font: inherit; padding: .65rem; border-radius: .4rem }
    input { margin: .3rem 0 1rem; border: 1px solid #759798 } button { background: #115e59; color: white; border: 0; cursor: pointer }
    </style></head><body><main><h1>Open MediNova</h1>
    <p>Paste the invitation link or code you received to continue to sign-in.</p>
    ${invalid ? '<p role="alert">That invitation did not match. Copy the complete link or code and try again.</p>' : ''}
    <form action="/open" method="post"><label for="invite">Invitation link or code</label>
    <input id="invite" name="invite" required autocomplete="off" autocapitalize="none" spellcheck="false">
    <button>Continue to MediNova</button></form></main></body></html>`);
}

app.get('/open/:code', (req, res) => {
  if (req.params.code === invite) return enter(res);
  invitationForm(res, true);
});

app.post('/open', express.urlencoded({ extended: false, limit: '4kb' }), (req, res) => {
  const value = typeof req.body?.invite === 'string' ? req.body.invite.trim() : '';
  if (value === invite || URL.canParse(value) && new URL(value).pathname === '/open/' + invite) {
    return enter(res);
  }
  invitationForm(res, true);
});

app.use((req, res) => {
  const isApi = req.path === '/api' || req.path.startsWith('/api/');
  // Express validates Twilio's signature against its configured webhook URL.
  const webhook = req.method === 'POST' && req.path === '/api/sms/reply' && req.get('X-Twilio-Signature');
  const invited = (req.headers.cookie || '').split(/;\s*/).includes('mn_share=' + session);
  if (!invited && !webhook) {
    if (!isApi && req.method === 'GET') return invitationForm(res);
    return res.status(403).set('Cache-Control', 'no-store').json({ message: 'Open your MediNova invitation to continue.' });
  }
  const port = isApi ? apiPort : uiPort;
  const headers = { ...req.headers, host: '127.0.0.1:' + port };
  delete headers.cookie;
  const upstream = http.request({ hostname: '127.0.0.1', port, path: req.originalUrl, method: req.method, headers }, reply => {
    res.writeHead(reply.statusCode, reply.headers);
    reply.pipe(res);
  });
  upstream.on('error', () => {
    if (!res.headersSent) res.status(502).send('MediNova service unavailable');
    else res.destroy();
  });
  req.pipe(upstream);
});

app.listen(gatewayPort, '127.0.0.1', () => {
  console.log('MediNova sharing gateway on port', gatewayPort);
  console.log('Private invitation path for this run: /open/' + invite);
});
