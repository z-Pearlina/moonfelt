<div align="center">

<img src="docs/readme/banner.jpg" alt="Moonfelt. One kitten, raised by two. A cozy virtual pet for two phones: your daily quests earn her fish, and she keeps you both coming back." width="100%">

<br>
<br>

**A cozy virtual pet for two: one needle-felted kitten, two phones, and a small reason to keep your good habits.**

<br>

<img alt="Expo SDK 58" src="https://img.shields.io/badge/Expo-SDK_58-000020?logo=expo&logoColor=white">
<img alt="React Native 0.88" src="https://img.shields.io/badge/React_Native-0.88-20232a?logo=react&logoColor=61dafb">
<img alt="TypeScript 6" src="https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white">
<img alt="Reanimated 4" src="https://img.shields.io/badge/Reanimated-4-e26d5c">
<img alt="Skia shaders" src="https://img.shields.io/badge/Skia-shaders-e9874a">
<img alt="Supabase: Postgres, row level security, realtime" src="https://img.shields.io/badge/Supabase-Postgres_%C2%B7_RLS_%C2%B7_Realtime-3ecf8e?logo=supabase&logoColor=white">

</div>

<br>

## The idea

Two people adopt one kitten. Each of them has a short list of daily quests: drink water, read twenty pages, go for a run. Finished quests earn fish, fish keep the kitten fed and growing, and a day only counts for the streak when *both* of them did something.

Forget her for too long and she gets poorly. Forget her even longer and she leaves a note and runs away, and it takes the two of you to find her again.

It's a habit tracker that purrs.

<div align="center">

<br>

<img src="docs/readme/kitten.webp" alt="The kitten is stroked, eats a fish, watches the sun go down through her window, yawns and curls up to sleep" width="300">

<br>
<br>

</div>

- **Her room follows your clock.** Morning light, golden hour, the lamp and fairy lights at night, short winter days, snow and rain outside the window.
- **She reacts to what you do.** Stroke her head, tickle her belly, boop her nose. She has more than thirty moves, and each one flows into the next.
- **Quests for both of you.** When one of you feeds her or finishes a quest, the other sees it happen live.
- **Four little games.** *Daily Stitch* is one thread through every hole, the same pattern on both phones. *Cushion Tower* climbs out of the sewing box to the moon. *Snack Shower* and *Peekaboo* need quick paws. Every game shows both of your scores.
- **Something new every day.** A present by her paws, a wish, a square on your quilt, and a page in her diary, written from what really happened.
- **Everything is sewn.** Every patch, stitch and button is felt and thread. Even the name you type is embroidered letter by letter.

<br>

<div align="center">

<img src="docs/readme/phones.jpg" alt="Her room by day, the quests page, the Cushion Tower game, her diary, and her room at night with the kitten asleep" width="100%">

</div>

<br>

---

<br>

<div align="center">

## For developers

</div>

### Under the hood

