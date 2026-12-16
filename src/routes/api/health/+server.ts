import {json} from '@sveltejs/kit';
import {database} from '#lib/server/db';
export const GET=()=>{try{database().checkHealth();return json({status:'ok'});}catch{return json({status:'unavailable'},{status:503});}};
