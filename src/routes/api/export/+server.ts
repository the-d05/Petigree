import {json} from '@sveltejs/kit';
import {database} from '$lib/server/db';
import {getProfile} from '$lib/server/profile';
import {careRecords,careAudit} from '$lib/server/care';
import {attachmentArchive} from '$lib/server/attachments';
export const GET=()=>json({version:4,exportedAt:new Date().toISOString(),profile:getProfile(),ledger:database().read(),care:careRecords(),careAudit:careAudit(),attachments:attachmentArchive(),completeDays:database().setting('complete-days',{})},{headers:{'Content-Disposition':'attachment; filename="petigree-export.json"','Cache-Control':'no-store'}});
