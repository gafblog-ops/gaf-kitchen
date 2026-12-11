// GaF Kitchen: reads a recipe web page for you (a phone page can't read other sites directly).
// Returns the page's recipe data (schema.org JSON-LD, which most recipe sites include) and its plain text.
const signedIn = require('./_auth.js');
const net = require('net');

function privateHost(h) {
  h = h.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (net.isIP(h)) return /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h === '::1' || /^f[cd]/.test(h) || /^fe80/.test(h);
  return false;
}

module.exports = async function (req, res) {
  res.setHeader('Content-Type', 'application/json');
  const fail = (code, msg) => { res.statusCode = code; res.end(JSON.stringify({ error: msg })); };
  if (req.method !== 'POST') return fail(405, 'POST only');
  const who = await signedIn(req);
  if (who.error) return fail(who.status, who.error);
  let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  let u; try { u = new URL(String(body && body.url || '')); } catch (e) { return fail(400, 'That is not a web address.'); }
  if (!/^https?:$/.test(u.protocol) || privateHost(u.hostname)) return fail(400, 'That address cannot be read.');
  try {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 12000);
    const r = await fetch(u.href, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (GaF Kitchen recipe import)', Accept: 'text/html,application/xhtml+xml' } });
    clearTimeout(timer);
    if (!r.ok) return fail(502, 'The site said ' + r.status + '.');
    let html = await r.text(); if (html.length > 4000000) html = html.slice(0, 4000000);
    const ld = [];
    html.replace(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi, (m, j) => { try { ld.push(JSON.parse(j.trim())); } catch (e) {} return m; });
    const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
    const text = html.replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ').replace(/<(br|p|li|h\d|div|tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim().slice(0, 20000);
    return res.end(JSON.stringify({ url: r.url || u.href, title: title.trim(), ld, text }));
  } catch (e) { return fail(502, e.name === 'AbortError' ? 'The site took too long.' : 'Could not read that page.'); }
};
