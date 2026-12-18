// SPDX-License-Identifier: Apache-2.0
// Extra ink on the athlete shirt, fitted to its seam and hem. ShirtArt's
// number, nameplate, front crest and any original pattern remain visible.
shader_type spatial;
render_mode blend_mix, depth_draw_never;

uniform sampler2D jersey : source_color, filter_linear_mipmap, repeat_enable;
uniform vec3 dye : source_color;

void fragment() {
	vec2 pc = fwidth(UV);
	float aa = min(0.051, pc.x + pc.y);
	// The front seam is U=0. The name and large back number are at U=0.5.
	float arc = abs(fract(UV.x + 0.5) - 0.5);
	float h = UV.y;
	vec3 base = texture(jersey, UV).rgb;
	float reserve = 1.0 - smoothstep(0.104, 0.286, length(base - dye));
	float broad = 0.54 + 0.31 * cos((arc * 8.0 + h * 0.13) * 6.28318);
	vec3 panel = mix(dye, vec3(0.006, 0.014, 0.049), 0.27 + 0.38 * h);
	float side = 1.0 - smoothstep(0.039, 0.062 + aa, abs(arc - 0.225));
	float apex = h - abs(0.5 - abs(0.5 - arc * 2.0)) * 0.55;
	float gold = 1.0 - smoothstep(0.004, 0.011 + aa, abs(arc - 0.17));
	float trim = (1.0 - smoothstep(0.0, 0.023 + aa, abs(h - 0.95)));
	float stripe = 1.0 - smoothstep(0.007, 0.024 + aa, abs(apex - 0.57));
	float emblem = smoothstep(0.24, 0.288, arc);
	// Darker, woven V's gradually merge into the team colour at distance.
	float stitches = smoothstep(0.4, 0.55, fract(apex * 12.0)) * (1.0 - smoothstep(0.01, 0.04, pc.y));
	float detail = (1.0 - smoothstep(0.029, 0.062, pc.x));
	float piping = max(gold * smoothstep(0.21, 0.73, h), max(trim * 0.74, stripe * (1.0 - emblem) * 0.55));
	vec3 cloth = mix(panel, vec3(0.007, 0.017, 0.047), side);
	vec3 print_col = mix(cloth, vec3(0.94, 0.591, 0.143), piping);
	float pigment = max(side * 0.86, max(0.147 + broad * 0.17 + 0.12 * stitches, 0.85 * piping));
	ALBEDO = print_col;
	ROUGHNESS = 0.75;
	SPECULAR = 0.22;
	ALPHA = detail * reserve * pigment;
}
