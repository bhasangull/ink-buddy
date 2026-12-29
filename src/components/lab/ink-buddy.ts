export type Point = { x: number; y: number };
const pt = (x: number, y: number) => ({ x, y });
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const floor = 314;
const head = 0,
	neck = 1,
	hip = 2;
const bones = [
	[head, neck, 36],
	[neck, hip, 54],
	[neck, 3, 36],
	[3, 4, 35],
	[neck, 5, 36],
	[5, 6, 35],
	[hip, 7, 40],
	[7, 8, 40],
	[hip, 9, 40],
	[9, 10, 40],
];
function bend(a: Point, b: Point, length: number, side: number) {
	const dx = b.x - a.x,
		dy = b.y - a.y,
		d = Math.max(1, Math.hypot(dx, dy));
	const offset = (side * Math.sqrt(Math.max(0, length ** 2 - d ** 2 / 4))) / d;
	return pt((a.x + b.x) / 2 - dy * offset, (a.y + b.y) / 2 + dx * offset);
}
function standing(x: number, t: number, target?: Point) {
	const dx = target ? target.x - x : 0;
	const lean = clamp(dx * 0.08, -10, 10) + 1.6 * Math.sin(t * 2);
	const bob = Math.sin(t * 3) * 2;
	const n = pt(x + lean, 182 + bob);
	const h = pt(x + lean * 0.26, 236 + bob);
	const pose = [pt(n.x + lean * 0.54, n.y - 36), n, h];
	for (const side of [-1, 1]) {
		const hand = pt(n.x + side * (30 + Math.sin(t * 2) * 3), n.y + 61);
		const foot = pt(x + side * 25, floor);
		if (target && side * dx > 0) {
			const isKick = target.y > 262;
			const end = isKick ? foot : hand;
			const start = isKick ? h : n;
			const d = distance(start, target);
			const reach = clamp((208 - d) / 109, 0, 1) * clamp(Math.abs(dx) / 26, 0, 1);
			const scale = Math.min(1, (isKick ? 79 : 70) / Math.max(1, d));
			end.x += reach * (start.x + (target.x - start.x) * scale - end.x);
			end.y += reach * (start.y + (target.y - start.y) * scale - end.y);
		}
		const elbow = side === -1 ? 3 : 5;
		pose[elbow] = bend(n, hand, 35.5, -side);
		pose[elbow + 1] = hand;
		pose[side === -1 ? 8 : 10] = foot;
		pose[side === -1 ? 7 : 9] = bend(h, foot, 40, side);
	}
	return pose;
}

function constrain(a: Point, b: Point, length: number, share: number) {
	const d = distance(a, b) || 0.001;
	const dx = (b.x - a.x) * (1 - length / d),
		dy = (b.y - a.y) * (1 - length / d);
	a.x += dx * share;
	a.y += dy * share;
	b.x -= dx * (1 - share);
	b.y -= dy * (1 - share);
}

export class Buddy {
	private previousScarf = [pt(212, 179), pt(186, 184)];

	private left = 0;
	private right = 480;
	private ceiling = 0;
	private home = 240;
	private recovery = 1;
	private time = 0;
	private released = 0;
	private offset = pt(0, 0);
	joints = standing(240, 0);
	previous = standing(240, 0);
	scarf = [pt(212, 179), pt(186, 184)];
	grabbed = -1;
	target?: Point;
	resize(width: number, height: number) {
		this.left = 240 - width / 2;
		this.right = 240 + width / 2;
		this.ceiling = 350 - height;
		const next = clamp(this.home, this.left + 61, this.right - 61);
		for (const p of [...this.joints, ...this.previous, ...this.scarf, ...this.previousScarf])
			p.x += next - this.home;
		this.home = next;
	}
	get loose() {
		return this.grabbed >= 0 || this.released > 0;
	}
	pick(p: Point) {
		let index = distance(p, this.joints[0]) < 34 ? 0 : -1;
		if (index === 0) return index;
		let best = 20;
		for (const [i, j] of bones) {
			const a = this.joints[i],
				b = this.joints[j];
			const dx = b.x - a.x,
				dy = b.y - a.y;
			const f = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
			const d = distance(p, pt(a.x + dx * f, a.y + dy * f));
			if (d < best) {
				best = d;
				index = f < 0.5 ? i : j;
			}
		}
		return index;
	}
	grab(p: Point) {
		const i = this.pick(p);
		if (i < 0) return false;
		this.grabbed = i;
		this.target = p;
		this.offset = pt(this.joints[i].x - p.x, this.joints[i].y - p.y);
		return true;
	}
	drop() {
		if (this.grabbed < 0) return;
		this.grabbed = -1;
		this.released = 0.36;
		this.recovery = 0;
		this.target = undefined;
	}
	// Fixed 120 Hz Verlet integration. Each link distributes its error between free ends.
	step() {
		this.time += 1 / 120;
		const j = this.joints;
		if (this.grabbed < 0 && this.released > 0) {
			this.home = clamp(j[hip].x, this.left + 61, this.right - 61);
			if (j.some((p) => p.y >= floor - 1) || j[head].y >= floor - 25 || this.released < 0.36)
				this.released = Math.max(0, this.released - 1 / 120);
		}
		const pose = this.loose ? undefined : standing(this.home, this.time, this.target);
		if (pose) this.recovery = Math.min(1, this.recovery + 1 / 60);
		const strength = this.recovery * this.recovery * (3 - 2 * this.recovery);
		for (const [i, p] of j.entries()) {
			const old = this.previous[i];
			const vx = p.x - old.x,
				vy = p.y - old.y;
			Object.assign(old, p);
			if (i === this.grabbed && this.target) {
				p.x += clamp(this.target.x + this.offset.x - p.x, -19, 19);
				p.y += clamp(this.target.y + this.offset.y - p.y, -19, 19);
			} else if (pose) {
				p.x += vx * 0.8 + (pose[i].x - p.x) * (0.002 + 0.03 * strength);
				p.y += vy * 0.8 + (pose[i].y - p.y) * (0.002 + 0.03 * strength);
			} else {
				p.x += clamp(vx, -10, 10) * 0.994;
				p.y += clamp(vy, -10, 10) * 0.994 + 0.106;
			}
		}
		for (let k = 0; k < 8; k++) {
			for (const [a, b, len] of bones)
				constrain(j[a], j[b], len, a === this.grabbed ? 0 : b === this.grabbed ? 1 : 0.5);
			for (const [i, p] of j.entries()) {
				const r = i === head ? 30 : 6;
				p.x = clamp(p.x, this.left + r, this.right - r);
				p.y = clamp(p.y, this.ceiling + r, floor + 6 - r);
				if (p.y >= floor + 6 - r) this.previous[i].x += (p.x - this.previous[i].x) * 0.12;
			}
		}
		for (const [i, p] of this.scarf.entries()) {
			const old = this.previousScarf[i],
				x = p.x,
				y = p.y;
			p.x += (x - old.x) * 0.94 - 0.32;
			p.y += (y - old.y) * 0.94 + 0.18 * Math.sin(this.time * 4 - i) + 0.04;
			Object.assign(old, { x, y });
			constrain(this.scarf[i - 1] ?? j[neck], p, 25, 0);
			p.y = clamp(p.y, this.ceiling + 5, floor);
			p.x = clamp(p.x, this.left + 6, this.right - 6);
		}
	}
}
