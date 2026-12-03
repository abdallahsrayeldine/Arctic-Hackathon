// A real Community Pulse result for the Snake x 2048 idea, captured with Keenable on 3 Dec 2026 (see tests/intel/fixtures).
// It is loaded into the demo database so the demo shows sourced demand without a key. Each item says where it came from.
// The sources are store and marketing pages, not player reviews; the item texts already say so.
export const SEED_PULSE = {
  key: "pulse:i_snake2048",
  type: "pulse",
  generatedAt: "2026-12-03T13:13:39.021Z",
  items: [
    {
      "group": "likes",
      "text": "The pitch of fast-paced action combined with strategic merging (2 becomes 4, then 8, up to 2048 and beyond) and a leaderboard to chase. This comes from the publisher's own description, not from player reviews.",
      "sources": [
        "https://store.playstation.com/en-us/product/UB0752-PPSA31252_00-0556766955147975"
      ],
      "note": "Real Keenable result captured 3 Dec 2026, loaded as demo data"
    },
    {
      "group": "likes",
      "text": "Live multiplayer rooms with rival snakes, power-ups, daily missions and unlockable skins are presented as reasons to keep playing. This is the developer's description, not user feedback.",
      "sources": [
        "https://play.google.com/store/apps/details?id=fun.snake2048&hl=en_NZ&referrer=utm_source%3Dgoogle%26utm_medium%3Dorganic%26utm_term%3Dsnake+x+2048+wish"
      ],
      "note": "Real Keenable result captured 3 Dec 2026, loaded as demo data"
    },
    {
      "group": "likes",
      "text": "Chain-merge scoring, where each step in a chain scores more, is presented as rewarding planning, such as keeping tiles ordered from big to small. This is the site's own description.",
      "sources": [
        "https://2048.club/snake"
      ],
      "note": "Real Keenable result captured 3 Dec 2026, loaded as demo data"
    },
    {
      "group": "likes",
      "text": "A turn-based version is pitched around planning many moves ahead and eating and merging the right tiles in the right order. This is the developer's marketing copy.",
      "sources": [
        "https://robotonicgames.com/204snake"
      ],
      "note": "Real Keenable result captured 3 Dec 2026, loaded as demo data"
    }
  ],
} as const;
