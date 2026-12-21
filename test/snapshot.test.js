// Reading snapshot.json: a file the Swift helper's decoder would refuse is no copy at all.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeSnapshot } from '../lib/snapshot.js';
import { fixtureText } from './helpers.js';

const base = () => JSON.parse(fixtureText('snapshot.json'));
const decode = (object) => decodeSnapshot(JSON.stringify(object));

test('a good snapshot decodes, with ids in upper case', () => {
  const file = base();
  file.brews[0].id = file.brews[0].id.toLowerCase();
  const snapshot = decode(file);
  assert.equal(snapshot.brews[0].id, '6F1D2A10-0000-4000-8000-000000000021');
  assert.equal(snapshot.brews[2].date, null);
  assert.equal(snapshot.brews[2].coffee, null);
  assert.equal(snapshot.locked, null);
  assert.equal(snapshot.dialIns[0].lastBrew.toISOString(), '2027-01-15T07:00:00.000Z');
});

test('a locked snapshot decodes', () => {
  const snapshot = decode({ formatVersion: 1, generatedAt: '2027-01-15T08:00:00Z', locked: 'needsPro', instructions: '', brews: [], coffees: [], dialIns: [] });
  assert.equal(snapshot.locked, 'needsPro');
});

test('offsets and a byte order mark are fine', () => {
  const file = base();
  file.generatedAt = '2027-01-15T09:00:00+0100';
  assert.equal(decode(file).generatedAt.toISOString(), '2027-01-15T08:00:00.000Z');
  assert.ok(decodeSnapshot('﻿' + fixtureText('snapshot.json')));
});

test('a missing or mistyped field makes it unreadable', () => {
  const broken = [
    (file) => delete file.generatedAt,
    (file) => delete file.formatVersion,
    (file) => { file.locked = 'later'; },
    (file) => { file.generatedAt = '2027-01-15 08:00:00'; },
    (file) => { file.brews[0].id = 'not-a-uuid'; },
    (file) => delete file.brews[0].mode,
    (file) => { file.brews[0].rating = 4.5; },
    (file) => { file.coffees[0].archived = 'no'; },
    (file) => { file.dialIns[0].brewCount = '4'; },
    (file) => { file.coffees[0].methods = [1]; },
    (file) => { file.dialIns = null; },
    (file) => { file.coffees[0].rating = '7'; },
    (file) => { file.coffees[0].goodWithDairyMilk = 'yes'; },
    (file) => { file.coffees[0].datedNotes = [{ text: 'no date' }]; },
    (file) => { file.brews[0].coffeeID = 'not-a-uuid'; },
  ];
  for (const breakIt of broken) {
    const file = base();
    breakIt(file);
    assert.equal(decode(file), null, breakIt.toString());
  }
  assert.equal(decodeSnapshot('not json'), null);
  assert.equal(decodeSnapshot('[]'), null);
});

test('impossible dates are unreadable', () => {
  for (const generatedAt of ['2027-02-30T08:00:00Z', '2027-02-28T24:00:00Z', '2027-02-28T23:60:00Z', '2027-02-28T23:59:60Z', '2027-13-01T08:00:00Z', '2027-00-10T08:00:00Z']) {
    assert.equal(decode({ ...base(), generatedAt }), null, generatedAt);
  }
  for (const [generatedAt, iso] of [['2028-02-29T08:00:00Z', '2028-02-29T08:00:00.000Z'], ['2027-01-15T03:00:00-05:00', '2027-01-15T08:00:00.000Z'], ['2027-01-15T08:00:00.25Z', '2027-01-15T08:00:00.250Z']]) {
    assert.equal(decode({ ...base(), generatedAt }).generatedAt.toISOString(), iso, generatedAt);
  }
  const file = base();
  file.brews[0].date = '2027-04-31T08:00:00Z';
  assert.equal(decode(file), null);
});

test('a newer format than this helper knows is unreadable', () => {
  assert.equal(decode({ ...base(), formatVersion: 2 }), null);
  assert.ok(decode({ ...base(), formatVersion: 1 }));
});

test('a copy from an older Curvelog, without ratings or gear, still reads', () => {
  const file = base();
  for (const coffee of file.coffees) {
    for (const key of ['rating', 'ratingOutOf', 'favorite', 'roast', 'species', 'arabicaPercent', 'robustaPercent',
      'goodWithDairyMilk', 'goodWithPlantMilk', 'myNotes', 'datedNotes', 'roasterRating', 'roasterRatingOutOf']) delete coffee[key];
  }
  for (const brew of file.brews) {
    for (const key of ['ratingOutOf', 'coffeeID', 'grinder', 'basket']) delete brew[key];
  }
  const snapshot = decode(file);
  assert.ok(snapshot);
  assert.equal(snapshot.coffees[0].rating, null);
  assert.equal(snapshot.coffees[0].datedNotes, null);
  assert.equal(snapshot.brews[0].grinder, null);
});

test('the coffee\'s rating, verdict and notes are read', () => {
  const coffee = decode(base()).coffees[0];
  assert.equal(coffee.rating, 7);
  assert.equal(coffee.ratingOutOf, 10);
  assert.equal(coffee.species, 'mix');
  assert.equal(coffee.goodWithPlantMilk, null);
  assert.equal(coffee.datedNotes[0].date.toISOString(), '2027-01-14T08:00:00.000Z');
  assert.equal(coffee.datedNotes[0].daysOffRoast, 12);
});
