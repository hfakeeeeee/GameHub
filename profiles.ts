import { neon } from "@neondatabase/serverless";

export type Reward = {
  guest_hash: string;
  place: number;
  delta: number;
  earned: number;
};
export type Settlement = {
  game?: "loto" | "tien-len";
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
 INSERT INTO public.gh_players (guest_hash,nickname,avatar) VALUES (${hash},${name},${avatar})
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

export async function settle(url: string, batch: Settlement) {
  const sql = db(url);
  const [, balances] = await sql.transaction([
    sql`WITH posted AS (
 INSERT INTO public.gh_results(match_id,guest_hash,game,place,delta,earned,played_at)
 SELECT ${batch.match}::uuid,guest_hash,${batch.game ?? "tien-len"},place,delta,earned,${batch.at}::timestamptz
 FROM jsonb_to_recordset(${JSON.stringify(batch.rows)}::jsonb)
 AS r(guest_hash text,place smallint,delta integer,earned integer)
 ORDER BY guest_hash
 ON CONFLICT (match_id,guest_hash) DO NOTHING
 RETURNING guest_hash,earned,place,delta
 )
 UPDATE public.gh_players p SET coins=p.coins+r.earned,games=p.games+1,
 wins=p.wins+(r.place=1)::int,points=p.points+r.delta,updated_at=now()
 FROM posted r WHERE p.guest_hash=r.guest_hash`,
    sql`SELECT p.guest_hash,p.coins,p.owned,p.frame,p.games,p.wins,p.points
 FROM public.gh_players p JOIN public.gh_results r USING(guest_hash)
 WHERE r.match_id=${batch.match}::uuid`,
  ]);
  return balances as Balance[];
}
