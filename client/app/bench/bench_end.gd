extends Node
## Runs last in every process step (the highest process priority) and notes the time, so the bench can tell how long
## the step's scripts, animations and scene updates took on the main thread (Bench runs first).

var end_us := 0


func _ready() -> void:
	process_priority = 1 << 30


func _process(_delta: float) -> void:
	end_us = Time.get_ticks_usec()
