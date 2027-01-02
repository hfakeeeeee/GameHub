// Gives test guests a balance. Use a development branch, never production.
import { randomBytes } from "node:crypto";
import { neon, neonConfig } from "@neondatabase/serverless";
import { guestHash } from "./profiles.ts";
if (process.env.NEON_ENDPOINT)
  neonConfig.fetchEndpoint = process.env.NEON_ENDPOINT;
if (!process.env.DATABASE_URL) throw Error("Run with --env-file=.dev.vars");
export const sql = neon(process.env.DATABASE_URL);
export async function guest(coins) {
  const key = randomBytes(32).toString("hex"),
    hash = await guestHash(key);
  await sql`INSERT INTO public.gh_players(guest_hash,nickname,avatar,coins) VALUES(${hash},'QA',0,${coins})`;
  return { key, hash, start: coins };
}
export const balance = async (g) =>
  (await sql`SELECT coins FROM public.gh_players WHERE guest_hash=${g.hash}`)[0]
    .coins;
// Every coin must be explained by a finished result, with nothing left on hold.
export async function audit(guests) {
  for (const g of guests) {
    const [r] =
      await sql`SELECT COALESCE(SUM(earned),0)::int AS earned FROM public.gh_results WHERE guest_hash=${g.hash}`;
    const coins = await balance(g);
    if (coins !== g.start + r.earned)
      throw Error(`Wallet ${coins}, expected ${g.start} + ${r.earned}`);
  }
}
