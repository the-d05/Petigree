import {json} from '@sveltejs/kit';
import {database} from '$lib/server/db';
import {getProfile,productHistory} from '$lib/server/profile';
import {careRecords,careAudit} from '$lib/server/care';
import {attachmentArchive,attachmentDeletionAudit} from '$lib/server/attachments';
export const GET=()=>json({version:5,exportedAt:new Date().toISOString(),profile:getProfile(),productHistory:productHistory(),ledger:database().read(),care:careRecords(),careAudit:careAudit(),attachments:attachmentArchive(),attachmentDeletionAudit:attachmentDeletionAudit(),completeDays:database().setting('complete-days',{})},{headers:{'Content-Disposition':'attachment; filename="petigree-export.json"','Cache-Control':'no-store'}});
