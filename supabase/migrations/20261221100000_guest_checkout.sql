-- GUEST CHECKOUT: customers can book without creating an account.
--
-- The website signs a guest in with Supabase "anonymous sign-in": a real
-- auth.users row (is_anonymous = true) on the `authenticated` role, so bookings
-- and payments are tied to a user exactly like everyone else's. Guests:
--   * pay by VietQR / card only (create_pending_booking): no membership
--     discount, no promo codes, and must have a phone number on their profile
--     so the shop can reach them;
--   * can't use the wallet path (create_booking: wallet, free-wash voucher,
--     0₫ bookings) or edit bookings (update_booking moves money via the wallet);
--   * earn no stamps (owner_complete_booking) and can't claim the
--     profile-completion free wash, buy membership, top up, or apply / list as
--     a shop owner.
-- When a guest links an email or Google account, is_anonymous becomes false
-- and all of this opens up on the same account (same bookings).
--
-- Each function is patched in place (its live definition + one guard), so the
-- rest of its logic is untouched. Re-running is a no-op.

create or replace function public.is_guest(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select u.is_anonymous from auth.users u where u.id = p_uid), false);
$$;
revoke all on function public.is_guest(uuid) from public, anon, authenticated;

-- Replace exactly one occurrence of p_anchor in a function's definition.
create or replace function pg_temp.patch_fn(p_fn regprocedure, p_anchor text, p_new text)
returns void
language plpgsql
as $$
declare
  d text := pg_get_functiondef(p_fn);
  n int;
begin
  if position('is_guest(' in d) > 0 then
    return; -- already patched
  end if;
  n := (length(d) - length(replace(d, p_anchor, ''))) / length(p_anchor);
  if n <> 1 then
    raise exception 'guest_checkout: % anchor found % times', p_fn, n;
  end if;
  execute replace(d, p_anchor, p_new);
end;
$$;

do $$
declare
  a constant text := 'raise exception ''not signed in''; end if;';
  -- guard appended right after the "not signed in" check
  g constant text := a || ' if public.is_guest(auth.uid()) then raise exception ''create an account first''; end if;';
begin
  -- Wallet path (wallet, free-wash voucher, 0₫ bookings): accounts only.
  perform pg_temp.patch_fn('public.create_booking(text, date, text, text[], boolean, text, text)', a,
    a || ' if public.is_guest(auth.uid()) then raise exception ''guests pay by card''; end if;');

  -- Card path: guests get no member discount, no codes, and need a phone.
  perform pg_temp.patch_fn('public.create_pending_booking(text, date, text, text[], text, text)',
    'if v_code is not null then',
    'if public.is_guest(v_uid) then
    v_member := false;
    v_discount := 0;
    if v_code is not null then raise exception ''sign in to use codes''; end if;
    if coalesce(btrim(v_profile.phone), '''') = '''' then raise exception ''guest contact required''; end if;
  end if;

  if v_code is not null then');

  -- Editing a booking charges / refunds the wallet: accounts only.
  perform pg_temp.patch_fn('public.update_booking(uuid, date, text, text[])', a,
    a || ' if public.is_guest(auth.uid()) then raise exception ''create an account first''; end if;');

  -- No loyalty stamp for guest bookings.
  perform pg_temp.patch_fn('public.owner_complete_booking(uuid, text, text)',
    'if not v_row.free_wash and not v_row.earned_stamp then',
    'if not v_row.free_wash and not v_row.earned_stamp and not public.is_guest(v_row.user_id) then');

  perform pg_temp.patch_fn('public.complete_profile_reward()', a, g);
  perform pg_temp.patch_fn('public.start_membership()', a, g);
  perform pg_temp.patch_fn('public.top_up(integer, text)', a, g);
  perform pg_temp.patch_fn('public.submit_new_listing(text, text, text, double precision, double precision, jsonb, time without time zone, time without time zone, text, text, text, text, jsonb)', a, g);
  perform pg_temp.patch_fn('public.submit_listing_claim(text, jsonb, time without time zone, time without time zone, text, text, text, text, jsonb)', a, g);
  perform pg_temp.patch_fn('public.apply_for_owner()',
    'update public.profiles',
    'if public.is_guest(auth.uid()) then raise exception ''create an account first''; end if;
  update public.profiles');
end;
$$;
