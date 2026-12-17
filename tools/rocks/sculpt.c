/* The rock sculptor. Stone is not a bumpy ball: it is a body that has split along joints and
   lost blocks. So every rock starts as a few leaning buttresses, slabs or cut blocks, and is then
   broken by joints at four sizes. Each joint block stands a little proud or a little back and
   has its own tilted face; some joints gape. Benches run through the whole, then weather
   rounds what sticks out.

     sculpt make  <recipe> <out>         writes out.field and out.raw (dense mesh)
     sculpt bake  <out.field> <mesh.raw> <step>   adds normal, occlusion and edge wear: mesh.baked
   cc -O3 -ffast-math -o sculpt sculpt.c -lm */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#include <dispatch/dispatch.h>
typedef float F; typedef struct { F x, y, z; } V;
static inline V v(F x, F y, F z){ V r = {x,y,z}; return r; }
static inline V add(V a, V b){ return v(a.x+b.x,a.y+b.y,a.z+b.z); }
static inline V sub(V a, V b){ return v(a.x-b.x,a.y-b.y,a.z-b.z); }
static inline V mul(V a, F s){ return v(a.x*s,a.y*s,a.z*s); }
static inline F dot(V a, V b){ return a.x*b.x+a.y*b.y+a.z*b.z; }
static inline F len(V a){ return sqrtf(dot(a,a)); }
static inline V norm(V a){ F l = len(a); return mul(a, 1.f/(l>1e-9f?l:1e-9f)); }
static inline F cl(F x, F a, F b){ return x<a?a:x>b?b:x; }
static inline F sm(F a, F b, F x){ F t = cl((x-a)/(b-a),0,1); return t*t*(3-2*t); }
static inline F mix(F a, F b, F t){ return a+(b-a)*t; }
static inline F smin(F a, F b, F k){ F h = cl(.5f+.5f*(b-a)/k,0,1); return mix(b,a,h)-k*h*(1-h); }
static inline F smax(F a, F b, F k){ return -smin(-a,-b,k); }
static inline uint32_t hsh(int x, int y, int z, uint32_t s){ uint32_t h = (uint32_t)x*0x8da6b343u ^ (uint32_t)y*0xd8163841u ^ (uint32_t)z*0xcb1ab31fu ^ s*0x9e3779b9u; h ^= h>>15; h *= 0x2c1b3c6du; h ^= h>>12; h *= 0x297a2d39u; h ^= h>>15; return h; }
static inline F r01(uint32_t *h){ *h = *h*1664525u+1013904223u; return (F)((*h>>8)&0xffffff)/16777216.f; }
static F noise(V p, uint32_t s){
  int i=floorf(p.x),j=floorf(p.y),k=floorf(p.z); F x=p.x-i,y=p.y-j,z=p.z-k; F u=x*x*x*(x*(x*6-15)+10),w=y*y*y*(y*(y*6-15)+10),t=z*z*z*(z*(z*6-15)+10); F r=0;
  for(int c=0;c<8;c++){ int a=c&1,b=(c>>1)&1,d=c>>2; uint32_t h=hsh(i+a,j+b,k+d,s); static const F G[12][3]={{1,1,0},{-1,1,0},{1,-1,0},{-1,-1,0},{1,0,1},{-1,0,1},{1,0,-1},{-1,0,-1},{0,1,1},{0,-1,1},{0,1,-1},{0,-1,-1}}; const F*g=G[h%12];
    r += (g[0]*(x-a)+g[1]*(y-b)+g[2]*(z-d))*(a?u:1-u)*(b?w:1-w)*(d?t:1-t); }
  return r; }
static F fbm(V p, int n, uint32_t s){ F a=.5f,r=0; for(int i=0;i<n;i++){ r+=a*noise(p,s+i*17); p=mul(p,2.03f); p.x+=3.1f; a*=.5f; } return r; }
static F ridge(V p, int n, uint32_t s){ F a=.5f,r=0; for(int i=0;i<n;i++){ r+=a*(1-2*fabsf(noise(p,s+i*17))); p=mul(p,2.07f); p.z+=1.7f; a*=.5f; } return r; }

