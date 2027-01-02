import { neon } from "@neondatabase/serverless";
import { welcomeCoins } from "./shared.ts";

export type Reward = {
  guest_hash: string;
  place: number;
  delta: number;
  earned: number;
};
export type Settlement = {
  game?: "loto" | "tien-len" | "blackjack" | "poker" | "ca-ngua" | "co-ti-phu";
  hold?: string;
  match: string;
  at: string;
  rows: Reward[];
};
export type Profile = {
  coins: number;
  owned: number[];
  frame: number;
  games: number;
  wins: number;
  points: number;
};
export type Wallet = Profile & {
  // Coins received today from each source.
  checkin: number;
  memory: number;
  // Coins added by this request.
  added: number;
};
export type Balance = Profile & { guest_hash: string };

export async function guestHash(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw Error("Invalid guest key");
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}

function db(url: string) {
  return neon(url, { fetchOptions: { signal: AbortSignal.timeout(7000) } });
}
export async function loadProfile(
  url: string,
  hash: string,
  name: string,
  avatar: number,
) {
  const sql = db(url);
  const [row] = await sql`
 INSERT INTO public.gh_players (guest_hash,nickname,avatar,coins) VALUES (${hash},${name},${avatar},${welcomeCoins})
 ON CONFLICT(guest_hash) DO UPDATE SET nickname=excluded.nickname, avatar=excluded.avatar, updated_at=now()
 RETURNING coins,owned,frame,games,wins,points`;
  return row as Profile;
}

// The price comes from the Worker catalog. The conditional update spends each unlock once,
// including when the same guest is playing at two tables.
export async function equip(
  url: string,
  hash: string,
  index: number,
  cost: number,
) {
  const sql = db(url);
  const [row] = await sql`
 UPDATE public.gh_players SET
 coins=coins-CASE WHEN ${index}::int=ANY(owned) THEN 0 ELSE ${cost}::int END,
 owned=CASE WHEN ${index}::int=ANY(owned) THEN owned ELSE array_append(owned,${index}::int) END,
 frame=${index},updated_at=now()
 WHERE guest_hash=${hash} AND (coins>=${cost} OR ${index}::int=ANY(owned))
 RETURNING coins,owned,frame,games,wins,points`;
  return row as Profile | undefined;
}

// Lock in guest order. Replaying the same hold reads its original decision.
// Only final results have earned coins and count as games.
export async function reserve(
  url: string,
  game: "blackjack" | "poker",
  hold: string,
  amounts: { guest_hash: string; amount: number }[],
) {
  const sql = db(url),
    input = JSON.stringify(amounts);
  const [, , balances] = await sql.transaction([
    sql`SELECT guest_hash FROM public.gh_players WHERE guest_hash IN
 (SELECT guest_hash FROM jsonb_to_recordset(${input}::jsonb) AS a(guest_hash text))
 ORDER BY guest_hash FOR UPDATE`,
    sql`WITH requested AS (
 SELECT * FROM jsonb_to_recordset(${input}::jsonb) AS a(guest_hash text,amount integer)
 ), decision AS (
 SELECT bool_and(p.coins>=r.amount AND r.amount>0) AS ok FROM requested r JOIN public.gh_players p USING(guest_hash)
 ), held AS (
 INSERT INTO public.gh_results(match_id,guest_hash,game,place,delta,earned,played_at)
 SELECT ${hold}::uuid,guest_hash,${game + "-hold"},2,CASE WHEN ok THEN -amount ELSE 0 END,0,now()
 FROM requested CROSS JOIN decision ORDER BY guest_hash
 ON CONFLICT(match_id,guest_hash) DO NOTHING RETURNING guest_hash,delta
 )
 UPDATE public.gh_players p SET coins=p.coins+h.delta,updated_at=now() FROM held h WHERE p.guest_hash=h.guest_hash`,
    sql`SELECT p.guest_hash,p.coins,-r.delta AS held FROM public.gh_players p JOIN public.gh_results r USING(guest_hash)
 WHERE r.match_id=${hold}::uuid AND r.game=${game + "-hold"}`,
  ]);
  if (balances.length !== amounts.length) throw Error("Missing wallet");
  return balances as { guest_hash: string; coins: number; held: number }[];
}
export async function settle(url: string, batch: Settlement) {
  const sql = db(url);
  const [, balances] = await sql.transaction([
    sql`WITH posted AS (
 INSERT INTO public.gh_results(match_id,guest_hash,game,place,delta,earned,played_at)
 SELECT ${batch.match}::uuid,guest_hash,${batch.game ?? "tien-len"},LEAST(place,4),delta,earned,${batch.at}::timestamptz
 FROM jsonb_to_recordset(${JSON.stringify(batch.rows)}::jsonb)
 AS r(guest_hash text,place smallint,delta integer,earned integer)
 ORDER BY guest_hash
 ON CONFLICT (match_id,guest_hash) DO NOTHING
 RETURNING guest_hash,earned,place,delta
 )
 UPDATE public.gh_players p SET coins=GREATEST(-10,p.coins+r.earned-COALESCE(h.delta,0)),games=p.games+1,
 wins=p.wins+(r.place=1)::int,points=p.points+r.delta,updated_at=now()
 FROM posted r LEFT JOIN public.gh_results h ON h.match_id=${batch.hold ?? null}::uuid AND h.guest_hash=r.guest_hash AND h.game=${batch.game + "-hold"} WHERE p.guest_hash=r.guest_hash`,
    sql`SELECT p.guest_hash,p.coins,p.owned,p.frame,p.games,p.wins,p.points
 FROM public.gh_players p JOIN public.gh_results r USING(guest_hash)
 WHERE r.match_id=${batch.match}::uuid`,
  ]);
  return balances as Balance[];
}

// Adds daily coins up to a cap. The first statement locks the wallet, so two
// requests at once cannot both pass the cap. Days follow Vietnam time.
export async function bonus(
  url: string,
  hash: string,
  source: "checkin" | "memory",
  coins: number,
  cap: number,
) {
  const sql = db(url);
  const [, added, rows] = await sql.transaction([
    sql`UPDATE public.gh_players SET updated_at=now() WHERE guest_hash=${hash}`,
    sql`WITH today AS (
 SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day
 ), grant_ AS (
 SELECT day,LEAST(${coins}::int,${cap}::int-COALESCE((SELECT b.coins FROM public.gh_bonus b
 WHERE b.guest_hash=${hash} AND b.day=today.day AND b.source=${source}),0)) AS n FROM today
 ), saved AS (
 INSERT INTO public.gh_bonus(guest_hash,day,source,coins)
 SELECT ${hash},day,${source},n FROM grant_ WHERE n>0
 ON CONFLICT (guest_hash,day,source) DO UPDATE SET coins=gh_bonus.coins+excluded.coins
 )
 UPDATE public.gh_players p SET coins=p.coins+g.n FROM grant_ g
 WHERE p.guest_hash=${hash} AND g.n>0 RETURNING g.n`,
    sql`SELECT p.coins,p.owned,p.frame,p.games,p.wins,p.points,
 COALESCE(SUM(b.coins) FILTER (WHERE b.source='checkin'),0)::int AS checkin,
 COALESCE(SUM(b.coins) FILTER (WHERE b.source='memory'),0)::int AS memory
 FROM public.gh_players p LEFT JOIN public.gh_bonus b ON b.guest_hash=p.guest_hash
 AND b.day=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
 WHERE p.guest_hash=${hash} GROUP BY p.guest_hash`,
  ]);
  return { ...rows[0], added: added[0]?.n ?? 0 } as Wallet;
}
