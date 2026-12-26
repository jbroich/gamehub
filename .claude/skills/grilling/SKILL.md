---
name: grilling
description: Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, or uses any 'grill' trigger phrases.
---

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Ask **one question per message**, then wait for the answer. The project owner often reads on a phone, so keep the question and the recommendation to a few short sentences in plain words. Pick the next question from the **frontier**: the decisions whose prerequisites are already settled. Ask the one that unblocks the most first.

Format:

```
❓ **<question title>**: <question, with choices if they help>

➡️ <your recommended answer>
```

Word each question so "yes" accepts your recommended answer. Say roughly how many questions are left.

Each answer reshapes the tree: recompute the frontier before asking the next question. Skip questions that `ARCHITECTURE.md`, `PLAN.md` or an ADR already answers.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, tools, etc.), look it up yourself; don't ask the user for anything you could look up yourself. The _decisions_ are the user's: put each to them and wait.

The session is done when the frontier is empty: every branch of the design tree visited, every fact looked up, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.
