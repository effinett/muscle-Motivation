// Muscle Motivation | Supabase Config

// The environment boundary is app-config.js (MMAppConfig). A page that does not load it keeps these
// production values unchanged; app-config.test.js pins them equal to MMAppConfig.PRODUCTION.
const MM_APP_CONFIG = (typeof MMAppConfig !== 'undefined' && MMAppConfig) ? MMAppConfig.current() : null;
const SUPABASE_URL = MM_APP_CONFIG ? MM_APP_CONFIG.supabaseUrl : 'https://igzvphmhyrdjjvzbxnuh.supabase.co';
const SUPABASE_ANON = MM_APP_CONFIG ? MM_APP_CONFIG.supabaseAnonKey : 'sb_publishable_LzaTBAZzmu1EOO6MsTSiFA_2BdMq9j6';

let supabaseClient = null;

try {
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);
} catch (e) {
  console.error('Supabase failed to initialise. Make sure the CDN script loads before supabase.js:', e);
}

async function getSession() {
  try {
    if (!supabaseClient) return null;
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    return data.session;
  } catch (e) {
    console.error('getSession error:', e);
    return null;
  }
}

async function getUser() {
  const session = await getSession();
  return session ? session.user : null;
}

async function signOut() {
  try {
    if (supabaseClient) await supabaseClient.auth.signOut();
  } catch (e) {
    console.error('signOut error:', e);
  }
  window.location.href = 'auth.html';
}

// Protected pages follow a sign-out that happens elsewhere: another tab of this
// browser (supabase-js broadcasts it), or a revoked session whose refresh fails
// (e.g. after a password reset on another device signs out other sessions).
// Without this, an open tab kept showing personal data until its next request
// failed (security remediation S-4). Registered once, only by requireAuth().
let mmSignedOutWatch = false;
function watchSignedOut() {
  if (mmSignedOutWatch || !supabaseClient) return;
  mmSignedOutWatch = true;
  try {
    supabaseClient.auth.onAuthStateChange(function (event) {
      if (event === 'SIGNED_OUT') window.location.replace('auth.html');
    });
  } catch (e) {
    console.error('watchSignedOut error:', e);
  }
}

async function requireAuth() {
  const session = await getSession();

  if (!session) {
    window.location.href = 'auth.html';
    throw new Error('Not authenticated');
  }

  watchSignedOut();
  return session;
}

async function getProfile(userId) {
  try {
    if (!supabaseClient) return null;

    const { data, error } = await supabaseClient
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error) throw error;
    return data;
  } catch (e) {
    console.error('getProfile error:', e);
    return null;
  }
}

async function upsertProfile(userId, updates) {
  try {
    if (!supabaseClient) return { ok: false, error: new Error('Supabase client not initialised') };

    const { error } = await supabaseClient
      .from('profiles')
      .upsert({ id: userId, ...updates, updated_at: new Date().toISOString() });

    if (error) throw error;
    return { ok: true, error: null };
  } catch (e) {
    // Log the full Supabase error (code + message) so schema/RLS issues are diagnosable.
    console.error('upsertProfile error:', e);
    return { ok: false, error: e };
  }
}
