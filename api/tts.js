// GaF Kitchen voice: turns text into speech with Azure AI Speech. The key stays here on Vercel, never in the page.
// Vercel settings > Environment Variables:
//   AZURE_SPEECH_KEY      your Speech resource key
//   AZURE_SPEECH_REGION   its region, e.g. australiaeast
//   AZURE_TTS_VOICE       optional, default fr-FR-VivienneMultilingualNeural
//   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY   the same values the app uses (to check the person is signed in)
const signedIn = require('./_auth.js');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

module.exports = async function (req, res) {
  if (req.method === 'GET') { // lets the app's Settings show whether the voice is set up, without spending anything
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ ready: !!(process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION), voice: process.env.AZURE_TTS_VOICE || 'fr-FR-VivienneMultilingualNeural' }));
  }
  if (req.method !== 'POST') { res.statusCode = 405; return res.end('POST only'); }
  const who = await signedIn(req);
  if (who.error) { res.statusCode = who.status; return res.end(who.error); }
  const key = process.env.AZURE_SPEECH_KEY, region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) { res.statusCode = 503; return res.end('The voice is not set up yet (AZURE_SPEECH_KEY and AZURE_SPEECH_REGION).'); }
  let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const text = String(body && body.text || '').trim();
  if (!text || text.length > 2500) { res.statusCode = 400; return res.end('Text must be 1 to 2500 characters.'); }
  const rate = Math.max(-30, Math.min(20, Math.round(+(body.rate || 0)) || 0));
  const voice = /^[a-z]{2}-[A-Z]{2}-[A-Za-z]+Neural$/.test(process.env.AZURE_TTS_VOICE || '') ? process.env.AZURE_TTS_VOICE : 'fr-FR-VivienneMultilingualNeural';
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US"><voice name="${voice}"><lang xml:lang="en-US"><prosody rate="${rate}%">${esc(text)}</prosody></lang></voice></speak>`;
  try {
    const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'User-Agent': 'gaf-kitchen' },
      body: ssml
    });
    if (!r.ok) { res.statusCode = r.status === 429 ? 429 : 502; return res.end(r.status === 429 ? 'Too many voice requests just now.' : 'Azure said ' + r.status + '.'); }
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    return res.end(buf);
  } catch (e) { res.statusCode = 502; return res.end('Could not reach Azure.'); }
};
