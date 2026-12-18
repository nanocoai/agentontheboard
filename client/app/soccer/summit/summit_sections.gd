# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## The gala seats behind the club's own benches and bleachers. The original seat
## coordinates remain free for real people. Local +Z faces the pitch, local X
## follows a row. Shared by the offline shell builder and the crowd in the app.

const DEPTH := 0.72
const RISE := 0.41
const SEAT := 0.62

# Centre of first riser, rotation (degrees), span, rows, colour group, visibility group.
const TIERS := [
	[Vector3(0, 5.82, -18.2), 0, 21.6, 5, 0, "Galleries"],
	[Vector3(-14.0, 1.20, -15.9), 0, 6.35, 10, 0, "Galleries"],
	[Vector3(14.0, 1.20, -15.9), 0, 6.35, 10, 1, "Galleries"],
	[Vector3(-19.45, 1.37, -13.75), 45, 6.0, 10, 0, "WestGallery"],
	[Vector3(-21.32, 1.72, 0), 90, 22.65, 10, 0, "WestGallery"],
	[Vector3(-19.45, 1.37, 13.75), 135, 6.0, 8, 0, "CornerGallery"],
	[Vector3(0, 0.68, 17.1), 180, 34.2, 6, 1, "SouthGallery"],
	[Vector3(32.2, 1.25, 1.0), -90, 26.0, 9, 1, "EastGallery"]
]


static func frame(section: Array) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, deg_to_rad(section[1])), section[0])


static func aisle(x: float, span: float) -> bool:
	return absf(x) > span * 0.5 - 0.46 or (span > 10.0 and absf(absf(x) - 5.0) < 0.47)
