class_name OfficeClock
extends RefCounted
## The office's own time of day. Apps carry no time zone database, so the feed gives the office's offset from UTC
## (office.utc_offset_minutes) and its next change (office.utc_offset_change, summer time), and the app switches
## at that change by itself (spec/v0/feed.schema.json).


## The hour of day (0 to 24) at the office at unix time `now`, or on this computer's clock when the office gives no
## offset (a feed file).
static func hour(office: Dictionary, now: float) -> float:
	if typeof(office.get("utc_offset_minutes")) != TYPE_FLOAT:
		var d := Time.get_datetime_dict_from_system()
		return float(d["hour"]) + float(d["minute"]) / 60.0 + float(d["second"]) / 3600.0
	var off := float(office["utc_offset_minutes"])
	var change: Variant = office.get("utc_offset_change")
	if typeof(change) == TYPE_DICTIONARY and typeof(change.get("utc_offset_minutes")) == TYPE_FLOAT:
		var at := Time.get_unix_time_from_datetime_string(String(change.get("at", "")).trim_suffix("Z"))
		if at > 0.0 and now >= at:
			off = float(change["utc_offset_minutes"])
	return fposmod(now + off * 60.0, 86400.0) / 3600.0
