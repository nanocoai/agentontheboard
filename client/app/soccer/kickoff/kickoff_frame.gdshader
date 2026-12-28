// SPDX-License-Identifier: Apache-2.0
// Rolled powder-coated steel with a thin dark underside. When the camera
// looks through the near net, the crossbar clears the keeper's head.
shader_type spatial;
render_mode cull_back, unshaded, blend_mix, depth_prepass_alpha;

varying float visible_bar;

void vertex() {
	float behind = INV_VIEW_MATRIX[2].x * sign(VERTEX.x);
	float frame = step(abs(VERTEX.z), 3.45);
	visible_bar = 1.0 - .61 * frame * smoothstep(.32, .56, behind) * smoothstep(.08, 1.86, VERTEX.y);
	float light = .81 + .19 * dot(NORMAL, vec3(-.25, .92, .3));
	COLOR.rgb *= light;
	if (!OUTPUT_IS_SRGB) {
		COLOR.rgb *= COLOR.rgb;
	}
}

void fragment() {
	float edge = smoothstep(.05, .6, dot(normalize(NORMAL), VIEW));
	ALBEDO = COLOR.rgb * (.5 + .5 * edge);
	ALPHA = visible_bar;
}