| Layer | What it uses |
| --- | --- |
| App | [Expo SDK 58](https://expo.dev), React Native 0.88, React 19, TypeScript, Expo Router |
| Motion | [Reanimated 4](https://docs.swmansion.com/react-native-reanimated/) worklets and Gesture Handler 3 |
| Graphics | [React Native Skia](https://shopify.github.io/react-native-skia/) shaders on phones, the same shader source in WebGL on the web |
| State | [Zustand](https://zustand.docs.pmnd.rs), kept in sync over Supabase Realtime |
| Backend | [Supabase](https://supabase.com): Postgres, row level security, anonymous sign-in, and the game rules as SQL functions |
| Tests | Jest and React Native Testing Library for the app, [PGlite](https://pglite.dev) for the database |

### How it works

**The kitten is a set of wool pictures, bent live.** There is one texture per pose, and a shader (`src/components/cat/shader.ts`) bends it at the neck, ears, arms and tail. A small "director" made of springs (`director.ts`) decides where every part wants to be, so moves can be interrupted at any moment and never snap.

**The light belongs to the minute.** The room was modelled in 3D and rendered once per light source: daylight, sun, golden hour, lamp, fairy lights. `src/components/room/lighting.ts` mixes them for the exact time and season, and lights the kitten's fur to match.

**The database is the referee.** The app can't write stats, fish or presents. It calls Postgres functions that check who is asking and apply the rules, so two phones can't get in each other's way. Hunger, sleep and illness are worked out from timestamps when somebody looks, so nothing has to run in the background.

**The games are plain functions.** Their rules live in `src/components/play/*.ts` and `src/lib/puzzle.ts`, run on the UI thread, and are tested by simulated players. The screens in `src/app/play` only draw them.

**It works without a server.** With no backend configured, the app starts in practice mode: the kitten lives on the phone, a pretend partner helps out, and the rules are the same as in the database.

### Run it

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go and tap **Adopt a kitten**. This is practice mode, so there is nothing to set up.

**With a real partner.** The two phones share a home through a Supabase project:

1. Create a free project at [supabase.com](https://supabase.com) and run the files in [`supabase/migrations`](supabase/migrations) in order, in the SQL Editor or with `npx supabase db push`.
2. Under **Authentication → Sign In / Providers**, turn on **Allow anonymous sign-ins**. Nobody needs an email or a password: each phone gets its own private account.
3. Copy `.env.example` to `.env` and fill in the project URL and the *publishable* key. The secret key never belongs in the app.
4. Restart with `npx expo start --clear`. One of you adopts a kitten, the other taps **I have a code** and threads the same six beads.

Free Supabase projects are [paused](https://supabase.com/docs/guides/platform/free-project-pausing) after a quiet week. If the app says her online home has fallen asleep, open the project in the dashboard and press **Resume project**. Nothing is lost.

**As an installed Android app:**

```bash
npx eas-cli@latest build -p android --profile preview
```

Expo Go opens one SDK version at a time. If yours is newer than 58, upgrade first with `npx expo install expo@latest --fix`.

### Tests

```bash
npm test             # plays through the whole app, simulates the games, checks every move of the kitten
npm run typecheck
npm run lint
```

`supabase/tests/database.test.mjs` runs every migration in a real Postgres and checks the rules and the security. Its first lines say how to start it.

### Project layout

```
src/app/                 screens (Expo Router)
  home.tsx               her room
  quests, album, shop, us
  play/                  stitch, tower, snacks, peek
  welcome, name, create, invite, join
  search.tsx             looking for her when she ran away
src/components/cat/      the kitten: shader, director, touch
src/components/room/     the room: light, sky, weather, tilt
src/components/home/     ribbon, care buttons, toy box, little scenes, visitors
src/components/play/     what the games share, and their rules
src/components/felt/     felt, stitches, embroidery, buttons, dialogs
src/lib/                 store and realtime, game rules, reminders, sounds, practice mode
supabase/                database schema, security rules, game logic and their tests
assets/                  everything made of wool, sounds, fonts
```

### Security

- Row level security is on for every table: people only ever see their own home.
- Everything that changes the kitten goes through functions that check membership on the server. Internal helpers and her hiding spot live in a `private` schema that the API never exposes.
- Only the project URL and the publishable key ship with the app. Both are designed to be public.
- Game scores are reported by the phone, so a partner who really wants to cheat at cushions could.

<details>
<summary><b>All the numbers</b></summary>

<br>

| | |
| --- | --- |
| **Fish** | Shared by both of you. You start with 20. Quests give 2, 4 or 6, for up to 8 quests per person per day. |
| **Streak** | A day counts when both of you finish at least one quest. That gives 10 bonus fish. |
| **Food** | Drops 4 an hour, 2 while she sleeps. Feeding costs 3 fish and gives 25. |
| **Joy** | Drops 3 an hour while she is awake. The yarn gives 20, a game 6, stroking 5 every 10 minutes. |
| **Energy** | Drops 3 an hour awake and refills 12 an hour asleep. She wakes up by herself when she is rested. |
| **Poorly** | If food or joy stays at 0 for 12 hours, she gets sick. Medicine costs 15 fish. |
| **Runaway** | If she stays sick for 36 more hours, she runs away. Each of you gets 2 searches a day, plus 1 per quest. She only comes home once both of you have searched. |
| **Growing** | Every 100 points is a level: kitten (1 to 4), young cat (5 to 9), grown cat (10 and up). She learns new tricks on the way. |
| **Presents** | One a day for each of you. 24 treasures in four sets, and every full set comes with a scarf that can't be bought. |

</details>

<br>

---

<div align="center">

A project by **[Zineb Zouaoui](https://github.com/z-Pearlina)** · [LinkedIn](https://www.linkedin.com/in/zineb-zouaoui-111b09371/)

</div>
