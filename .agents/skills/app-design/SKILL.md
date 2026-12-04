---
name: app-design
description: Use when changing how the mock exam app looks, reads or moves (screens, components, styles, tokens, copy, icons, the Tori mascot, motion), or when reviewing such a change. Keeps the work inside the design system in DESIGN.md and checks it the way this project ships.
---

# App design

The app's visual system lives in one place: [`DESIGN.md`](../../../DESIGN.md) (tokens in its frontmatter, rules in its body). Product intent and tone live in [`PRODUCT.md`](../../../PRODUCT.md). This skill is the way to work with them, not a second copy of them.

## Before you change anything

If the owner wants to choose a direction first, make a 시안 with the `design-proposal` skill and build only what they pick.

1. Read `PRODUCT.md` (Users, Brand Commitments, Product Principles) and the `DESIGN.md` sections your change touches. DESIGN.md is long: open the sections you need, not the whole file.
2. Find which **register** the screen is in. The book (shell and study) and the exam are different temperatures of one system, and their rules differ sharply (the exam has no motion, no mascot, no persimmon and no grain).
3. Look at what already exists in `app/src/styles/` and `app/src/components/` before adding anything new. Reuse a component or token before you create one.

## Rules that are easy to break

DESIGN.md has the full list (Named Rules, Do's and Don'ts). These are the ones changes break most often:

- **Semantic tokens only.** Components use `--color-*` and the other semantic tokens from `app/src/styles/tokens.css`, never raw pigments or `--book-*` / `--exam-*` values.
- **One action per plate.** One persimmon pill per plate or dock; everything else is quieter.
- **Fill, not line.** Book shapes are told apart by fill and the tan ground shadow, never by outlines.
- **State restyles, never reflows.** A state change alters fill, ring, dash or opacity, never size or position.
- **Never colour alone.** A miss or a time notice always has an icon and words too.
- **The exam is sober.** No transitions, no mascot (outside the result slot), no celebrations, no red alarms, no haptics.
- **A press is a gesture.** Buttons and answer tiles sink with `translate`/`scale` from `--press-travel` and spring back; never animate `width`, `height`, `margin` or `top`. The exam and reduced motion set the travel to 0.
- **Haptics go through `app/src/lib/feel.ts`.** Add a cue as a row there (under 300 ms), call `feel(cue)` from the event handler, one cue per press, book only. A target that should tick on iPhone gets `<HapticHit />` as its last child.
- **Every string goes through Paraglide.** Add it to `app/messages/ko.json` (natural Korean first) and `app/messages/en.json`.
- **Nothing official-looking.** No Anthropic or Pearson VUE branding, no Claude clay `#D97757`, no serif wordmark, no spark. The "Not affiliated with Anthropic" footer line stays.
- **CSP.** No inline `<script>`. If a change needs one, it must go through `app/scripts/csp.ts` hashing (see `app/README.md`, "Build").

## Check the change

Run the checks from `app/` (commands and order are in `AGENTS.md`):

```sh
pnpm typecheck && pnpm lint && pnpm test
pnpm build && pnpm test:e2e   # includes a11y-focus and hydration specs
```

Then look at the result in a browser:

- Run the dev server on a private port and cache dir if other agents might be running one (see `AGENTS.md`).
- Check every screen you touched at **390px and 1440px wide**, in **light and dark** themes, in the register it lives in. A study screen and an exam screen are different checks.
- Check with `prefers-reduced-motion: reduce` if the change moves anything.
- Press feel: hold a press (pointer down, wait, screenshot) to see the pressed state; for haptics, stub `navigator.vibrate` and count the calls, as `app/e2e/feel.spec.ts` does. A real motor and the iPhone tick need a real phone: say so instead of claiming them.
- Check keyboard focus: a 2px ring with a 2px offset, visible on every interactive element.
- Mascot changes: review them on `/dev/mascot` (dev server only).
- Fix everything one look shows before looking again.

## After the change

If the change alters the system (a new token, component, rule or Tori placement), update `DESIGN.md` in the same change. DESIGN.md describes what ships, so it must not lag behind the code. Keep the `<!-- mascot:tori:start -->` block intact when restructuring it.
