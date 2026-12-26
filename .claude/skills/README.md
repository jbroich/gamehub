# Project Skills

- `/implement 1.1` takes a work package from `PLAN.md` all the way: clarify open questions one at a time, build independent parts in parallel with sub-agents, test-first, review.
- `/grill-with-docs` only clarifies, without building.

`implement`, `tdd`, `codebase-design`, `grill-with-docs`, `grilling` and `domain-modeling` come from [mattpocock/skills](https://github.com/mattpocock/skills) at commit `688f28b1fffc493a91d0d92f4a41ec1a8a853194` (MIT, see `LICENSE-mattpocock`).

Local changes, to be kept when updating:

- `domain-modeling/ADR-FORMAT.md` and the example file names in `domain-modeling/SKILL.md` follow the ADR rules in `CLAUDE.md`.
- `grilling` asks one question per message instead of whole rounds and looks facts up without a sub-agent.
- `implement` takes its spec from `PLAN.md` instead of an issue tracker, starts with the open questions and builds independent slices with sub-agents.
- `code-review` is not copied, `implement` uses the one built into Claude Code.
- The `agents/` folders for other tools are omitted.
