#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 P,N,C,lightCoord;
flat in int type;
in float variation;
out vec4 frag;
uniform sampler2D soil,relief,grain,illum,probe;
uniform sampler2DShadow shadowTex;
uniform vec3 eye,truck;
uniform float time,rain;
const vec3 sun=vec3(.524,-.4,.751);
vec3 env(vec3 r){
  return texture(probe,vec2(.5-atan(r.x,r.y)*.159155,.5-asin(clamp(r.z,-1.,1.))*.31831)).rgb;
}
float shade(){
  vec3 v=lightCoord;
  if(max(abs(v.x-.5),abs(v.y-.5))>.497)return 1.;
  vec2 d=1.02/vec2(textureSize(shadowTex,0));
  float z=v.z-.00135;
  return .25*(texture(shadowTex,vec3(v.xy+d,z))+texture(shadowTex,vec3(v.xy-d,z))+
              texture(shadowTex,vec3(v.xy+vec2(d.x,-d.y),z))+texture(shadowTex,vec3(v.xy+vec2(-d.x,d.y),z)));
}
float square(float x){return x*x;}
void main(){
  vec3 v=normalize(eye-P), n=normalize(N);
  vec2 uv=vec2((P.x+14.)/28.,(40.-P.y)/56.);
  vec2 st=P.xy+P.z*vec2(.61,.83);
  vec3 g=texture(grain,st*.56).rgb-.5;
  vec3 lm=texture(illum,uv).rgb;
  float sh=shade(),ao=1.,gloss=.0;
  vec3 albedo=C;
  float direct=1.;
  if(type==9){
    vec3 detail=texture(relief,uv).rgb*2.-1.;
    n=normalize(n+vec3(detail.xy*.83,0.)+vec3(g.xy,.0)*.26);
    albedo=texture(soil,uv).rgb*(1.+g.r*.47);
    ao=.56+.44*lm.g;
    direct=smoothstep(.025,.149,lm.r);
    gloss=.044+rain*.22;
  }else if(type==3){
    if(dot(n,v)<0.)n=-n;
    albedo*=vec3(.91,1.,.94)*(.84+variation*.27+g.r*.21);
    ao=.72+.28*smoothstep(.03,.78,P.z+.18);
    gloss=.105+rain*.18;
  }else if(type==8){
    n=normalize(n+g*.51);
    albedo*=.87+g.r*.7+g.b*.43+variation*.23;
    float moss=smoothstep(.46,.82,n.z+g.g*.92+g.b*.83);
    albedo=mix(albedo,vec3(.37,.475,.146)*(1.+g.r*1.52),moss*.91);
    gloss=.068+rain*.18;
  }else if(type==4){
    vec2 wood=vec2(P.x+P.y*.53,P.y+P.z*1.71);
    float w=texture(grain,wood*vec2(.39,5.)+g.g*.026).g;
    albedo*=.72+w*.55+g.r*.32;
    gloss=.1;
  }else if(type==1||type==2||type==7)gloss=type==1?.52:.93;
  if(type==5){
    vec2 a=texture(grain,P.xy*.27+time*vec2(.061,.013)).gb;
    vec2 b=texture(grain,P.yx*.54-time*vec2(.017,.108)).gb;
    n=normalize(vec3((a+b-1.)*vec2(.39,.63),1.));
    vec3 r=reflect(-v,n);
    vec3 stream=mix(vec3(.07,.34,.31),vec3(.36,.75,.65),.5+g.b*1.6);
    albedo=mix(stream,env(r),.24+.52*pow(1.-max(0.,dot(v,n)),3.));
    albedo+=.37*smoothstep(.65,1.,a.x+b.x-.42);
    albedo+=.75*smoothstep(.72,.98,abs(P.y-5.-.66*sin(P.x*.68))*.51+g.r*.42);
    gloss=1.;
  }
  float diffuse=max(0.,dot(n,sun));
  if(type==3)diffuse=.18+.82*abs(dot(n,sun));
  if(type==9)diffuse=.36+.64*diffuse;
  if(type==9||type==4){
    vec2 dist=P.xy-truck.xy;
    ao*=1.-.53*exp(-dot(dist,dist)*1.86);
  }
  vec3 canopy=texture(grain,(P.xy-P.z*vec2(.697,-.532))*.084).rgb;
  float dappling=smoothstep(.27,.64,canopy.b+.24*(canopy.g-.5));
  float sunlight=sh*direct*(1.-rain*.73)*mix(.26,1.,dappling);
  vec3 ambient=mix(vec3(.112,.104,.082),vec3(.44,.515,.58),n.z*.5+.5);
  if(type==3||type==8)ambient*=.75+.18*dappling;
  if(type==9)ambient*=1.16;
  vec3 radiance=albedo*albedo*(ambient+vec3(1.55,1.295,.93)*diffuse*sunlight)*ao;
  if(type==3){
    radiance+=vec3(.25,.32,.018)*pow(max(.0,dot(v,-sun)),3.)*sunlight;
    radiance+=vec3(.094,.063,.004)*diffuse*diffuse*sunlight;
  }
  float h=max(0.,dot(n,normalize(v+sun)));
  if(gloss>.0){
    float spec=pow(h,mix(18.,130.,gloss))*gloss;
    radiance+=vec3(1.,.94,.68)*spec*sunlight*1.4;
    if(type==2||type==1||type==7){
      vec3 reflection=env(reflect(-v,n));
      radiance+=reflection*reflection*gloss*(type==2?.69:.21);
    }
  }
  if(type==6)radiance+=albedo*1.16;
  vec3 col=sqrt(max(vec3(0.),radiance/(.89+.54*radiance)));
  float d=length(eye-P);
  col=mix(col,mix(vec3(.22,.34,.212),vec3(.60,.717,.71),rain),smoothstep(10.,23.,d)*.94);
  frag=vec4(col,1.);
}
