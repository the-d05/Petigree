import {Store} from './store';
import {env} from '$env/dynamic/private';
let store:Store|undefined;
export function database(){return store??=new Store(env.PETIGREE_DB||'data/petigree.sqlite');}
