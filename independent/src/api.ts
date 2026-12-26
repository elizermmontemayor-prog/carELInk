// Only the public function URL goes into the browser bundle. Never add service keys here.
let managerToken: string | null = null;
export async function careApi(body?: Record<string,unknown>) {
  const endpoint=import.meta.env.VITE_CARE_API_URL;
  if(!endpoint) throw new Error('This website is not connected to its backend yet. Please contact the manager.');
  const response=await fetch(endpoint,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(managerToken?{'Authorization':`Bearer ${managerToken}`}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});
  const data=await response.json();
  if(!response.ok){if(response.status===401)managerToken=null;throw new Error(data.error||'Unable to complete your request. Please try again.');}
  if(body?.action==='login')managerToken=data.token;
  if(body?.action==='logout')managerToken=null;
  return data;
}