/* One set of joints splits the stone into blocks of size S, taller by st and leaning with the
   shear. Every block ends in ONE flat face: the surface it was split from, seen at the block's
   middle, tilted by up to T and set back by up to A (most blocks stand, some are gone). A share
   of the joints gapes, D deep and W wide. Sets nest: a small block is cut from a large one's face */
typedef struct { F S, st, A, T, D, W, share; } J;
static const F SHX=.20f, SHY=-.15f, SHZ=-.10f;
static V cell(V p, const J*j, uint32_t s, uint32_t*id, F*gape){
  V q=v((p.x+SHX*p.y)/j->S,(p.y+SHY*p.x*.6f)/(j->S*j->st),(p.z+SHZ*p.y)/j->S); int i=floorf(q.x),jj=floorf(q.y),k=floorf(q.z);
  F f1=99,f2=99; uint32_t h1=0,h2=0; V c1=q;
  for(int c=-1;c<=1;c++)for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){ uint32_t h=hsh(i+a,jj+b,k+c,s),g=h; V m=v(i+a+.08f+.84f*r01(&g),jj+b+.08f+.84f*r01(&g),k+c+.08f+.84f*r01(&g)); V d=sub(q,m); F l=dot(d,d); if(l<f1){f2=f1;h2=h1;f1=l;h1=h;c1=m;}else if(l<f2){f2=l;h2=h;} }
  F e=(sqrtf(f2)-sqrtf(f1))*j->S; uint32_t pr=(h1^h2)*2654435761u; *gape=(F)(pr>>16)/65536.f<j->share?j->D*expf(-(e*e)/(j->W*j->W)):0; *id=h1;
  F X=c1.x*j->S,Y=c1.y*j->S*j->st,Z=c1.z*j->S; F y=(Y-SHY*.6f*X)/(1-SHX*SHY*.6f), x=X-SHX*y; return v(x,y,Z-SHZ*y); }

typedef struct { F x,z,top,rt,rb,lx,lz,ax,rot; } B;   /* a buttress: foot, height, radii, lean, flatness, turn */
static F buttress(V p, const B*b, F foot){
  F H=b->top-foot, t=cl((b->top-p.y)/H,0,1.2f), y=p.y-foot; V c=v(b->x+b->lx*y/H, 0, b->z+b->lz*y/H);
  F x=p.x-c.x,z=p.z-c.z,cs=cosf(b->rot),sn=sinf(b->rot),u=(x*cs+z*sn)/b->ax,w=(-x*sn+z*cs)*b->ax;
  F r=b->rt+(b->rb-b->rt)*powf(t,1.45f); F l=powf(powf(fabsf(u),2.7f)+powf(fabsf(w),2.7f),1/2.7f);
  return smax((l-r)*.9f, p.y-b->top+.10f*u-.06f*w, 1.1f); }

