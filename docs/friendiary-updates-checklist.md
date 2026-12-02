# Friendiary Updates — Checklist

Source: "Chin Friendiary website Updates.docx" (received 2026-10-11).
Order: small tasks first, then big ones.

Size: XS = minutes · S = under 2 hours · M = half day to 1 day · L = 2+ days

## Part A — Feature requests

### Small tasks (done first)

- [x] **#4 Friends: green online dot always shows** (XS)
  Dot was hardcoded green. Now uses real presence: green = online, grey = offline.
  File: `Frontend/src/features/friends/components/FriendCard.tsx`
- [x] **#9 Banner size hint always shows** (XS)
  Hint now shows only when there is no cover yet, or when the picked image has an error.
  File: `Frontend/src/features/profile/pages/SettingsPage.tsx`
- [x] **#5 Remove Analytics from navbar, put it in Settings** (S)
  Removed from desktop navbar and mobile "More" menu. Added "Analytics" link in the Settings sidebar. The `/analytics` page still works.
  Files: `Navbar.tsx`, `SettingsSidebar.tsx`
- [x] **#7 Rename "Shoutbox" to "Message Wall"** (S)
  Changed all text users can see (headings, labels, empty states, error messages). Code names and API paths stay the same — users never see them.
  Files: `Shoutbox.tsx`, `FloatingShoutbox.tsx`, `CalendarSidebar.tsx`, `shoutbox.service.ts`
  Question for Chin: the private one-to-one feature is still called "Shoutout". Rename it too?
- [x] **#8 More custom cursor icons** (S)
  Added 6 new: Butterfly 🦋, Rainbow 🌈, Kitty 🐱, Teddy 🧸, Cherry 🍒, Moon 🌙. Total 11.
  Files: `Frontend/src/lib/preferences.ts`, `Frontend/src/index.css`
- [ ] **#10 Stay signed in forever on all devices** (S)
  Auth is Clerk. Change session lifetime in the Clerk dashboard (Sessions settings). Mostly not code.
- [x] **#11 Manage logged-in devices in Settings** (S–M)
  New "Logged-in Devices" card in Settings → Account. Shows device, browser, city, last active. "Sign out" per device + "Sign out all other devices". Uses Clerk sessions.
  Files: `Frontend/src/features/profile/components/ActiveSessions.tsx`, `SettingsPage.tsx`

### Big tasks (need answers from Chin first)

- [x] **#1 Poll — everyone can see who voted for which option** (M)
  Each time slot now shows the avatars + names of people who voted for it. Below the slots: "Not voted yet: ..." list.
  File: `Frontend/src/features/meetup/components/ProposalCard.tsx`
- [x] **#2 Search in Memories** (S)
  Search box on the Memories page. Finds by event name, location, date, or friend name.
  File: `Frontend/src/features/memory/pages/MemoryPage.tsx`
- [x] **#2b Search in Friends and Home** (M)
  Friends page: "Search your friends by name…" box filters your friend list (by name, username, tag).
  Home (calendar page): "Search events or friends…" box searches all your meetups. Click a result → calendar jumps to that day and opens it.
  Files: `FriendsPage.tsx`, `HomeSearch.tsx`, `CalendarGrid.tsx`
- [x] **#6 Like, dislike, comment on diary posts** (M–L)
  Bar under each post: 👍 count, 👎 count, comments. A person can like OR dislike, not both. Click again to remove. Comment author or post author can delete a comment. Only people who can see the post can react or comment.
  New API: `POST /posts/:id/react`, `POST /posts/:id/comments`, `DELETE /posts/:id/comments/:commentId`
  Files: `posts.service.ts`, `post.schema.ts`, `PostInteractions.tsx`, `PostCard.tsx`
- [x] **#3a Meetup creator manages who can upload memory photos** (M)
  In the memory album, the creator sees a "Who can add" button: "Everyone in the meetup" or "Only people I pick". Creator can always add. Others see "Not allowed" / "View only". Backend also blocks it.
  New API: `PATCH /memory/:meetupId/uploaders`
  Files: `memory.service.ts`, `meetup.schema.ts`, `MemoryPage.tsx`
