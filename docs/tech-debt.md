# Technical Debt Log

## P2
- **Review/save CTA falls back when switching conversations** — The pending draft prompt now disappears when the user switches conversations and then returns, because the CTA state is only tracked in localStorage. Capture this in the backend (or in the conversation transcript) so the review/save workflow is consistent across tabs and reloads.

## P3
- **Assistant export tool deferred** — Skip JSON export for now; define the export payload schema and add the export tool when the assistant tooling surface stabilizes.
