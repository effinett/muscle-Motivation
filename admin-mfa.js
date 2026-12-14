/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Admin two-step verification rules  ·  security PR C
 *
 * Routine Studio is the only admin surface. Its API (/api/routine-admin)
 * refuses an allowlisted author whose session is not aal2 (owner decision D4),
 * answering 403 { code: 'mfa_required' }. This module decides what the studio
 * shows next: verify an existing authenticator, or set one up. It holds no
 * secret and grants nothing — the server check is the control; this is UX.
 *
 * PURE. Browser: <script src="admin-mfa.js"> exposes `AdminMfa`. Node: module.exports.
 * ──────────────────────────────────────────────────────────────────────── */

(function (root) {
  'use strict';

  function isMfaRequired(probe) {
    return !!probe && probe.status === 403 && !!probe.body && probe.body.code === 'mfa_required';
  }

  // From supabase.auth.mfa.listFactors() data: challenge the first VERIFIED
  // authenticator; otherwise enroll, first removing abandoned (unverified)
  // TOTP enrolments so a new QR code can be issued.
  function plan(factors) {
    var all = (factors && Array.isArray(factors.all)) ? factors.all : [];
    var totp = (factors && Array.isArray(factors.totp)) ? factors.totp : [];
    var verified = totp.concat(all).filter(function (f) {
      return f && f.status === 'verified' && (f.factor_type === 'totp' || f.factorType === 'totp' || !f.factor_type);
    });
    if (verified.length) return { mode: 'challenge', factorId: verified[0].id, count: dedupe(verified).length };
    var stale = all.filter(function (f) {
      return f && f.status !== 'verified' && (f.factor_type === 'totp' || f.factorType === 'totp');
    }).map(function (f) { return f.id; });
    return { mode: 'enroll', staleIds: stale };
  }

  function dedupe(list) {
    var seen = {};
    return list.filter(function (f) { if (seen[f.id]) return false; seen[f.id] = true; return true; });
  }

  function validCode(code) {
    return typeof code === 'string' && /^\d{6}$/.test(code.trim());
  }

  function friendlyName(now) {
    var d = new Date(typeof now === 'number' ? now : Date.now());
    return 'Routine Studio ' + d.toISOString().slice(0, 16).replace('T', ' ');
  }

  var AdminMfa = { isMfaRequired: isMfaRequired, plan: plan, validCode: validCode, friendlyName: friendlyName };
  root.AdminMfa = AdminMfa;
  if (typeof module !== 'undefined' && module.exports) module.exports = AdminMfa;
})(typeof window !== 'undefined' ? window : globalThis);
