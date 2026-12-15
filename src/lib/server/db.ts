import {Store} from './store';
import {env} from 'node:process';
let store:Store|undefined;
export function database(){return store??=new Store(env.PETIGREE_DB||'data/petigree.sqlite');}
