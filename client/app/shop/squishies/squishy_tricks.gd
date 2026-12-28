# SPDX-License-Identifier: Apache-2.0
class_name SquishyTricks
extends RefCounted
## One entry per stable shelf index. The second cue is a little game with the
## things the toy makes. Holding is an alternative to every movement.
enum { MOCHI, BOBA, HONEY, CARROT, PLUM, SPROUT, BISCUIT, LUNA, RIPPLE, PINA, COCOA, TWINKLE,
	SPLASH, SUNNY, MAPLE, DAISY, MELON, LEMON, MERLIN, CORAL, BERRY, MINT, CLOUD, NORI }
enum Gesture { RUB, HOLD, LIFT, PRESS, SPIN, STROKE, FLING }

const MOVES := [Gesture.RUB, Gesture.HOLD, Gesture.SPIN, Gesture.LIFT, Gesture.FLING, Gesture.PRESS,
	Gesture.FLING, Gesture.STROKE, Gesture.SPIN, Gesture.RUB, Gesture.HOLD, Gesture.STROKE,
	Gesture.PRESS, Gesture.LIFT, Gesture.SPIN, Gesture.RUB, Gesture.FLING, Gesture.PRESS,
	Gesture.SPIN, Gesture.STROKE, Gesture.PRESS, Gesture.FLING, Gesture.LIFT, Gesture.HOLD]
const HUES := ["ff5098", "18c3c0", "ffb523", "ff8041", "74b8ff", "3ec584", "f09c45", "9984ff",
	"4ecce8", "ffb02e", "ce845c", "f578bc", "339fee", "ff872e", "f47541", "ff73ac",
	"60c77a", "ffc733", "945fea", "f164ac", "40b5cb", "43cfa6", "b291ff", "41bead"]
const SOUNDS := ["chime", "bounce", "tweets", "smack_boing", "whoosh", "bounce", "smack_squeak", "chime",
	"glass", "tweets", "pd_coffee", "chime", "smack_splat", "combo", "whoosh", "tweets",
	"bounce", "smack_squeak", "smack_zap", "bounce", "drop", "smack_squeak", "whoosh", "glass"]

const START := [
	["Rub back and forth for glitter", "משפשפים מצד לצד כדי לפזר נצנצים"],
	["Hold to blow pearl bubbles", "לוחצים לחיצה ארוכה כדי להפריח בועות"],
	["Spin to call the bees", "מסובבים כדי להזמין דבורים"],
	["Pull up to dig up carrots", "מושכים למעלה כדי לקטוף גזרים"],
	["Flick sideways to go skating", "מחליקים הצידה כדי לגלוש על הקרח"],
	["Pull down for a frog jump", "מושכים למטה כדי לקפוץ כמו צפרדע"],
	["Flick to throw a ball", "מעיפים את הכדור בתנועה מהירה"],
	["Stroke to turn day into night", "מלטפים כדי להפוך יום ללילה"],
	["Spin to make a whirlpool", "מסובבים כדי ליצור מערבולת"],
	["Rub to shake out pineapples", "משפשפים כדי לנער אננסים"],
	["Hold to warm the cocoa", "לוחצים לחיצה ארוכה כדי לחמם את השוקו"],
	["Draw a rainbow with your finger", "מציירים קשת באצבע"],
	["Pull down for a fountain", "מושכים למטה כדי ליצור מזרקה"],
	["Pull up to raise the sun", "מושכים למעלה כדי להעלות את השמש"],
	["Spin up a swirl of leaves", "מסובבים כדי להעיף עלים ברוח"],
	["Rub to grow a garden", "משפשפים כדי להצמיח גינה"],
	["Flick to roll a watermelon", "מגלגלים אבטיח בתנועה מהירה"],
	["Pull down to squeeze lemons", "מושכים למטה כדי לסחוט לימונים"],
	["Spin to cast a spell", "מסובבים כדי להטיל כישוף"],
	["Drag a trail of magic ink", "גוררים כדי לצייר בדיו קסמים"],
	["Pull down for a dino stomp", "מושכים למטה כדי לרקוע כמו דינוזאור"],
	["Flick to start a game of fetch", "מעיפים עצם למשחק עם הכלבלב"],
	["Lift to make a rain cloud", "מרימים כדי ליצור ענן גשם"],
	["Hold to dive for treasure", "לוחצים לחיצה ארוכה כדי לצלול אל האוצר"],
]
const PLAY := [
	["Sweep up the glitter hearts", "אוספים את הלבבות הנוצצים באצבע"],
	["Pop the pearl bubbles", "מפוצצים את בועות הפנינים"],
	["Guide each bee to its flower", "מובילים כל דבורה לפרח"],
	["Pull out each carrot", "מושכים כל גזר למעלה"],
	["Catch the snowflakes", "תופסים את פתיתי השלג"],
	["Jump from pad to pad", "קופצים מעלה לעלה"],
	["Bat the ball back to Biscuit", "מחזירים את הכדור לביסקוויט"],
	["Join the stars to draw a cat", "מחברים כוכבים ומציירים חתול"],
	["Free the little fish", "משחררים את הדגיגים"],
	["Slice the pineapples", "חותכים את האננסים"],
	["Drop marshmallows into the mug", "מכניסים מרשמלו לספל"],
	["Paint the stars with a rainbow", "צובעים את הכוכבים בקשת"],
	["Splash each water drop", "מתיזים את טיפות המים"],
	["Light up the little suns", "מדליקים את השמשות הקטנות"],
	["Brush the leaves away", "מזיזים את העלים באצבע"],
	["Touch the buds to make them bloom", "נוגעים בניצנים כדי שיפרחו"],
	["Slice the rolling melons", "חותכים את האבטיחים המתגלגלים"],
	["Squeeze the lemon slices", "סוחטים את פרוסות הלימון"],
	["Turn each star into a butterfly", "הופכים כל כוכב לפרפר"],
	["Spread the ink into splashes", "מורחים את כתמי הדיו"],
	["Crack the dinosaur eggs", "בוקעים את ביצי הדינוזאור"],
	["Bring the bones back to Mint", "מחזירים את העצמות למנטה"],
	["Brush the clouds aside", "מזיזים את העננים הצידה"],
	["Open the shells to find pearls", "פותחים צדפים כדי למצוא פנינים"],
]

static func hint(id: int, playing := false) -> String:
	var pair: Array = PLAY[id] if playing else START[id]
	return Hebrew.pick(pair[0], pair[1])


static func colour(id: int) -> Color:
	return Color(HUES[id])


static func sound(id: int) -> void:
	Sfx.play(SOUNDS[id], 1.06 + 0.06 * (id % 4), -9.0)
