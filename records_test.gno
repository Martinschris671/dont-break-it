package dontbreakit

import (
	"strconv"
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

// Day 102 is a Monday: week 15, the perfect week. Then come full house and early birds.
const monday = 102

// days checks people in on every day from first to last.
func days(c *Circle, first, last int64, who ...address) {
	for d := first; d <= last; d++ {
		come(c, d, who...)
	}
}

// closed returns a copy of a circle once all its days are closed.
func closed(c *Circle) *Circle {
	s := c.asOf(noon(c.Today.Num + 2))
	return &s
}

// earn puts a circle's credits on a record and lists its badges.
func earn(c *Circle, who address) string {
	var p Person
	for _, cr := range closed(c).Credits {
		if cr.Who == who {
			p.add(cr, 1)
		}
	}
	out := strconv.Itoa(p.Days) + " " + strconv.Itoa(p.Best)
	for _, e := range p.Badges {
		out += " " + e.ID
	}
	return out
}

func TestOnlyClosedDaysGoOnRecord(t *testing.T) {
	c := group(Rules{}, alice, bob)
	come(c, 100, alice, bob)
	uassert.Equal(t, 2, len(c.standing(noon(100)).Credits))
	uassert.Equal(t, 0, len(c.asOf(noon(100)).Credits))
	uassert.Equal(t, 0, len(c.asOf(noon(101)).Credits)) // can still be disputed
	uassert.Equal(t, 2, len(c.asOf(noon(102)).Credits))
	uassert.Equal(t, "1 1 first-day", earn(c, alice))
}

func TestStreakBadges(t *testing.T) {
	c := group(Rules{}, alice, bob)
	days(c, 100, 105, alice, bob)
	uassert.Equal(t, "6 6 first-day", earn(c, alice))
	days(c, 107, 108, alice, bob) // day 106 was missed
	uassert.Equal(t, "8 6 first-day", earn(c, alice))

	c = group(Rules{}, alice, bob)
	days(c, 100, 129, alice, bob)
	uassert.Equal(t, "30 30 first-day one-week challenger one-month", earn(c, bob))
}

func TestBadgesAreForYourOwnCheckIns(t *testing.T) {
	c := group(Rules{Misses: 1}, alice, bob, carol)
	days(c, 100, 106, alice, bob)
	uassert.Equal(t, 7, closed(c).Streak)
	uassert.Equal(t, "0 0", earn(c, carol))
	days(c, 107, 107, alice, bob, carol)
	uassert.Equal(t, 8, closed(c).Streak)
	uassert.Equal(t, "1 1 first-day", earn(c, carol))
}

func TestComeback(t *testing.T) {
	c := group(Rules{}, alice, bob)
	days(c, 100, 106, alice, bob)
	days(c, 110, 115, alice, bob) // one shield cannot save three days
	uassert.False(t, strings.Contains(earn(c, alice), "comeback"))
	days(c, 116, 116, alice, bob)
	uassert.True(t, strings.Contains(earn(c, alice), "comeback"), earn(c, alice))
}

func TestBigCircle(t *testing.T) {
	five := []address{alice, bob, carol, dave, eve}
	c := group(Rules{}, five...)
	days(c, 100, 106, five...)
	uassert.True(t, strings.Contains(earn(c, eve), "big-circle"))
	c = group(Rules{}, five[:4]...)
	days(c, 100, 106, five[:4]...)
	uassert.False(t, strings.Contains(earn(c, dave), "big-circle"))
}

func TestWeeksStartOnMonday(t *testing.T) {
	uassert.Equal(t, weekOf(monday), weekOf(monday-1)+1)
	uassert.Equal(t, weekOf(monday), weekOf(monday+6))
	uassert.Equal(t, int64(2972), weekOf(20801)) // 14 December 2026
}

func TestPerfectWeek(t *testing.T) {
	uassert.Equal(t, perfectWeek, kindOf(weekOf(monday)))
	c := group(Rules{}, alice, bob)
	days(c, 100, monday+5, alice, bob)
	uassert.Equal(t, 0, closed(c).Wins)
	days(c, monday+6, monday+6, alice, bob)
	uassert.Equal(t, 1, closed(c).Wins)
	uassert.True(t, strings.Contains(earn(c, alice), "challenger"))
}

func TestAShieldDoesNotMakeAPerfectWeek(t *testing.T) {
	c := group(Rules{}, alice, bob)
	c.Streak, c.Shields = 7, 1
	days(c, 100, monday+2, alice, bob)
	days(c, monday+4, monday+6, alice, bob)
	uassert.Equal(t, 0, closed(c).Wins)
	uassert.True(t, closed(c).Streak > 7)
}

func TestFullHouse(t *testing.T) {
	const week = monday + 7
	uassert.Equal(t, fullHouse, kindOf(weekOf(week)))
	c := group(Rules{Misses: 1}, alice, bob, carol)
	days(c, week, week+3, alice, bob, carol)
	days(c, week+4, week+5, alice, bob) // counts, but carol is not there
	uassert.Equal(t, 0, closed(c).Wins)
	days(c, week+6, week+6, alice, bob, carol)
	uassert.Equal(t, 1, closed(c).Wins)
}

func TestEarlyBirds(t *testing.T) {
	const week = monday + 14
	uassert.Equal(t, earlyBirds, kindOf(weekOf(week)))
	c := group(Rules{}, alice, bob)
	days(c, week, week+3, alice, bob) // noon is too late
	uassert.Equal(t, 0, closed(c).Wins)
	for d := int64(week + 4); d <= week+6; d++ {
		c.checkIn(alice, "done", night(d))
		c.checkIn(bob, "done", night(d))
		c.confirm(alice, bob, "today", night(d))
		c.confirm(bob, alice, "today", night(d))
	}
	uassert.Equal(t, 1, closed(c).Wins)
}

func TestGraceTimeIsNotEarly(t *testing.T) {
	c := group(Rules{Grace: 3}, alice, bob)
	come(c, 100, alice, bob)
	c.checkIn(alice, "done", noon(101))
	c.checkIn(bob, "late", night(102))
	uassert.Equal(t, int64(86400+3600), c.Yesterday.markOf(bob).Secs)
}

func TestChallengesStartOverEveryWeek(t *testing.T) {
	c := group(Rules{}, alice, bob)
	days(c, monday+7, monday+10, alice, bob)
	s := closed(c)
	_, score := s.thisWeek(noon(monday + 12))
	uassert.Equal(t, 4, score)
	_, score = s.thisWeek(noon(monday + 14))
	uassert.Equal(t, 0, score)
}

func TestHistory(t *testing.T) {
	c := group(Rules{}, alice, bob)
	days(c, 100, 106, alice, bob) // earns a shield
	days(c, 108, 109, alice, bob) // uses it on day 107
	s := c.asOf(noon(111))
	uassert.Equal(t, "cccccccscc", s.Recent)
	uassert.Equal(t, int64(109), s.Until)
	days(c, 111, 111, alice, bob)
	s = c.asOf(noon(113))
	uassert.Equal(t, "cccccccsccmc", s.Recent)
	uassert.Equal(t, 1, len(s.Past))
	uassert.Equal(t, int64(100), s.Past[0].From)
	uassert.Equal(t, int64(109), s.Past[0].To)
	uassert.Equal(t, 9, s.Past[0].Days)
	uassert.Equal(t, int64(111), s.Began)
	s = c.asOf(noon(5000))
	uassert.Equal(t, strings.Repeat(dayMissed, maxRecent), s.Recent)
	uassert.Equal(t, int64(4998), s.Until)
}

func TestLookingDoesNotTouchRecords(t *testing.T) {
	c := group(Rules{}, alice, bob)
	days(c, 100, 106, alice, bob)
	c.settle(108)
	c.Credits = nil
	c.standing(noon(500))
	uassert.Equal(t, 7, c.Members[0].Run)
	uassert.False(t, c.Members[0].Fell)
	uassert.Equal(t, 0, len(c.Credits))
	uassert.Equal(t, "ccccccc", c.Recent)
}

// keep makes a saved circle with a streak that has just closed.
func keep(cur realm, habit string, n int64, a, b address) *Circle {
	testing.SetRealm(testing.NewUserRealm(a))
	c := mustGet(NewCircle(cross(cur), habit, b.String(), "0", 0, 0))
	testing.SetRealm(testing.NewUserRealm(b))
	Join(cross(cur), c.ID)
	now := c.now().Day
	for i := range c.Members {
		c.Members[i].Since = now - n - 1
	}
	c.Yesterday, c.Today = day{Num: now - n - 2}, day{Num: now - n - 1}
	days(c, now-n-1, now-2, a, b)
	return c // the last two days have not been closed yet
}

func TestRecordsStayWithYou(cur realm, t *testing.T) {
	a, b := testutils.TestAddress("rec1"), testutils.TestAddress("rec2")
	c := keep(cur, "Piano", 8, a, b)
	uassert.Equal(t, 8, BestStreakOf(a)) // even before it is saved
	uassert.True(t, HasBadge(a, "one-week"))
	uassert.Equal(t, "", nameOf(a))

	testing.SetRealm(testing.NewUserRealm(a))
	Leave(cross(cur), c.ID)
	uassert.Equal(t, 0, len(c.Credits))
	uassert.Equal(t, 8, BestStreakOf(a))
	uassert.Equal(t, 8, BestStreakOf(b))
	uassert.Equal(t, "first-day", BadgesOf(a)[0])
	uassert.False(t, HasBadge(a, "one-year"))
	uassert.False(t, HasBadge(eve, "first-day"))
	has(t, Render("u/"+a.String()), "**One week:** earned on")
	has(t, Render("u/"+a.String()), "One year: Reach 365")
	has(t, page(c.ID), "Last four weeks")
}

func TestLeaderboard(cur realm, t *testing.T) {
	x, y := testutils.TestAddress("top1"), testutils.TestAddress("top2")
	long := keep(cur, "Chess", 12, x, y)
	short := keep(cur, "Cook", 9, x, testutils.TestAddress("top3"))
	for _, c := range []*Circle{short, long} {
		testing.SetRealm(testing.NewUserRealm(x))
		CheckIn(cross(cur), c.ID, "done") // saves the records
	}
	top := bestCircles(2)
	uassert.Equal(t, long.ID, top[0].ID)
	uassert.Equal(t, short.ID, top[1].ID)
	who := bestPeople(1)[0]
	uassert.True(t, who == x || who == y)
	uassert.Equal(t, 21, recordOf(x).Days)
	has(t, Render("top"), "Chess")
	has(t, Render("top"), "12 days and still going")

	// One place per circle and person.
	uassert.Equal(t, 1, strings.Count(Render("top"), x.String()))
	uassert.Equal(t, 1, strings.Count(Render("top"), "Cook"))
}

func TestInvitesCannotBuryYourCircles(cur realm, t *testing.T) {
	who, spammer := testutils.TestAddress("busy"), testutils.TestAddress("spam")
	testing.SetRealm(testing.NewUserRealm(who))
	NewCircle(cross(cur), "My real habit", bob.String(), "0", 0, 0)
	testing.SetRealm(testing.NewUserRealm(spammer))
	for i := 0; i < listSize+5; i++ {
		NewCircle(cross(cur), "Spam", who.String(), "0", 0, 0)
	}
	uassert.Equal(t, 1, len(circlesOf(who)))
	uassert.Equal(t, listSize, len(invitesOf(who)))
	has(t, Render("u/"+who.String()), "My real habit")
}

func TestNames(cur realm, t *testing.T) {
	who := testutils.TestAddress("namer")
	testing.SetRealm(testing.NewUserRealm(who))
	SetName(cross(cur), " Ada ")
	has(t, Render("u/"+who.String()), "# Ada")
	id := NewCircle(cross(cur), "Sing", bob.String(), "0", 0, 0)
	has(t, page(id), "[Ada]("+home+":u/")
	SetName(cross(cur), "[x](javascript:1)")
	uassert.False(t, strings.Contains(page(id), "](javascript"))
	uassert.AbortsWithMessage(t, cur, "the name must be 1 to 20 characters", func() { SetName(cross(cur), strings.Repeat("a", 21)) })
}

func TestData(cur realm, t *testing.T) {
	uassert.Equal(t, `"a\"b\\c\u000a`+"é"+`"`, quote("a\"b\\c\né"))
	uassert.Equal(t, `{"a":1,"b":[true,false]}`, object("a", number(1), "b", array([]string{boolean(true), boolean(false)})))

	testing.SetRealm(testing.NewUserRealm(alice))
	id := NewCircle(cross(cur), `Say "hi"`, bob.String(), "+1", 2, 1)
	has(t, Render("data/c/"+strconv.Itoa(id)), `"habit":"Say \"hi\"","status":"forming"`)
	testing.SetRealm(testing.NewUserRealm(bob))
	Join(cross(cur), id)
	CheckIn(cross(cur), id, "hello")
	out := Render("data/c/" + strconv.Itoa(id))
	has(t, out, `"today":{"state":"pending","note":"hello","votes":[]}`)
	has(t, out, `"today":{"state":"absent"}`)
	has(t, out, `"zone":"UTC+1"`)
	has(t, Render("data/u/"+alice.String()), `"todo":["check in today","confirm 1 check-in"]`)
	has(t, Render("data/home"), `"id":"first-day"`)
	for _, p := range []string{"data/", "data/c/0", "data/c/x", "data/u/x", "data/zzz"} {
		uassert.Equal(t, `{"error":"not found"}`, Render(p))
	}
}