- [x] **#3b Memory photos setting at meetup creation** (M)
  Chin's answer: "memories off" = album still shows, but only the creator can add photos.
  New Meetup and Propose Meetup forms have "Who can add memory photos?": **Everyone invited** / **Only me**. The creator can change it later in the album ("Who can add").
- [x] **#3c Archive / unarchive memories** (M)
  Chin's answer: archive is personal — it hides the memory only for the person who archived it.
  Archive button on each memory card. "Memories" and "Archived" tabs on the Memories page. Unarchive any time. Nobody can see who else archived a memory (the list is never sent to the app).
  New API: `PATCH /memory/:meetupId/archive`

## Found while working

- [x] **Change Password form in Settings did nothing.** Now really changes the password in Clerk. Needs current password, min 15 characters (same as sign-up). Signs out other devices. Shows Clerk's error if the current password is wrong.
- [x] **Privacy leak: `GET /api/users/:username` gave anyone (no login) the full user record** — email, phone, first/last name, country, clerk_id, admin flag, privacy settings. Now returns only public card fields: username, display name, avatar, banner, bio, theme, interests.

## Part B — Legal pack (Privacy Policy, Terms, Sign-up consent)

Get it checked by a lawyer before publishing (Singapore PDPA).

- [~] **Privacy permissions** — audit done.
  - [x] Fixed: public profile endpoint leaked email/phone (see "Found while working").
  - [x] OK: calendar, memories, Message Wall, chat, friends — all need login.
  - [x] Calendars are now friends-only by default (`privacy.private_account` defaults to true). Users can turn "Private Account" off in Settings; the policy says so.
    - [ ] **Existing users still have `private_account: false` saved.** Run once in MongoDB Atlas to make them friends-only too: `db.users.updateMany({}, { $set: { "privacy.private_account": true } })`
  - [x] Policy now has a "Diary Posts" section: friends by default, "unless you choose Public".
- [x] **Registration** — sign-up page has the required box (13+ and Terms, with links) and an optional promo box. Both start unchecked. Google and email sign-up are both blocked until the box is ticked. Onboarding asks again if consent is missing (e.g. Google sign-in that skipped sign-up). Backend refuses to create a profile without it and saves `consent` (policy version, promo opt-in, server time) on the user.
  Policy version lives in `Frontend/src/features/legal/consent.ts` — bump it when the policy changes.
- [ ] **Account deletion** — exists in Settings, but it is a **soft delete only**: account is hidden and banned in Clerk, but email, phone, posts, photos and messages stay in the database forever. The policy promises "delete or anonymise". **Needs decision:** e.g. keep 30 days for recovery, then a job wipes personal data and photos.
- [x] **Safety controls** — block, report and unfriend all exist. "[Reporting method]" filled: "the Report button on posts and profiles".
- [x] **Hosting and database** — filled in Privacy Policy section 9: Hostinger (domain), Vercel (website), Railway (server), MongoDB Atlas (database), Cloudinary (photos), Clerk (sign-in), Stripe (payments). Still fill "[database region]" (Atlas → cluster → region).
- [ ] **Chat confidentiality** — answer: who can read stored chats, can admins see them.
- [ ] **Security** — answer: passwords (Clerk), HTTPS, DB access rules.
- [x] **Cookies and third parties** — filled: only Clerk's essential sign-in cookies; no analytics or ad tracking found in the code. No email provider yet (support tickets are saved in the database).
- [~] **Policy pages** — `/privacy` and `/terms` pages added (public, no login). Text is Chin's draft. "Message Board" renamed to "Message Wall". Unfilled `[placeholders]` show in yellow.
  - [ ] **Replace DUMMY values** in `Frontend/src/features/legal/content/policies.ts` with Chin's real details:
    - "Friendiary (owner name to be confirmed)" → owner / business legal name
    - privacy@friendiary.com, support@friendiary.com → real emails (or create these mailboxes in Hostinger)
    - "The Friendiary Owner" → Data Protection Officer name or role
    - "11 October 2026" → real effective date
    - Account deletion paragraph → real timing, once decided
  - [ ] Lawyer review — Chin's side, not ours.

