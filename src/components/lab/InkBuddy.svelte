<script lang="ts">
	import { onMount } from 'svelte';
	import { Buddy, clamp, type Point } from './ink-buddy';
	let { locale = 'en', autoplay = false }: { locale?: 'en' | 'tr'; autoplay?: boolean } = $props();
	const buddy = new Buddy();
	let stage: SVGSVGElement;
	let joints = $state.raw(buddy.joints);
	let tail = $state.raw(buddy.scarf);
	let gaze = $state.raw<Point>({ x: 0, y: 0 });
	let blink = $state(false),
		surprised = $state(false),
		hot = $state(false);
	let active = $state<number>();
	const head = $derived(joints[0]);
	const neck = $derived(joints[1]);
	const angle = $derived((Math.atan2(head.x - neck.x, neck.y - head.y) * 180) / Math.PI);
	const path = (...points: Point[]) => 'M' + points.map((p) => p.x + ' ' + p.y).join(' L');
	function point(e: PointerEvent) {
		const screen = stage.getScreenCTM()!;
		return new DOMPoint(e.clientX, e.clientY).matrixTransform(screen.inverse());
	}
	function down(e: PointerEvent) {
		if (active !== undefined || e.button !== 0 || !buddy.grab(point(e))) return;
		e.preventDefault();
		active = e.pointerId;
		stage.setPointerCapture(active);
	}
	function move(e: PointerEvent) {
		if (active !== undefined && active !== e.pointerId) return;
		buddy.target = point(e);
		hot = buddy.pick(buddy.target) >= 0;
	}
	function release(e: PointerEvent) {
		if (active !== e.pointerId) return;
		active = undefined;
		buddy.drop();
		hot = false;
	}
	function leave() {
		if (active === undefined) {
			buddy.target = undefined;
			hot = false;
		}
	}
	function key(e: KeyboardEvent) {
		if (e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		if (e.repeat || buddy.loose) return;
		buddy.grab(head);
		buddy.drop();
		for (const p of buddy.previous) p.y += 5;
	}
	onMount(() => {
		let last = performance.now(),
			acc = 0,
			t = 0,
			frame = 0;
		let lift: Point | undefined;
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		function tick(now: number) {
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			acc += dt;
			while (acc >= 1 / 120) {
				acc -= 1 / 120;
				t += 1 / 120;
				if (autoplay) {
					const phase = t % 6;
					if (phase < 2) {
						buddy.target = { x: buddy.joints[2].x + 87, y: 184 - 57 * Math.sin(phase * 2.7) };
					} else if (phase < 3.4) {
						if (!lift) {
							lift = { ...buddy.joints[6] };
							buddy.grab(lift);
						}
						const u = (phase - 2) / 1.4;
						buddy.target = {
							x: lift.x + (240 - lift.x) * Math.min(1, u * 3) + 49 * Math.sin(u * 6.28),
							y: lift.y + (74 - lift.y) * Math.min(1, u * 3),
						};
					} else if (lift) {
						buddy.drop();
						lift = undefined;
					}
				}
				buddy.step();
			}
			joints = buddy.joints.map((p) => ({ ...p }));
			tail = [...buddy.scarf];
			const target = buddy.target;
			const dx = target ? target.x - head.x : 0,
				dy = target ? target.y - head.y : 0;
			const d = Math.max(85, Math.hypot(dx, dy));
			const ease = 1 - Math.exp(-dt * 16);
			gaze = {
				x: gaze.x + ((dx / d) * 10 - gaze.x) * ease,
				y: gaze.y + ((dy / d) * 8 - gaze.y) * ease,
			};
			blink = !motion.matches && t % 3.7 > 3.55;
			surprised = buddy.loose;
			frame = requestAnimationFrame(tick);
		}
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	});
</script>

<svg
	bind:this={stage}
	viewBox="0 0 480 380"
	class:preview={autoplay}
	class:cursor-grabbing={active !== undefined}
	class:cursor-grab={hot && active === undefined}
	role="button"
	tabindex={autoplay ? -1 : 0}
	aria-label={locale === 'tr'
		? 'Çöp Adam. Zıplatmak için boşluk tuşuna bas.'
		: 'Ink Buddy. Press Space to jump.'}
	onpointerdown={down}
	onpointermove={move}
	onpointerleave={leave}
	onpointerup={release}
	onpointercancel={release}
	onlostpointercapture={release}
	onkeydown={key}
>
	<ellipse
		cx={joints[2].x}
		cy="322"
		rx={clamp(64 + (joints[2].y - 236) * 0.28, 19, 80)}
		ry="5"
		fill="currentColor"
		opacity=".105"
	/>
	<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
		<path d={path(head, neck, joints[2])} stroke-width="8" />
		{#each [3, 5, 7, 9] as i (i)}
			{@const end = joints[i + 1]}
			<path d={path(joints[i < 7 ? 1 : 2], joints[i], end)} stroke-width="7" />
			{#if i < 7}
				<circle cx={end.x} cy={end.y} r="5.8" fill="currentColor" />
			{:else}
				<path d={path(end, { x: end.x + (i === 7 ? -11 : 11), y: end.y })} stroke-width="10" />
			{/if}
		{/each}
		<path d={path(neck, tail[0], tail[1])} stroke="#e8753d" stroke-width="10" />
		<g transform={`translate(${neck.x} ${neck.y}) rotate(${angle})`}>
			<path d="M-10 -2 Q0 2 10 -2" stroke="#ff9556" stroke-width="12" />
		</g>
		<g transform={`translate(${head.x} ${head.y}) rotate(${angle})`}>
			<circle r="26" fill={autoplay ? 'var(--surface)' : 'var(--bg)'} stroke-width="6" />
			<g transform={`translate(${gaze.x} ${gaze.y})`}>
				{#each [-7, 7] as x (x)}
					<path d={blink ? `M${x - 2} -2h4` : `M${x} -5v4`} stroke-width={blink ? 2.5 : 4} />
				{/each}
				{#if surprised}
					<ellipse cy="8" rx="2.5" ry="3.5" stroke-width="2.5" />
				{:else}
					<path d="M-4 7 Q0 11 4 7" stroke-width="2.6" />
				{/if}
			</g>
		</g>
	</g>
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		max-width: 590px;
		margin: auto;
		touch-action: none;
		user-select: none;
		color: var(--fg);
		overflow: visible;
	}
	.preview {
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
