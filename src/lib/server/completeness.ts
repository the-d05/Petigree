import {database} from './db';
import {getProfile} from './profile';
import {localDay} from '#lib/domain/calendar';
export type Marks=Record<string,string|{zone:string;revision:number}>;
export function marks(){return database().setting<Marks>('complete-days',{});}
export function validMarks(){const zone=getProfile().zone,ledger=database().read();return Object.entries(marks()).filter(([day,mark])=>typeof mark!=='string'&&mark.zone===zone&&!ledger.events.some(e=>e.revision>mark.revision&&e.changes.some(c=>[c.before,c.after].some(r=>r&&localDay(r.servedAt,zone)===day)))).map(([day])=>day);}
