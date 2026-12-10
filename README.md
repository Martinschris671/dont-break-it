![Don't Break It: one habit, your people, one streak](images/banner.svg)

# Don't Break It

**Keep one habit with your friends, family or team. If the group misses a day, everyone loses the streak.**

[**Open the website**](https://martinschris671.github.io/dont-break-it/) · [**Watch the video**](https://www.youtube.com/watch?v=o0LcKJWiQpE) · [See it on chain](https://onyx.testnets.gno.land/r/g154mfsjc2807v78heydp5844xl2jxx9t5muz6n6/dontbreakit/v2) · [How it works](#how-it-works) · [Try it](#try-it-in-5-minutes) · [For developers](#for-developers)

Built in [Gno](https://docs.gno.land) for the Gnome Tavern Hackathon. Live on the Onyx testnet.

## Why

Habit apps are easy to cheat, because you only answer to yourself. Here, your
people have to confirm what you did, and your streak is their streak too.

## How it works

1. **Make a circle.** Pick a habit, invite 1 to 7 people and agree on the rules.
2. **Check in every day.** Say what you did before midnight.
3. **Confirm each other.** A check-in counts once someone in the circle confirms it.
4. **Keep the streak.** Seven days in a row earns a shield, which saves one missed day.

Each ring is one person. It lights up once their check-in is confirmed:

![Example: a streak of 12 days, with two of four people confirmed today](images/streak.svg)

## Fair rules

Every circle picks its own rules at the start. After that, nobody can change them.

| Rule | What it means |
|---|---|
| **Your timezone** | The day ends at midnight where you live |
| **Grace time** | Up to 12 extra hours to check in for the day before |
| **Forgiveness** | Up to 3 people may miss a day, as long as at least two are confirmed |
| **Disputes** | Does a check-in look fake? Vote against it and say why. It needs more yes than no votes, and can be done again |
| **Clear reasons** | The app always shows who missed a day, and why |

People can confirm and dispute until the end of the next day. Then that day is final.

## Badges and records

![Example: four of eight badges earned](images/badges.svg)

- **Badges** belong to your wallet. You keep them even if you leave the circle.
- **History** shows the last four weeks, past streaks and every missed day.
- **Weekly challenges** change every Monday: Perfect week, Full house and Early birds.
- **The leaderboard** shows the longest streaks.

## Why it is on a blockchain

- **Nobody can cheat the numbers.** There is no owner or admin, so not even the
  person who made the app can edit a streak.
- **The rules are a real agreement.** Everyone can read them, and they stay the same.
- **Your badges go with you.** Any other app on gno.land can check them.
- **There is no server to shut down.** The app also runs on its own on chain, with pages
  and pictures. The website is a nicer way to use it.

## Try it in 5 minutes

You need Chrome on a computer, and a friend. The coins are free test coins with no value.

1. Install the [Adena](https://adena.app) wallet.
2. Get free test coins from the [faucet](https://faucet.gno.land), on the **Onyx** network.
3. Ask your friend to do the same, and to send you their wallet address.
4. [Open the website](https://martinschris671.github.io/dont-break-it/), choose **Connect**, then **New circle**, and paste the address.
5. Your friend connects too, and joins from their home page. Now check in and confirm each other.

## For developers

### Run it

Install the [Gno tools](https://docs.gno.land), then:

```sh
git clone https://github.com/Martinschris671/dont-break-it
cd dont-break-it
gno test .   # 56 tests
gnodev .     # the app on http://localhost:8888
```

### How the code is organized

| File | What it does |
|---|---|
| [`circle.gno`](circle.gno) | The heart of the app: check-ins, votes, streaks and shields |
| [`rules.gno`](rules.gno) | Timezones and the rules a circle picks |
| [`challenge.gno`](challenge.gno) | Weekly challenges |
| [`records.gno`](records.gno) | Badges, personal records and leaderboards |
| [`dontbreakit.gno`](dontbreakit.gno) | The functions that people and other apps can call |
| [`render.gno`](render.gno) | The pages |
| [`art.gno`](art.gno) | The pictures, drawn as SVG on chain |
| [`export.gno`](export.gno) | The same data as JSON, for websites |
| [`docs/`](docs) | The website: plain HTML, CSS and JavaScript, with nothing to install |

The streak rules never read the clock or the caller. The time is always passed
in, so the tests can play through weeks of days in milliseconds.

### Functions

| To | Call |
|---|---|
| Make a circle | `NewCircle(habit, friends, timezone, grace, misses)` |
| Invite one more person | `Invite(id, friend)`, founder only |
| Accept an invite | `Join(id)` |
| Check in | `CheckIn(id, note)` |
| Confirm someone | `Confirm(id, who, day)` |
| Confirm everyone | `ConfirmAll(id)` |
| Dispute a check-in | `Dispute(id, who, day, reason)` |
| Decline or leave | `Leave(id)` |
| Pick your name | `SetName(name)` |

`friends` are wallet addresses with commas between them. `day` is `today` or `yesterday`.

### Use it in your own app

Open a club only to people with a 30-day streak, for example:

```go
import "gno.land/r/g154mfsjc2807v78heydp5844xl2jxx9t5muz6n6/dontbreakit/v2"

if !dontbreakit.HasBadge(who, "one-month") {
	panic("come back after 30 days")
}
```

| Function | Returns |
|---|---|
| `HasBadge(who, badge)` | Whether someone has a badge |
| `BadgesOf(who)` | All of their badges |
| `BestStreakOf(who)` | Their longest streak |
| `StreakOf(id)` | A circle's streak right now |
| `FinalStreakOf(id)` | Its streak without the days that can still change |
| `IsMember(id, who)` | Whether someone is in a circle |

Badges are `first-day`, `one-week`, `one-month`, `hundred`, `one-year`,
`comeback`, `big-circle` and `challenger`.

## Good to know

- People who agree to cheat together still can, and one person can own several
  wallets. That is why there are no prizes.
- Everything on a blockchain is public, so keep private things out of your notes.

## License

[MIT](LICENSE)
