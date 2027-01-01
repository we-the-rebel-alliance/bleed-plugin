# Access and limits

`all` follows host permissions without an extra prompt. `ask-changes` requests approval for each save. `read-only` denies saves. Previews are reads and still use CPU and temporary disk. Explicit denials apply. Check `status.unguardedAgents` after changing rules.

- Use visible relative paths in existing workspace folders, without links, hidden segments or parent traversal. New files require hard-link support.
- Use a Bleed v1 archive from the pinned release. The reader accepts ordinary frames and shapes, plain Inter text, local PNGs and pixel surfaces. It refuses unsupported archive entries, rules, custom code, shaders, linked media and other fonts. It limits archives to 512 entries, 32 MiB expanded, 32 pages and 2000 nodes. Keep each page under 4 MiB.
- Limit all distinct inputs and each saved file to 16 MiB. Use 8-bit RGB or RGBA non-interlaced PNGs up to 4096 pixels per side. Each placed image is limited to 4 MiB. All placements together have a budget of 16 MiB and 16,777,216 pixels counting repeats.
- Create up to 48 layers. An edit accepts 32 changes and 32 additions. The maximum new frame size is 4096 by 4096 pixels. Export scale ranges from 0.1 to 4.
- Each process has a two-minute default limit and a 32 MiB combined output budget. A preview can use multiple processes. The private cache holds at most 12 drafts or 64 MiB per plugin instance for up to five minutes. When a plan expires or a source changes, review a fresh preview.
