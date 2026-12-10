package dontbreakit

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

var (
	alice = testutils.TestAddress("alice")
	bob   = testutils.TestAddress("bob")
	eve   = testutils.TestAddress("eve")
)

func has(t *testing.T, page, text string) {
	t.Helper()
	uassert.True(t, strings.Contains(page, text), "page should contain: "+text)
}

func TestTwoFriendsBuildAStreak(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewPact(cross(cur), bob, "Read 10 pages")
	page := "p/1"
	has(t, Render(page), "invited")
	has(t, Render("u/"+bob.String()), "Answer the invite")

	testing.SetRealm(testing.NewUserRealm(bob))
	Accept(cross(cur), id)
	has(t, Render("u/"+bob.String()), "Check in today")
	CheckIn(cross(cur), id, "Chapter 3")
	has(t, Render(page), "Chapter 3")
	has(t, Render(page), "Needs confirming")

	testing.SetRealm(testing.NewUserRealm(alice))
	has(t, Render("u/"+alice.String()), "Check in and confirm your friend")
	CheckIn(cross(cur), id, "Pages 1 to 10")
	uassert.Equal(t, 0, Confirm(cross(cur), id))

	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.Equal(t, 1, Confirm(cross(cur), id))
	uassert.Equal(t, 1, StreakOf(id))
	has(t, Render(page), "1 day together")
	has(t, Render(page), "Today counts")
	has(t, Render("u/"+bob.String()), "Done for today")
	has(t, Render(""), "Longest streaks")
}

func TestInvitesAreProtected(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "a pact needs two different people", func() { NewPact(cross(cur), alice, "Gym") })
	uassert.AbortsWithMessage(t, cur, "that friend address is not valid", func() { NewPact(cross(cur), address("g1nope"), "Gym") })
	uassert.AbortsWithMessage(t, cur, "the habit must be 1 to 60 characters", func() { NewPact(cross(cur), bob, "   ") })
	uassert.AbortsWithMessage(t, cur, "the habit must be 1 to 60 characters", func() { NewPact(cross(cur), bob, strings.Repeat("x", 61)) })

	id := NewPact(cross(cur), bob, "Gym")
	uassert.AbortsWithMessage(t, cur, "this invite is not for you", func() { Accept(cross(cur), id) })
	uassert.AbortsWithMessage(t, cur, "this pact is not active", func() { CheckIn(cross(cur), id, "early") })
	uassert.AbortsWithMessage(t, cur, "no such pact", func() { Confirm(cross(cur), 9999) })
}

func TestDecliningAnInvite(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewPact(cross(cur), bob, "Swim")
	testing.SetRealm(testing.NewUserRealm(bob))
	Leave(cross(cur), id)
	uassert.Equal(t, Ended, mustGet(id).Status)
	uassert.AbortsWithMessage(t, cur, "this invite was already answered", func() { Accept(cross(cur), id) })
}

func TestStrangersAreKeptOut(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewPact(cross(cur), bob, "Gym")
	testing.SetRealm(testing.NewUserRealm(bob))
	Accept(cross(cur), id)

	testing.SetRealm(testing.NewUserRealm(eve))
	no := "you are not part of this pact"
	uassert.AbortsWithMessage(t, cur, no, func() { CheckIn(cross(cur), id, "hi") })
	uassert.AbortsWithMessage(t, cur, no, func() { Confirm(cross(cur), id) })
	uassert.AbortsWithMessage(t, cur, no, func() { Leave(cross(cur), id) })
	uassert.False(t, IsPartner(id, eve))
	uassert.True(t, IsPartner(id, bob))
}

func TestOtherRealmsCannotActForYou(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/someone/else"))
	uassert.AbortsWithMessage(t, cur, "call this directly from your wallet", func() { NewPact(cross(cur), bob, "Gym") })
}

func TestTheChainClockBreaksStreaks(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewPact(cross(cur), bob, "Stretch")
	testing.SetRealm(testing.NewUserRealm(bob))
	Accept(cross(cur), id)
	mustGet(id).Streak = 3
	testing.SkipHeights(17280) // one day
	uassert.Equal(t, 0, StreakOf(id))
	has(t, Render(""), "Stretch")
}

func TestUserTextIsEscaped(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewPact(cross(cur), bob, "[x](javascript:alert(1)) <b>")
	testing.SetRealm(testing.NewUserRealm(bob))
	Accept(cross(cur), id)
	CheckIn(cross(cur), id, "a | b <gno-form exec=\"Leave\">")
	for _, page := range []string{Render(""), Render("u/" + bob.String()), Render("p/" + key(id))} {
		uassert.False(t, strings.Contains(page, "[x](javascript"))
		uassert.False(t, strings.Contains(page, "b <gno-form"))
	}
}

func TestPages(t *testing.T) {
	has(t, Render("new"), `exec="NewPact"`)
	has(t, Render("find"), `path="find"`)
	uassert.Equal(t, Render("u/"+eve.String()), Render("find?address="+eve.String()))
	has(t, Render("u/<b>"), "not a valid wallet address")
	has(t, Render("p/999"), "Page not found")
	has(t, Render("p/-1"), "Page not found")
	has(t, Render("nope"), "Page not found")
}

func TestLongestStreaksComeFirst(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	for _, streak := range []int{20, 50, 30} {
		p := mustGet(NewPact(cross(cur), bob, "Run"))
		p.start(today())
		p.Streak = streak
	}
	top := longest()
	uassert.Equal(t, 50, top[0].Streak)
	uassert.Equal(t, 30, top[1].Streak)
	uassert.Equal(t, 20, top[2].Streak)
}

// Plays a pact into every state a page can show.
func TestEveryPactPage(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewPact(cross(cur), bob, "Draw")
	p := mustGet(id)
	page := "p/" + key(id)
	p.start(today())
	fullDays(p, today(), today())
	p.checkIn(alice, "a cat", today()+1)
	p.checkIn(bob, "a dog", today()+1)
	testing.SkipHeights(17280 * 2)
	has(t, Render(page), "Yesterday is not confirmed yet")
	has(t, Render(page), "a cat")
	testing.SkipHeights(17280)
	has(t, Render(page), "The last streak ended at 1 day. Both of you missed a day")
	testing.SetRealm(testing.NewUserRealm(bob))
	Leave(cross(cur), id)
	has(t, Render(page), "This pact has ended")
	if strings.Contains(Render("u/"+bob.String()), "ended. Ended") {
		t.Error("repeated status")
	}
}
