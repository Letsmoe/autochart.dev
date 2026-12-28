/** Three.js's neutral tones, except that white parts such as a note's arrow end up entirely white. */
import * as THREE from 'three';

const placeholder = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
/** The brightest that neutral tones make of `glow.noteFace`. */
const whitest = 0.91;

const toneShader = /* glsl */ `
	vec3 CustomToneMapping(vec3 color) {
		const float start = 0.76;
		const float room = 1.0 - start;
		color *= toneMappingExposure;
		float least = min(color.r, min(color.g, color.b));
		color -= least < 0.08 ? least - 6.25 * least * least : 0.04;
		float peak = max(color.r, max(color.g, color.b));
		if (peak < start) return color;
		float shown = 1.0 - room * room / (peak + room - start);
		float white = 1.0 - 1.0 / (0.15 * (peak - shown) + 1.0);
		float stretch = mix(1.0, 1.0 / max(shown, ${whitest.toFixed(2)}), smoothstep(start, ${whitest.toFixed(2)}, shown));
		return mix(color * (shown / peak), vec3(shown), white) * stretch;
	}
`;

/** Fills three.js's place for tones of one's own, which nothing else on the site uses. */
export function whiteToneMapping(): THREE.ToneMapping {
	const chunks = THREE.ShaderChunk;
	chunks.tonemapping_pars_fragment = chunks.tonemapping_pars_fragment.replace(
		placeholder,
		toneShader
	);
	return THREE.CustomToneMapping;
}
