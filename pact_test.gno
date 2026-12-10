package dontbreakit

import (
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

func newActive(day int64) *Pact {
	p := &Pact{A: testutils.TestAddress("alice"), B: testutils.TestAddress("bob")}
	p.start(day)
	return p
}

// full plays one complete day: both check in and confirm each other.
func full(p *Pact, day int64) {
	p.checkIn(p.A, "did it", day)
	p.checkIn(p.B, "did it", day)
	p.confirm(p.A, day)
	p.confirm(p.B, day)
}

// fullDays plays complete days from first to last.
func fullDays(p *Pact, first, last int64) {
	for d := first; d <= last; d++ {
		full(p, d)
	}
}

func TestADayNeedsBothCheckInsAndBothConfirmations(t *testing.T) {
	p := newActive(100)
	p.checkIn(p.A, "ran 5k", 100)
	p.checkIn(p.B, "ran 3k", 100)
	uassert.Equal(t, 0, p.Streak)
	uassert.False(t, p.confirm(p.A, 100))
	uassert.Equal(t, 0, p.Streak)
	uassert.True(t, p.confirm(p.B, 100))
	uassert.Equal(t, 1, p.Streak)
}

func TestConfirmingFirstAlsoWorks(t *testing.T) {
	p := newActive(100)
	p.checkIn(p.A, "done", 100)
	p.confirm(p.B, 100)
	p.checkIn(p.B, "done", 100)
	uassert.True(t, p.confirm(p.A, 100))
}

func TestMissingACheckInBreaksItForBoth(t *testing.T) {
	p := newActive(100)
	full(p, 100)
	p.checkIn(p.A, "done", 101) // bob forgets day 101
	now := p.asOf(102)
	uassert.Equal(t, 0, now.Streak)
	uassert.Equal(t, 1, now.LostStreak)
	uassert.Equal(t, 1, now.Best)
	uassert.Equal(t, "b", now.BrokenBy)
}

func TestConfirmingTheNextDayStillCounts(t *testing.T) {
	p := newActive(100)
	full(p, 100)
	p.checkIn(p.A, "done", 101)
	p.checkIn(p.B, "done", 101)
	p.confirm(p.A, 102)
	uassert.True(t, p.confirm(p.B, 102))
	uassert.Equal(t, 2, p.Streak)
}

func TestNeverConfirmingBreaksIt(t *testing.T) {
	p := newActive(100)
	full(p, 100)
	p.checkIn(p.A, "done", 101)
	p.checkIn(p.B, "done", 101)
	p.confirm(p.A, 101) // bob never confirms alice
	uassert.Equal(t, 1, p.asOf(102).Streak)
	now := p.asOf(103)
	uassert.Equal(t, 0, now.Streak)
	uassert.Equal(t, "b", now.BrokenBy)
}

func TestConfirmCoversYesterdayAndToday(t *testing.T) {
	p := newActive(100)
	for d := int64(100); d <= 101; d++ {
		p.checkIn(p.A, "done", d)
		p.checkIn(p.B, "done", d)
	}
	p.confirm(p.A, 101)
	p.confirm(p.B, 101)
	uassert.Equal(t, 2, p.Streak)
}

func TestLateConfirmationStartsANewStreakAfterABreak(t *testing.T) {
	p := newActive(100)
	full(p, 100)
	p.checkIn(p.A, "done", 102) // nobody came on day 101
	uassert.Equal(t, 0, p.Streak)
	p.checkIn(p.B, "done", 102)
	p.confirm(p.A, 103)
	p.confirm(p.B, 103)
	uassert.Equal(t, 1, p.Streak)
}

func TestShieldCoversOneMissedDay(t *testing.T) {
	p := newActive(100)
	fullDays(p, 100, 106)
	uassert.Equal(t, 7, p.Streak)
	uassert.Equal(t, 1, p.Shields)
	full(p, 108) // nobody came on day 107
	uassert.Equal(t, 8, p.Streak)
	uassert.Equal(t, 0, p.Shields)
}

func TestOneShieldCannotCoverTwoDays(t *testing.T) {
	p := newActive(100)
	fullDays(p, 100, 106)
	now := p.asOf(109)
	uassert.Equal(t, 0, now.Streak)
	uassert.Equal(t, 0, now.Shields)
	uassert.Equal(t, "both", now.BrokenBy)
}

func TestShieldsStopAtTwo(t *testing.T) {
	p := newActive(100)
	fullDays(p, 100, 127)
	uassert.Equal(t, 28, p.Streak)
	uassert.Equal(t, 2, p.Shields)
}

func TestALongAbsenceBreaksOnce(t *testing.T) {
	p := newActive(100)
	fullDays(p, 100, 102)
	now := p.asOf(5000)
	uassert.Equal(t, 1, now.Breaks)
	uassert.Equal(t, 3, now.LostStreak)
}

func TestViewingDoesNotChangeThePact(t *testing.T) {
	p := newActive(100)
	full(p, 100)
	p.asOf(150)
	uassert.Equal(t, 1, p.Streak)
	uassert.True(t, p.Today.Num == 100)
}

func TestTheRulesAreEnforced(cur realm, t *testing.T) {
	p := newActive(100)
	eve := testutils.TestAddress("eve")
	p.checkIn(p.A, "done", 100)
	uassert.PanicsWithMessage(t, cur, "you already checked in today", func() { p.checkIn(p.A, "again", 100) })
	uassert.PanicsWithMessage(t, cur, "your friend has nothing for you to confirm", func() { p.confirm(p.A, 100) })
	p.confirm(p.B, 100)
	uassert.PanicsWithMessage(t, cur, "your friend has nothing for you to confirm", func() { p.confirm(p.B, 100) })
	uassert.PanicsWithMessage(t, cur, "you are not part of this pact", func() { p.confirm(eve, 100) })
	uassert.PanicsWithMessage(t, cur, "you are not part of this pact", func() { p.leave(eve) })
	p.leave(p.B)
	uassert.PanicsWithMessage(t, cur, "this pact is not active", func() { p.checkIn(p.B, "done", 100) })
	uassert.PanicsWithMessage(t, cur, "this pact has already ended", func() { p.leave(p.A) })
}
