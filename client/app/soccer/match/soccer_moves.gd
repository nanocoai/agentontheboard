class_name SoccerMoves
extends RefCounted
## The match's moves, by name: what the match logic asks a player to do (SoccerPlan's acts; SoccerMatchView's
## standing and running), and the clip a character plays for each. A character with a clip named as the move plays
## that clip (the football clips of a cast made for sport); one without it plays the first clip it has of the move's
## fallbacks (today's sport clips of the character kit, then the office's), so the same match plays on every cast.
##
## Running: jog, sprint, dribble (on the ball). Standing: idle, ready (the keeper's stance), hold (the keeper with the
## ball in the hands). On the ball: pass, shot, header, throw, punt (the keeper's). Winning it: tackle (a slide), poke
## (a standing tackle); losing it: lunge (beaten by a dribble), fall (tripped). The keeper: dive, catch. After a goal:
## cheer, hug, dance, grump. After a draw: five (two who greet each other), wave. A scorer's own celebration is not a clip:
## Celebrate plays it over the clips (its base move under it: Celebrate.base_move).
##
## A move that meets the ball does it CONTACT seconds after its clip starts (the foot through the ball, the head on it,
## the hands on it), and the plan starts it that long before; a clip made for a move meets the ball at that time.

const CLIPS := {
	"idle": [],
	"jog": ["run", "walk"],
	"sprint": ["run", "walk"],
	"dribble": ["run", "walk"],
	"ready": ["keeper", "pongready"],
	"hold": ["hug"],
	"pass": ["kick", "pong", "smack"],
	"shot": ["shoot", "kick", "pong", "smack"],
	"header": ["cheer"],
	"throw": ["wave", "pong"],
	"punt": ["kick", "pong"],
	"tackle": ["poke", "kick", "pong"],
	"poke": ["kick", "pong"],
	"lunge": ["poke", "kick", "pong"],
	"fall": ["complain"],
	"dive": ["cheer"],
	"catch": ["hug"],
	"cheer": ["wave"],
	"hug": ["cheer"],
	"dance": ["cheer"],
	"grump": ["complain"],
	"five": ["highfive", "wave"],
	"wave": ["cheer"],
	"walk": [],
}
## Seconds from a move's start to its contact with the ball (the character kit's sport clips: docs/character-kit.md).
const CONTACT := {"pass": 0.24, "shot": 0.3, "header": 0.35, "throw": 0.4, "punt": 0.4, "catch": 0.3, "tackle": 0.35,
	"poke": 0.22, "lunge": 0.35, "dive": 0.4}
## How long a move plays when the plan gives it no length of its own (s).
const LENGTH := {"pass": 0.62, "shot": 0.85, "header": 0.9, "throw": 0.9, "punt": 0.9, "catch": 1.1, "tackle": 1.25,
	"poke": 0.6, "lunge": 0.9, "fall": 1.4, "dive": 1.9, "five": 1.4}
## How a move's clip follows the act: "real" in the clip's own seconds (it meets the ball when the plan says), "fit"
## stretched over the act, "loop" round and round.
const TIMING := {"pass": "real", "shot": "real", "header": "real", "throw": "real", "punt": "real", "catch": "real",
	"tackle": "real", "poke": "real", "lunge": "fit", "fall": "fit", "dive": "fit", "hug": "fit", "cheer": "loop",
	"dance": "loop", "grump": "loop", "five": "fit", "wave": "loop"}
## The face a move shows.
const FACE := {"shot": "excited", "header": "excited", "dive": "surprised", "fall": "surprised", "lunge": "surprised",
	"hug": "happy", "cheer": "happy", "dance": "happy", "grump": "grumpy", "tackle": "focus", "catch": "focus",
	"celebration": "excited", "five": "excited", "wave": "happy"}
## The moves that keep their facing from the act (else the player faces where they run, or the ball).
const FREE_FACING := ["cheer", "dance", "grump", "wave"]


## The clip a character plays for a move: its own clip of that name, else the first of the move's fallbacks it has,
## else idle, else its first clip ("" for a character with none). `has`: the character's clips (name -> anything).
static func clip(move: String, has: Dictionary) -> String:
	if has.has(move):
		return move
	for alt: String in CLIPS.get(move, []):
		if has.has(alt):
			return alt
	if has.has("idle"):
		return "idle"
	return String(has.keys()[0]) if not has.is_empty() else ""


## When a move starts so that it meets the ball at time t.
static func start(move: String, t: float) -> float:
	return t - float(CONTACT.get(move, 0.0))


## How long a move plays (s).
static func length(move: String, fallback := 1.0) -> float:
	return float(LENGTH.get(move, fallback))
