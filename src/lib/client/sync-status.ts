export function feedingStatus(ready:boolean,blocked:boolean,queued:number,offline:boolean,reconnecting:boolean){
 if(blocked)return 'Review required';
 if(reconnecting)return 'Reconnecting';
 if(queued)return 'Saved locally';
 if(!ready||offline)return 'Reconnecting';
 return 'Synchronized';
}
