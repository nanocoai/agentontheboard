// SPDX-License-Identifier: Apache-2.0
// Soften the nearest mesh when the viewer is behind the goal. The keeper
// and the ball stay visible through the net in portrait and end-on shots.
shader_type spatial;
render_mode cull_disabled, unshaded, depth_draw_never;

uniform sampler2D rope : repeat_enable, filter_linear_mipmap;
varying float strength;

void vertex() {
	float behind = INV_VIEW_MATRIX[2].x * sign(MODEL_MATRIX[3].x);
	strength = 1.0 - .78 * smoothstep(.34, .57, behind);
}

void fragment() {
	ALBEDO = vec3(.90, .95, 1.0);
	ALPHA = texture(rope, UV).a * strength;
}
