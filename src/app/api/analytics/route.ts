import { secureRoute } from '@/lib/apiSecurity';
import { recordLandingEvent } from '@/lib/landingAnalytics';
const rate={start:0,count:0};
export const POST=secureRoute(async(req:Request)=>{
  if(Date.now()-rate.start>60000){rate.start=Date.now();rate.count=0;}
  if(++rate.count>300) return new Response(null,{status:429});
  try {const {visitor,event}=await req.json();await recordLandingEvent(String(visitor),String(event));return new Response(null,{status:204});}
  catch {return new Response(null,{status:400});}
});
