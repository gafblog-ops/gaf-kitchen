// Shared by the /api functions: only people signed in to this app's Supabase project may use them,
// so nobody else can spend your speech allowance or use the page reader.
module.exports = async function signedIn(req) {
  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, ''), key = process.env.SUPABASE_PUBLISHABLE_KEY || '';
  if (!url || !key) return { error: 'SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are not set in Vercel.', status: 500 };
  const auth = req.headers.authorization || '';
  if (!/^Bearer \S+$/.test(auth)) return { error: 'Sign in first.', status: 401 };
  try {
    const r = await fetch(url + '/auth/v1/user', { headers: { apikey: key, Authorization: auth } });
    if (!r.ok) return { error: 'Sign in again.', status: 401 };
    const u = await r.json();
    return u && u.id ? { user: u } : { error: 'Sign in again.', status: 401 };
  } catch (e) { return { error: 'Could not check your sign-in.', status: 502 }; }
};
