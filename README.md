# Don't Break It

**One habit. Two people. One streak.**

Pick a habit and invite a friend. Every day you both check in and confirm each
other. If either of you misses a day, you both lose the streak.

It is a [Gno](https://docs.gno.land) realm on gno.land, built for the Gnome
Tavern Hackathon. The pages, pictures and data are all on chain, so there is no
server. The realm has no owner, so nobody can edit a streak.

**[Open the live app](https://onyx.testnets.gno.land/r/g154mfsjc2807v78heydp5844xl2jxx9t5muz6n6/dontbreakit)** on the Onyx testnet.

## How it works

| You want to | Call | Rules |
|---|---|---|
| Invite a friend | `NewPact(friend, habit)` | Habit: 1 to 60 characters |
| Accept an invite | `Accept(id)` | Only the invited friend |
| Check in | `CheckIn(id, note)` | Once a day each. Note: 1 to 140 characters |
| Confirm your friend | `Confirm(id)` | Until the end of the next day |
| Decline or leave | `Leave(id)` | Either partner, at any time |

- A day counts once both partners have checked in and confirmed each other.
- Days end at midnight UTC.
- Seven days together earns a shield, up to two. A shield saves one missed day.

You need a wallet such as [Adena](https://adena.app). The buttons in the app open it.

## Use it from another realm

```go
import "gno.land/r/g154mfsjc2807v78heydp5844xl2jxx9t5muz6n6/dontbreakit"

dontbreakit.StreakOf(id)       // the streak today
dontbreakit.IsPartner(id, who) // is this person in the pact?
```

It also emits `PactCreated`, `PactStarted`, `CheckedIn`, `Confirmed`,
`StreakGrew` and `PactEnded`.

## Run it yourself

With the [Gno tools](https://docs.gno.land) installed:

```sh
gno test .   # run the tests
gnodev .     # open the app on http://localhost:8888
```

| File | What it does |
|---|---|
| `pact.gno` | The streak rules, with no clock or wallet inside |
| `dontbreakit.gno` | What people and other realms can call |
| `render.gno` | The pages |
| `art.gno` | The pictures, drawn as SVG on chain |
| `*_test.gno` | The tests |

## Limits

- A confirmation is your friend's word. Two friends who agree to cheat can.
- Everything is public, notes included.
- Lists show the newest 20 pacts, and the leaderboard looks at the newest 100.

## License

[MIT](LICENSE)
