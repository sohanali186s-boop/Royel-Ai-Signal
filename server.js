// Secure proxy: the AI API key lives ONLY here (env var), never in the app.
// Run: ANTHROPIC_API_KEY=... node server.js   (Node 18+)
const express = require('express');
const rateLimit = require('express-rate-limit');
const app = express();
app.use(express.json({ limit: '8mb' }));
app.use(rateLimit({ windowMs: 60_000, max: 20 }));

const MODEL = process.env.MODEL || 'claude-sonnet-5-5';
const RULES = `You are an educational trading-chart analyst. Never use the phrases "sure signal" or "guaranteed win", never promise profit, never tell the user to buy or sell. Give probability-based scenarios with reasons only. Reply with ONLY JSON: {"trend":string,"support":string[],"resistance":string[],"patterns":string[],"scenarios":[{"title":string,"reason":string}],"explanation":string,"confidence":string}. "confidence" must state limits and uncertainty. Write all text in `;
const BANNED = /(sure signal|guaranteed win|guaranteed profit|100% win)/gi;

async function ask(content, lang) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: 1200, system: RULES + (lang === 'bn' ? 'Bangla.' : 'English.'), messages: [{ role: 'user', content }] }),
  });
  const j = await r.json();
  const text = (j.content?.[0]?.text || '{}').replace(/```json|```/g, '').trim();
  return JSON.parse(text.replace(BANNED, '[removed]'));
}

app.post('/analyze-chart', async (req, res) => {
  try {
    const { image, lang } = req.body;
    if (!image) return res.status(400).json({ error: 'image required' });
    res.json(await ask([{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
      { type: 'text', text: 'If this is not a trading chart, say so in "explanation" and leave other fields empty. Otherwise analyze: trend, support/resistance, candle patterns.' }], lang));
  } catch (e) { res.status(500).json({ error: 'analysis failed' }); }
});

app.post('/outlook', async (req, res) => {
  try {
    const { instrument, horizon, lang } = req.body;
    const h = horizon === '1m' ? 'short-term, 1-minute timeframe (trend, momentum)' : 'long-term educational outlook';
    res.json(await ask(`Instrument: ${String(instrument).slice(0, 20)}. Provide a ${h} general scenario analysis from general market knowledge; you have no live data, say so in "confidence".`, lang));
  } catch (e) { res.status(500).json({ error: 'analysis failed' }); }
});

app.listen(process.env.PORT || 8080);
