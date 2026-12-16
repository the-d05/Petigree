import {exportParts,streamParts} from '#lib/server/household-export';
import type {RequestHandler} from './$types';

export const GET:RequestHandler=()=>new Response(streamParts(exportParts()),{headers:{
 'Content-Type':'application/json',
 'Content-Disposition':'attachment; filename="petigree-export.json"',
 'Cache-Control':'no-store'
}});
