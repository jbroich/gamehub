# ADR 026: Calculated Achievements and Volts

Status: Accepted · 2026-12-27

## Context

Players want achievements and something to spend in a shop. Both should work for every game without a change, and the sessions they have played already should count.

## Decision

- **Achievements** such as three wins in a row follow from the stored results. The module `statistics` goes through all sessions of a player in the order they were played, whenever somebody looks. The same sessions always lead to the same achievements, so nothing is stored.
- **Volts** are the currency: 10 for each finished session, 5 for each beaten opponent, and more for each achievement. They are calculated in the same way. Later, the shop only stores what somebody bought, and the balance is the difference.
- Volts are separate from the points of the leaderboards, so buying something costs nobody their place.
- Only the first 20 sessions of a day bring volts. Otherwise, a second account would be an easy way to get rich.
- The same sessions count as for the leaderboards (ADR 025). Everybody only sees their own achievements.
- The hub only names the achievements, the texts in both languages are part of the frontend.

## Alternatives

- Storing achievements and volts when a session ends: a new achievement would not count for the past without going through everything once, and a mistake in a rule would stay in the data.
- Using the points of the leaderboards as the currency: whoever buys something would lose their place.

## Consequences

- A new achievement counts for the past right away.
- **Changing an amount also changes what was earned before.** A balance may become smaller, or even negative after somebody bought something. Amounts should therefore only go up, or a change has to keep the old ones until a certain day.
- With very many sessions of one player this gets slow, like the leaderboards.
