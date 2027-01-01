# Architecture

`src/index.ts` checks the host API and registers the manifest, permission rules, grant verification and skill. The handlers map eight reads and three pairs of previews and commits to `src/provider/design.ts`. The runtime has no access to a caller-supplied command line.

The provider uses `bleed new` for an empty document. A local `bleed --file ... mcp` session works on a private copy. It can read the tree, find and update nodes, change text, place a PNG, add a mask, lint and render. Closing stdin lets the server finish the file. The provider reopens the result before rendering the review.

Document IDs and history times vary between saves. A bounded in-memory cache holds the exact reviewed bytes. Only the matching host plan can use them. A restart loses outstanding drafts. Source checks and hard-link publication live in `src/workspace.ts`. See [security](security.md).