enum { CRAG_A, CRAG_B, TOWER, SLAB, BOULDER, OUTCROP };
typedef struct { const char*name; int kind; uint32_t seed; F h; V lo, hi; } R;
static const R RECIPES[] = {
  {"crag_a",CRAG_A,11,.125f,{-27,-25,-27},{27,34,27}}, {"crag_b",CRAG_B,23,.12f,{-23,-25,-23},{23,25,23}},
  {"tower_a",TOWER,31,.07f,{-6.5f,-2.5f,-6.5f},{6.5f,15,6.5f}}, {"tower_b",TOWER,37,.07f,{-6.5f,-2.5f,-6.5f},{6.5f,12,6.5f}}, {"tower_c",TOWER,43,.07f,{-6.5f,-2.5f,-6.5f},{6.5f,10,6.5f}},
  {"outcrop_a",OUTCROP,53,.05f,{-6,-2,-4.5f},{6,5,4.5f}}, {"outcrop_b",OUTCROP,59,.05f,{-6,-2,-4.5f},{6,5,4.5f}},
  {"slab_a",SLAB,61,.024f,{-2.3f,-.9f,-2},{2.3f,1.5f,2}}, {"slab_b",SLAB,67,.024f,{-2.3f,-.9f,-2},{2.3f,1.5f,2}}, {"slab_c",SLAB,71,.024f,{-2.3f,-.9f,-2},{2.3f,1.5f,2}},
  {"boulder_a",BOULDER,83,.022f,{-1.9f,-1.3f,-1.9f},{1.9f,1.9f,1.9f}}, {"boulder_b",BOULDER,89,.022f,{-1.9f,-1.3f,-1.9f},{1.9f,1.9f,1.9f}}, {"boulder_c",BOULDER,97,.022f,{-1.9f,-1.3f,-1.9f},{1.9f,1.9f,1.9f}}, {"boulder_d",BOULDER,101,.022f,{-1.9f,-1.3f,-1.9f},{1.9f,1.9f,1.9f}},
};
static const B CA[] = {
  { 0,   1,  30.0f, 6.6f, 15.0f,  0,    0,   1.06f, .3f},   /* the neck the keep stands on */
  {-6.5f,7.5f,22.5f,3.0f, 9.0f,  1.5f,-2.5f,1.12f, .9f},   /* great south-west buttress */
  { 5.5f,8.0f,17.0f,2.6f, 8.2f, -.8f,-2.2f, 1.15f,-.5f},   /* south pillar, split off by the cleft */
  {10.5f,-1,  11.5f,2.6f, 8.0f, -2.0f,0,    1.1f,  .2f},   /* shoulder above the court */
  {-11,  -2,  14.0f,2.4f, 9.0f,  2.5f,0,    1.1f, 1.2f},   /* western rib */
  { 1,  -9.5f,20.0f,3.0f, 9.5f,  0,    2.5f, 1.2f,  .1f},   /* the back, in steps */
  {-9,  -9,    7.5f,2.2f, 8.0f,  1,    1,    1.1f, -.7f},
  {-12.5f,9.5f,5.0f,1.7f, 7.0f, 1.5f,-1,    1.1f,  .5f},   /* low needles round the foot */
  { 12, 10.0f,-1.5f,1.9f, 7.0f, -1,   -1,    1.1f, 1.0f},
  { 1,  14.5f, 1.5f,2.0f, 7.0f,  0,   -1.5f, 1.2f,  .0f} };
static const B CBB[] = {
  { 0,   0,  20.5f, 5.2f,11.0f,  1.2f, 0,   1.05f, .5f},
  { 5.5f,5,  14.5f, 2.3f, 7.4f, -1.0f,-1.5f,1.15f,-.3f},
  {-5,   6.0f, 9.5f,2.2f, 7.4f,  1.0f,-1.5f,1.12f, .8f},
  {-8.5f,-1,  5.0f, 2.2f, 7.0f,  1.5f, 0,   1.1f,  .2f},
  { 7.5f,-4,  10.5f,2.2f, 7.6f, -1.5f, 1,   1.1f,  .9f},
  {-1,  -8,  12.5f, 2.4f, 8.0f,  0,    2,   1.2f, -.2f},
  { 10,  7,   1.0f, 1.6f, 6.0f, -1,   -1,   1.1f,  .4f},
  { 1,  12,  -1.0f, 1.7f, 6.0f,  0,   -1,   1.1f,  .7f} };

