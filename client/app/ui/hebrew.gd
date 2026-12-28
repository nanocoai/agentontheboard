# SPDX-License-Identifier: Apache-2.0
class_name Hebrew
extends RefCounted
## One preference for the two school and two padel rooms. The choice in an address
## is temporary. Choosing a language in the menu saves it on this device only.
const Words := preload("res://app/ui/strings_he.gd")
static var active := false
static var enabled := false
static var _previous := ""
static var _choice := ""
static var _messages: Translation


static func enter(kind: String) -> void:
	if kind not in ["school", "padel"]:
		leave()
		return
	if not active:
		_previous = TranslationServer.get_locale()
		active = true
	if _choice.is_empty():
		_choice = String(Bench.args.get("lang", ""))
		if _choice not in ["en", "he"]:
			_choice = String(AppSettings.get_value("language", "school_and_padel", ""))
		if _choice not in ["en", "he"]:
			_choice = "he" if OS.get_locale_language() in ["he", "iw"] else "en"
	_apply(_choice == "he")


static func leave() -> void:
	if not active:
		return
	active = false
	enabled = false
	if _messages != null:
		TranslationServer.remove_translation(_messages)
	TranslationServer.set_locale(_previous)


static func choose(he: bool) -> void:
	if not active:
		return
	_choice = "he" if he else "en"
	AppSettings.set_value("language", "school_and_padel", _choice)
	_apply(he)


static func _apply(he: bool) -> void:
	if he and _messages == null:
		_messages = Translation.new()
		_messages.locale = "he"
		for src: String in Words.TEXT:
			_messages.add_message(src, String(Words.TEXT[src]))
	if he:
		TranslationServer.add_translation(_messages)
	enabled = he
	TranslationServer.set_locale("he" if he else "en")


## Use on a complete template before substituting player names, counts and times.
## Godot translates static label and button text directly from the same catalogue.
static func say(source: String) -> String:
	return String(Words.TEXT.get(source, source)) if enabled else source


static func pick(english: String, hebrew: String) -> String:
	return hebrew if enabled else english
