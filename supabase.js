// Muscle Motivation | Supabase Config

// The environment boundary is app-config.js (MMAppConfig), loaded before this file on every page that
// can be changed. calculator.html (never modified, AGENTS.md §3) loads this file alone: there, and only
// there, the production values below are used, and only on a production host. Any other host without
// MMAppConfig is disabled: never a fallback to production (owner round 4). app-config.test.js pins these
// values and hosts equal to MMAppConfig.PRODUCTION and MMAppConfig.PRODUCTION_HOSTS.
const MM_APP_CONFIG = (function () {
  if (typeof MMAppConfig !== 'undefined' && MMAppConfig) return MMAppConfig.current();
  const host = (typeof location !== 'undefined' && location.hostname ? String(location.hostname) : '').toLowerCase().replace(/\.$/, '');
  if (host === 'musclemotivation.fit' || host === 'www.musclemotivation.fit') {
    return { environment: 'production', supabaseUrl: 'https://igzvphmhyrdjjvzbxnuh.supabase.co',
      supabaseAnonKey: 'sb_publishable_LzaTBAZzmu1EOO6MsTSiFA_2BdMq9j6' };
  }
  return { environment: 'disabled', supabaseUrl: null, supabaseAnonKey: null };
})();
const SUPABASE_URL = MM_APP_CONFIG.supabaseUrl;
const SUPABASE_ANON = MM_APP_CONFIG.supabaseAnonKey;

let supabaseClient = null;

if (!SUPABASE_URL || !SUPABASE_ANON) {
  console.error('Supabase is not connected on this host (environment: ' + MM_APP_CONFIG.environment + ').');
} else {
  try {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);
  } catch (e) {
    console.error('Supabase failed to initialise. Make sure the CDN script loads before supabase.js:', e);
  }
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
  // Set changes kept on this phone (set-recovery.js) are sent first; what cannot be sent is only removed when the
  // person says so. Cancel keeps them signed in.
  if (supabaseClient && typeof SetRecovery !== 'undefined' &&
      !(await SetRecovery.beforeSignOut(supabaseClient, function (text) { return window.confirm(text); }))) return;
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
// Another account signing in from another tab is the same case: this page still
// shows the first account, so it is reopened as whoever is signed in now.
let mmSignedOutWatch = false;
function watchSignedOut(userId) {
  if (mmSignedOutWatch || !supabaseClient) return;
  mmSignedOutWatch = true;
  try {
    supabaseClient.auth.onAuthStateChange(function (event, session) {
      if (event === 'SIGNED_OUT') window.location.replace('auth.html');
      else if (userId && session && session.user && session.user.id !== userId) window.location.replace('app.html');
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

  watchSignedOut(session.user && session.user.id);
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
