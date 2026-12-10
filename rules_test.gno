package dontbreakit

import (
	"testing"

	"gno.land/p/nt/uassert/v0"
)

func TestTimezones(cur realm, t *testing.T) {
	for _, zone := range []struct {
		in      string
		minutes int
		out     string
	}{
		{"", 0, "UTC"},
		{"0", 0, "UTC"},
		{"+1", 60, "UTC+1"},
		{" 1 ", 60, "UTC+1"},
		{"utc+1", 60, "UTC+1"},
		{"GMT -5", -300, "UTC-5"},
		{"+5:30", 330, "UTC+5:30"},
		{"-3:30", -210, "UTC-3:30"},
		{"+14", 840, "UTC+14"},
	} {
		r := newRules(zone.in, 0, 0)
		uassert.Equal(t, zone.minutes, r.Offset, zone.in)
		uassert.Equal(t, zone.out, r.zone(), zone.in)
	}
	for _, bad := range []string{"lagos", "+15", "-13", "+1:20", "+", "+-1", "1:-30"} {
		uassert.PanicsWithMessage(t, cur, "the timezone must look like +1 or -5:30", func() { newRules(bad, 0, 0) })
	}
}

func TestMidnightFollowsTheTimezone(t *testing.T) {
	late := int64(100*86400 + 23*3600 + 1800) // 23:30 UTC on day 100
	uassert.Equal(t, int64(100), newRules("0", 0, 0).at(late).Day)
	lagos := newRules("+1", 0, 0).at(late)
	uassert.Equal(t, int64(101), lagos.Day)
	uassert.Equal(t, int64(1800), lagos.Secs)
	uassert.Equal(t, int64(100), newRules("-5", 0, 0).at(late).Day)
}

func TestRuleLimits(cur realm, t *testing.T) {
	uassert.PanicsWithMessage(t, cur, "grace must be 0 to 12 hours", func() { newRules("0", 13, 0) })
	uassert.PanicsWithMessage(t, cur, "grace must be 0 to 12 hours", func() { newRules("0", -1, 0) })
	uassert.PanicsWithMessage(t, cur, "misses must be 0 to 3 people", func() { newRules("0", 0, 4) })
}
