shader_type spatial;
render_mode specular_schlick_ggx;
// A glow whose light moves over one merged mesh, each bulb or LED on its own beat (OfficeAmbient): the string lights
// on the terrace twinkle and the smart speaker's lights run round, as the web's per-bulb and per-LED materials do.
// energy = base + amp * wave(speed * TIME + phase), with wave 0: sin, 1: max(0, sin). The phase comes from where the
// vertex is in the mesh (its own space): phase_xz per metre along x and z, plus phase_around per radian around the
// mesh's own y axis. One bulb is small next to the gap between bulbs, so its light is all but even.

uniform vec4 albedo : source_color = vec4(1.0);
uniform vec4 emission : source_color = vec4(1.0);
uniform float roughness : hint_range(0.0, 1.0) = 0.5;
uniform float base = 2.4;
uniform float amp = 0.6;
uniform float speed = 2.0;
uniform int wave = 0;
uniform vec2 phase_xz = vec2(0.0);
uniform float phase_around = 0.0;

varying float energy;

void vertex() {
	float ph = dot(VERTEX.xz, phase_xz);
	if (phase_around != 0.0 && dot(VERTEX.xz, VERTEX.xz) > 1e-8) {
		ph += phase_around * atan(VERTEX.x, VERTEX.z);
	}
	float s = sin(TIME * speed + ph);
	energy = base + amp * (wave == 1 ? max(0.0, s) : s);
}

void fragment() {
	ALBEDO = albedo.rgb;
	ROUGHNESS = roughness;
	EMISSION = emission.rgb * energy;
}
