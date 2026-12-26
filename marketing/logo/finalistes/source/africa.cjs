const w=require('world-atlas/countries-110m.json'),t=require('topojson-client'),fs=require('fs');
const ids='012 024 204 072 854 108 120 140 148 178 180 384 262 818 226 231 232 266 270 288 324 624 404 426 430 434 454 466 478 504 508 516 562 566 646 686 694 706 710 728 729 748 768 788 800 834 894 716 732'.split(' ');
const g=w.objects.countries.geometries.filter(x=>ids.includes(x.id)||['Somaliland','W. Sahara'].includes(x.properties.name));
const m=t.merge(w,g);const ring=m.coordinates.map(p=>p[0]).sort((a,b)=>b.length-a.length)[0];
// Douglas-Peucker
const dp=(p,e)=>{if(p.length<3)return p;const[a,b]=[p[0],p.at(-1)];let d=0,k=0;for(let i=1;i<p.length-1;i++){const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1e-9;const q=L<1e-6?Math.hypot(p[i][0]-a[0],p[i][1]-a[1]):Math.abs((b[0]-a[0])*(a[1]-p[i][1])-(a[0]-p[i][0])*(b[1]-a[1]))/L;if(q>d){d=q;k=i}}return d<e?[a,b]:[...dp(p.slice(0,k+1),e).slice(0,-1),...dp(p.slice(k),e)]};
let r=ring.slice(0,-1);const h=Math.floor(r.length/2);r=[...dp(r.slice(0,h+1),1.7).slice(0,-1),...dp([...r.slice(h),r[0]],1.7).slice(0,-1)];
const xs=r.map(p=>p[0]),ys=r.map(p=>-p[1]);const x0=Math.min(...xs),y0=Math.min(...ys),H=Math.max(...ys)-y0;
// contour adouci, hauteur 100
const P=r.map(p=>[(p[0]-x0)/H*100,(-p[1]-y0)/H*100]);const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];const f=p=>p.map(v=>v.toFixed(1)).join(' ');
let near=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];let d='';P.forEach((p,i)=>{const a=P[(i-1+P.length)%P.length],b=P[(i+1)%P.length];d+=(i?'L':'M')+f(near(p,a,.3))+' Q'+f(p)+' '+f(near(p,b,.3))+' '});
fs.writeFileSync('africa.json',JSON.stringify({d:d+'Z',w:(Math.max(...xs)-x0)/H*100}));console.log(g.length,P.length,(Math.max(...xs)-x0)/H*100);
