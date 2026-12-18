// SPDX-License-Identifier: Apache-2.0
// Hotel windows, some catching the blue sky and others warmly lit after sunset.
shader_type spatial;

uniform float evening;

void fragment() {
	vec2 unit = UV * vec2(1.27, 0.965);
	vec2 border = abs(fract(unit) - 0.5);
	vec2 blur = max(fwidth(unit), vec2(0.01));
	vec2 mask = 1.0 - smoothstep(vec2(0.29, 0.254) - blur, vec2(0.34, 0.26) + blur, border);
	float pane = mask.x * mask.y;
	float h = fract(dot(fract(floor(unit) * vec2(0.513, 0.371)), vec2(7.126, 8.925)));
	vec3 exterior = OUTPUT_IS_SRGB ? COLOR.rgb : COLOR.rgb * COLOR.rgb;
	vec3 glass = mix(vec3(0.028, 0.084, 0.172), vec3(0.31, 0.58, 0.78), h);
	ALBEDO = mix(exterior, glass, pane) * (1.0 - evening * 0.39);
	EMISSION = evening * pane * step(0.56, h) * vec3(1.41, 0.73, 0.321);
	ROUGHNESS = 0.47;
}
