extends Node
## The office's sounds (autoload "Sfx"): short UI and reward sounds, the smack kit and the drop-in thud, rendered
## from the web office's own recipes by client/tools/make-sounds.mjs into app/sound/wav (CC0). Off until the person
## turns sound on (menu); the choice is kept on this device. Benchmark and screenshot runs are silent.

signal changed(on: bool)
signal played(name: String)   ## a sound is heard now (the tests listen)

const DIR := "res://app/sound/wav/"
const VOICES := 6
## Sounds that many things play at once, heard at most once in so many seconds: everyone who drops in as a club opens
## lands within a third of a second, and sixteen landings on top of each other were the loudest moment of a visit.
const SPACED := {"drop": 0.08}

var on := false
var _streams := {}
var _players: Array[AudioStreamPlayer] = []
var _next := 0
var _last_chime := -1.0
var _last := {}   ## a SPACED sound -> when it was heard last (s)


func _ready() -> void:
	on = bool(AppSettings.get_value("sound", "on", false)) and not Bench.enabled
	for i in VOICES:
		var p := AudioStreamPlayer.new()
		p.bus = "Master"
		add_child(p)
		_players.append(p)


func set_on(v: bool) -> void:
	on = v
	AppSettings.set_value("sound", "on", v)
	changed.emit(v)
	if v:
		play("open")   # the web's 660 Hz beep when sound comes on


## Plays a sound by name (res://app/sound/wav/<name>.wav); quiet when sound is off or the name is unknown.
## pitch: 1 = as made; volume_db: on top of the sound's own level.
func play(name: String, pitch := 1.0, volume_db := 0.0) -> void:
	if not on:
		return
	if SPACED.has(name):
		var now := Time.get_ticks_msec() / 1000.0
		if now - float(_last.get(name, -1.0e9)) < float(SPACED[name]):
			return
		_last[name] = now
	var s: AudioStream = _stream(name)
	if s == null:
		return
	var p := _players[_next]
	_next = (_next + 1) % _players.size()
	p.stream = s
	p.pitch_scale = pitch
	p.volume_db = volume_db
	p.play()
	played.emit(name)


## A coin lands (the web's chime): 1400-2100 Hz, at most one every 45 ms however many coins land.
func chime() -> void:
	var now := Time.get_ticks_msec() / 1000.0
	if now - _last_chime < 0.045:
		return
	_last_chime = now
	play("chime", randf_range(1400.0, 2100.0) / 1750.0)


func _stream(name: String) -> AudioStream:
	if not _streams.has(name):
		var path := DIR + name + ".wav"
		_streams[name] = load(path) if ResourceLoader.exists(path) else null
	return _streams[name]
