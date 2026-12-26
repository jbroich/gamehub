---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Implement the work package the user names, for example `/implement 1.1`. Its spec is the entry in `PLAN.md` together with `ARCHITECTURE.md` and the ADRs. State its title before starting. If no package is named, propose the next open one from `PLAN.md` and ask.

First settle what the spec leaves open: call the Skill tool twice, for "grilling" and "domain-modeling". Skip this only if nothing is open. Start building once the user confirms the shared understanding, and record the decisions in the documents of the package so that a later session finds them.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

Once done, commit your work to the current branch.

Then call the Skill tool with "code-review" to review all commits made in this session. Commit any fixes on top.
