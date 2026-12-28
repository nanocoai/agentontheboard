# SPDX-License-Identifier: Apache-2.0
extends Node
## Bake the single texture used for the shelf. Run with a GPU after an import.
## godot --path client --disable-render-loop --audio-driver Dummy res://tools/squishy_thumbnails.tscn
const ModelStage := preload("res://app/shop/squishies/toy_stage.gd")
const CELL := 176


func _ready() -> void:
	_bake.call_deferred()


func _bake() -> void:
	if DisplayServer.get_name() == "headless":
		push_error("The thumbnail tool needs a graphics device.")
		get_tree().quit(1)
		return
	var stage := ModelStage.new()
	add_child(stage)
	stage.size = Vector2(440, 440)
	var sheet := Image.create_empty(6 * CELL, 4 * CELL, false, Image.FORMAT_RGBA8)
	sheet.fill(Color.TRANSPARENT)
	for i in Squishies.COUNT:
		stage.display(i)
		await get_tree().process_frame
		for step in 3:
			stage.vp.render_target_update_mode = SubViewport.UPDATE_ONCE
			RenderingServer.force_draw(false, 1.0/60)
			await get_tree().process_frame
		var picture := stage.vp.get_texture().get_image()
		if picture == null or picture.get_used_rect().size.x < 175:
			push_error("A squishy did not render at position %d" % i)
			get_tree().quit(1)
			return
		if Bench.args.has("examples") and i < 2:
			picture.save_png(String(Bench.args.examples) + str(i) + ".png")
		picture.resize(CELL, CELL, Image.INTERPOLATE_LANCZOS)
		picture.convert(Image.FORMAT_RGBA8)
		sheet.blit_rect(picture, Rect2i(0, 0, CELL, CELL), Vector2i(i % 6, i / 6) * CELL)
	var result := sheet.save_webp(Squishies.ART + "shelf.webp", true)
	print("Squishy thumbnails saved: ", result == OK)
	get_tree().quit(0 if result == OK else 1)