- [x] **Friend's profile shows their theme** (2026-11-03) — visiting a friend's profile now applies their colour theme and cursor to the whole page (before: only a theme label). The cursor is now saved on the account (`users.cursor`).
- [x] **Security: anyone could make themselves Premium** — `PATCH /users/me` accepted `is_premium`. Removed from the DTO.

## Part C — Updates of 13/10/2026

Source: Chin's "13/10/2026 updates" doc. Item 8 (Android app) skipped on request.

- [x] **#1 Interests: edit + notes** (S)
  Own profile → Interests tab → "Edit interests". Add/remove (presets or your own, max 30) and write a note per interest (max 300 chars). Visitors see the notes.
  Saved as `users.interest_notes`. Files: `InterestsPanel.tsx`, `profile/interests.ts`
- [x] **#2 Calendar: pick a colour per event** (S)
  Open a meetup on the calendar → "Colour on my calendar" (10 colours + default). Personal: only changes how it looks on *your* calendar.
  New API: `PATCH /meetups/:id/color`. Stored in `meetups.event_colors` (never sent as-is; `GET /meetups` returns `my_color`).
- [x] **#3 Theme effects + adopt from a profile** (M)
  Settings → Appearance → Theme effects: Snowfall, Christmas, Rain, Sunny, Autumn leaves, Fireworks, Fireflies, Thunder, Dragon. Saved as `users.scene_effect`.
  Visiting someone's profile shows *their* effect, plus a "Use this theme" pop-up.
  "Pikachu thunder" is built as **Thunder ⚡** (yellow electric bolts) — Pikachu is a Pokémon trademark, so no Pikachu character/name.
  Reworked 2026-10-28: effects are now a transparent overlay ABOVE the content — the page background and cards stay normal (no tinted sky, no see-through "glass" cards). More realistic: depth layers + wind for snow/rain/leaves, snow settles at the bottom, rain splashes, tumbling maple leaves, fairy-light garland for Christmas, sun glow + rays + lens flare, peony/ring/willow/crackle fireworks, blinking fireflies, flickering branched lightning.
- [x] **#4 Effect sounds** (S)
  Sound on/off + volume under Theme effects. Sounds are generated in the browser (no audio files). Off by default, saved per device.
- [x] **#5 Interactive dragon** (M)
  Dragon peeks out from behind the page, eyes follow the mouse; mouse comes close → it hides and pops up somewhere else.
  Reworked 2026-10-28: now a winged serpentine dragon flying OVER the page (wings flap, body waves, puffs of fire). Eyes and head follow the mouse; mouse comes close → it flees off-screen and sneaks back in from the side farthest from the mouse.
- [x] **#6 Admin panel** (S — most of it already existed: analytics, users, block/suspend, content, reports, CSV export, audit log)
  Added: **Good user** badge (set in Moderate), Users filter "Good users" / "Premium", coins column, give/take coins, dashboard coin numbers and "Most active users (30 days)".
  New API: `POST /admin/users/:id/coins`, `GET /admin/top-users`
- [x] **#7 Coins** (M)
  Earn: new friend +20 (both people, once per pair), diary post +5, post with a picture +10, memory photo +10. Posts/photos earn max 10 times a day each.
  Spend: 500 coins = 30 days Premium (stacks). Balance chip in the navbar; Settings → Subscription → Coins.
  New API: `GET /coins/me`, `POST /coins/redeem`. Ledger collection `cointransactions`.
  - [ ] **Needs decision:** coin amounts and the 500-coin price are placeholders — Chin to confirm.
  - [ ] **Needs decision:** "earn by sharing" — no share button exists yet to reward. What counts as sharing?
  - Note: while `ALL_FEATURES_FREE` is on, Premium bought with coins changes nothing visible.

## Part D — Meeting of 05/11/2026

