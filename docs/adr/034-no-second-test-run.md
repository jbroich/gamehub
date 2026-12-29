# ADR 034: No Second Test Run for the Same Code

Status: Accepted · 2026-12-30

## Context

Every change ran all checks twice, in the pull request and again on `main`. Together with a backend job of more than ten minutes, a deployment took about 35 minutes. The second run usually checked exactly the same code. It is only useful if something else was merged in between.

## Decision

- After a merge, `scripts/was-tested.sh` asks GitHub whether the latest checks of the pull request have passed for exactly the same code. If so, `main` only builds, starts and checks the image, and delivers it.
- **The same code** means: the pull request contained all of `main`, and the merge has the same Git tree. The checks of a pull request run on its merge with `main` at that time, which is then the pull request itself.
- **Whenever the answer is not a clear yes, all checks run on `main`**, for example after another merge in between, a squash, or if GitHub does not answer.
- The image is always built again on `main`. Nothing that a pull request has built gets into the cluster.

## Alternatives

- Requiring pull requests to be up to date before the merge: every merge would make all others run their checks again.
- A merge queue: only exists for repositories of organizations.
- A marker that the checks of a pull request leave behind, such as an artifact: pull requests from forks could write it as well.
- Fewer checks in pull requests: mistakes would only be noticed on `main`.

## Consequences

- A test that only fails sometimes has one chance less to be noticed.
- If several pull requests are merged one after the other, the checks still run on `main` after the last one.
