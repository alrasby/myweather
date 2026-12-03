import assert from 'node:assert/strict';
import { test } from 'node:test';
import { foregroundRefresh } from './foregroundRefresh.ts';
class Visibility extends EventTarget {
  hidden = false;
  change(hidden: boolean) { this.hidden=hidden; this.dispatchEvent(new Event('visibilitychange')); }
}
test('refresh pauses in background, resumes and releases its timer', async t => {
  t.mock.timers.enable({apis:['setInterval']});
  const visibility=new Visibility();let calls=0;
  const dispose=foregroundRefresh(100,async()=>{calls++},visibility);
  t.mock.timers.tick(100);await Promise.resolve();assert.equal(calls,1);
  visibility.change(true);t.mock.timers.tick(1000);assert.equal(calls,1);
  visibility.change(false);t.mock.timers.tick(100);await Promise.resolve();assert.equal(calls,2);
  dispose();visibility.change(false);t.mock.timers.tick(1000);assert.equal(calls,2);
});
test('slow requests cannot overlap and rejected refreshes recover', async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const visibility=new Visibility();let calls=0;let release:()=>void=()=>{};
  const pending=new Promise<void>(r=>{release=r});
  const dispose=foregroundRefresh(100,async()=>{calls++;if(calls===1)await pending;else throw Error('offline')},visibility);
  t.mock.timers.tick(500);assert.equal(calls,1);
  release();await Promise.resolve();await Promise.resolve();
  t.mock.timers.tick(100);await Promise.resolve();assert.equal(calls,2);
  t.mock.timers.tick(100);await Promise.resolve();assert.equal(calls,3);
  dispose();
});