static F body(const R*r, V p){
  uint32_t s=r->seed; F d=1e3f;
  if(r->kind<=CRAG_B){
    V w=v(fbm(mul(p,.11f),3,s)*3.6f, fbm(add(mul(p,.11f),v(9,2,4)),2,s+5)*2.2f, fbm(add(mul(p,.11f),v(3,7,1)),3,s+9)*3.6f); V q=add(p,w);
    const B*b=r->kind==CRAG_A?CA:CBB; int n=r->kind==CRAG_A?10:8; for(int i=0;i<n;i++) d=smin(d,buttress(q,b+i,-25),.8f);
  } else if(r->kind==TOWER){
    uint32_t g=s*7919u; int n=2+(int)(r01(&g)*2.2f); F top=r->hi.y-1.2f; V q=add(p,mul(v(noise(mul(p,.22f),s),0,noise(mul(p,.22f),s+3)),1.5f));
    for(int i=0;i<n;i++){ F a=r01(&g)*6.28f, R0=i?2.0f+r01(&g)*1.1f:0; B b={cosf(a)*R0,sinf(a)*R0,i?top*(.45f+.45f*r01(&g)):top,1.7f+r01(&g)*.7f,2.4f+r01(&g)*.9f,(r01(&g)-.5f)*1.2f,(r01(&g)-.5f)*1.2f,1.f+r01(&g)*.25f,r01(&g)*3.f}; d=smin(d,buttress(q,&b,-2.5f),.45f); }
    F y=p.y+.5f*noise(v(p.x*.3f,0,p.z*.3f),s+1)+.05f*p.x; F bed=noise(v(1.5f,y*.75f,0),s+7)*1.0f+noise(v(2.5f,y*2.1f,0),s+8)*.5f+noise(v(0,y*6,p.x*.2f),s+9)*.11f; d-=bed*.75f; d+=.45f*sm(2.2f,0,p.y)*sm(-1.5f,.6f,p.y);
  } else if(r->kind==SLAB){
    uint32_t g=s*7919u; V n=norm(v((r01(&g)-.5f)*.5f,1,(r01(&g)-.5f)*.6f)); int m=3; 
    for(int i=0;i<m;i++){ V c=v(i?(r01(&g)-.5f)*2.4f:0,-.1f-(i?r01(&g)*.35f:0),i?(r01(&g)-.5f)*2.0f:0); F a=r01(&g)*3.14f,hx=i?.5f+r01(&g)*.5f:1.15f+r01(&g)*.35f,hz=i?.45f+r01(&g)*.4f:.75f+r01(&g)*.35f,hy=.28f+r01(&g)*.2f; V q=sub(p,c); F y=dot(q,n); V f=sub(q,mul(n,y)); F u=f.x*cosf(a)+f.z*sinf(a),w=-f.x*sinf(a)+f.z*cosf(a);
      F e=powf(powf(fabsf(u)/hx,3.f)+powf(fabsf(w)/hz,3.f),1/3.f); d=smin(d,smax((e-1)*fminf(hx,hz)+.25f*(y),fabsf(y)-hy,.16f),.08f); }
    F y=dot(p,n)+.06f*noise(mul(p,1.1f),s); F u=y/.17f,k=floorf(u); uint32_t h=hsh((int)k,0,0,s); u-=k; d-=.085f*(r01(&h)-.5f)+.05f*(u-.5f);
  } else if(r->kind==BOULDER){
    uint32_t g=s*7919u; V q=v(p.x/(1.05f+r01(&g)*.35f),p.y/(.78f+r01(&g)*.3f),p.z/(.95f+r01(&g)*.25f)); d=(len(q)-1)*.85f;
    for(int i=0;i<9;i++){ F a=r01(&g)*6.283f,y=r01(&g)*1.5f-.45f; V n=norm(v(cosf(a),y,sinf(a))); d=smax(d,dot(q,n)-(.62f+r01(&g)*.26f),.07f); }
  } else { uint32_t g=s*7919u; V n=norm(v(.22f,1,(r01(&g)-.5f)*.5f));
    for(int i=0;i<9;i++){ F t=i/8.f; V c=v((t-.5f)*8.f+(r01(&g)-.5f)*1.6f,(r01(&g)*.9f-.3f)+1.6f*(1-fabsf(t-.45f)*1.9f),(r01(&g)-.5f)*3.4f); F a=(r01(&g)-.5f)*1.2f,hx=1.1f+r01(&g)*1.2f,hz=.9f+r01(&g)*.9f,hy=.7f+r01(&g)*1.2f; V q=sub(p,c); F y=dot(q,n),u=q.x*cosf(a)+q.z*sinf(a),w=-q.x*sinf(a)+q.z*cosf(a);
      F e=powf(powf(fabsf(u)/hx,3.4f)+powf(fabsf(w)/hz,3.4f),1/3.4f); F top=y-hy; d=smin(d,smax((e-1)*fminf(hx,hz)+.12f*y,top,.22f),.12f); } }
  return d; }

