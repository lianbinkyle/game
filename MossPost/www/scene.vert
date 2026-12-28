#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aColor;
layout(location=3) in vec4 offsetScale;
layout(location=4) in vec2 rotation;
uniform mat4 vp,model,lightVP;
uniform float time;
out vec3 P,N,C,lightCoord;
flat out int type;
out float variation;
void main(){
  mat2 rot=mat2(rotation,vec2(-rotation.y,rotation.x));
  vec3 local=aPos*offsetScale.w;
  type=int(aColor.w+.5);
  variation=fract(dot(offsetScale.xy,vec2(1.52,3.14)));
  P=(model*vec4(vec3(rot*local.xy,local.z)+offsetScale.xyz,1.)).xyz;
  N=mat3(model)*vec3(rot*aNormal.xy,aNormal.z);
  if(type==3){
    P.x+=.034*max(.0,local.z)*sin(time*1.52+P.x+P.y*.73);
    P.y+=.019*local.z*sin(time*2.3+P.x*2.);
  }
  C=aColor.xyz/255.;
  lightCoord=(lightVP*vec4(P,1.)).xyz*.5+.5;
  gl_Position=vp*vec4(P,1.);
}
