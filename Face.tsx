import { ranks, suits } from "./cards";
export function Face({ c }: { c: number }) {
  const glyph = suits[c % 4];
  return (
    <span className={"face " + (c % 4 >= 2 ? "ruby" : "")}>
      <span>
        {ranks[Math.floor(c / 4)]}
        <br />
        {glyph}
      </span>
      <strong>
        {c >= 32 && c < 44 ? ["♞", "♛", "♚"][Math.floor(c / 4) - 8] : glyph}
      </strong>
      <span>
        {ranks[Math.floor(c / 4)]}
        <br />
        {glyph}
      </span>
    </span>
  );
}
