# Changelog

## [0.0.2] - 2027-01-01

### Fixed

- Retry a Chromium render once if Bleed rounds a scaled frame one pixel over its maximum edge. This fixes previews, thumbnails and exports for affected sizes, including 1080 × 602. The final PNG still has to fit the original limit.

## [0.0.1] - 2027-01-01

### Added

- Inspect local Bleed files, find layers, check a page and render it with Chromium or the CPU.
- Create an editable frame, revise layers, embed PNGs with image descriptions and optional fade masks, and export a PNG.
- Preview each save and publish the reviewed bytes to a fresh destination after checking the sources.
- Install the pinned Linux x64 release separately. Includes a skill, permission tests and native checks.
