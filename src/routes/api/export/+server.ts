import {json} from '@sveltejs/kit';
import {database} from '$lib/server/db';
import {getProfile} from '$lib/server/profile';
import {careRecords} from '$lib/server/care';
export const GET=()=>json({version:2,exportedAt:new Date().toISOString(),profile:getProfile(),ledger:database().read(),care:careRecords(),completeDays:database().setting('complete-days',{})},{headers:{'Content-Disposition':'attachment; filename="petigree-export.json"','Cache-Control':'no-store'}});
