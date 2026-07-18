-- Phone-based admin accounts.
--
-- Non-tech admin staff don't manage real email accounts, so admins are
-- created by name + phone number instead. Supabase Auth still needs an
-- email string internally; a synthetic one (<phone>@myathida.local, built
-- in src/lib/phone.ts) is used as the Auth identity. Superadmins keep real
-- email and the existing forgot-password flow.

alter table admins
  add column if not exists phone text unique;

-- Lets a signed-in admin/superadmin update their own name/phone without
-- touching role/is_active. Mirrors the existing set_preferred_lang pattern
-- (no self-UPDATE RLS policy exists on admins; this is the escape hatch).
create or replace function update_own_profile(p_full_name text, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update admins set full_name = p_full_name, phone = p_phone where id = auth.uid();
end;
$$;
