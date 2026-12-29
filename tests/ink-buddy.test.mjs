import assert from 'node:assert/strict';
import test from 'node:test';
import { Buddy } from '../src/components/lab/ink-buddy.ts';

test('Ink Buddy recovers after being thrown by each joint', () => {
	for (let i = 0; i < 11; i++) {
		const buddy = new Buddy();
		assert.equal(buddy.grab({ x: 0, y: 0 }), false);
		assert.ok(buddy.grab({ ...buddy.joints[i] }));
		buddy.target = { x: i % 2 ? 650 : -100, y: 27 };
		for (let j = 0; j < 60; j++) buddy.step();
		buddy.drop();
		for (let j = 0; j < 240; j++) buddy.step();
		assert.ok(buddy.joints.every((p) => p.x >= 0 && p.x <= 480 && p.y > 0 && p.y <= 314));
		assert.ok(buddy.joints[0].y < 155);
		assert.ok(buddy.joints[8].y > 310 && buddy.joints[10].y > 310);
	}
});

test('Only a close approach triggers a small gesture, which fades even if the pointer stays', () => {
	const b = new Buddy();
	b.target = { x: 316, y: 176 };
	for (let i = 0; i < 90; i++) b.step();
	assert.ok(b.joints[6].x < 272);
	b.target = { x: 301, y: 216 };
	for (let i = 0; i < 32; i++) b.step();
	assert.ok(b.joints[6].x > 275 && b.joints[6].x < 290);
	for (let i = 0; i < 180; i++) {
		b.step();
		if (i > 65) assert.ok(b.joints[6].x < 272);
	}
});
test('The figure braces on a hand before standing', () => {
	const b = new Buddy();
	b.grab({ ...b.joints[0] });
	b.target = { x: 335, y: 290 };
	for (let i = 0; i < 70; i++) b.step();
	b.drop();
	for (let i = 0; i < 56; i++) b.step();
	assert.ok(b.joints[2].y > 270);
	assert.ok(Math.max(b.joints[4].y, b.joints[6].y) > 303);
	for (let i = 0; i < 130; i++) b.step();
	assert.ok(b.joints[2].y < 243);
});
test('A high throw stays airborne until landing and the figure remains reachable after resize', () => {
	const buddy = new Buddy();
	buddy.resize(1500, 1100);
	buddy.grab({ ...buddy.joints[0] });
	buddy.target = { x: 870, y: -670 };
	for (let i = 0; i < 140; i++) buddy.step();
	assert.ok(buddy.joints[0].x > 850);
	buddy.drop();
	for (let i = 0; i < 80; i++) buddy.step();
	assert.ok(buddy.loose);
	for (let i = 0; i < 450; i++) buddy.step();
	assert.ok(!buddy.loose);
	assert.ok(buddy.joints[2].x > 480);
	buddy.resize(0, NaN);
	buddy.resize(360, 540);
	for (let i = 0; i < 90; i++) buddy.step();
	assert.ok(buddy.joints.every((p) => p.x >= 60 && p.x <= 420));
});

test('Pointer coordinates inherited from DOMPoint survive the reach and drag sequence', () => {
	const buddy = new Buddy();
	buddy.target = Object.create({ x: 298, y: 218 });
	for (let i = 0; i < 30; i++) buddy.step();
	assert.ok(buddy.grab({ ...buddy.joints[0] }));
	buddy.drop();
	for (let i = 0; i < 160; i++) buddy.step();
	assert.ok(buddy.joints.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
});

test('A bent but balanced release straightens without folding onto the floor', () => {
	const b = new Buddy();
	b.grab({ ...b.joints[0] });
	b.target = { x: 278, y: 175 };
	for (let i = 0; i < 160; i++) b.step();
	b.drop();
	assert.equal(b.loose, false);
	for (let i = 0; i < 120; i++) {
		b.step();
		assert.ok(b.joints[0].y < 185);
	}
	assert.ok(b.joints[0].y < 150);
});
test('A feet-first drop from above settles without falling over', () => {
	const b = new Buddy();
	b.grab({ ...b.joints[0] });
	for (const p of [...b.joints, ...b.previous]) p.y -= 65;
	b.drop();
	assert.ok(b.loose);
	for (let i = 0; i < 150; i++) {
		b.step();
		assert.ok(b.joints[0].y < 175);
	}
	assert.ok(b.joints[8].y > 310 && b.joints[10].y > 310);
});
