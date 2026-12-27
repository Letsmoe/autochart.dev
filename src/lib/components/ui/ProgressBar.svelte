<!-- @component What is being done and how far it has come, as a beam of light with a bright tip. -->
<script lang="ts">
	interface Props {
		label: string;
		/** From 0 to 1. */
		fraction: number;
	}

	let { label, fraction }: Props = $props();

	let percent = $derived(Math.round(Math.min(1, Math.max(0, fraction)) * 100));
</script>

<div style:--share="{percent}%">
	<div class="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
		<span>{label}</span>
		<span class="menu-text text-xl tabular-nums" aria-hidden="true">{percent}%</span>
	</div>
	<div
		class="track"
		role="progressbar"
		aria-label={label}
		aria-valuemin="0"
		aria-valuemax="100"
		aria-valuenow={percent}
	>
		<div class="beam"></div>
		<div class="tip"></div>
	</div>
</div>

<style>
	.track {
		position: relative;
		height: 0.6rem;
		border-radius: 1rem;
		background-color: rgb(2 5 14 / 0.8);
		box-shadow:
			inset 0 1px 3px rgb(0 0 0 / 0.8),
			0 0 0 1px rgb(255 255 255 / 0.12);
	}

	/* As wide as the track and uncovered from the left, so the colours stay in their places */
	.beam {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: inherit;
		background:
			linear-gradient(180deg, rgb(255 255 255 / 0.45), transparent 55%),
			linear-gradient(90deg, var(--neon-pink), #8f6bff 50%, var(--neon-cyan));
		clip-path: inset(0 calc(100% - var(--share)) 0 0 round 1rem);
		transition: clip-path 350ms ease-out;
	}

	/* Light that runs along the beam, so that a long step does not look stuck */
	.beam::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(
			100deg,
			transparent 35%,
			rgb(255 255 255 / 0.7) 50%,
			transparent 65%
		);
		animation: run 1.6s ease-in-out infinite;
	}

	.tip {
		position: absolute;
		top: 50%;
		left: clamp(0.3rem, var(--share), calc(100% - 0.3rem));
		width: 0.28rem;
		height: 1.05rem;
		border-radius: 1rem;
		background-color: white;
		box-shadow:
			0 0 8px white,
			0 0 18px 2px color-mix(in srgb, var(--neon-pink), var(--neon-cyan) var(--share));
		translate: -50% -50%;
		rotate: 14deg;
		transition: left 350ms ease-out;
	}

	@keyframes run {
		from {
			translate: -60% 0;
		}
		to {
			translate: 60% 0;
		}
	}
</style>
