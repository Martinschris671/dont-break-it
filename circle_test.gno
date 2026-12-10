package dontbreakit

import (
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

var (
	alice = testutils.TestAddress("alice")
	bob   = testutils.TestAddress("bob")
	carol = testutils.TestAddress("carol")
	dave  = testutils.TestAddress("dave")
	eve   = testutils.TestAddress("eve")
)

// noon is the middle of a day, when grace time is over.
func noon(day int64) moment { return moment{day, 12 * 3600} }

// night is one hour after midnight.
func night(day int64) moment { return moment{day, 3600} }

// group makes a circle that starts on day 100.
func group(rules Rules, people ...address) *Circle {
	c := &Circle{Founder: people[0], Rules: rules, Status: Forming, Members: []member{{Who: people[0]}}}
	for _, who := range people[1:] {
		c.invite(people[0], who)
	}
	for _, who := range people[1:] {
		c.join(who, noon(99))
	}
	// Later joiners start a day after the first two, so everyone counts from day 100.
	c.Yesterday, c.Today = day{Num: 99}, day{Num: 100}
	for i := range c.Members {
		c.Members[i].Since = 100
	}
	return c
}

// come checks people in and has everyone confirm them.
func come(c *Circle, d int64, people ...address) {
	for _, who := range people {
		c.checkIn(who, "done", noon(d))
	}
	for _, m := range c.Members {
		if len(c.unjudged(m.Who)) > 0 {
			c.confirmAll(m.Who, noon(d))
		}
	}
}

func streak(c *Circle, t moment) int {
	s := c.standing(t)
	return s.Streak
}

func TestADayNeedsCheckInsAndConfirmations(t *testing.T) {
	c := group(Rules{}, alice, bob)
	c.checkIn(alice, "ran", noon(100))
	c.checkIn(bob, "ran", noon(100))
	uassert.Equal(t, 0, streak(c, noon(100)))
	c.confirm(alice, bob, "today", noon(100))
	uassert.Equal(t, 0, streak(c, noon(100)))
	c.confirm(bob, alice, "today", noon(100))
	uassert.Equal(t, 1, streak(c, noon(100)))
}

func TestOneConfirmationIsEnoughInABigCircle(t *testing.T) {
	c := group(Rules{}, alice, bob, carol)
	for _, who := range []address{alice, bob, carol} {
		c.checkIn(who, "done", noon(100))
	}
	c.confirmAll(alice, noon(100))
	uassert.Equal(t, 0, streak(c, noon(100))) // alice herself is not confirmed
	c.confirm(bob, alice, "today", noon(100))
	uassert.Equal(t, 1, streak(c, noon(100)))
}

func TestStrictCirclesNeedEveryone(t *testing.T) {
	c := group(Rules{}, alice, bob, carol)
	come(c, 100, alice, bob, carol)
	come(c, 101, alice, bob)
	uassert.Equal(t, 1, streak(c, noon(101)))
	now := c.standing(noon(102))
	uassert.Equal(t, 0, now.Streak)
	uassert.Equal(t, 1, now.Best)
	uassert.Equal(t, 1, len(now.Log))
	uassert.Equal(t, 1, now.Log[0].Lost)
	uassert.Equal(t, 1, len(now.Log[0].Faults))
	uassert.Equal(t, carol, now.Log[0].Faults[0].Who)
	uassert.Equal(t, absent, now.Log[0].Faults[0].Why)
}

func TestRelaxedCirclesForgiveSomePeople(t *testing.T) {
	c := group(Rules{Misses: 1}, alice, bob, carol, dave)
	come(c, 100, alice, bob, carol)
	uassert.Equal(t, 1, streak(c, noon(100)))
	come(c, 101, alice, bob)
	uassert.Equal(t, 0, streak(c, noon(102)))
}

func TestTwoPeopleAlwaysNeedBoth(t *testing.T) {
	c := group(Rules{Misses: 3}, alice, bob)
	come(c, 100, alice)
	uassert.Equal(t, 0, streak(c, noon(100)))
	uassert.Equal(t, 2, c.needed(2))
	uassert.Equal(t, 2, c.needed(4))
	uassert.Equal(t, 5, c.needed(8))
}

func TestGraceTimeSavesYesterday(t *testing.T) {
	c := group(Rules{Grace: 3}, alice, bob)
	come(c, 100, alice, bob)
	come(c, 101, alice)
	uassert.Equal(t, int64(101), c.checkIn(bob, "late", night(102)))
	c.confirm(alice, bob, "yesterday", night(102))
	uassert.Equal(t, 2, streak(c, night(102)))
	// The next check-in of the same night counts for the new day.
	uassert.Equal(t, int64(102), c.checkIn(bob, "early", night(102)))
}

func TestGraceTimeEnds(t *testing.T) {
	c := group(Rules{Grace: 3}, alice, bob)
	come(c, 100, alice, bob)
	come(c, 101, alice)
	uassert.Equal(t, 1, streak(c, night(102))) // can still be saved
	uassert.Equal(t, 0, streak(c, noon(102)))  // too late
	uassert.Equal(t, int64(102), c.checkIn(bob, "late", noon(102)))
}

func TestWithoutGraceMidnightIsFinal(t *testing.T) {
	c := group(Rules{}, alice, bob)
	come(c, 100, alice, bob)
	come(c, 101, alice)
	uassert.Equal(t, int64(102), c.checkIn(bob, "late", moment{102, 0}))
}

func TestConfirmingTheNextDayStillCounts(t *testing.T) {
	c := group(Rules{}, alice, bob)
	come(c, 100, alice, bob)
	c.checkIn(alice, "done", noon(101))
	c.checkIn(bob, "done", noon(101))
	c.confirm(alice, bob, "yesterday", noon(102))
	c.confirm(bob, alice, "yesterday", noon(102))
	uassert.Equal(t, 2, streak(c, noon(102)))
}

func TestNeverConfirmingBreaksIt(t *testing.T) {
	c := group(Rules{}, alice, bob)
	come(c, 100, alice, bob)
	c.checkIn(alice, "done", noon(101))
	c.checkIn(bob, "done", noon(101))
	uassert.Equal(t, 1, streak(c, noon(102)))
	now := c.standing(noon(103))
	uassert.Equal(t, 0, now.Streak)
	uassert.Equal(t, pending, now.Log[0].Faults[0].Why)
}

func TestADisputeTakesADayBack(t *testing.T) {
	c := group(Rules{}, alice, bob)
	come(c, 100, alice, bob)
	uassert.Equal(t, 1, streak(c, noon(100)))
	c.dispute(alice, bob, "yesterday", "that was last week", noon(101))
	uassert.Equal(t, 0, streak(c, noon(101)))
	c.confirm(alice, bob, "yesterday", noon(101)) // alice takes it back
	uassert.Equal(t, 1, streak(c, noon(101)))
}

func TestConfirmingTodayKeepsADisputeOfYesterday(t *testing.T) {
	c := group(Rules{}, alice, bob)
	come(c, 100, alice, bob)
	c.dispute(alice, bob, "yesterday", "no", noon(101))
	c.Today.Marks = append(c.Today.Marks, mark{Who: bob, Note: "done"})
	c.confirm(alice, bob, "today", noon(101))
	uassert.Equal(t, disputed, c.Yesterday.stateOf(bob))
}

func TestADisputedDayCanBeRedoneUntilTheNextDayEnds(t *testing.T) {
	c := group(Rules{}, alice, bob)
	come(c, 100, alice, bob)
	c.dispute(alice, bob, "yesterday", "no proof", noon(101))
	uassert.Equal(t, int64(100), c.checkIn(bob, "here it is", noon(101))) // no grace time needed
	uassert.Equal(t, int64(101), c.checkIn(bob, "and today", noon(101)))
	c.confirm(alice, bob, "yesterday", noon(101))
	uassert.Equal(t, 1, streak(c, noon(101)))
}

func TestADisputedCheckInCanBeRedone(t *testing.T) {
	c := group(Rules{}, alice, bob)
	c.checkIn(alice, "done", noon(100))
	c.confirm(bob, alice, "today", noon(100))
	c.checkIn(bob, "trust me", noon(100))
	c.dispute(alice, bob, "today", "no proof", noon(100))
	uassert.Equal(t, disputed, c.Today.stateOf(bob))
	c.checkIn(bob, "photo in our chat", noon(100))
	uassert.Equal(t, pending, c.Today.stateOf(bob))
	c.confirm(alice, bob, "today", noon(100))
	uassert.Equal(t, 1, streak(c, noon(100)))
}

func TestTheMajorityDecides(t *testing.T) {
	c := group(Rules{}, alice, bob, carol, dave)
	c.checkIn(alice, "done", noon(100))
	c.confirm(bob, alice, "today", noon(100))
	c.dispute(carol, alice, "today", "no", noon(100))
	uassert.Equal(t, disputed, c.Today.stateOf(alice)) // a tie is not enough
	c.confirm(dave, alice, "today", noon(100))
	uassert.Equal(t, confirmed, c.Today.stateOf(alice))
	c.confirm(dave, alice, "today", noon(100)) // voting twice changes nothing
	uassert.Equal(t, 3, len(c.Today.markOf(alice).Votes))
}

func TestAnOldBreakDoesNotEatTodaysWin(t *testing.T) {
	c := group(Rules{}, alice, bob)
	come(c, 100, alice, bob)
	come(c, 101, alice)
	come(c, 102, alice, bob)
	uassert.Equal(t, 1, streak(c, noon(102)))
	uassert.Equal(t, 1, streak(c, noon(103)))
}

func TestAShieldSavesOneDay(t *testing.T) {
	c := group(Rules{}, alice, bob)
	for d := int64(100); d < 107; d++ {
		come(c, d, alice, bob)
	}
	come(c, 108, alice, bob) // nobody came on day 107
	now := c.standing(noon(108))
	uassert.Equal(t, 8, now.Streak)
	uassert.Equal(t, 0, now.Shields)
	uassert.True(t, now.Log[0].Shielded)
}

func TestOneShieldCannotSaveTwoDays(t *testing.T) {
	c := group(Rules{}, alice, bob)
	for d := int64(100); d < 107; d++ {
		come(c, d, alice, bob)
	}
	uassert.Equal(t, 0, streak(c, noon(109)))
}

func TestShieldsStopAtTwo(t *testing.T) {
	c := group(Rules{}, alice, bob)
	for d := int64(100); d < 128; d++ {
		come(c, d, alice, bob)
	}
	now := c.standing(noon(127))
	uassert.Equal(t, 28, now.Streak)
	uassert.Equal(t, 2, now.Shields)
}

func TestALongAbsenceBreaksOnce(t *testing.T) {
	c := group(Rules{}, alice, bob)
	come(c, 100, alice, bob)
	now := c.standing(noon(5000))
	uassert.Equal(t, 0, now.Streak)
	uassert.Equal(t, 1, now.Breaks)
	uassert.Equal(t, 1, len(now.Log))
	uassert.Equal(t, int64(5000), now.Today.Num)
}

func TestLookingDoesNotChangeTheCircle(t *testing.T) {
	c := group(Rules{}, alice, bob)
	come(c, 100, alice, bob)
	c.standing(noon(500))
	uassert.Equal(t, int64(100), c.Today.Num)
	uassert.Equal(t, 0, len(c.Log))
	uassert.Equal(t, 1, streak(c, noon(100)))
}

func TestEveryoneWhoJoinsOnTheFirstDayCounts(t *testing.T) {
	c := group(Rules{}, alice, bob)
	c.invite(alice, carol)
	c.join(carol, noon(100))
	come(c, 100, alice, bob)
	uassert.Equal(t, 0, streak(c, noon(100)))
	come(c, 100, carol)
	uassert.Equal(t, 1, streak(c, noon(100)))
}

func TestLateJoinersStartTomorrow(cur realm, t *testing.T) {
	c := group(Rules{}, alice, bob)
	come(c, 100, alice, bob)
	c.invite(alice, carol)
	c.join(carol, noon(101))
	uassert.PanicsWithMessage(t, cur, "you joined today, so your first day is tomorrow", func() { c.checkIn(carol, "hi", noon(101)) })
	come(c, 101, alice, bob)
	uassert.Equal(t, 2, streak(c, noon(101)))
	come(c, 102, alice, bob)
	uassert.Equal(t, 2, streak(c, noon(102))) // now carol is needed
	come(c, 102, carol)
	uassert.Equal(t, 3, streak(c, noon(102)))
}

func TestLeavingKeepsTheCircleGoing(t *testing.T) {
	c := group(Rules{}, alice, bob, carol)
	come(c, 100, alice, bob, carol)
	c.leave(alice, noon(101))
	uassert.Equal(t, Active, c.Status)
	uassert.Equal(t, bob, c.Founder)
	come(c, 101, bob, carol)
	uassert.Equal(t, 2, streak(c, noon(101)))
	c.leave(bob, noon(101))
	uassert.Equal(t, Ended, c.Status)
	uassert.Equal(t, 2, c.Best)
}

func TestCircleSize(cur realm, t *testing.T) {
	c := &Circle{Founder: alice, Status: Forming, Members: []member{{Who: alice}}}
	for _, name := range []string{"f1", "f2", "f3", "f4", "f5", "f6", "f7"} {
		c.invite(alice, testutils.TestAddress(name))
	}
	uassert.PanicsWithMessage(t, cur, "a circle holds 8 people at most", func() { c.invite(alice, bob) })
}

func TestTheRulesAreEnforced(cur realm, t *testing.T) {
	c := group(Rules{}, alice, bob)
	day := noon(100)
	uassert.PanicsWithMessage(t, cur, "there is nothing left for you to confirm", func() { c.confirmAll(alice, day) })
	uassert.PanicsWithMessage(t, cur, "there is no check-in on that day", func() { c.confirm(alice, bob, "today", day) })
	uassert.PanicsWithMessage(t, cur, "there is no check-in on that day", func() { c.dispute(alice, bob, "today", "no", day) })
	c.checkIn(alice, "done", day)
	uassert.PanicsWithMessage(t, cur, "you already checked in today", func() { c.checkIn(alice, "again", day) })
	uassert.PanicsWithMessage(t, cur, "you cannot vote on your own check-in", func() { c.confirm(alice, alice, "today", day) })
	uassert.PanicsWithMessage(t, cur, "you cannot vote on your own check-in", func() { c.dispute(alice, alice, "today", "no", day) })
	uassert.PanicsWithMessage(t, cur, "the day must be today or yesterday", func() { c.dispute(bob, alice, "monday", "no", day) })
	uassert.PanicsWithMessage(t, cur, "you are not in this circle", func() { c.confirm(eve, alice, "today", day) })
	uassert.PanicsWithMessage(t, cur, "you are not in this circle", func() { c.leave(eve, day) })
	uassert.PanicsWithMessage(t, cur, "only the founder can invite people", func() { c.invite(bob, eve) })
	uassert.PanicsWithMessage(t, cur, "that person is already in the circle", func() { c.invite(alice, bob) })
	c.leave(bob, day)
	uassert.PanicsWithMessage(t, cur, "this circle is not active", func() { c.checkIn(alice, "done", day) })
	uassert.PanicsWithMessage(t, cur, "this circle has ended", func() { c.leave(alice, day) })
}
