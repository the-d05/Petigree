import {policy,removals,feedingRemovals} from '$lib/server/retention';
import {json} from '@sveltejs/kit';
import {database} from '$lib/server/db';
import {getProfile,productHistory} from '$lib/server/profile';
import {careRecords,careAudit} from '$lib/server/care';
import {attachmentArchive,attachmentDeletionAudit} from '$lib/server/attachments';
import {planSnapshots} from '$lib/server/plan-store';
export const GET=()=>json({version:8,feedingRemovals:feedingRemovals(),careRetention:policy(),careRemovals:removals(),exportedAt:new Date().toISOString(),profile:getProfile(),productHistory:productHistory(),planSnapshots:planSnapshots(),ledger:database().read(),care:careRecords(),careAudit:careAudit(),attachments:attachmentArchive(),attachmentDeletionAudit:attachmentDeletionAudit(),completeDays:database().setting('complete-days',{})},{headers:{'Content-Disposition':'attachment; filename="petigree-export.json"','Cache-Control':'no-store'}});
