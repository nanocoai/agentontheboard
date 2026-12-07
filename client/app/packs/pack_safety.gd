class_name PackSafety
extends RefCounted
## Cleans a scene instance from a downloaded pack before it joins the office. PackGuard already refused packs with
## any of this in them; this is the second line, on what Godot actually built from the pack: nodes of classes
## outside PackGuard.NODE_CLASSES are removed, scripts are dropped, and animation players keep to their own scene
## (their root at the default, no method, audio or animation tracks, no track paths that are absolute or go up).


## Cleans `root` and everything under it, before it is added to the tree. Returns {ok: false} when the root itself
## is of a class a pack may not hold (the caller drops the instance), and in `removed` what it took out.
static func clean(root: Node) -> Dictionary:
	var removed := PackedStringArray()
	if root.get_class() not in PackGuard.NODE_CLASSES:
		return {"ok": false, "removed": PackedStringArray(["the root is a %s" % root.get_class()])}
	var bad: Array[Node] = []
	for n: Node in root.find_children("*", "", true, false):
		if n.get_class() not in PackGuard.NODE_CLASSES:
			bad.append(n)
	for n: Node in bad:
		if is_instance_valid(n):   # not freed already, with a removed parent
			removed.append("node %s (%s)" % [root.get_path_to(n), n.get_class()])
			n.get_parent().remove_child(n)
			n.free()
	var nodes: Array[Node] = [root]
	nodes.append_array(root.find_children("*", "", true, false))
	for n: Node in nodes:
		if n.get_script() != null:
			removed.append("the script on %s" % root.get_path_to(n))
			n.set_script(null)
		var player := n as AnimationPlayer
		if player != null:
			removed.append_array(_clean_player(player, root))
	return {"ok": true, "removed": removed}


static func _clean_player(player: AnimationPlayer, root: Node) -> PackedStringArray:
	var removed := PackedStringArray()
	if player.root_node != NodePath(".."):
		removed.append("the root of %s (%s)" % [root.get_path_to(player), player.root_node])
		player.root_node = NodePath("..")
	for lib_name: StringName in player.get_animation_library_list():
		var lib := player.get_animation_library(lib_name)
		for anim_name: StringName in lib.get_animation_list():
			var anim := lib.get_animation(anim_name)
			for t: int in range(anim.get_track_count() - 1, -1, -1):
				var kind := anim.track_get_type(t)
				var path := anim.track_get_path(t)
				var goes_up := false
				for i: int in path.get_name_count():
					if path.get_name(i) == &"..":
						goes_up = true
				if kind == Animation.TYPE_METHOD or kind == Animation.TYPE_AUDIO or kind == Animation.TYPE_ANIMATION \
						or path.is_absolute() or goes_up:
					removed.append("track %d of %s (%s)" % [t, anim_name, path])
					anim.remove_track(t)
	return removed
