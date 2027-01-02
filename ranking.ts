import { neon } from "@neondatabase/serverless";

import { welcomeCoins, type Board, type Standing } from "./shared.ts";
export async function ranking(url: string, hash: string, board: Board) {
  const sql = neon(url, {
    fetchOptions: { signal: AbortSignal.timeout(7000) },
  });
  // Exclude guests who only opened the home page. Never return player keys.
  const totals =
    board === "all"
      ? sql`
 SELECT guest_hash, coins FROM public.gh_players p
 WHERE games > 0 OR coins NOT IN (0, ${welcomeCoins}) OR EXISTS(SELECT 1 FROM public.gh_bonus b WHERE b.guest_hash=p.guest_hash)`
      : board === "memory"
        ? sql`
 SELECT guest_hash, SUM(coins)::int AS coins FROM public.gh_bonus WHERE source='memory' GROUP BY guest_hash`
        : sql`SELECT guest_hash, SUM(earned)::int AS coins FROM public.gh_results WHERE game=${board} GROUP BY guest_hash`;
  const rows = await sql`WITH totals AS (${totals}), ranked AS (
 SELECT guest_hash, coins, rank() OVER(ORDER BY coins DESC)::int AS rank,
 row_number() OVER(ORDER BY coins DESC,guest_hash) AS pos FROM totals
 )
 SELECT nickname,avatar,r.coins,r.rank,r.guest_hash=${hash} AS mine
 FROM ranked r JOIN public.gh_players USING(guest_hash)
 WHERE pos<=20 OR r.guest_hash=${hash} ORDER BY pos`;
  return rows as Standing[];
}
