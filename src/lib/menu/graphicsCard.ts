const softwareRenderer = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** Where the processor has to draw, 3D scenes slow the whole page down. */
export function hasGraphicsCard(): boolean {
	const canvas = document.createElement('canvas');
	const context = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
	if (context === null) return false;
	const names = [String(context.getParameter(context.RENDERER))];
	const details = context.getExtension('WEBGL_debug_renderer_info');
	if (details !== null) {
		names.push(String(context.getParameter(details.UNMASKED_RENDERER_WEBGL)));
	}
	context.getExtension('WEBGL_lose_context')?.loseContext();
	return !names.some((name) => softwareRenderer.test(name));
}
