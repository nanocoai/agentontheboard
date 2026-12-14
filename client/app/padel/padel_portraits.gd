class_name PadelPortraits
extends Node
## Small pictures of the players' characters for the padel screens (menu cards, pickers, intro, lobby, result):
## each character is drawn once, head and shoulders, in a viewport of its own, then kept. One at a time, so opening
## a picker of twelve people does not stall a frame.

const SIZE := Vector2i(256, 256)

var _done: Dictionary = {}       ## "<id>:<face>" → Texture2D
var _queue: Array[String] = []
var _busy := ""
var _vp: SubViewport
var _frames := 0
var _char: OfficeCharacter
var _office: Node


func setup(office: Node) -> void:
	_office = office


## The picture of a person's character (null until it is drawn; ask again next frame). face: neutral or happy.
func get_picture(id: String, face := "neutral") -> Texture2D:
	var key := id + ":" + face
	if _done.has(key):
		return _done[key]
	if DisplayServer.get_name() == "headless":
		return null   # nothing is drawn without a screen: the screens draw the player's colour and initial
	if key != _busy and not _queue.has(key):
		_queue.append(key)
	return null


func _process(_delta: float) -> void:
	if _busy.is_empty():
		if _queue.is_empty():
			return
		_busy = _queue.pop_front()
		if not _start(_busy):
			_done[_busy] = null
			_busy = ""
		return
	_frames += 1
	if _frames >= 3:
		var img := _vp.get_texture().get_image()
		_done[_busy] = ImageTexture.create_from_image(img) if img != null else null
		_busy = ""
		_vp.render_target_update_mode = SubViewport.UPDATE_DISABLED
		if _char != null:
			_char.queue_free()
			_char = null


func _start(key: String) -> bool:
	var cut := key.rfind(":")   # a bot's id has a ":" too
	var id := key.left(cut)
	var face := key.substr(cut + 1)
	if _vp == null:
		_build()
	var c := PadelView.make_character(id, _office, _vp.get_child(0) as Node3D)
	if c == null:
		return false
	_char = c
	c.set_base("idle")
	c.set_expression(face, true, 999.0)
	var top := c.head_top()
	var cam := _vp.get_node("Cam") as Camera3D
	cam.position = Vector3(0.0, top * 0.68, top * 1.25)
	cam.look_at(Vector3(0.0, top * 0.62, 0.0))
	c.rotation.y = 0.32
	_frames = 0
	_vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	return true


func _build() -> void:
	_vp = SubViewport.new()
	_vp.size = SIZE
	_vp.own_world_3d = true
	_vp.transparent_bg = true
	_vp.msaa_3d = Viewport.MSAA_4X
	_vp.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(_vp)
	var root := Node3D.new()
	_vp.add_child(root)
	var env := Environment.new()
	env.background_mode = Environment.BG_CLEAR_COLOR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("fff0dc")
	env.ambient_light_energy = 0.75
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	var we := WorldEnvironment.new()
	we.environment = env
	root.add_child(we)
	var key := DirectionalLight3D.new()
	key.rotation_degrees = Vector3(-30, -35, 0)
	key.light_energy = 1.3
	root.add_child(key)
	var rim := OmniLight3D.new()
	rim.position = Vector3(-1.2, 2.2, -1.4)
	rim.light_energy = 1.6
	rim.omni_range = 5.0
	root.add_child(rim)
	var cam := Camera3D.new()
	cam.name = "Cam"
	cam.fov = 30.0
	_vp.add_child(cam)
