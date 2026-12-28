# SPDX-License-Identifier: Apache-2.0
class_name Squishies
extends RefCounted
## Stable positions in the collection. Append new designs without reordering existing saves.
const NAMES := ["Mochi", "Boba", "Honey", "Carrot", "Plum", "Sprout", "Biscuit", "Luna",
	"Ripple", "Pina", "Cocoa", "Twinkle", "Splash", "Sunny", "Maple", "Daisy",
	"Melon", "Lemon", "Merlin", "Coral", "Berry", "Mint", "Cloud", "Nori"]
const NAMES_HE := ["מוצ׳י", "בובה", "דבש", "גזר", "שזיף", "נבט", "ביסקוויט", "לונה",
	"אדווה", "פינה", "קקאו", "ניצוץ", "ספלאש", "שמש", "מייפל", "דייזי",
	"מלון", "לימון", "מרלין", "אלמוג", "ברי", "מנטה", "ענן", "נורי"]
const COUNT := 24
const PRICE := 5
const PER_STAR := 2
const ART := "res://packs/school/squishies/"
# Connected only while a local garden is in the tree. Save the bag before reporting success.
static var save_to_garden: Callable


static func fresh() -> Dictionary:
	return {"price": PRICE, "size": COUNT, "owned": [], "sealed": false}


static func valid(state: Variant) -> bool:
	if not state is Dictionary or not state.get("sealed") is bool or not state.get("owned") is Array:
		return false
	var seen := {}
	for id: Variant in state.owned:
		if typeof(id) not in [TYPE_FLOAT, TYPE_INT] or id != int(id) or id < 0 or id >= COUNT or seen.has(int(id)):
			return false
		seen[int(id)] = true
	return seen.size() < COUNT or not state.sealed


static func shelf() -> Dictionary:
	var data: Variant = Feed.snapshot.get("shop")
	var state: Variant = data.get("squishies") if data is Dictionary else null
	if not valid(state) or state.get("size") != COUNT or not (typeof(state.get("price")) in [TYPE_INT, TYPE_FLOAT]):
		return {}
	if state.price <= 0 or int(state.price) != state.price:
		return {}
	return state


static func available() -> bool:
	return WorldWords.is_school() and bool(Feed.office().get("features", {}).get("shop", true)) \
		and not OfficeActions.me().is_empty() and OfficeActions.can("buy_squishy") and OfficeActions.can("open_squishy") \
		and not shelf().is_empty() and ResourceLoader.exists(ART + "shelf.webp") and ResourceLoader.exists(ART + "wrapper.png")


static func restore(shop: Dictionary, me: String) -> void:
	# Only standalone classroom demos can change the active student.
	var local: Dictionary = shop.get("_demo_shelves", {})
	shop["squishies"] = local.get(me, fresh()).duplicate(true)


static func unseal(state: Dictionary) -> void:
	var left := []
	for id in COUNT:
		if not state.owned.has(id) and not state.owned.has(float(id)):
			left.append(id)
	state.owned.append(left.pick_random())
	state.sealed = false


static func paid(state: Dictionary) -> int:
	return (state.owned.size() + int(state.sealed)) * PRICE
