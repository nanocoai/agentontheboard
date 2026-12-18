shader_type spatial;
// A character's face from a baked atlas: the eyes/brows half and the mouth half each come from a tile, and each
// half cross-fades between its previous and current tile. Tiles are laid out row-major from the top-left.
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D atlas : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform vec2 grid = vec2(8.0, 5.0);
uniform float split_v = 0.55;
uniform float upper_from = 0.0;
uniform float upper_to = 0.0;
uniform float upper_mix : hint_range(0.0, 1.0) = 1.0;
uniform float lower_from = 0.0;
uniform float lower_to = 0.0;
uniform float lower_mix : hint_range(0.0, 1.0) = 1.0;
uniform float roughness : hint_range(0.0, 1.0) = 0.3;
uniform float feather = 0.02;
// Self-lit displays can keep their painted highlights under a desk lamp or in shade.
uniform float display_glow : hint_range(0.0, 1.0) = 0.0;

vec4 tile(float idx, vec2 uv) {
	float col = mod(idx, grid.x);
	float row = floor(idx / grid.x);
	vec2 cell = (vec2(col, row) + clamp(uv, vec2(0.002), vec2(0.998))) / grid;
	return texture(atlas, cell);
}

void fragment() {
	vec2 uv = UV;
	vec4 up = mix(tile(upper_from, uv), tile(upper_to, uv), upper_mix);
	vec4 lo = mix(tile(lower_from, uv), tile(lower_to, uv), lower_mix);
	float w = smoothstep(split_v - feather, split_v + feather, uv.y);
	vec4 c = mix(up, lo, w);
	ALBEDO = c.rgb;
	EMISSION = c.rgb * display_glow;
	ALPHA = c.a;
	ALPHA_SCISSOR_THRESHOLD = 0.5;
	ROUGHNESS = roughness;
	SPECULAR = 0.5;
}
