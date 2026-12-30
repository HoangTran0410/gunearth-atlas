import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellOf, isCell } from './cell.js';

test('cellOf: corners, zero, negative, whole numbers, the 180th meridian', () => {
  const t = [
    [16.06, 108.22, 'n16e108'],
    [0, 0, 'n00e000'],
    [-0, -0, 'n00e000'],
    [-0.12, -0.12, 's01w001'],
    [51.5, -0.12, 'n51w001'],
    [-33.8, 151.2, 's34e151'],
    [16, 108, 'n16e108'],
    [-34, -58, 's34w058'],
    [-33.999, -57.999, 's34w058'],
    [10, 179.999, 'n10e179'],
    [10, 180, 'n10w180'],
    [10, -180, 'n10w180'],
    [90, 0, 'n89e000'],
    [-90, 0, 's90e000'],
  ];
  for (const [lat, lon, cell] of t) assert.equal(cellOf(lat, lon), cell, `${lat}, ${lon}`);
});

test('isCell', () => {
  for (const ok of ['n16e108', 's01w001', 'n00e000', 'n10w180']) assert.ok(isCell(ok), ok);
  for (const no of ['s00e000', 'n00w000', 'n10e180', 'n90e000', 'N16E108', 'n16e8', 'asia']) assert.ok(!isCell(no), no);
});
