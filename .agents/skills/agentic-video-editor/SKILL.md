---
name: agentic-video-editor
description: >-
  Multi-agent video editing pipeline architecture (Director, Trim Refiner, Editor, Reviewer)
  using Google Gemini and FFmpeg. Defines pacing variety rules, 3-second hook discipline,
  A-Roll/B-Roll narrative arc, short-form ASS phrase captions (2-4 words, highlighted keywords),
  and structured multi-dimensional QA scoring (adherence, pacing, visual_quality, watchability).
---

# Agentic Video Editor Skill

Derived from `poseljacob/agentic-video-editor` for multi-agent short-form video assembly.

## Pipeline Architecture

1. **Director**: Converts creative brief into a structured shot sequence following narrative arc (`Hook -> Problem -> Solution -> Proof -> CTA`).
2. **Trim Refiner**: Tightens scene boundaries and removes dead air / awkward pauses between cuts.
3. **Editor (FFmpeg)**: Assembles clips, applies consistent scaling/transitions, masters audio, and burns punchy short-form captions.
4. **Reviewer (QA)**: Evaluates the finished cut across four dimensions (`adherence`, `pacing`, `visual_quality`, `watchability`) and flags specific timestamps/scene numbers when any dimension fails.

## Creative Principles

- **3-Second Hook Rule**: Scene 1 must grab attention immediately; a weak hook invalidates the rest of the edit.
- **Pacing Variety**: Alternate energy levels and framing across consecutive scenes — never stack 3 low-energy static beats back to back.
- **Scene Count**: 4 to 8 tight beats for short-form social ads/explainers (~35–60s).

## Short-Form Caption Rules (ASS / SRT Style)

- Keep caption phrases concise (**2–4 words** or `<= 28–34 characters` per displayed beat, max `1.8s` per chunk) instead of multi-line text walls.
- Place captions cleanly in the lower-third with crisp bold font + dark outline/shadow (never an opaque black box covering half the frame).
- Highlight key punch words in warm yellow/amber (`#FFE14A` / `&H4ACFFF&`) to draw viewer attention.

## QA Scoring Contract

- Evaluate `adherence`, `pacing`, `visual_quality`, and `watchability` (`0.0–1.0` / `0–100`).
- One broken dimension (e.g., weak Scene 1 hook or missing/watermarked scene asset) drags down overall score instead of blind averaging, with actionable per-scene fix instructions.
