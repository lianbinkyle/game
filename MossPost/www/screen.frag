#version 300 es
precision highp float;
in vec2 uv;
out vec4 frag;
uniform sampler2D frame,depth;
uniform vec2 pixel;
uniform float focus,aperture,rain,time;
float dist(vec2 p){return 6.4/(32.-texture(depth,p).r*31.8);}
void main(){
  float z=dist(uv);
  float blur=aperture*min(1.,max(0.,abs(1.-focus/z)-.168)*2.36);
  vec3 col=texture(frame,uv).rgb;
  vec2 sx=vec2(pixel.x,0.),sy=vec2(0.,pixel.y);
  vec3 box=(texture(frame,uv+sx).rgb+texture(frame,uv-sx).rgb+texture(frame,uv+sy).rgb+texture(frame,uv-sy).rgb)*.25;
  float edge=smoothstep(.027,.26,length(col-box));
  col=mix(col,box,.11+.52*edge);
  float occ=0.;
  if(z<16.){
    vec2 ray=vec2(.92,.39);
    for(int k=0;k<5;k++){
      vec2 dp=pixel*ray*(2.6+float(k)*2.1)*(.00125/pixel.y);
      float a=z-dist(uv+dp),b=z-dist(uv-dp);
      occ+=smoothstep(.026,.29,a+b)*(1.-smoothstep(.52,1.6,max(abs(a),abs(b))));
      ray=mat2(.32,.947,-.947,.32)*ray;
    }
  }
  col*=1.-.078*occ;
  if(blur>.42){
    vec2 dir=vec2(.707,.707);
    for(int j=0;j<12;j++){
      dir=mat2(-.737,.676,-.676,-.737)*dir;
      vec2 p=uv+dir*pixel*blur*sqrt((float(j)+1.)/12.);
      col+=texture(frame,p).rgb;
    }
    col/=13.;
  }
  vec2 dc=uv-.5;
  col*=1.-.54*dot(dc,dc);
  col=(col-.4)*1.105+.414;
  col*=mix(vec3(1.045,1.015,.959),vec3(.91,.99,1.095),rain);
  if(rain>.0){
    vec2 q=vec2(uv.x+.14*uv.y,uv.y+time*1.28)*vec2(115.,8.);
    col+=rain*.21*step(.76,fract(sin(dot(floor(q),vec2(13.781,89.1)))*4375.73))*smoothstep(.89,1.,fract(q.x))*smoothstep(.3,1.,fract(q.y));
  }
  frag=vec4(col,1.);
}
