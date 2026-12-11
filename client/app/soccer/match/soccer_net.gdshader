// SPDX-License-Identifier: Apache-2.0
// A goal's net: a square mesh of white cord (alpha), seen from both sides. A goal pushes it out where the ball hits
// (hit: the ball's place in the net's own space, amount: how far, fading).
shader_type spatial;
render_mode cull_disabled, depth_draw_opaque, blend_mix;

uniform float cell = 0.12;
uniform float cord = 0.016;
uniform vec3 colour : source_color = vec3(0.96, 0.97, 0.98);
uniform vec3 hit = vec3(0.0, -100.0, 0.0);
uniform float amount = 0.0;
uniform vec3 push_dir = vec3(1.0, 0.0, 0.0);

varying vec3 lp;
varying vec3 ln;

void vertex() {
	ln = NORMAL;
	lp = VERTEX;
	float d2 = dot(VERTEX - hit, VERTEX - hit);
	VERTEX += push_dir * amount * exp(-d2 / 0.45);
}

void fragment() {
	// the cord on a grid in the plane each face spans (the faces are square to the net's own axes)
	vec3 an = abs(ln);
	vec2 uv = an.x > an.y && an.x > an.z ? lp.yz : (an.y > an.z ? lp.xz : lp.xy);
	vec2 g = abs(fract(uv / cell + 0.5) - 0.5) * cell;
	float w = min(g.x, g.y);
	float aa = max(fwidth(w), 0.0005);
	float a = 1.0 - smoothstep(cord * 0.5 - aa, cord * 0.5 + aa, w);
	// far away the cords blur into a light veil instead of flickering
	a = max(a, clamp(aa / cell * 3.0, 0.0, 0.35));
	if (a < 0.02) {
		discard;
	}
	ALBEDO = colour;
	ALPHA = a * 0.9;
	ROUGHNESS = 0.8;
}
