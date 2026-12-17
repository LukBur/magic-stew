import test from 'node:test';
import assert from 'node:assert/strict';
import {segmentCfop,reconstructionText,reconstructionUrl} from './cfop';

const scramble="D2 L' D2 L B2 L' U2 R2 F2 L2 F2 R' D L F' D F' L U' R";
const solution="x2 D2 L2 U2 L' R' D' R D y U R U' R' U' F U' F' U F R' F' R2 U' R' U2 R U' R' U2 R U2 R2 U' R2 U' R2 U2 R U2";

test('splits a CFOP solve into steps',()=>{
  const result=segmentCfop(scramble,solution.split(' '));
  console.log(reconstructionText(result.steps));
  assert.equal(result.solved,true);
  assert.deepEqual(result.steps.map(s=>s.label),['inspection','xxcross','3rd pair','4th pair / EOLS','ZBLL','AUF']);
  assert.match(reconstructionUrl(scramble,result.steps,5.6),/time=5\.60/);
});
