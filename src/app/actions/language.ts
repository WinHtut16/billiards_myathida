"use server";

import { createClient } from "@/lib/supabase/server";
import type { Lang } from "@/lib/i18n/dictionary";

/**
 * Persists the signed-in admin's language preference.
 *
 * Runs server-side deliberately. The browser calling Supabase directly is
 * refused on the Myanmar networks this app serves, so the previous client-side
 * .rpc() silently never landed for those users -- their preference reset on
 * every new device. Vercel -> Supabase does not cross the user's ISP.
 *
 * Best-effort by design: the language itself is already applied optimistically
 * from localStorage and the cookie, so a failure here costs a stored preference,
 * not a broken UI. Swallowing keeps a dead network from surfacing as an
 * unhandled server-action rejection in the client.
 */
export async function setPreferredLang(lang: Lang): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.rpc("set_preferred_lang", { lang });
  } catch {
    // Preference is a nicety; the cookie and localStorage carry the real state.
  }
}
