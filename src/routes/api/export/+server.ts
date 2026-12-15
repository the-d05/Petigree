import {json} from '@sveltejs/kit';
import {database} from '$lib/server/db';
import {getProfile} from '$lib/server/profile';
import {careRecords,careAudit} from '$lib/server/care';
export const GET=()=>json({version:3,exportedAt:new Date().toISOString(),profile:getProfile(),ledger:database().read(),care:careRecords(),careAudit:careAudit(),completeDays:database().setting('complete-days',{})},{headers:{'Content-Disposition':'attachment; filename="petigree-export.json"','Cache-Control':'no-store'}});
