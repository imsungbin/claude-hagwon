---
name: design-proposal
description: Use when the owner asks for a 시안 (a design proposal to decide from) before a UI, motion or feel change is built, as in "시안 만들어줘", "결정할 수 있게 보여줘" or "옵션 비교해줘". Produces one self-contained HTML decision board that compares 2–3 directions live, with a recommendation. Never ships in the app or on main.
---

# Design proposal (시안)

A 시안 is a page the owner decides from, not a draft of the app. It lives outside the product and is thrown away once the decision is built.

## Where it goes

- One self-contained file: `design-proposals/<YYYY-MM-DD>-<topic>/index.html` at the repo root. The folder is in `.gitignore`, so it never reaches a commit, a PR or main. Build scripts, probes and screenshots go in the same folder.
- Inline CSS and JS, no CDN, fonts or images inline. It must open from `file://` on a laptop and work when served to a phone (`npx serve design-proposals/<folder>` or any static server on the LAN).
- Before committing anything, `git status` must show nothing under `design-proposals/`.

## What it holds

Read `PRODUCT.md` and the `DESIGN.md` sections the topic touches first, and look at the real components in `app/src/components/` and `app/src/styles/`. Then:

1. **Thesis.** Why change, where it helps, where it must not go. Name the register: the exam stays sober (no motion, no mascot, no celebrations, no sound or haptics) unless the owner says otherwise.
2. **2–3 directions, side by side.** Each is a coherent system with a short Korean name (e.g. 절제 / 또렷 / 손맛), not a set of loose knobs. Say which DESIGN.md rules each one keeps or needs an exception to.
3. **Live demos in the app's own look.** Real token values (light and dark), real component shapes, real copy. Every demo is a real `<button>` or input that works by keyboard, with the 2px focus ring at 2px offset.
4. **Make the invisible visible.** Anything a laptop cannot show (haptics, sound, timing) gets a visual stand-in, such as a ms timeline that pulses when the cue fires, plus a badge saying what this device can actually do.
5. **Controls** for theme, reduced motion and register, so the owner can check the edges themselves.
6. **Decision section.** Every choice the owner must make, each with a recommendation and a one-line reason, and the recommended combination marked as such.

Board copy is natural Korean; token names and ms values stay as they are.

## Check it

- Open it in a headless browser at 390px and 1440px, light and dark: no console errors, no horizontal overflow, no layout shift without input. Fix what one look shows before looking again.
- Say plainly what a headless browser cannot prove (a real motor, a real iPhone tick, sound on real speakers).

## After the decision

Build the chosen direction in the app with the `app-design` skill. The board is not copied into the app: what ships is written into `DESIGN.md`, which describes the shipped system. Delete the proposal folder when it is no longer needed.
