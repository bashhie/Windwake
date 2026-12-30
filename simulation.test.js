import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ride, height } from './simulation.js';

function run(seconds, steer, trim) {
  const ride = new Ride();
  for (let i=0; i<seconds*120; i++) {
    ride.step(1/120,steer,trim);
    assert.ok(ride.y >= height(ride.x,ride.z,ride.t)-.24);
    assert.ok(ride.speed > 0 && ride.speed < 24);
    assert.ok(ride.elevation > 0 && ride.elevation < 1.4);
    assert.ok(ride.tension >= 0 && ride.tension < 1500);
  }
  return ride;
}

test('steady and extreme inputs keep the board and kite bounded',()=>{
  for(const s of [0,1,-1]) run(90,s,s);
});
test('lateral steering banks the kite and changes the track',()=>{
  const a=run(4,-1,0), b=run(4,1,0);
  assert.ok(b.azimuth > a.azimuth+.35 && b.x>a.x+3);
});
test('sheeting in increases line load and board speed',()=>{
  const a=run(6,0,-1),b=run(6,0,1);
  assert.ok(b.tension>a.tension && b.speed>a.speed+1);
});
