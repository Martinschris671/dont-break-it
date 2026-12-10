package dontbreakit

import (
	"strconv"
	"strings"
	"testing"

	"gno.land/p/nt/uassert/v0"
)

func has(t *testing.T, page, text string) {
	t.Helper()
	uassert.True(t, strings.Contains(page, text), "page should contain: "+text)
}

func list(people ...address) string {
	out := ""
	for _, who := range people {
		out += ", " + who.String()
	}
	return out
}

func page(id int) string { return Render("c/" + strconv.Itoa(id)) }

func TestAFamilyBuildsAStreak(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewCircle(cross(cur), "Read 10 pages", list(bob, carol), "+1", 3, 0)
	has(t, page(id), "The streak begins when someone joins")
	has(t, page(id), "UTC+1")
	has(t, Render("u/"+bob.String()), "answer the invite")

	testing.SetRealm(testing.NewUserRealm(bob))
	Join(cross(cur), id)
	has(t, Render("u/"+bob.String()), "check in today")
	CheckIn(cross(cur), id, "Chapter 3")
	has(t, page(id), "Chapter 3")
	has(t, page(id), "Needs confirming")

	testing.SetRealm(testing.NewUserRealm(alice))
	has(t, Render("u/"+alice.String()), "check in today, confirm 1 check-in")
	CheckIn(cross(cur), id, "Pages 1 to 10")
	ConfirmAll(cross(cur), id)
	uassert.Equal(t, 0, StreakOf(id))

	testing.SetRealm(testing.NewUserRealm(bob))
	Confirm(cross(cur), id, alice, "today")
	uassert.Equal(t, 1, StreakOf(id))
	uassert.Equal(t, 0, FinalStreakOf(id))
	has(t, page(id), "1 day together")
	has(t, page(id), "Today counts")
	has(t, Render("u/"+bob.String()), "Done for today")

	Dispute(cross(cur), id, alice, "today", "Wrong book")
	uassert.Equal(t, 0, StreakOf(id))
	has(t, page(id), "Wrong book")

	testing.SetRealm(testing.NewUserRealm(carol))
	Join(cross(cur), id)
	has(t, Render("u/"+carol.String()), "check in today")
	has(t, page(id), "founder")
}

func TestCirclesAreProtected(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	fail := func(msg string, f func()) {
		t.Helper()
		uassert.AbortsWithMessage(t, cur, msg, f)
	}
	fail("that is not a valid wallet address: g1nope", func() { NewCircle(cross(cur), "Gym", "g1nope", "0", 0, 0) })
	fail("that person is already in the circle", func() { NewCircle(cross(cur), "Gym", alice.String(), "0", 0, 0) })
	fail("that person is already in the circle", func() { NewCircle(cross(cur), "Gym", list(bob, bob), "0", 0, 0) })
	fail("the habit must be 1 to 60 characters", func() { NewCircle(cross(cur), "  ", list(bob), "0", 0, 0) })
	fail("the habit must be 1 to 60 characters", func() { NewCircle(cross(cur), strings.Repeat("x", 61), list(bob), "0", 0, 0) })

	id := NewCircle(cross(cur), "Gym", list(bob), "0", 0, 0)
	fail("this circle is not active", func() { CheckIn(cross(cur), id, "early") })
	fail("no such circle", func() { Join(cross(cur), 9999) })
	testing.SetRealm(testing.NewUserRealm(eve))
	fail("you have no open invite to this circle", func() { Join(cross(cur), id) })
	fail("only the founder can invite people", func() { Invite(cross(cur), id, carol) })
	testing.SetRealm(testing.NewUserRealm(bob))
	Join(cross(cur), id)
	fail("you have no open invite to this circle", func() { Join(cross(cur), id) })
	fail("the note must be 1 to 140 characters", func() { CheckIn(cross(cur), id, "") })
	testing.SetRealm(testing.NewUserRealm(eve))
	for _, f := range []func(){
		func() { CheckIn(cross(cur), id, "hi") },
		func() { ConfirmAll(cross(cur), id) },
		func() { Confirm(cross(cur), id, bob, "today") },
		func() { Dispute(cross(cur), id, bob, "today", "no") },
		func() { Leave(cross(cur), id) },
	} {
		fail("you are not in this circle", f)
	}
	uassert.False(t, IsMember(id, eve))
	uassert.True(t, IsMember(id, bob))
}

