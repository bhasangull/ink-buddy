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
	[neck, 3, 31],
	[3, 4, 31],
	[neck, 5, 31],
	[5, 6, 31],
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

function smooth(t: number) {
	const u = clamp(t, 0, 1);
	return u * u * (3 - 2 * u);
}

// Keep the feet under the hips while the supporting hand takes the weight.
function poseAt(x: number, t: number, rise = 1, facing = 1, target?: Point, gesture = 0) {
	const tuck = smooth(rise / 0.42);
	const push = smooth((rise - 0.34) / 0.46);
	const stand = smooth((rise - 0.56) / 0.44);
	const rest = smooth((rise - 0.8) / 0.2);
	const dx = target ? target.x - x : 0;
	const lean = (clamp(dx * 0.028, -4, 4) + 1.25 * Math.sin(t * 1.9)) * rest;
	const bob = Math.sin(t * 2.6) * 1.1 * rest;
	const h = pt(
		x - facing * (12 * (1 - tuck) + 5 * (1 - stand)) + lean * 0.2 - rest * 4,
		303 - 25 * tuck - 19 * push - 23 * stand + bob,
	);
	const tilt = facing * (1.19 - 0.42 * tuck - 0.77 * push) + (lean + rest * 4) / 54;
	const n = pt(h.x + 54 * Math.sin(tilt), h.y - 54 * Math.cos(tilt));
	const look = facing * (1.51 - 0.88 * tuck - 0.63 * push) + lean * 0.03 + rest * 0.085;
	const pose = [pt(n.x + 36 * Math.sin(look), n.y - 36 * Math.cos(look)), n, h];
	for (const side of [-1, 1]) {
		const isFront = side === facing;
		const lift = smooth((rise - (isFront ? 0.36 : 0.2)) / 0.36);
		const hand = pt(
			n.x + side * ((side < 0 ? 15 : 22) + Math.sin(t * 1.65 + side) * 1.25),
			n.y + (side < 0 ? 51 : 57),
		);
		const foot = pt(x + side * 19 - facing * (isFront ? 34 : 52) * (1 - tuck), floor);
		hand.x += (x + facing * (isFront ? 57 : -12) - hand.x) * (1 - lift);
		hand.y += (floor - hand.y) * (1 - lift);
		if (target && side * dx > 0 && gesture > 0) {
			const isFoot = target.y > 282;
			const end = isFoot ? foot : hand;
			const weight = gesture * (isFoot ? 0.24 : 0.52) * smooth((Math.abs(dx) - 14) / 24);
			end.x += weight * clamp(target.x - end.x, -42, 42);
			end.y += weight * clamp(target.y - end.y, -42, 12);
		}
		const elbow = side === -1 ? 3 : 5;
		pose[elbow] = bend(n, hand, 31, -side);
		pose[elbow + 1] = hand;
		pose[elbow + 4] = bend(h, foot, 40, -side);
		pose[elbow + 5] = foot;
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
	private left = 0;
	private right = 480;
	private ceiling = 0;
	private home = 240;
	private recovery = 1;
	private facing = 1;
	private gestureTime = 1;
	private canReach = true;
	private gestureTarget?: Point;
	private time = 0;
	private released = 0;
	private offset = pt(0, 0);
	joints = poseAt(240, 0);
	previous = poseAt(240, 0);
	grabbed = -1;
	target?: Point;
	// A foot can take the weight if the torso is upright and momentum stays over the stance.
	private tryLanding(clearance: number) {
		const j = this.joints;
		const pelvis = j[hip];
		const support = j[8].y > j[10].y ? j[8] : j[10];
		if (support.y < floor - clearance || support.y - pelvis.y < 36 || pelvis.y - j[head].y < 68)
			return false;
		const dx = pelvis.x - this.previous[hip].x;
		const dy = pelvis.y - this.previous[hip].y;
		const center = pelvis.x * 0.65 + j[head].x * 0.35 + dx * 8;
		if (Math.abs(dx) > 4 || dy < -1.5 || Math.abs(center - support.x) > 58) return false;
		this.home = clamp(pelvis.x + dx * 3, this.left + 61, this.right - 61);
		this.released = 0;
		const bendDepth = clamp((pelvis.y - 236) / 36, 0, 1);
		this.recovery = 0.97 - Math.max(bendDepth * 0.29, clamp(dy / 7, 0, 1) * 0.19);
		for (const [i, p] of j.entries()) {
			const old = this.previous[i];
			old.x = p.x - (p.x - old.x) * 0.4;
			old.y = p.y - (p.y - old.y) * 0.2;
		}
		return true;
	}
	resize(width: number, height: number) {
		if (!(width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height))) return;
		this.left = 240 - width / 2;
		this.right = 240 + width / 2;
		this.ceiling = 350 - height;
		const next = clamp(this.home, this.left + 61, this.right - 61);
		for (const p of [...this.joints, ...this.previous]) p.x += next - this.home;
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
	drop(isJump = false) {
		if (this.grabbed < 0) return;
		this.grabbed = -1;
		this.released = 0.22;
		this.gestureTime = 1;
		this.canReach = false;
		this.recovery = 0;
		if (!isJump) this.tryLanding(12);
		this.target = undefined;
	}
	// Fixed 120 Hz Verlet integration. Each link distributes its error between free ends.
	step() {
		this.time += 1 / 120;
		const j = this.joints;
		if (this.grabbed < 0 && this.released > 0) {
			this.home = clamp(j[hip].x, this.left + 61, this.right - 61);

			const landed = j.some(
				(p, i) => p.y >= floor - (i === head ? 25 : 1) && p.y >= this.previous[i].y,
			);
			const balanced = landed && this.released === 0.22 && this.tryLanding(2);
			if (!balanced && (landed || this.released < 0.22)) {
				this.released = Math.max(0, this.released - 1 / 120);
			}
		}

		if (this.released > 0) this.facing = j[head].x > j[hip].x ? 1 : -1;
		if (!this.loose) this.recovery = Math.min(1, this.recovery + 1 / 108);
		// A single short response per approach. Moving across the face only changes the gaze.
		this.gestureTime += 1 / 120;
		const target = this.target;
		const side = target && target.x > this.home ? 1 : -1;
		const gap = target
			? distance(
					target,
					pt(this.home + side * (target.y > 282 ? 18 : 23), target.y > 282 ? floor : 240),
				)
			: Infinity;
		if (gap > 81) this.canReach = true;
		if (
			target &&
			this.canReach &&
			!this.loose &&
			this.recovery === 1 &&
			gap < 55 &&
			Math.abs(target.x - this.home) > 30 &&
			this.gestureTime > 0.95
		) {
			this.canReach = false;
			this.gestureTime = 0;
			// DOMPoint exposes coordinates through prototype getters, so spreading it loses them.
			this.gestureTarget = pt(target.x, target.y);
		}
		const gesture =
			smooth(this.gestureTime / 0.19) * (1 - smooth((this.gestureTime - 0.22) / 0.32));
		const pose = this.loose
			? undefined
			: poseAt(
					this.home,
					this.time,
					this.recovery,
					this.facing,
					gesture > 0 ? this.gestureTarget : target,
					gesture,
				);
		const strength = smooth(this.recovery / 0.23);
		for (const [i, p] of j.entries()) {
			const old = this.previous[i];
			const vx = p.x - old.x,
				vy = p.y - old.y;
			Object.assign(old, p);
			if (i === this.grabbed && this.target) {
				p.x += clamp(this.target.x + this.offset.x - p.x, -19, 19);
				p.y += clamp(this.target.y + this.offset.y - p.y, -19, 19);
			} else if (pose) {
				p.x += vx * 0.7 + (pose[i].x - p.x) * (0.008 + 0.065 * strength);
				p.y += vy * 0.7 + (pose[i].y - p.y) * (0.008 + 0.065 * strength);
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
	}
}
