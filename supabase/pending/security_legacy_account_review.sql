-- security_legacy_account_review  (PENDING — READ-ONLY; owner runs it in the Supabase SQL editor)
-- Security remediation PR A, audit finding X-1 (account pre-hijacking).
-- Returns COUNTS ONLY: no email, name, id or any other customer value is selected.
-- Safe to run at any time; it writes nothing.
--
-- Why: while "Confirm email" was OFF every email/password account was confirmed at sign-up
-- without proof of mailbox ownership. Turning confirmation ON protects NEW accounts only.
-- A legacy email-only account is still "confirmed", so a later first Google sign-in with
-- the same address would still link to it (supabase/auth external.go: unconfirmed
-- identities are stripped only when the user is NOT confirmed).

-- 1. Legacy email/password accounts with no other identity (the population that could be
--    a planted pre-registration, or a legitimate password user).
select count(*) as email_only_accounts
  from auth.users u
 where coalesce(u.is_sso_user, false) = false
   and exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email')
   and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider <> 'email');

-- 2. Of those, how many have no purchase and never finished onboarding (the narrow option
--    in security_legacy_reverify.sql).
select count(*) as email_only_inactive_accounts
  from auth.users u
 where coalesce(u.is_sso_user, false) = false
   and exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email')
   and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider <> 'email')
   and not exists (select 1 from public.purchases p where p.user_id = u.id)
   and not exists (select 1 from public.profiles pr where pr.id = u.id and pr.onboarding_complete);

-- 3. Accounts where Google was linked AFTER an email/password identity already existed — the
--    shape a completed pre-hijack takes. Legitimate users who later chose Google appear here
--    too, so a non-zero count means owner review, not proof of an attack.
select count(*) as google_linked_after_password
  from auth.users u
 where exists (select 1 from auth.identities e where e.user_id = u.id and e.provider = 'email')
   and exists (select 1 from auth.identities g where g.user_id = u.id and g.provider = 'google'
                and g.created_at > (select min(e2.created_at) from auth.identities e2
                                     where e2.user_id = u.id and e2.provider = 'email'));

-- 4. Same as 3, limited to links made after a date (monitoring after the cutover). Replace
--    the timestamp with the moment "Confirm email" was switched ON.
select count(*) as google_linked_after_password_since_cutover
  from auth.identities g
 where g.provider = 'google'
   and g.created_at > timestamptz '2099-01-01 00:00:00+00'   -- ← set to the cutover time
   and exists (select 1 from auth.identities e where e.user_id = g.user_id and e.provider = 'email'
                and e.created_at < g.created_at);
