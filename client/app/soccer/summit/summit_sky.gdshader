// SPDX-License-Identifier: Apache-2.0
// Last light over the peaks. The arc of the visible sky is pinned to the
// world. The scene's own photographic sky still lights the pitch and players.
shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled;

uniform float evening;
uniform sampler2D cloud : filter_linear_mipmap, repeat_enable;
varying vec3 direction;

void vertex() {
	direction = VERTEX;
}

vec2 sample_at(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.11369, 0.13787));
	q += dot(q, q.yzx + 33.33);
	return fract((q.xx + q.yz) * q.zy);
}

void fragment() {
	vec3 view = normalize(direction);
	float height = view.y;
	vec2 uv = vec2(atan(view.x, -view.z) / (2.0 * PI), height);
	vec2 clouds = texture(cloud, uv * vec2(2.0, 2.5)).gb;
	float wisp = smoothstep(0.46, 0.75, clouds.g * 0.8 + clouds.r * 0.2);
	wisp *= smoothstep(0.14, 0.24, height) * (1.0 - smoothstep(0.4, 0.63, height));
	float low = 1.0 - smoothstep(0.02, 0.36, height);
	float sunset = 0.5 + 0.5 * dot(view, normalize(vec3(-0.64, 0.0, -0.72)));
	float high = smoothstep(0.08, 0.47, height);
	vec3 day = mix(vec3(0.042, 0.267, 0.67), vec3(0.635, 0.87, 1.0), low);
	day += wisp * vec3(0.33, 0.37, 0.411);
	vec3 night = mix(vec3(0.003, 0.008, 0.046), vec3(0.082, 0.076, 0.263), 1.0 - high);
	night += vec3(0.73, 0.205, 0.088) * (low * low * 1.23 + 0.12 * wisp) * sunset;
	night += vec3(0.009, 0.054, 0.175) * (1.0 - sunset) * low;
	// Stars are distant enough to keep their position through an orbit.
	vec2 cell = uv * vec2(192.0, 31.0);
	vec2 sample_pos = sample_at(floor(cell));
	float pts = length(fract(cell) - 0.22 - 0.56 * sample_pos);
	float aa = min(0.032, fwidth(cell.y) * 0.73 + 0.002);
	float star = (1.0 - smoothstep(0.01 - aa, 0.024 + aa, pts)) * step(0.83, sample_pos.y);
	night += vec3(0.79, 0.872, 1.0) * star * sample_pos.x * (1.0 - low);
	// Warm full moon on the western shoulder. A broad soft halo and very
	// faint markings work without glare or a post-process on mobile.
	vec3 aim = normalize(vec3(-0.43, 0.228, -1.0));
	float d = length(view - aim);
	float rim = max(fwidth(d), 0.0003);
	float core = 1.0 - smoothstep(0.0188 - rim, 0.0188 + rim, d);
	float halo = 0.3 * exp(-48.0 * d) + 0.12 * exp(-12.0 * d);
	float detail = texture(cloud, (view - aim).xy * vec2(9.0, 7.0)).g;
	night += vec3(1.37, 1.04, 0.628) * (halo + core * (1.12 + detail * 0.76));
	vec3 col = mix(day, night, evening);
	ALBEDO = OUTPUT_IS_SRGB ? sqrt(col) : col;
}
