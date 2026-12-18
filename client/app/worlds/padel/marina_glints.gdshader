// SPDX-License-Identifier: Apache-2.0
shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never;

// One simplified silhouette per yacht, all in one draw. Project its reflection onto the water
// from the current camera, then break the edges on the same waves as the main sea surface.
uniform sampler2D ripple : repeat_enable, filter_linear_mipmap;
uniform float evening = 0.0;
uniform float speed = 1.0;
varying vec2 sea;
varying float height;

void vertex() {
	vec3 eye = CAMERA_POSITION_WORLD - MODEL_MATRIX[3].xyz;
	height = max(VERTEX.y, 0.0);
	float along = clamp((eye.y - 0.036) / max(eye.y + height, 0.01), 0.0, 1.0);
	VERTEX = mix(eye, vec3(VERTEX.x, -height, VERTEX.z), along);
	VERTEX.x += 0.07 * sin(TIME * speed * 1.6 + VERTEX.z * 8.5);
	sea = VERTEX.xz;
}

void fragment() {
	float t = TIME * speed;
	vec3 wave = texture(ripple, sea * vec2(0.058, 0.144) + t * vec2(-0.004, -0.012)).rgb;
	float broken = smoothstep(0.26, 0.76, wave.b + wave.g * 0.28 - 0.17);
	float behind = 1.0 - smoothstep(0.5, 10.0, height);
	float lantern = smoothstep(7.15, 7.5, height) * (1.0 - smoothstep(8.3, 8.9, height));
	vec3 day = pow(COLOR.rgb, vec3(2.2)) * vec3(0.67, 0.86, 0.97) + vec3(0.001, 0.10, 0.14);
	vec3 night = day * 0.14 + vec3(2.5, 1.07, 0.19) * lantern;
	vec3 reflection = mix(day, night, evening);
	ALBEDO = OUTPUT_IS_SRGB ? pow(reflection, vec3(0.4545)) : reflection;
	ALPHA = (0.06 + 0.58 * behind + lantern * evening * 0.7) * broken;
}
