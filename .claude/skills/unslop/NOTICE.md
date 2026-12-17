# Notice

This folder contains **unslop** by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)),
https://github.com/heydamir/unslop, licensed under the Creative Commons Attribution 4.0
International License (CC BY 4.0). The full license text is in `LICENSE`, and online at
https://creativecommons.org/licenses/by/4.0/.

- **Source:** commit `896748a3220f50b16070b065941d9abba9e9b4f3` (2026-12-11), folder `skills/unslop`.
- **Pinned:** this copy does not update itself. Updating it means reviewing a new commit and
  replacing these files by hand.

## Changes made by Muscle Motivation

- `SKILL.md`: added `disable-model-invocation: true` to the frontmatter, so the skill runs only when
  invoked with `/unslop`, and added one note at the top pointing to `MUSCLE-MOTIVATION.md`. The rest
  of the file is unchanged, including text that refers to the omitted scripts and features below.
- Added `MUSCLE-MOTIVATION.md` (project rules, which take precedence over `SKILL.md`) and this
  `NOTICE.md`. `LICENSE` is the upstream file, unchanged.
- **Left out of this copy:** the whole `scripts/` folder (`snapshot.mjs` for live-site snapshots,
  `story.mjs` and `story-path.mjs` for story videos), the repository's `examples/` and `test/`
  folders, and `agents/openai.yaml` (Codex metadata).
- **Disabled by `MUSCLE-MOTIVATION.md`** (still described in `SKILL.md`): live-site snapshotting,
  rebuilding a page from a screenshot, automated browser and render workflows, image generation
  and image-generation services, story videos, heavy-slop mode and the full nine-pass redesign,
  and any edit before Effi approves the audit. Inputs are limited to the application source and
  screenshots Effi supplies.
- `references/` (including the example images) is unchanged.

The changes are Muscle Motivation's and are not endorsed by the original author.
