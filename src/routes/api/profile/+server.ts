import {json} from '@sveltejs/kit';
import {getProfile,saveProfile,ProfileConflict} from '#lib/server/profile';
import type {RequestHandler} from './$types';
export const GET:RequestHandler=()=>json(getProfile());
export const PUT:RequestHandler=async({request})=>{try{return json(saveProfile(await request.json()));}catch(error){if(error instanceof ProfileConflict)return json({error:"Settings changed on another device"},{status:409});return json({error:'Invalid profile configuration'},{status:400});}};
