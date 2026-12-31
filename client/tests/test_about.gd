extends Node
## Checks the About panel (about and licences): licence texts made readable (paragraph lines joined, list items kept,
## BBCode escaped, a pack's Markdown notice in plain lines), a pack's licence in words, a notice path that cannot
## leave its pack, the packs in use (the default pack with its notice), the entries of the signs font and of the fonts for
## names, the emoji font's only when the app draws its own emoji, Godot's third-party parts, and the panel itself from
## the menu: its list, the app's licence, a pack's notice, Godot's parts and one of their licence texts, and back, on a
## computer and on a phone.
## A scene, not a --script run (the app's autoloads).
## After an import:
##   Godot --headless --path client res://tests/test_about.tscn

var checks := 0
var failed := 0


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)


func frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _ready() -> void:
	_texts()
	_licences()
	check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	await _panel(false)
	Layout.force(true, false)
	await _panel(true)
	print("test_about: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	get_tree().quit(1 if failed > 0 else 0)


func _texts() -> void:
	var lic := "   Apache License\n   Version 2.0, January 2004\n\n   1. Definitions.\n\n      \"License\" shall mean the terms\n      and conditions [for use].\n\n      (a) You must give any other recipients\n          a copy; and\n      (b) You must cause\n          files to carry notices.\n"
	var r := AboutPanel.readable(lic)
	check(r.begins_with("Apache License Version 2.0, January 2004\n\n1. Definitions.\n\n"), "a paragraph's lines are joined (got %s)" % r.left(80).c_escape())
	check(r.contains("\"License\" shall mean the terms and conditions [lb]for use]."), "lines join with a space and [ is escaped (got %s)" % r.c_escape())
	check(r.contains("(a) You must give any other recipients a copy; and\n(b) You must cause files to carry notices."),
		"list items keep lines of their own (got %s)" % r.c_escape())
	var md := "# Licence of the pack\n\nSome **bold** words with `code` and a [link](https://example.com/x).\n\n| Part | Licence |\n|---|---|\n| Code | Apache-2.0 |\n| Art | CC-BY-4.0 · ours |\n\n- one\n- two\n"
	var m := AboutPanel.readable(md, true)
	check(m.begins_with("[b]Licence of the pack[/b]\n\n"), "a Markdown heading is bold (got %s)" % m.left(60).c_escape())
	check(m.contains("Some bold words with code and a link (https://example.com/x)."), "no ** or `, a link as text (address) (got %s)" % m.c_escape())
	check(m.contains("Part: Licence\nCode: Apache-2.0\nArt: CC-BY-4.0 · ours") and not m.contains("---"),
		"table rows as cell: cell, no rule line (got %s)" % m.c_escape())
	check(m.contains("- one\n- two"), "Markdown list items keep their lines")
	check(AboutPanel.readable("[b]x[/b]") == "[lb]b]x[lb]/b]", "BBCode in a text is shown, never run")
	check(AboutPanel.readable("") == "" and AboutPanel.readable("\n\n  \n") == "", "an empty text stays empty")


func _licences() -> void:
	check(AboutPanel.licence_words({"default": "CC-BY-4.0", "files": {"sources/**": "CC0-1.0", "materials/**": "CC0-1.0"}})
		== "CC-BY-4.0 (CC0-1.0 for sources/ and materials/)", "a pack's licence in words: %s" % AboutPanel.licence_words(
		{"default": "CC-BY-4.0", "files": {"sources/**": "CC0-1.0", "materials/**": "CC0-1.0"}}))
	check(AboutPanel.licence_words({"default": "MIT", "files": {"a/**": "MIT", "b/**": "CC0-1.0", "c/**": "Zlib"}})
		== "MIT (CC0-1.0 for b/; Zlib for c/)", "files under the main licence are not repeated; one part per licence")
	check(AboutPanel.licence_words({}) == "not given", "a pack without a licence says so")
	var dir := "res://packs/default"
	check(AboutPanel.notice_path(dir, {"notice": "LICENSE.md"}) == "res://packs/default/LICENSE.md", "the default pack's notice is found")
	for bad: String in ["../../LICENSE", "/etc/hosts", "res://LICENSE", "a\\..\\b", "missing.md"]:
		check(AboutPanel.notice_path(dir, {"notice": bad}).is_empty(), "no notice from %s" % bad)
	var packs := AboutPanel.packs_in_use()
	check(packs.size() >= 1 and String(packs[0]["id"]) == "default" and String(packs[0]["name"]) == "Agent Office default pack"
		and String(packs[0]["version"]) == "0.1.0", "the default pack is in use (got %s)" % [packs])
	var ids := {}
	for p: Dictionary in packs:
		ids[p["id"]] = int(ids.get(p["id"], 0)) + 1
	check(ids.values().max() == 1, "each pack once")
	check(AboutPanel.emoji_entry("system").is_empty(), "the system's emoji: no font entry")
	var e := AboutPanel.emoji_entry("bundled")
	check(String(e.get("name", "")) == "Noto Color Emoji" and String(e.get("words", "")).contains("SIL Open Font License 1.1")
		and String(e.get("text", "")).contains("SIL OPEN FONT LICENSE"), "the app's own emoji: the font, its licence and its text")
	var sg := AboutPanel.signs_entry()
	check(String(sg.get("words", "")).contains("SIL Open Font License 1.1") and String(sg.get("text", "")).contains("SIL OPEN FONT LICENSE")
		and String(sg.get("text", "")).contains("The Inter Project Authors"), "the app's signs font: its licence and its text")
	var nf := AboutPanel.names_entry()
	check(String(nf.get("words", "")).contains("SIL Open Font License 1.1") and String(nf.get("text", "")).contains("SIL OPEN FONT LICENSE")
		and String(nf.get("text", "")).contains("The Noto Project Authors (https://github.com/notofonts/thai)"),
		"the fonts for names: their licence and its text")
	var parts := AboutPanel.third_party_parts()
	var names := {}
	for p: Dictionary in parts:
		names[p["name"]] = p
	check(parts.size() > 50 and names.has("The FreeType Project") and not names.has("Godot Engine"),
		"Godot's third-party parts, without Godot itself (got %d)" % parts.size())
	var ft: Dictionary = names.get("The FreeType Project", {})
	check(not (ft.get("copyright", PackedStringArray()) as PackedStringArray).is_empty()
		and (ft.get("licences", PackedStringArray()) as PackedStringArray).size() >= 1, "a part has its copyright and licence")
	check(AboutPanel.godot_copyright().begins_with("© 2014-present, Godot Engine contributors"), "Godot's own copyright, from the engine")
	check(AboutPanel.app_version() == "0.1.0", "the app's version (got %s)" % AboutPanel.app_version())


## The panel from the menu, on a computer or a phone.
func _panel(phone: bool) -> void:
	var on := "phone" if phone else "computer"
	var hud := Hud.new()
	add_child(hud)
	await frames(3)
	hud.open_panel("menu")
	await frames(2)
	var row := _find_label(hud._panel, "About and licences")
	check(row != null, "%s: the menu has About and licences" % on)
	hud.open_panel("about")
	await frames(3)
	check(hud.panel_kind() == "about", "%s: the about panel opens" % on)
	var s := hud._panel
	var all := _text_of(s)
	check(all.contains("Agent Office 0.1.0") and all.contains("Apache License 2.0"), "%s: the app and its licence" % on)
	check(all.contains("Agent Office default pack") and all.contains("CC-BY-4.0 (CC0-1.0 for sources/, assets/ and materials/)"),
		"%s: the default pack and its licence" % on)
	check(all.contains("Godot Engine") and all.contains("Third-party parts of Godot"), "%s: Godot and its parts" % on)
	check(all.contains("App Signs") and all.contains("App Names"), "%s: the app's signs font, and the ones for names" % on)
	check(all.contains("Noto Color Emoji") == (Ui.emoji_source() == "bundled"), "%s: the emoji font only when the app draws its own" % on)
	check(s.frame.size.x <= get_viewport().get_visible_rect().size.x + 0.5, "%s: the panel fits the screen" % on)
	# the app's licence
	_press(s, "Read the licence", 0)
	await frames(2)
	var rt := _rich(s)
	check(rt != null and rt.text.contains("Apache License") and rt.text.contains("TERMS AND CONDITIONS"), "%s: the app's licence text" % on)
	check(rt != null and rt.selection_enabled == not phone, "%s: text can be selected on a computer only" % on)
	_press(s, "‹ Back", 0)
	await frames(2)
	check(_text_of(s).contains("Third-party parts of Godot"), "%s: back to the list" % on)
	# the default pack's notice (Markdown, in plain lines)
	_press(s, "Read the notice", 0)
	await frames(2)
	rt = _rich(s)
	check(rt != null and rt.text.contains("[b]Licence of the default pack[/b]") and rt.text.contains("Credit line for the CC-BY-4.0 art")
		and not rt.text.contains("**"), "%s: the pack's notice, readable" % on)
	_press(s, "‹ Back", 0)
	await frames(2)
	# Godot's parts and one licence text, then back to the parts, then to the list
	_press(s, "See them", 0)
	await frames(2)
	rt = _rich(s)
	check(rt != null and rt.text.contains("The FreeType Project") and rt.text.contains("Licence: "), "%s: the parts with their licences" % on)
	var chips := 0
	for b: Button in s.body.find_children("*", "Button", true, false):
		if Engine.get_license_info().has(b.text):
			chips += 1
	check(chips == Engine.get_license_info().size(), "%s: a button for each licence text (%d)" % [on, chips])
	_press(s, "MPL-2.0", 0)
	await frames(2)
	rt = _rich(s)
	check(rt != null and rt.text.contains("Mozilla Public License"), "%s: a part's licence text" % on)
	_press(s, "‹ Back", 0)
	await frames(2)
	check(_text_of(s).contains("The FreeType Project"), "%s: back to the parts" % on)
	_press(s, "‹ Back", 0)
	await frames(2)
	check(_text_of(s).contains("Agent Office default pack"), "%s: back to the list" % on)
	hud.close_panel()
	hud.queue_free()
	await frames(2)


func _press(root: Node, text: String, nth: int) -> void:
	var n := 0
	for b: Button in root.find_children("*", "Button", true, false):
		if b.text == text:
			if n == nth:
				b.pressed.emit()
				return
			n += 1
	check(false, "no button %s" % text)


func _rich(root: Node) -> RichTextLabel:
	for r: RichTextLabel in root.find_children("*", "RichTextLabel", true, false):
		if r.is_visible_in_tree():
			return r
	return null


func _find_label(root: Node, part: String) -> Label:
	if root == null:
		return null
	for l: Label in root.find_children("*", "Label", true, false):
		if l.text.contains(part):
			return l
	return null


func _text_of(root: Node) -> String:
	var out := PackedStringArray()
	for c: Node in root.find_children("*", "", true, false):
		if c is Label:
			out.append((c as Label).text)
		elif c is Button:
			out.append((c as Button).text)
		elif c is RichTextLabel:
			out.append((c as RichTextLabel).text)
	return "\n".join(out)
