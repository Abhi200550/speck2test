import test from 'node:test'
import assert from 'node:assert/strict'
import {plan,csv} from './src/lib/planner.js'

test('inclusive limits',()=>{
  assert.deepEqual(plan('between 2 and 4 seats')[0].cases.map(c=>c.expected),
    ['Reject this count','Accept this count','Accept this count','Accept this count','Reject this count'])
  assert.equal(plan('at most 4 items\nAddress is mandatory').flatMap(g=>g.cases).length,5)
  assert.equal(plan('exactly 0 files')[0].cases.length,2)
})
test('deduplication and fallback',()=>{
  assert.equal(plan('hello\n hello ')[0].cases[0].result,'Pending')
  assert.equal(plan('hello\n hello ').length,1)
  assert.equal(plan('not required')[0].cases.length,1)
})
test('invalid input',()=>{
  for (const x of ['', 'between 7 and 2 seats','a'.repeat(12001),Array.from({length:51},(_,i)=>i).join('\n')])
    assert.throws(()=>plan(x))
})
test('email and required checks',()=>assert.equal(plan('A valid email is required')[0].cases.length,3))
test('CSV escaping',()=>{
  const groups=plan('say "yes"')
  groups[0].cases[0].notes='=1+1'
  const out=csv({name:'test',groups})
  assert.ok(out.includes('"say ""yes"""'))
  assert.ok(out.includes('"\'=1+1"'))
})
