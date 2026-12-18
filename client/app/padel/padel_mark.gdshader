// SPDX-License-Identifier: Apache-2.0
// The mark on the padel court where the next ball comes down (PadelMark): a ring, or a star with straight edges, and a
// circle that closes on it. Lines, not a picture: they are `wide` metres, and never thinner than `thin` pixels, so they
// are as clear on an upright phone, where the court is a narrow strip far away, as close by.
shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;

uniform vec2 court;             // half of the court (m): nothing is drawn beside it
uniform float ring;             // the ring's radius (m)
uniform float points;           // a star's points; 0: the ring
uniform vec2 reach;             // how far its points and its notches are from the middle (m)
uniform vec3 white;
uniform vec3 gold;
uniform vec3 ink;
uniform float wide;             // a line (m); the closing circle's is about half of it
uniform float thin = 1.0;       // half a line is never thinner than this (pixels of the picture)
uniform float spin = 0.0;       // the star's turn (radians)
uniform float grown = 1.0;      // the size, as a part of its own
uniform float gap = 0.0;        // how far the closing circle still is from it (m)
uniform float closing = 0.0;    // how strong that circle is
uniform float filled = 0.0;     // how full it is inside
uniform float shown = 0.0;

const float EDGE = 1.5;         // the dark edge beside each line (pixels)
const float SHADOW = 4.5;       // and the soft dark shadow beside that (pixels)

varying vec2 from_mid;
varying vec2 on_court;

void vertex() {
	on_court = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xz;
	from_mid = on_court - MODEL_MATRIX[3].xz;
}

// How far a point is outside the form (+) or inside it (-), in metres.
float outline(vec2 p) {
	float r = length(p) / grown;
	if (points < 1.0) {
		return (r - ring) * grown;
	}
	float part = PI / points;   // the angle from a point of the star to its notch
	float q = abs(fract((atan(p.y, p.x) + spin) / (2.0 * part)) - 0.5) * 2.0 * part;   // and from the nearest point to here
	vec2 tip = vec2(reach.x, 0.0);
	vec2 edge = normalize(reach.y * vec2(cos(part), sin(part)) - tip);
	return dot(r * vec2(cos(q), sin(q)) - tip, vec2(edge.y, -edge.x)) * grown;
}

// A line where d is 0, at least `half_wide` metres to each side of it, and `more` pixels.
float line(float d, float px, float half_wide, float more) {
	float w = max(half_wide, thin * px) + more * px;
	float soft = (0.75 + 0.6 * more) * px;
	return 1.0 - smoothstep(w - soft, w + soft, abs(d));
}

void over(inout vec4 under, vec3 c, float a) {
	under = vec4(under.rgb * (1.0 - a) + c * a, under.a * (1.0 - a) + a);
}

void fragment() {
	float d = outline(from_mid);
	float c = length(from_mid) - (points < 1.0 ? ring : reach.x) * grown - gap;
	// metres a pixel, across each line
	float d_px = max(length(vec2(dFdx(d), dFdy(d))), 0.00001);
	float c_px = max(length(vec2(dFdx(c), dFdy(c))), 0.00001);
	if (shown <= 0.0 || abs(on_court.x) > court.x || abs(on_court.y) > court.y) {
		discard;
	}
	vec3 tint = points < 1.0 ? white : gold;
	vec4 col = vec4(0.0);
	over(col, tint, (1.0 - smoothstep(-d_px, d_px, d)) * filled);
	// under each line a soft dark shadow and a thin dark edge: the line reads on the pale court and on its white lines,
	// without colour too (light between dark), and in a small copy of the picture (the shadow is wide enough to stay)
	over(col, ink, max(line(d, d_px, wide * 0.5, SHADOW) * 0.24, line(c, c_px, wide * 0.28, SHADOW * 0.6) * 0.16 * closing));
	over(col, ink, max(line(d, d_px, wide * 0.5, EDGE) * 0.85, line(c, c_px, wide * 0.28, EDGE * 0.7) * 0.6 * closing));
	over(col, tint, max(line(d, d_px, wide * 0.5, 0.0), line(c, c_px, wide * 0.28, 0.0) * closing));
	if (col.a < 0.004) {
		discard;
	}
	ALBEDO = col.rgb / col.a;
	ALPHA = col.a * shown;
}