static F h_of(const R*r){ return r->h; }
static F stone(const R*r, V p, F d0){
  uint32_t s=r->seed*131u; int crag=r->kind<=CRAG_B; J L[4]; int n=0; F big=1, warp, wf;
  if(crag){ big=.5f+.9f*sm(-.2f,.28f,noise(mul(p,.085f),s+40)); warp=.55f; wf=.16f;
    J a[4]={{5.6f,3.0f,2.1f,.40f,1.5f,.34f,.55f},{2.5f,2.4f,1.0f,.24f,.5f,.13f,.45f},{1.15f,1.8f,.34f,.13f,.13f,.07f,.3f},{.52f,1.4f,.07f,.09f,0,.1f,0}}; memcpy(L,a,sizeof a); n=4; }
  else if(r->kind==TOWER){ warp=.35f; wf=.4f; J a[2]={{3.2f,2.2f,.5f,.10f,.6f,.16f,.5f},{1.2f,.7f,.12f,.06f,.08f,.05f,.35f}}; memcpy(L,a,sizeof a); n=2; }
  else if(r->kind==SLAB){ warp=.05f; wf=1.2f; J a[3]={{.95f,.5f,.16f,.07f,.10f,.03f,.6f},{.36f,.4f,.05f,.05f,.025f,.012f,.4f},{.15f,.5f,.012f,.04f,0,.1f,0}}; memcpy(L,a,sizeof a); n=3; }
  else if(r->kind==BOULDER){ warp=.05f; wf=1.0f; J a[3]={{1.0f,1.2f,.22f,.16f,.09f,.032f,.4f},{.42f,1.1f,.06f,.10f,.025f,.014f,.3f},{.17f,1.1f,.012f,.07f,0,.1f,0}}; memcpy(L,a,sizeof a); n=3; }
  else { warp=.12f; wf=.5f; J a[4]={{2.0f,1.9f,.6f,.26f,.34f,.09f,.6f},{.85f,1.5f,.22f,.14f,.11f,.035f,.4f},{.36f,1.2f,.05f,.08f,.02f,.016f,.3f},{.16f,1.1f,.012f,.06f,0,.1f,0}}; memcpy(L,a,sizeof a); n=4; }
  V w=v(noise(mul(p,wf),s)*warp,noise(mul(p,wf),s+1)*warp,noise(mul(p,wf),s+2)*warp), q=add(p,w);
  /* from large to small: every set is looked up on the face the last one left, so no block can
     hang before a hollow, and its own face starts from there */
  uint32_t id; F gap=0,g,e=h_of(r)*1.5f; V c=cell(q,L,s+3,&id,&g); gap+=g;
  F f=body(r,c); V N=v(body(r,add(c,v(e,0,0)))-f,body(r,add(c,v(0,e,0)))-f,body(r,add(c,v(0,0,e)))-f); F gl=cl(len(N)/e,.5f,1.5f); N=norm(N); f/=gl;
  for(int i=0;i<n;i++){ F k=i?big:1; if(i){ c=cell(sub(q,mul(N,f)),L+i,s+3+i,&id,&g); gap+=g*k; V on=sub(c,mul(N,f+dot(sub(c,q),N))); c=on; f=0; }
    uint32_t hh=id^0x55aa77u; F u=r01(&hh)*2-1, set=u>-.1f?-u*.10f:(-u-.1f)*1.15f; N=norm(add(N,mul(v(r01(&hh)-.5f,(r01(&hh)-.5f)*.8f,r01(&hh)-.5f),2*L[i].T*k))); f+=dot(sub(q,c),N)+set*L[i].A*k; }
  f+=gap;
  if(crag){ f-=fbm(mul(p,1.3f),4,s+21)*.11f; F y=p.y+2.2f*noise(v(p.x*.11f,0,p.z*.11f),s+11)-.13f*p.x; F u=y/7.6f,k=floorf(u); uint32_t h=hsh((int)k,1,0,s); u-=k; f-=(.42f-u)*(.4f+1.3f*r01(&h))*sm(-.1f,.3f,noise(mul(p,.12f),s+12)+.05f); }
  else if(r->kind==TOWER){ f=mix(f,d0,.6f); f-=ridge(mul(p,.9f),4,s+20)*.14f+fbm(mul(p,3.f),3,s+21)*.09f; F pit=noise(mul(p,3.6f),s+30); f+=.14f*sm(.18f,.45f,pit)*sm(-.1f,.25f,noise(mul(p,.6f),s+31)); }
  else if(r->kind==OUTCROP) f-=fbm(mul(p,2.6f),4,s+21)*.05f; else f-=fbm(mul(p,5.f),4,s+21)*.026f;
  if(crag){ f=cl(f,d0-1.0f,d0+3.4f); f=smax(f,p.y-(r->kind==CRAG_A?29.2f:19.8f)-.25f*noise(mul(p,.6f),s),.3f); return f; } return cl(f,d0-.25f,d0+(r->kind==OUTCROP||r->kind==TOWER?1.2f:.42f)); }