Source: Chin's list from the 5 Nov meeting (19 items).

- [x] **#1 Memories only after the meetup happened** — done 2026-11-15 (QA round 2).
  2026-12-01: Chin asked again — solo events (no one invited) no longer show in Memories, and photos can't be added to them. File: `memory.service.ts`
- [x] **#2 / #3 Message Wall on a profile** (M) — each profile now has a Message Wall card (Overview tab, right side): the owner's messages + their friends' messages. Only the owner and the owner's friends can see it. A friend's message on it shows on the owner's own wall too.
  New API: `GET /shoutbox/wall/:userId`. Files: `shoutbox.service.ts`, `Shoutbox.tsx`, `ProfilePage.tsx`
- [x] **#4 Event colour seen by friends** (S) — the colour the creator picks now shows on every friend's calendar. A friend can still pick their own colour, which wins for them only.
  2026-12-02: Chin asked — **only the host (creator) can pick the colour**; everyone sees it. Others see "Colour is set by …". Backend returns 403 for non-hosts. Old personal picks by friends are ignored.
  2026-12-01: the calendar on a profile page (`/users/:username/profile-data`) now uses the same colour too — it was missed before.
  `GET /meetups` and `GET /calendar/:username` send `my_color` (own pick, else creator's) and `own_color`. Files: `chip-colors.ts`, `meetups.service.ts`, `calendar.service.ts`, `CalendarGrid.tsx`
- [x] **#5 Bio overflow** — done 2026-11-05.
- [x] **#6 Chat buttons** — non-working attach/file/mic buttons removed 2026-11-15 (not built).
- [x] **#7 Coins on mobile** — done 2026-11-15.
- [x] **#8 Friends section shows settings first** — done 2026-11-15.
- [x] **#9 Sticky notes blocks bottom button** — done 2026-11-05.
- [ ] **#10 Logo** — waiting for Chin's logo.
- [x] **#11 Notification ring** — done 2026-11-15.
- [ ] **#12 Privacy policy / Terms** — pages live at `/privacy` and `/terms` with footer links. Still DUMMY values — need Chin's real details (see Part B).
- [ ] **#13 Remove Clerk** (L) — not started. Needs a decision and estimate (login rewrite + moving users). See #18.
- [x] **#14 Sticky note icon** — done 2026-11-15.
- [x] **#15 Live chat does not close** — done 2026-11-15.
- [x] **#16 Website score** — Lighthouse 94–100, done 2026-11-15.
- [x] **#17 Testing** (S) — first automated tests: `npm test` in `Backend/` and `Frontend/` (Node test runner, no new packages). Covers event colour, proposal and invite counts.
- [ ] **#18 Console errors** — checked live site 2026-11-27 (calendar, friends, profile): no JS errors. Only warning: **Clerk runs with development keys in production** (strict usage limits). Fix is in the Clerk dashboard: create a Production instance, set `VITE_CLERK_PUBLISHABLE_KEY` (Vercel) and `CLERK_SECRET_KEY` (Railway) to the live keys. Users in the dev instance do not move over by themselves — plan a user export/import first. Need Chin's screenshot if she saw other errors.
- [x] **#19 Proposal counts and data** (S) — fixed:
  - Proposals badge counted cancelled and expired polls. Now only polls still open for voting.
  - "Confirmed" section never showed: locking a slot sets `is_proposal = false`, so they were filtered out. Now found by `locked_slot_id` (upcoming only).
  - Invites badge counted meetups I sent and ones I already answered. Now matches the Invites list.
  File: `Frontend/src/features/meetup/proposals.ts`

## Part E — Requests after 5 Nov

- [x] **Cancel an accepted meetup** (2026-12-02) — an invitee who already accepted can press "Can't make it — cancel" in the meetup popup (upcoming meetups only, with a confirm). The host gets a notification "<name> can't make it anymore" (new type `meetup_cancelled`). Uses the existing `PATCH /meetups/:id/decline`. If nobody else accepted, the meetup goes back to pending/declined, same rule as before.
