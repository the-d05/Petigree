import {json} from '@sveltejs/kit';
import {database} from '$lib/server/db';
import {getProfile} from '$lib/server/profile';
import {careRecords} from '$lib/server/care';
export const GET=()=>json({version:1,exportedAt:new Date().toISOString(),profile:getProfile(),ledger:database().read(),care:careRecords()},{headers:{'Content-Disposition':'attachment; filename="petigree-export.json"','Cache-Control':'no-store'}});
