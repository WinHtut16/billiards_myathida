"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

interface Watch {
  table: string;
  filter?: string;
}

/** Re-runs the current route's server components whenever a watched table changes. */
export function useRealtimeRefresh(watches: Watch[]) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`realtime-${watches.map((w) => w.table).join("-")}`);

    for (const { table, filter } of watches) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, ...(filter ? { filter } : {}) },
        () => router.refresh()
      );
    }

    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(watches)]);
}
