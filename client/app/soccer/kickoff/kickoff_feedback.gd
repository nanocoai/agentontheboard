# SPDX-License-Identifier: Apache-2.0
class_name KickoffFeedback
extends RefCounted
## A local word of encouragement for the child who made the play. No points, profile or
## network messages. The end card can celebrate a contribution even if the other team won.

var message := ""
var highlight := ""
var _event := -1
var _waiting_until := -1
var _show_until := -1
var _best := 0


func begin(sim: KickoffSim) -> void:
	message = ""
	highlight = ""
	_event = sim.event_id
	_waiting_until = -1
	_show_until = -1
	_best = 0


func update(sim: KickoffSim, slot: int, playing: bool) -> void:
	var fresh := _event != sim.event_id
	_event = sim.event_id
	if not playing or slot < 0 or sim.phase != "play":
		message = ""
		_waiting_until = -1
		if fresh and playing and sim.phase == "goal" and slot >= 0 and slot == sim.scorer:
			_remember(2, "You scored for your team!")
		return
	if sim.tick >= _show_until:
		message = ""
	if fresh:
		if sim.event_kind in ["pass", "shoot", "save", "steal", "kickoff"]:
			_waiting_until = -1
		if sim.event_slot == slot:
			match sim.event_kind:
				"pass": _waiting_until = sim.tick + 150
				"save":
					_praise(sim.tick, "What a save!")
					_remember(4, "You stopped a shot!")
				"steal":
					_praise(sim.tick, "Ball won!")
					_remember(1, "You won the ball back!")
	# A pass earns a star only if a teammate actually controls the ball.
	if _waiting_until >= sim.tick and sim.owner >= 0:
		_waiting_until = -1
		if slot != sim.owner and (slot >> 2) == (sim.owner >> 2):
			_praise(sim.tick, "Great pass!")
			_remember(3, "You made a great pass!")


func _praise(now: int, words: String) -> void:
	message = words
	_show_until = now + 61


func _remember(rank: int, words: String) -> void:
	if rank > _best:
		_best = rank
		highlight = words
