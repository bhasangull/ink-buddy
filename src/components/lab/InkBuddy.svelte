<script lang="ts">
	import { onMount } from 'svelte';
	import { Buddy, type Point } from './ink-buddy';
	let { locale = 'en', autoplay = false }: { locale?: 'en' | 'tr'; autoplay?: boolean } = $props();
	const buddy = new Buddy();
	let stage: SVGSVGElement;
	let space: HTMLDivElement;
	let viewBox = $state('0 0 480 380');
	let ink = $state(0);
	function size() {
		const rect = space.getBoundingClientRect();
		const width = document.documentElement.clientWidth;
		const height = Math.round(rect.bottom + window.scrollY);
		if (width <= 0 || height <= 0) return;
		const scale = Math.min(1.48, Math.max(0.86, width / 660), height / 320);
		const w = width / scale,
			h = height / scale;
		stage.style.width = width + 'px';
		stage.style.height = height + 'px';
		stage.style.left = -rect.left + 'px';
		viewBox = [240 - w / 2, 350 - h, w, h].join(' ');
		buddy.resize(w, h);
	}
	function stroke(a: Point, b: Point, c: Point, id: number, phase: number) {
		const drift = Math.sin(phase * 7 + id) * 0.72;
		const mx = (a.x + b.x) * 0.5 + drift,
			my = (a.y + b.y) * 0.5 - drift;
		const nx = (b.x + c.x) * 0.5 - drift,
			ny = (b.y + c.y) * 0.5 + drift;
		const entry = `${b.x * 0.75 + mx * 0.25} ${b.y * 0.75 + my * 0.25}`;
		const exit = `${b.x * 0.75 + nx * 0.25} ${b.y * 0.75 + ny * 0.25}`;
		return `M${a.x} ${a.y} Q${mx} ${my} ${entry} Q${b.x} ${b.y} ${exit} Q${nx} ${ny} ${c.x} ${c.y}`;
	}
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
		const screen = stage.getScreenCTM();
		if (!screen) return;
		const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(screen.inverse());
		return Number.isFinite(p.x) && Number.isFinite(p.y) ? p : undefined;
	}
	function down(e: PointerEvent) {
		e.preventDefault();
		stage.blur();
		const p = point(e);
		if (!p || active !== undefined || e.button !== 0 || !buddy.grab(p)) return;
		active = e.pointerId;
		stage.setPointerCapture(active);
	}
	function move(e: PointerEvent) {
		if (active !== undefined && active !== e.pointerId) return;
		const p = point(e);
		if (!p) return;
		buddy.target = p;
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
		buddy.drop(true);
		for (const p of buddy.previous) p.y += 5;
	}
	onMount(() => {
		let last = performance.now(),
			acc = 0,
			t = 0,
			frame = 0;
		let lift: Point | undefined;
		const observer = new ResizeObserver(size);
		if (!autoplay) {
			size();
			observer.observe(space);
			observer.observe(document.documentElement);
			window.addEventListener('pointermove', move);
			window.addEventListener('blur', leave);
		}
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
						buddy.target = { x: buddy.joints[2].x + 58, y: 206 - 35 * Math.sin(phase * 2.7) };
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
				x: gaze.x + ((dx / d) * 8 - gaze.x) * ease,
				y: gaze.y + ((dy / d) * 6 - gaze.y) * ease,
			};
			ink = motion.matches ? 0 : Math.floor(t * 8);
			blink = !motion.matches && t % 3.7 > 3.55;
			surprised = buddy.loose;
			frame = requestAnimationFrame(tick);
		}
		frame = requestAnimationFrame(tick);
		return () => {
			observer.disconnect();

			window.removeEventListener('pointermove', move);
			window.removeEventListener('blur', leave);
			cancelAnimationFrame(frame);
		};
	});
</script>

