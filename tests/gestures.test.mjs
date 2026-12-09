import test from 'node:test';
import assert from 'node:assert/strict';
import {handPose, gestureLatch, openPalmHold, PALM_HOLD} from '../gestures.js';

const point=(x,y,z=0)=>({x,y,z});
function openHand(){
  return [[.49,.80],[.43,.70],[.39,.64],[.34,.59],[.29,.53],
    [.41,.59],[.39,.48],[.39,.41],[.38,.34],
    [.49,.56],[.49,.42],[.49,.35],[.49,.27],
    [.56,.57],[.57,.45],[.58,.38],[.59,.32],
    [.63,.61],[.65,.52],[.66,.45],[.67,.40]].map(p=>point(...p));
}

test('open hand is tracked in mirrored camera coordinates',()=>{
  const hand=openHand();
  const pose=handPose(hand,4/3);
  const shift=handPose(hand.map(p=>point(p.x+.20,p.y,p.z)),4/3);
  assert.equal(pose.kind,'move');
  assert.equal(pose.open,true);
  assert.ok(Math.abs(pose.x-shift.x-.20)<1e-9);
  assert.equal(handPose([]),null);
});

test('pinch is independent of the hand scale and uses hysteresis',()=>{
  const hand=openHand();
  hand[4]=point(.381,.35);
  assert.equal(handPose(hand).kind,'pinch');
  assert.equal(handPose(hand).open,false);
  assert.equal(handPose(hand.map(p=>point(.15+.4*p.x,.28+.4*p.y))).kind,'pinch');
  hand[4]=point(.317,.341);
  assert.equal(handPose(hand,4/3,'move').kind,'move');
  assert.equal(handPose(hand,4/3,'pinch').kind,'pinch');
});

test('all four curled fingers form a fist, rather than a pinch',()=>{
  const hand=openHand();
  for(const root of [5,9,13,17]){
    hand[root+1]=point(hand[root].x,hand[root].y-.057);
    hand[root+2]=point(hand[root].x,hand[root].y-.026,-.024);
    hand[root+3]=point(hand[root].x,hand[root].y-.014,-.01);
  }
  hand[4]=point(hand[8].x,hand[8].y,hand[8].z);
  assert.equal(handPose(hand).kind,'fist');
});

test('gestures fire once per hold, with delayed release',()=>{
  const latch=gestureLatch();
  assert.equal(latch.update('pinch',500),null);
  assert.equal(latch.update('pinch',570),'pinch');
  assert.equal(latch.update('pinch',950),null);
  latch.update('move',1000);
  assert.equal(latch.update('pinch',1040),null);
  assert.equal(latch.update('pinch',1300),null);
  latch.update('move',1400);
  latch.update('move',1510);
  latch.update('fist',1600);
  assert.equal(latch.update('fist',1750),null);
  assert.equal(latch.update('fist',1800),'fist');
  latch.reset();
  latch.update('pinch',1940);
  assert.equal(latch.update('pinch',2020),'pinch');
});

test('a moving hand rotates without charging; a held palm bursts once',()=>{
  const hold=openPalmHold();
  const palm=handPose(openHand());
  assert.equal(hold.update(palm,100).progress,0);
  assert.equal(hold.update(palm,510).progress,.5);
  const moved={...palm,x:palm.x+.048};
  assert.equal(hold.update(moved,620).progress,0);
  assert.equal(hold.update(moved,620+PALM_HOLD-10).trigger,false);
  assert.deepEqual(hold.update(moved,620+PALM_HOLD),{progress:1,trigger:true});
  assert.deepEqual(hold.update(moved,3000),{progress:1,trigger:false});
  assert.deepEqual(hold.update(null,3150),{progress:0,trigger:false});
  hold.update(palm,3400);
  hold.reset();
  assert.equal(hold.update(palm,4500).progress,0);
});
