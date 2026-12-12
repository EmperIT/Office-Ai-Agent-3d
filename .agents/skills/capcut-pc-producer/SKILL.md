---
name: capcut-pc-producer
description: >-
  Dedicated CapCut PC 9.9.0 Draft Specialist skill for the Video Studio floor.
  Syncs mission scenes, Edge-TTS audio tracks, short-form captions, keyframe animations
  (KFTypeScaleX, KFTypePositionX), and BGM music ducking directly into the local CapCut
  draft root (C:\Users\ASuS\AppData\Local\CapCut\User Data\Projects\com.lveditor.draft)
  so the founder can inspect, request revisions, and approve the final cut inside CapCut PC.
---

# CapCut PC Producer Skill

## Single-Responsibility Boundary
- **Owned solely by `capcut_producer` ("Chuyên viên CapCut PC")** in `PUBLISH_CENTER`.
- Never performs R&D, storyboarding, image/video generation, TTS recording, or FFmpeg burn renders — only consumes approved mission artifacts and orchestrates the native **CapCut PC Draft** folder.

## Target Draft Structure (CapCut PC 9.9.0)
- Root: `CAPCUT_DRAFT_ROOT` (`C:\Users\ASuS\AppData\Local\CapCut\User Data\Projects\com.lveditor.draft`).
- One deterministic project folder per mission (`AVO_<mission_short>`) so revisions update the same CapCut project in place without cluttering home drafts.
- Copies clean visual clips (`scene_*.mp4` / `scene_*_clean.png`), Edge-TTS audio (`scene_*_voice.mp3`), and local BGM into `<project>/assets/`.
- Generates `draft_content.json` (+ `.bak`), `Timelines/project.json`, `Timelines/<timeline_id>/draft_content.json`, `draft_meta_info.json`, `draft_settings`, `draft_cover.jpg`, and registers/updates the entry inside `root_meta_info.json`.

## Motion & Audio Standards Applied
- Applies short-form `common_keyframes` (`KFTypeScaleX`, `KFTypePositionX`) per scene (`zoom_in`, `punch_in`, `zoom_out`, `pan_left`, `pan_right`).
- Splits long Vietnamese voiceovers into punchy short-form caption beats (`<= 34 chars`) positioned in the lower third (`subtitle_y = -0.74`).
- Attaches background music with safe ducked volume (`bgm_volume = 0.16`) so voiceover remains crisp and intelligible.
