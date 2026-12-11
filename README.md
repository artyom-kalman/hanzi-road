# Hanzi Road 汉字之路

A game for learning Chinese characters. You travel across China as an ancient warrior; every city on the map teaches one character, and every road ends in a boss fight.

**Play it:** https://hanzi-road.kalashnikov252500.workers.dev

Built in 90 minutes at Supabase Builder Day, Seoul, 10 December 2026.

## How it plays

- **The map.** An ink map of China with three roads. The first road is fixed; after its boss the road forks and you choose where to go. You can always walk back and take the other branch.
- **A level is one character.** Meet it (the character is brushed stroke by stroke, with its sound and tone), trace it yourself on a handscroll, recall it in a quick quiz, and arrive in the city with a seal and a fact about the place.
- **Bosses.** A terracotta general in Xi'an, a snow lion in Lhasa and a dragon king in Haikou. Timed recall fights over everything learned on that road, with combos, hearts and a live leaderboard.
- **Sound.** Mandarin pronunciation for every character and example word, a battle soundtrack and effects, all generated with ElevenLabs, kept in Supabase Storage and shipped with the site.

## How Supabase is used

| Feature | Use |
|---|---|
| Auth | Anonymous sign-in, so play starts with one click and progress still belongs to a real user. |
| Database | `players`, `level_progress` and `boss_results` in Postgres with row-level security: you can only write your own rows; names and boss scores are readable for leaderboards. |
| Realtime | Presence shows other travelers on the map live; boss leaderboards update live through Postgres changes. |
| Storage | A public `audio` bucket holds the generated pronunciation clips, effects and music. `npm run sync-audio` copies them into `public/audio`, so playback does not use the Storage download quota. |

The schema is in [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql). The data layer is [`src/lib/api.ts`](src/lib/api.ts); it falls back to local storage if Supabase is unreachable, so the game never blocks.

## Run it

```bash
npm install
# .env.local: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```

Project setup (schema, anonymous sign-in, bucket) and audio generation are scripted:

```bash
node --env-file=.env scripts/setup-supabase.mjs   # needs SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF
node --env-file=.env scripts/gen-audio.mjs        # needs ELEVENLABS_API_KEY
node --env-file=.env scripts/gen-sfx.mjs
npm run smoke                                     # headless end-to-end check
```

## Stack

Vite, React 19 and TypeScript, [hanzi-writer](https://hanziwriter.org) for stroke data and tracing, Supabase, ElevenLabs, deployed as static assets on Cloudflare Workers. All illustration is inline SVG drawn for this project.
