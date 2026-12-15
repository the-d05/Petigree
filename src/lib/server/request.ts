import {z} from 'zod';
const id=z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/);
const quantity=z.number().finite().nonnegative();
const food=z.object({id,category:z.enum(['pate','dry','chase','lickable']),kcalPerServing:quantity.nullable(),adequacy:z.enum(['complete','supplemental','unknown']),verified:z.boolean()}).strict();
const action=z.discriminatedUnion('type',[
 z.object({type:z.literal('serve'),id,petId:z.literal("default"),food,meal:z.enum(['breakfast','lunch','dinner','fourth','bonus']),offered:quantity.int().positive(),dryMode:z.enum(['top-up','replace']).optional()}).strict(),
 z.object({type:z.literal('observe'),id,consumed:quantity}).strict(),
 z.object({type:z.literal('discard'),id,amount:quantity.positive()}).strict(),
 z.object({type:z.literal('remove'),id,consumed:quantity.nullable()}).strict(),
 z.object({type:z.literal('finalize'),id}).strict()
]);
export const eventRequest=z.object({generation:z.string().uuid().optional(),eventId:id,at:z.string().datetime({offset:true}),expected:z.number().int().nonnegative(),action:action.optional(),reverse:id.optional()}).strict().refine(x=>Boolean(x.action)!==Boolean(x.reverse),'Specify one action or reversal');
