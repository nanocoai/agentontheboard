// SPDX-License-Identifier: Apache-2.0
// One shared mesh, with local team paint, gold inlay and a small enamel lamp.
shader_type spatial;

uniform vec3 paint : source_color;
uniform vec3 lamp : source_color;

void fragment() {
	float stripe = (1.0 - step(0.12, COLOR.g)) * step(0.9, COLOR.r);
	float glow = step(0.5, COLOR.b);
	vec3 enamel = OUTPUT_IS_SRGB ? COLOR.rgb : COLOR.rgb * COLOR.rgb;
	ALBEDO = mix(mix(enamel, paint, stripe), lamp, glow);
	EMISSION = lamp * glow * 1.7;
	METALLIC = 0.19;
	ROUGHNESS = 0.27;
	CLEARCOAT = 0.32;
	CLEARCOAT_ROUGHNESS = 0.21;
}