<div bind:this={space} class:space={!autoplay} class:tile={autoplay}>
	<svg
		bind:this={stage}
		{viewBox}
		class:preview={autoplay}
		class:cursor-grabbing={active !== undefined}
		class:cursor-grab={hot && active === undefined}
		role="button"
		tabindex={autoplay ? -1 : 0}
		aria-label={locale === 'tr'
			? 'Çöp Adam. Zıplatmak için boşluk tuşuna bas.'
			: 'Ink Buddy. Press Space to jump.'}
		onpointerdown={down}
		onpointerup={release}
		onpointercancel={release}
		onlostpointercapture={release}
		onkeydown={key}
	>
		<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
			<path d={stroke(head, neck, joints[2], 0, ink)} stroke-width="6" />
			{#each [3, 5, 7, 9] as i (i)}
				{@const end = joints[i + 1]}
				<path d={stroke(joints[i < 7 ? 1 : 2], joints[i], end, i, ink)} stroke-width="5" />
				{#if i < 7}
					<circle cx={end.x} cy={end.y} r="4.6" fill="currentColor" />
				{:else}
					<path
						transform={`translate(${end.x} ${end.y}) scale(${i === 7 ? -1 : 1} 1)`}
						d="M-2 1 Q-2 -5 3 -4 Q13 -3 13 1 Q10 3 -2 2Z"
						fill="currentColor"
						stroke-width="2.5"
					/>
				{/if}
			{/each}
			<path d={stroke(neck, tail[0], tail[1], 2, ink)} stroke="#de603d" stroke-width="10" />
			<g transform={`translate(${neck.x} ${neck.y}) rotate(${angle})`}>
				<path d="M-12 -1 Q-2 4 12 -2" stroke="#ff8552" stroke-width="11" />
			</g>
			<g transform={`translate(${head.x} ${head.y}) rotate(${angle})`}>
				<path d="M-4 -26 C-6 -32 -10 -35 -14 -34 M-3 -26 Q-1 -35 5 -37" stroke-width="3.4" />
				<path
					d="M-29 3 C-29 -15 -16 -28 -1 -28 C17 -29 29 -15 29 4 C29 20 17 26 0 26 C-18 26 -29 20 -29 3Z"
					fill="#fff4df"
					stroke="var(--buddy-outline)"
					stroke-width="3.5"
				/>
				<g transform={`translate(${gaze.x} ${gaze.y + 2})`} stroke="#392f29">
					{#each [-1, 1] as side (side)}
						<ellipse cx={side * 14} cy="5" rx="3.5" ry="1.9" fill="#f4ad89" stroke="none" />
						<path
							d={blink ? `M${side * 9 - 2} -1h4` : `M${side * 9} -4v3`}
							stroke-width={blink ? 2 : 4.4}
						/>
					{/each}
					{#if surprised}
						<ellipse cy="6" rx="2.3" ry="2.8" fill="#392f29" stroke-width="1" />
					{:else}
						<path d="M-3 5 Q0 8.5 3 5" stroke-width="2.1" />
					{/if}
				</g>
			</g>
		</g>
		{#if !autoplay}
			<g class="hit">
				<circle cx={head.x} cy={head.y} r="34" fill="transparent" />
				<path
					d={path(head, neck, joints[2]) +
						path(joints[4], joints[3], neck, joints[5], joints[6]) +
						path(joints[8], joints[7], joints[2], joints[9], joints[10])}
					fill="none"
					stroke="transparent"
					stroke-width="40"
					stroke-linecap="round"
				/>
			</g>
		{/if}
	</svg>
</div>

<style>
	.space {
		position: relative;
		height: max(320px, 100svh - 385px);
		pointer-events: none;
	}
	svg {
		display: block;
		user-select: none;
		color: var(--fg);
		--buddy-outline: color-mix(in srgb, var(--fg) 90%, #8f7157);
		pointer-events: none;
	}
	.space svg {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 100%;
		height: 100%;
		z-index: 8;
		outline: none;
		-webkit-tap-highlight-color: transparent;
	}
	svg:focus-visible .hit circle {
		stroke: var(--fg);
		stroke-width: 1.5;
		stroke-dasharray: 3 4;
	}
	.hit {
		pointer-events: visiblePainted;
		touch-action: none;
	}
	.tile,
	.preview {
		width: 100%;
		height: 100%;
	}
</style>