func TestDecliningAnInvite(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewCircle(cross(cur), "Swim", list(dave), "0", 0, 0)
	testing.SetRealm(testing.NewUserRealm(dave))
	has(t, Render("u/"+dave.String()), "Swim")
	Leave(cross(cur), id)
	uassert.False(t, strings.Contains(Render("u/"+dave.String()), "Swim"))
	uassert.Equal(t, Forming, mustGet(id).Status)
	testing.SetRealm(testing.NewUserRealm(alice))
	Invite(cross(cur), id, dave) // a second chance
	has(t, Render("u/"+dave.String()), "Swim")
	Leave(cross(cur), id)
	uassert.Equal(t, Ended, mustGet(id).Status)
	has(t, page(id), "This circle has ended")
}

func TestOtherRealmsCannotActForYou(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/someone/else"))
	uassert.AbortsWithMessage(t, cur, "call this directly from your wallet", func() { NewCircle(cross(cur), "Gym", list(bob), "0", 0, 0) })
}

func TestTheChainClockBreaksStreaks(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewCircle(cross(cur), "Stretch", list(bob), "0", 0, 0)
	testing.SetRealm(testing.NewUserRealm(bob))
	Join(cross(cur), id)
	mustGet(id).Streak = 3
	const day = 17280 // blocks
	testing.SkipHeights(day)
	uassert.Equal(t, 0, StreakOf(id))
	uassert.Equal(t, 3, FinalStreakOf(id))
	has(t, page(id), "The streak of 3 days ended")
	has(t, page(id), "did not check in")
	testing.SkipHeights(day)
	uassert.Equal(t, 0, FinalStreakOf(id))
	testing.SkipHeights(5 * day)
	has(t, page(id), "The streak of 3 days ended")
}

func TestUserTextIsEscaped(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewCircle(cross(cur), "[x](javascript:alert(1)) <b>", list(bob), "0", 0, 0)
	testing.SetRealm(testing.NewUserRealm(bob))
	Join(cross(cur), id)
	CheckIn(cross(cur), id, "a <gno-form exec=1> [y](javascript:alert(2))")
	testing.SetRealm(testing.NewUserRealm(alice))
	Dispute(cross(cur), id, bob, "today", "c <gno-form exec=2> [z](javascript:alert(3))")
	for _, p := range []string{Render(""), Render("u/" + bob.String()), page(id)} {
		uassert.False(t, strings.Contains(p, "](javascript"))
		uassert.False(t, strings.Contains(p, "a <gno-form"))
		uassert.False(t, strings.Contains(p, "c <gno-form"))
	}
}

func TestPages(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewCircle(cross(cur), "Draw", list(bob), "0", 0, 1)
	has(t, page(id), "all but 1 are confirmed")
	has(t, page(id), "**Grace time:** none")
	has(t, Render("new"), `exec="NewCircle"`)
	has(t, Render("find"), `path="find"`)
	uassert.Equal(t, Render("u/"+eve.String()), Render("find?address="+eve.String()))
	has(t, Render("u/<b>"), "not a valid wallet address")
	link := "c/" + strconv.Itoa(id) + "/dispute/"
	has(t, Render(link+"today/"+alice.String()), `exec="Dispute"`)
	for _, p := range []string{"c/999", "c/-1", "c/", "c/x", "nope", link + "today/" + eve.String(), link + "monday/" + alice.String(), link} {
		has(t, Render(p), "Page not found")
	}
}

func TestEveryCircleSizeHasAPicture(t *testing.T) {
	for n := 2; n <= maxMembers; n++ {
		c := group(Rules{}, alice, bob)
		for len(c.Members) < n {
			c.Members = append(c.Members, member{Who: carol, Since: 100})
		}
		has(t, streakCard(*c, *c), "0 days together")
	}
}
