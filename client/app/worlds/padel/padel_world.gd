class_name PadelWorld
extends SportWorld
## The padel club (docs/worlds.md): a club for a group of friends who play padel, from the padel pack's layout
## `padel_club` (spec/docs/packs.md, "The padel club layout"). The club itself (two courts, the terrace, the clubhouse
## with its bar, the club corner, the fence and the grounds, its baked light) is the pack's floor scene; this adds
## what changes:
##   the signs, drawn as the office draws its own (OfficeDressing): the club's name over the clubhouse, under the
##   gate's beam and on the courts' glass, the bar's neon, the shop's sign, and court 2's board (PadelTv: results and
##   challenges);
##   the club's life (PadelClub): the match court's scoreboard, the club board's sign, and the world's matches played
##   on the match court (ClubMatch: it takes the players from the crowd while they play and gives them back).
## The padel game people play themselves (the challenges: PadelOffice, PadelSheet and PadelGame, as in the office)
## opens from a tap on court 2; a click on the match court brings the camera to it (the match view). The crowd's places
## (WorldCrowd, from the layout's seat groups): the terrace and the benches by the courts (stands), the bar's counter
## (clubhouse), beside the courts (warmup), and the back of the terrace for people with no seat (standing).
##   --world=padel            the padel club's demo (res://demo/padel_feed.json)
##   --club-view=match        start in the match view (PadelClub)

var club: PadelClub   ## the club's life (PadelClub), once the floors are in


func _build_world() -> Node3D:
	var extras := Node3D.new()
	extras.name = "PadelExtras"
	add_child(extras)
	dressing = OfficeDressing.new()
	dressing.name = "Dressing"
	extras.add_child(dressing)
	dressing.build(layout, Feed.office())
	var evening := $Evening as EveningCycle
	evening.changed.connect(dressing.set_evening)
	dressing.set_evening(evening.m)
	club = PadelClub.new()
	club.name = "PadelClub"
	club.office = self
	extras.add_child(club)
	return extras


## Court 2 (the padel game's court) and the match court are clicked too, besides the shop and the board.
func clickable(r: Dictionary) -> bool:
	return super(r) or String(r.get("purpose", "")) == "court" or bool(r.get("match", false))


## Court 2 opens the padel game ("padel", as the office's court does while the office plays padel:
## PadelOffice.enabled); the shop and the board as in every world. The match court opens nothing in the HUD: the
## club takes the camera there (PadelClub).
func click_of(room_id: String) -> String:
	if String(room_by_id(room_id).get("purpose", "")) == "court":
		return "padel" if PadelOffice.enabled() else ""
	return super(room_id)
