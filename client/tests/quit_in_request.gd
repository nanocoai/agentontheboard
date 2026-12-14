extends SceneTree
## Not a test of its own: test_silent_office starts it as a second Godot, with the address of its office after "--". It
## asks for something the office never answers, and quits once the office has that request.


func _initialize() -> void:
	create_timer(60.0).timeout.connect(quit.bind(1))
	_run()


func _run() -> void:
	await process_frame
	var office := OS.get_cmdline_user_args()[0]
	HttpJson.request(root, office + "/silent", HTTPClient.METHOD_GET, PackedStringArray(), "", 600.0)
	while true:
		var r: Dictionary = await HttpJson.request(root, office + "/held")
		if r["ok"] and int(r["data"]["held"]) > 0:
			break
	quit()
