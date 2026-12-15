import {json} from '@sveltejs/kit';
import {currentPlan} from '#lib/server/plan-store';
export const POST=()=>json(currentPlan());
