import {json} from '@sveltejs/kit';
import {getProfile,saveProfile} from '$lib/server/profile';
import type {RequestHandler} from './$types';
export const GET:RequestHandler=()=>json(getProfile());
export const PUT:RequestHandler=async({request})=>{try{return json(saveProfile(await request.json()));}catch{return json({error:'Invalid profile configuration'},{status:400});}};
