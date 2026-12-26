---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Implement the work package the user names, for example `/implement 1.1`, or several that do not depend on each other, for example `/implement 2.3 3.1`. Its spec is the entry in `PLAN.md` together with `ARCHITECTURE.md` and the ADRs. State its title before starting. If no package is named, propose the next open one from `PLAN.md` and ask.

The project owner wants this to be fast. This skill is their explicit request to use sub-agents wherever parts are independent. You stay responsible for the result: sub-agents build, you decide, integrate and talk to the user.

## 1. Clarify

Settle what the spec leaves open: call the Skill tool twice, for "grilling" and "domain-modeling". Skip this only if nothing is open.

Collect the facts before the first question, so that the user never waits for research between two questions. Use Explore agents in parallel if several unrelated areas have to be read. Only ask what the user has to decide. Everything technical goes into the summary at the end.

Start building once the user confirms the shared understanding.

With several packages, clarify all of them first, one after the other. Then each package is a slice of its own, with its own branch and pull request as described in `CLAUDE.md`. Migrations get their numbers now, so that they do not collide.

## 2. Cut into slices

Divide the work into slices that can be built and tested without each other, for example the backend of two modules, frontend and backend, or code in two repositories. Then decide:

- **One slice**, or slices that need the same files: build it yourself. Coordination would cost more than it saves.
- **Two or three independent slices**: build them in parallel. More than three only slow each other down on one machine.

Before starting sub-agents, settle what the slices share and commit it: API types or `openapi.json`, migrations with their numbers, events, configuration keys, new dependencies. A sub-agent never changes any of this. It reports back if it does not fit.

## 3. Build

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

Start all sub-agents in one message, each with `isolation: "worktree"`, and build one slice yourself in the meantime. A sub-agent does not know this conversation, so its prompt contains:

- the goal and the decisions of the user that concern this slice
- the files it owns, and the shared interface it must not change
- to follow `CLAUDE.md`, in particular the rules for naming, tests and commits, and `.claude/skills/tdd/SKILL.md`
- to commit to its own worktree branch, and not to push, open pull requests or contact the user
- to use random ports and its own containers. Only the main session uses the local environment from `compose.yaml`
- to report the commits, the test results, and everything it could not verify

Do not trust a report blindly: read the diff before merging it into the current branch, and remove the worktree afterwards. The user only hears from you, in one message and in plain words.

## 4. Save time while testing

- Starting PostgreSQL and Keycloak takes most of the time of a backend test run. Collect several changes and test classes into one run instead of starting them for every single test.
- Run the format check, type check and the tests of one part side by side with the others.
- Run the full test suite once at the end, in the background.

## 5. Finish

These do not depend on each other, so do them at the same time as soon as the slices are merged: the full test suite, updating the documents of the package, and preparing the run of the real flow.

Record the decisions in the documents, so that a later session finds them. Commit your work to the current branch.

Then call the Skill tool with "code-review" to review all commits made in this session. Write a failing test for each valid finding, fix all of them together, run the full suite again and commit the fixes on top.