static int nx,ny,nz; static F h_; static V lo; static F*fld;
#define AT(i,j,k) fld[((size_t)(k)*ny+(j))*nx+(i)]
static F samp(V p){ F x=cl((p.x-lo.x)/h_,0,nx-1.001f),y=cl((p.y-lo.y)/h_,0,ny-1.001f),z=cl((p.z-lo.z)/h_,0,nz-1.001f); int i=x,j=y,k=z; x-=i;y-=j;z-=k;
  F a=mix(mix(AT(i,j,k),AT(i+1,j,k),x),mix(AT(i,j+1,k),AT(i+1,j+1,k),x),y),b=mix(mix(AT(i,j,k+1),AT(i+1,j,k+1),x),mix(AT(i,j+1,k+1),AT(i+1,j+1,k+1),x),y); return mix(a,b,z); }

int main(int c, char**a){
  if(c>3&&!strcmp(a[1],"make")){
    const R*r=0; for(size_t i=0;i<sizeof RECIPES/sizeof*RECIPES;i++) if(!strcmp(RECIPES[i].name,a[2])) r=RECIPES+i; if(!r) return 1;
    h_=r->h; lo=r->lo; nx=(r->hi.x-lo.x)/h_; ny=(r->hi.y-lo.y)/h_; nz=(r->hi.z-lo.z)/h_; size_t N=(size_t)nx*ny*nz; fld=malloc(N*4); F band=r->kind<=CRAG_B?4.4f:r->kind==OUTCROP||r->kind==TOWER?1.5f:.55f;
    dispatch_apply(nz,dispatch_get_global_queue(0,0),^(size_t k){ for(int j=0;j<ny;j++)for(int i=0;i<nx;i++){ V p=v(lo.x+i*h_,lo.y+j*h_,lo.z+k*h_); F d=body(r,p); if(fabsf(d)<band) d=stone(r,p,d); if(i<2||j<1||(int)k<2||i>nx-3||j>ny-3||(int)k>nz-3) d=fmaxf(d,h_); AT(i,j,k)=d; } });
    /* weather: the sharpest steps rub off, and the grid with them */
    F*tmp=malloc(N*4); int passes=2; for(int pass=0;pass<passes;pass++) for(int ax=0;ax<3;ax++){ size_t st=ax==0?1:ax==1?nx:(size_t)nx*ny; memcpy(tmp,fld,N*4); dispatch_apply(nz,dispatch_get_global_queue(0,0),^(size_t k){ for(int j=0;j<ny;j++)for(int i=0;i<nx;i++){ int q=ax==0?i:ax==1?j:(int)k,m=ax==0?nx:ax==1?ny:nz; if(q<1||q>m-2) continue; size_t o=((size_t)k*ny+j)*nx+i; F t=cl(tmp[o],-1.5f,1.5f),A=cl(tmp[o-st],-1.5f,1.5f),Bb=cl(tmp[o+st],-1.5f,1.5f); fld[o]=.5f*t+.25f*(A+Bb); } }); } free(tmp);
    /* surface nets */
    int*id=malloc(N*4); memset(id,255,N*4); size_t cap=1<<22,nv=0,nt=0; V*vs=malloc(cap*sizeof(V)); uint32_t*ts=malloc(cap*6*4);
    for(int k=0;k<nz-1;k++)for(int j=0;j<ny-1;j++)for(int i=0;i<nx-1;i++){ F q[8]; int m=0; for(int e=0;e<8;e++){ q[e]=AT(i+(e&1),j+((e>>1)&1),k+(e>>2)); if(q[e]<0) m|=1<<e; } if(m==0||m==255) continue;
      V s={0,0,0}; int n=0; for(int e=0;e<8;e++)for(int b=0;b<3;b++){ int f=e|1<<b; if(f==e||((m>>e)&1)==((m>>f)&1)) continue; F t=q[e]/(q[e]-q[f]); V p=v(e&1,(e>>1)&1,e>>2); if(b==0)p.x=t; if(b==1)p.y=t; if(b==2)p.z=t; s=add(s,p); n++; }
      if(nv>=cap) return 2; id[((size_t)k*ny+j)*nx+i]=nv; vs[nv++]=v(lo.x+(i+s.x/n)*h_,lo.y+(j+s.y/n)*h_,lo.z+(k+s.z/n)*h_); }
#define ID(i,j,k) id[((size_t)(k)*ny+(j))*nx+(i)]
    for(int k=1;k<nz-1;k++)for(int j=1;j<ny-1;j++)for(int i=1;i<nx-1;i++) for(int ax=0;ax<3;ax++){ F A=AT(i,j,k),Bb=ax==0?AT(i+1,j,k):ax==1?AT(i,j+1,k):AT(i,j,k+1); if((A<0)==(Bb<0)) continue; int q0,q1,q2,q3;
      if(ax==0){q0=ID(i,j-1,k-1);q1=ID(i,j,k-1);q2=ID(i,j,k);q3=ID(i,j-1,k);} else if(ax==1){q0=ID(i-1,j,k-1);q1=ID(i-1,j,k);q2=ID(i,j,k);q3=ID(i,j,k-1);} else {q0=ID(i-1,j-1,k);q1=ID(i,j-1,k);q2=ID(i,j,k);q3=ID(i-1,j,k);}
      if(q0<0||q1<0||q2<0||q3<0) continue; if(nt+2>cap*2) return 3; uint32_t*t=ts+nt*3; if(A<0){t[0]=q0;t[1]=q1;t[2]=q2;t[3]=q0;t[4]=q2;t[5]=q3;}else{t[0]=q0;t[1]=q2;t[2]=q1;t[3]=q0;t[4]=q3;t[5]=q2;} nt+=2; }
    /* keep the one great piece: islands of noise go */
    int*par=malloc(nv*4); for(size_t i=0;i<nv;i++) par[i]=i; 
    for(size_t i=0;i<nt*3;i+=3) for(int e=1;e<3;e++){ int x=ts[i],y=ts[i+e]; while(par[x]!=x) x=par[x]=par[par[x]]; while(par[y]!=y) y=par[y]=par[par[y]]; if(x!=y) par[x]=y; }
    int*cnt=calloc(nv,4),best=0; for(size_t i=0;i<nv;i++){ int x=i; while(par[x]!=x) x=par[x]; par[i]=x; if(++cnt[x]>cnt[best]) best=x; }
    int*re=malloc(nv*4); size_t mv=0,mt=0; for(size_t i=0;i<nv;i++){ re[i]=-1; if(par[i]==best){ re[i]=mv; vs[mv++]=vs[i]; } } for(size_t i=0;i<nt;i++) if(re[ts[i*3]]>=0){ for(int e=0;e<3;e++) ts[mt*3+e]=re[ts[i*3+e]]; mt++; }
    char f[900]; snprintf(f,900,"%s.field",a[3]); FILE*o=fopen(f,"wb"); fwrite(&nx,4,1,o);fwrite(&ny,4,1,o);fwrite(&nz,4,1,o);fwrite(&h_,4,1,o);fwrite(&lo,4,3,o);fwrite(fld,4,N,o);fclose(o);
    uint32_t hd[2]={mv,mt}; snprintf(f,900,"%s.raw",a[3]); o=fopen(f,"wb"); fwrite(hd,4,2,o);fwrite(vs,12,mv,o);fwrite(ts,12,mt,o);fclose(o); printf("%s %zu verts %zu tris grid %dx%dx%d\n",r->name,mv,mt,nx,ny,nz); return 0; }
  if(c>4&&!strcmp(a[1],"bake")){
    FILE*o=fopen(a[2],"rb"); fread(&nx,4,1,o);fread(&ny,4,1,o);fread(&nz,4,1,o);fread(&h_,4,1,o);fread(&lo,4,3,o); size_t N=(size_t)nx*ny*nz; fld=malloc(N*4); fread(fld,4,N,o); fclose(o); F step=atof(a[4])*h_, reach=fminf(9.f,nx*h_*.35f);
    o=fopen(a[3],"rb"); uint32_t hd[2]; fread(hd,4,2,o); V*vs=malloc(hd[0]*sizeof(V)); fread(vs,12,hd[0],o); fclose(o); F*out=malloc(hd[0]*5*4); size_t M=hd[0];
    dispatch_apply(M/256+1,dispatch_get_global_queue(0,0),^(size_t b){ for(size_t i=b*256;i<(b+1)*256&&i<M;i++){ V p=vs[i]; V n=norm(v(samp(add(p,v(step,0,0)))-samp(sub(p,v(step,0,0))),samp(add(p,v(0,step,0)))-samp(sub(p,v(0,step,0))),samp(add(p,v(0,0,step)))-samp(sub(p,v(0,0,step)))));
        F w=0,s=0,cv=0; V q=add(p,mul(n,h_*1.6f)); for(int k=0;k<72;k++){ F y=1-2*(k+.5f)/72,ph=k*2.399963f,rr=sqrtf(1-y*y); V d=v(cosf(ph)*rr,y,sinf(ph)*rr); cv+=samp(add(p,mul(d,h_*3.2f)))>0; F ct=dot(d,n); if(ct<.06f) continue; F up=.35f+.65f*sm(-.5f,.5f,d.y); F t=h_,hit=0; while(t<reach){ F f=samp(add(q,mul(d,t))); if(f<0){hit=1-t/reach;break;} t+=fmaxf(h_*.8f,f*.6f); } w+=ct*up; s+=ct*up*(1-hit); }
        out[i*5]=n.x;out[i*5+1]=n.y;out[i*5+2]=n.z;out[i*5+3]=s/fmaxf(w,1e-4f);out[i*5+4]=cv/72; } });
    char f[900]; snprintf(f,900,"%s.baked",a[3]); o=fopen(f,"wb"); fwrite(out,20,hd[0],o); fclose(o); return 0; }
  return 1; }
