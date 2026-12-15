import {describe,it,expect} from 'vitest';
import {Store} from './store';
describe('SQLite persistence',()=>{
 it('commits events atomically and accepts identical retry',()=>{
  const db=new Store(':memory:');
  try {
   const request={eventId:'e1',at:'2026-01-01T12:00:00Z',expected:0,action:{type:'serve' as const,id:'s1',petId:'demo',meal:'breakfast' as const,offered:1,food:{id:'v1',category:'pate' as const,kcalPerServing:32,adequacy:'complete' as const,verified:true}}};
   expect(db.mutate(request).revision).toBe(1);
   expect(db.mutate(request).revision).toBe(1);
   expect(()=>db.mutate({...request,eventId:'e2',expected:0})).toThrow();
   expect(db.read().revision).toBe(1);
  }finally{db.close();}
 });
});
